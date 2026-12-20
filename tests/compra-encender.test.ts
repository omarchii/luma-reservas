import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, setting } from '@/db/schema';
import { inBookingTx } from '@/lib/booking/core';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES, getBookingRules, guardarReglasTx } from '@/lib/booking/rules';
import { cobrarEnLineaActivo, guardarCobroEnLinea, puedeEncenderCobros } from '@/lib/compra/encender';
import { REGLAS_DINERO_KEY, getReglasDinero } from '@/lib/dinero/reglas';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import type { Conductor } from '@/lib/pagos/tipos';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';
import { CAPACIDADES_FALSAS, nuevoConductorFalso } from './helpers/pagos-falso';

/*
 * El conductor de hoy, si una prueba lo fija (`pasarela.conductor`); si no, el de verdad según `env`. Así se prueba una
 * pasarela con llaves reales en producción, que ninguna variable de hoy puede armar (Conekta aún no tiene conductor).
 */
const pasarela = vi.hoisted(() => ({ conductor: undefined as unknown }));
vi.mock('@/lib/pagos/conductores', async (original) => {
  const real = await original<typeof import('@/lib/pagos/conductores')>();
  return {
    ...real,
    conductorParaCobrar: (...args: Parameters<typeof real.conductorParaCobrar>) =>
      pasarela.conductor !== undefined ? (pasarela.conductor as Conductor | null) : real.conductorParaCobrar(...args),
  };
});
afterEach(() => {
  pasarela.conductor = undefined;
});

/*
 * G3 del 3b (spec 3b §10): «Cobrar en línea» no se enciende sin pasarela, con llaves de prueba en producción, sin formas o
 * con los minutos al revés; apagarlo siempre se puede; el lugar apartado nunca dura más que la compra, se guarde por donde
 * se guarde. Las claves de error son provisionales hasta su dibujo (decisión 4, hueco H10).
 */

const NOW = new Date('2026-12-21T16:00:00Z');
const SIMULADO = { PAYMENTS_PROVIDER: 'simulado', PAGOS_SIMULADO_LLAVE: 'k'.repeat(40), NODE_ENV: 'test' };
const SIN_PASARELA = { NODE_ENV: 'test' };

const falso = (modo: 'prueba' | 'real' = 'prueba', extra: Partial<typeof CAPACIDADES_FALSAS> = {}): Conductor =>
  ({ ...nuevoConductorFalso(), capacidades: () => ({ ...CAPACIDADES_FALSAS, modo, ...extra }) }) as unknown as Conductor;
const ok = { conductor: falso('real'), produccion: true, formas: ['tarjeta'], minutosApartado: 10, minutosCobro: 30 };

let db: Db;
let duena: Equipo;
let sinPermiso: Equipo;

beforeEach(async () => {
  db = await createTestDb();
  duena = await makeEquipo(db, 'duena');
  sinPermiso = await makeEquipo(db, 'recepcion', { permissions: [] });
});

const bitacora = async () =>
  (await db.select({ summary: auditLog.summary }).from(auditLog).where(eq(auditLog.action, 'politicas.cobro_en_linea')).orderBy(auditLog.createdAt)).map((a) => a.summary);
const fallaCon = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
  return null;
};
const errorDe = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (err) {
    return err as { message: string; field?: string };
  }
  return null;
};

describe('puedeEncenderCobros (spec 3b §10, decisión 6)', () => {
  it('con todo en orden, sí', () => {
    expect(puedeEncenderCobros(ok)).toBeNull();
  });
  it('sin pasarela', () => {
    expect(puedeEncenderCobros({ ...ok, conductor: null })).toBe('sin_pasarela');
  });
  it('llaves de prueba en producción; fuera de producción sí se puede', () => {
    expect(puedeEncenderCobros({ ...ok, conductor: falso('prueba') })).toBe('llaves_de_prueba');
    expect(puedeEncenderCobros({ ...ok, conductor: falso('prueba'), produccion: false })).toBeNull();
  });
  it('sin formas, o con una que la pasarela no ofrece', () => {
    expect(puedeEncenderCobros({ ...ok, formas: [] })).toBe('sin_formas');
    expect(puedeEncenderCobros({ ...ok, formas: ['tarjeta', 'apple_pay'] })).toBe('sin_formas');
    expect(puedeEncenderCobros({ ...ok, conductor: falso('real', { applePay: true }), formas: ['tarjeta', 'apple_pay'] })).toBeNull();
  });
  it('el lugar no puede durar más que la compra', () => {
    expect(puedeEncenderCobros({ ...ok, minutosApartado: 20, minutosCobro: 15 })).toBe('minutos');
    expect(puedeEncenderCobros({ ...ok, minutosApartado: 15, minutosCobro: 15 })).toBeNull();
  });
});

describe('guardarCobroEnLinea', () => {
  const encender = { activo: true, formas: ['tarjeta' as const], minutosCobro: 30 };

  it('pide «Editar políticas»', async () => {
    expect(await fallaCon(guardarCobroEnLinea(db, sinPermiso, encender, NOW, { env: SIMULADO }))).toBe(SIN_PERMISO);
  });

  it('sin pasarela no se enciende y no guarda nada', async () => {
    expect(await fallaCon(guardarCobroEnLinea(db, duena, encender, NOW, { env: SIN_PASARELA }))).toBe('sin_pasarela');
    expect((await getReglasDinero(db)).enLinea.activo).toBe(false);
    expect(await bitacora()).toEqual([]);
  });

  it('con el simulado y fuera de producción se enciende, se cambia y se apaga, cada vez con su renglón', async () => {
    await guardarCobroEnLinea(db, duena, encender, NOW, { env: SIMULADO });
    expect((await getReglasDinero(db)).enLinea).toEqual({ activo: true, formas: ['tarjeta'], minutosCobro: 30 });
    await guardarCobroEnLinea(db, duena, { ...encender, minutosCobro: 45 }, NOW, { env: SIMULADO });
    await guardarCobroEnLinea(db, duena, { ...encender, activo: false, minutosCobro: 45 }, NOW, { env: SIN_PASARELA });
    expect((await getReglasDinero(db)).enLinea).toEqual({ activo: false, formas: ['tarjeta'], minutosCobro: 45 });
    expect(await bitacora()).toEqual(['Encendió el cobro en línea', 'Cambió el cobro en línea', 'Apagó el cobro en línea']);
  });

  it('guardar lo mismo no escribe ni deja renglón', async () => {
    await guardarCobroEnLinea(db, duena, { activo: false, formas: [], minutosCobro: 30 }, NOW, { env: SIN_PASARELA });
    expect(await bitacora()).toEqual([]);
  });

  it('el simulado en producción son llaves de prueba', async () => {
    const env = { ...SIMULADO, NODE_ENV: 'production', PAGOS_SIMULADO_PERMITIR: '1' };
    expect(await fallaCon(guardarCobroEnLinea(db, duena, encender, NOW, { env }))).toBe('llaves_de_prueba');
  });

  it('los minutos al revés no se guardan, ni encendido ni apagado', async () => {
    await inBookingTx(db, (tx) => guardarReglasTx(tx, null, NOW, () => ({ minutosApartado: 20 })));
    expect(await fallaCon(guardarCobroEnLinea(db, duena, { ...encender, minutosCobro: 15 }, NOW, { env: SIMULADO }))).toBe('minutos');
    expect(await fallaCon(guardarCobroEnLinea(db, duena, { activo: false, formas: [], minutosCobro: 15 }, NOW, { env: SIN_PASARELA }))).toBe('minutos');
  });

  it('el error de los minutos dice su campo, encendido o apagado', async () => {
    await inBookingTx(db, (tx) => guardarReglasTx(tx, null, NOW, () => ({ minutosApartado: 20 })));
    expect(await errorDe(guardarCobroEnLinea(db, duena, { ...encender, minutosCobro: 15 }, NOW, { env: SIMULADO }))).toMatchObject({ message: 'minutos', field: 'minutosCobro' });
    expect(await errorDe(guardarCobroEnLinea(db, duena, { activo: false, formas: [], minutosCobro: 15 }, NOW, { env: SIN_PASARELA }))).toMatchObject({ message: 'minutos', field: 'minutosCobro' });
  });

  it('apagar es el interruptor de emergencia: con lo guardado ya al revés, apagar con los mismos minutos sí guarda', async () => {
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, minutosApartado: 20 } });
    await db.insert(setting).values({ key: REGLAS_DINERO_KEY, value: { enLinea: { activo: true, formas: ['tarjeta'], minutosCobro: 15 } } });
    await guardarCobroEnLinea(db, duena, { activo: false, formas: ['tarjeta'], minutosCobro: 15 }, NOW, { env: SIN_PASARELA });
    expect((await getReglasDinero(db)).enLinea).toEqual({ activo: false, formas: ['tarjeta'], minutosCobro: 15 });
    expect(await bitacora()).toEqual(['Apagó el cobro en línea']);
  });

  it('las mismas formas en otro orden son lo mismo: no escribe ni deja renglón', async () => {
    await guardarCobroEnLinea(db, duena, { ...encender, formas: ['tarjeta', 'spei'] }, NOW, { env: SIMULADO });
    await guardarCobroEnLinea(db, duena, { ...encender, formas: ['spei', 'tarjeta'] }, NOW, { env: SIMULADO });
    expect(await bitacora()).toEqual(['Encendió el cobro en línea']);
  });

  it('lo que no pasa su esquema', async () => {
    expect(await fallaCon(guardarCobroEnLinea(db, duena, { ...encender, minutosCobro: 61 }, NOW, { env: SIMULADO }))).toBe('Revisa los datos.');
    expect(await fallaCon(guardarCobroEnLinea(db, duena, { ...encender, formas: ['tarjeta', 'tarjeta'] }, NOW, { env: SIMULADO }))).toBe('Revisa los datos.');
  });

  it('no toca los demás ajustes del dinero', async () => {
    await db.insert(setting).values({ key: REGLAS_DINERO_KEY, value: { recibo: { razonSocial: 'Estudio de Prueba S.A.' } } });
    await guardarCobroEnLinea(db, duena, encender, NOW, { env: SIMULADO });
    expect((await getReglasDinero(db)).recibo.razonSocial).toBe('Estudio de Prueba S.A.');
  });
});

describe('cobrarEnLineaActivo (spec 3b §2)', () => {
  it('apagado: no', async () => {
    expect(await cobrarEnLineaActivo(db, { env: SIMULADO })).toBe(false);
  });
  it('encendido y con pasarela: sí; encendido y sin pasarela: no', async () => {
    await guardarCobroEnLinea(db, duena, { activo: true, formas: ['tarjeta'], minutosCobro: 30 }, NOW, { env: SIMULADO });
    expect(await cobrarEnLineaActivo(db, { env: SIMULADO })).toBe(true);
    expect(await cobrarEnLineaActivo(db, { env: SIN_PASARELA })).toBe(false);
  });
  it('una pasarela mal configurada no rompe la pantalla: da no', async () => {
    await guardarCobroEnLinea(db, duena, { activo: true, formas: ['tarjeta'], minutosCobro: 30 }, NOW, { env: SIMULADO });
    expect(await cobrarEnLineaActivo(db, { env: { PAYMENTS_PROVIDER: 'simulado', NODE_ENV: 'test' } })).toBe(false);
  });
  it('encendido, pero en producción con llaves de prueba: no (no se vende con una pasarela que no pasaría al encender)', async () => {
    await db.insert(setting).values({ key: REGLAS_DINERO_KEY, value: { enLinea: { activo: true, formas: ['tarjeta'], minutosCobro: 30 } } });
    expect(await cobrarEnLineaActivo(db, { env: { ...SIMULADO, NODE_ENV: 'production', PAGOS_SIMULADO_PERMITIR: '1' } })).toBe(false);
    pasarela.conductor = falso('prueba');
    expect(await cobrarEnLineaActivo(db, { env: { NODE_ENV: 'production' } })).toBe(false);
  });
  it('encendido, en producción y con llaves reales: sí', async () => {
    await db.insert(setting).values({ key: REGLAS_DINERO_KEY, value: { enLinea: { activo: true, formas: ['tarjeta'], minutosCobro: 30 } } });
    pasarela.conductor = falso('real');
    expect(await cobrarEnLineaActivo(db, { env: { NODE_ENV: 'production' } })).toBe(true);
    pasarela.conductor = null;
    expect(await cobrarEnLineaActivo(db, { env: { NODE_ENV: 'production' } })).toBe(false);
  });
});

describe('guardarReglasTx revisa los dos minutos (spec 3b §10)', () => {
  it('el lugar no puede durar más que la compra', async () => {
    await db.insert(setting).values({ key: REGLAS_DINERO_KEY, value: { enLinea: { minutosCobro: 15 } } });
    expect(await fallaCon(inBookingTx(db, (tx) => guardarReglasTx(tx, null, NOW, () => ({ minutosApartado: 20 }))))).toBe('minutos');
    expect((await getBookingRules(db)).minutosApartado).toBe(DEFAULT_BOOKING_RULES.minutosApartado);
    await inBookingTx(db, (tx) => guardarReglasTx(tx, null, NOW, () => ({ minutosApartado: 15 })));
    expect((await getBookingRules(db)).minutosApartado).toBe(15);
  });

  it('otra regla se guarda aunque lo ya guardado esté al revés', async () => {
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, minutosApartado: 20 } });
    await db.insert(setting).values({ key: REGLAS_DINERO_KEY, value: { enLinea: { minutosCobro: 15 } } });
    await inBookingTx(db, (tx) => guardarReglasTx(tx, null, NOW, () => ({ pocasClases: 3 })));
    expect((await getBookingRules(db)).pocasClases).toBe(3);
  });
});
