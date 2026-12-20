import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog } from '@/db/schema';
import { getBookingRules } from '@/lib/booking/rules';
import { cambiarCobroEnLinea, guardarMinutosApartado, leerCobroEnLinea } from '@/lib/compra/ajuste-cobro';
import { guardarCobroEnLinea } from '@/lib/compra/encender';
import { getReglasDinero } from '@/lib/dinero/reglas';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import type { Conductor } from '@/lib/pagos/tipos';
import { MOTIVO_TEXTO } from '@/lib/panel/ajustes/cobro-en-linea';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';
import { CAPACIDADES_FALSAS, nuevoConductorFalso } from './helpers/pagos-falso';

/* El conductor de hoy lo fija cada prueba (como tests/compra-encender.test.ts): null es «sin pasarela». */
const pasarela = vi.hoisted(() => ({ conductor: undefined as unknown }));
vi.mock('@/lib/pagos/conductores', async (original) => {
  const real = await original<typeof import('@/lib/pagos/conductores')>();
  return {
    ...real,
    conductorParaCobrar: (...args: Parameters<typeof real.conductorParaCobrar>) =>
      pasarela.conductor !== undefined ? (pasarela.conductor as Conductor | null) : real.conductorParaCobrar(...args),
  };
});
/*
 * La otra pestaña, dentro de la ventana: la próxima transacción de reservas que se abra después de fijar `espia.despues`
 * corre antes eso (otra pestaña que guarda y confirma) y luego sigue. Es lo más tarde que se puede meter sin un gancho en
 * producción: justo antes de que `cambiarCobroEnLinea` tome el candado de la fila. Si la mezcla se hiciera con lo leído
 * antes de ese punto (como antes de la revisión de H9), guardaría lo viejo encima. Con PGlite no hay dos conexiones: dos
 * transacciones reales a la vez no se pueden.
 */
const espia = vi.hoisted(() => ({ despues: null as null | (() => Promise<unknown>) }));
vi.mock('@/lib/booking/core', async (original) => {
  const real = await original<typeof import('@/lib/booking/core')>();
  return {
    ...real,
    inBookingTx: async (...args: Parameters<typeof real.inBookingTx>) => {
      const f = espia.despues;
      if (f) {
        espia.despues = null;
        await f();
      }
      return real.inBookingTx(...args);
    },
  };
});
afterEach(() => {
  pasarela.conductor = undefined;
  espia.despues = null;
});

/*
 * H9 (dibujo aprobado el 2026-12-20, 1797790293-4a3b; `DIBUJO-s.md` §4): lo que la pantalla «Cobro en línea» lee y guarda.
 * Solo suma sobre lo del 3b-1 (`guardarCobroEnLinea`, `puedeEncenderCobros`, `guardarReglasTx`), sin cambiar su conducta.
 */

const NOW = new Date('2026-12-21T16:00:00Z');
const ENV = { NODE_ENV: 'test' };
const falso = (modo: 'prueba' | 'real' = 'prueba', extra: Partial<typeof CAPACIDADES_FALSAS> = {}): Conductor =>
  ({ ...nuevoConductorFalso(), capacidades: () => ({ ...CAPACIDADES_FALSAS, applePay: false, googlePay: false, spei: false, modo, ...extra }) }) as unknown as Conductor;

const bitacora = async () =>
  (await db.select({ summary: auditLog.summary }).from(auditLog).where(eq(auditLog.action, 'politicas.cobro_en_linea')).orderBy(auditLog.createdAt)).map((a) => a.summary);

let db: Db;
let duena: Equipo;
let recepcion: Equipo;
let nadie: Equipo;

beforeEach(async () => {
  db = await createTestDb();
  duena = await makeEquipo(db, 'duena');
  recepcion = await makeEquipo(db, 'recepcion');
  nadie = await makeEquipo(db, 'recepcion', { permissions: [] });
});

const errorDe = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (err) {
    return err as { message: string; field?: string };
  }
  return null;
};

describe('leerCobroEnLinea', () => {
  it('sin pasarela: lo de arranque, nada que ofrecer y el motivo', async () => {
    pasarela.conductor = null;
    expect(await leerCobroEnLinea(db, duena, { env: ENV })).toEqual({
      activo: false,
      formas: [],
      ofrece: [],
      minutosCobro: 30,
      minutosApartado: 10,
      motivo: 'sin_pasarela',
      puedeCambiar: true,
    });
  });
  it('lo que ofrece la pasarela sale de capacidades(), en su orden; la tarjeta siempre', async () => {
    pasarela.conductor = falso('prueba', { spei: true, applePay: true });
    const l = await leerCobroEnLinea(db, duena, { env: ENV });
    expect(l.ofrece).toEqual(['tarjeta', 'apple_pay', 'spei']);
    expect(l.motivo).toBe('sin_formas');
  });
  it('el motivo es el de puedeEncenderCobros con lo guardado: llaves de prueba en producción, y luego los minutos', async () => {
    pasarela.conductor = falso('prueba');
    expect((await leerCobroEnLinea(db, duena, { env: { NODE_ENV: 'production' } })).motivo).toBe('llaves_de_prueba');
    await guardarCobroEnLinea(db, duena, { activo: false, formas: ['tarjeta'], minutosCobro: 15 }, NOW, { env: ENV });
    expect((await leerCobroEnLinea(db, duena, { env: ENV })).motivo).toBeNull();
  });
  it('Recepción lo lee sin poder cambiarlo; sin permiso, no', async () => {
    pasarela.conductor = null;
    expect((await leerCobroEnLinea(db, recepcion, { env: ENV })).puedeCambiar).toBe(false);
    expect((await errorDe(leerCobroEnLinea(db, nadie, { env: ENV })))?.message).toBe(SIN_PERMISO);
  });
});

describe('cambiarCobroEnLinea: un campo a la vez, sobre lo guardado', () => {
  beforeEach(() => {
    pasarela.conductor = falso('prueba', { applePay: true, spei: true });
  });
  it('encender y apagar no tocan las formas ni los minutos; devuelve lo de antes y lo de ahora', async () => {
    await cambiarCobroEnLinea(db, duena, { formas: ['tarjeta', 'apple_pay'] }, NOW, { env: ENV });
    const r = await cambiarCobroEnLinea(db, duena, { activo: true }, NOW, { env: ENV });
    expect(r.antes).toEqual({ activo: false, formas: ['tarjeta', 'apple_pay'], minutosCobro: 30 });
    expect(r.lectura).toMatchObject({ activo: true, formas: ['tarjeta', 'apple_pay'], minutosCobro: 30, motivo: null });
    await cambiarCobroEnLinea(db, duena, { activo: false }, NOW, { env: ENV });
    expect((await getReglasDinero(db)).enLinea).toEqual({ activo: false, formas: ['tarjeta', 'apple_pay'], minutosCobro: 30 });
  });
  it('los minutos del cobro, de 15 a 60', async () => {
    await cambiarCobroEnLinea(db, duena, { minutosCobro: 45 }, NOW, { env: ENV });
    expect((await getReglasDinero(db)).enLinea.minutosCobro).toBe(45);
    expect((await errorDe(cambiarCobroEnLinea(db, duena, { minutosCobro: 65 }, NOW, { env: ENV })))?.message).toBe('Revisa los datos.');
  });
  it('al encender sin poder: la frase del motivo, con la clave en el campo', async () => {
    expect(await errorDe(cambiarCobroEnLinea(db, duena, { activo: true }, NOW, { env: ENV }))).toMatchObject({ message: MOTIVO_TEXTO.sin_formas, field: 'sin_formas' });
    pasarela.conductor = null;
    expect(await errorDe(cambiarCobroEnLinea(db, duena, { activo: true }, NOW, { env: ENV }))).toMatchObject({ message: MOTIVO_TEXTO.sin_pasarela, field: 'sin_pasarela' });
  });
  it('el pago no puede durar menos que el lugar: dice cuánto dura el lugar ahora', async () => {
    await guardarMinutosApartado(db, duena, 20, NOW);
    expect(await errorDe(cambiarCobroEnLinea(db, duena, { minutosCobro: 15 }, NOW, { env: ENV }))).toMatchObject({
      message: 'El lugar apartado ya dura 20 min. El pago no puede durar\u00a0menos.',
      field: 'minutosCobro',
    });
  });
  it('encendido, una forma que Conekta ya no ofrece: lo dice por su nombre', async () => {
    await cambiarCobroEnLinea(db, duena, { formas: ['tarjeta'] }, NOW, { env: ENV });
    await cambiarCobroEnLinea(db, duena, { activo: true }, NOW, { env: ENV });
    pasarela.conductor = falso('prueba', { applePay: true });
    expect(await errorDe(cambiarCobroEnLinea(db, duena, { formas: ['tarjeta', 'spei'] }, NOW, { env: ENV }))).toMatchObject({
      message: 'Tu cuenta de Conekta ya no ofrece SPEI. Quítalo para\u00a0guardar.',
      field: 'formas',
    });
  });
  it('pide «Cambiar las políticas»', async () => {
    expect((await errorDe(cambiarCobroEnLinea(db, recepcion, { minutosCobro: 45 }, NOW, { env: ENV })))?.message).toBe(SIN_PERMISO);
  });
  it('no vuelve a encender lo que otra pestaña apagó mientras tanto; la bitácora dice solo lo que cambió', async () => {
    await cambiarCobroEnLinea(db, duena, { formas: ['tarjeta'] }, NOW, { env: ENV });
    await cambiarCobroEnLinea(db, duena, { activo: true }, NOW, { env: ENV });
    const desde = (await bitacora()).length;
    // Otra pestaña apaga (y deja solo la tarjeta) justo antes de que esta, que pide sumar Apple Pay, tome el candado.
    espia.despues = () => guardarCobroEnLinea(db, duena, { activo: false, formas: ['tarjeta'], minutosCobro: 30 }, NOW, { env: ENV });
    const r = await cambiarCobroEnLinea(db, duena, { formas: ['tarjeta', 'apple_pay'] }, NOW, { env: ENV });
    expect(espia.despues).toBeNull(); // la otra pestaña sí entró en la ventana
    // Las formas se aplican sobre lo bloqueado (apagado), y el cobro no se vuelve a encender.
    expect(r.antes).toEqual({ activo: false, formas: ['tarjeta'], minutosCobro: 30 });
    expect((await getReglasDinero(db)).enLinea).toEqual({ activo: false, formas: ['tarjeta', 'apple_pay'], minutosCobro: 30 });
    expect((await bitacora()).slice(desde)).toEqual(['Apagó el cobro en línea', 'Cambió el cobro en línea']);
  });
  it('en producción con llaves de prueba no se enciende: el campo dice el motivo y sigue apagado', async () => {
    pasarela.conductor = falso('prueba');
    const env = { NODE_ENV: 'production' };
    await cambiarCobroEnLinea(db, duena, { formas: ['tarjeta'] }, NOW, { env });
    expect(await errorDe(cambiarCobroEnLinea(db, duena, { activo: true }, NOW, { env }))).toMatchObject({ message: MOTIVO_TEXTO.llaves_de_prueba, field: 'llaves_de_prueba' });
    expect((await getReglasDinero(db)).enLinea.activo).toBe(false);
  });
  it('los minutos del cobro van de 5 en 5', async () => {
    expect((await errorDe(cambiarCobroEnLinea(db, duena, { minutosCobro: 32 }, NOW, { env: ENV })))?.message).toBe('Revisa los datos.');
    expect((await getReglasDinero(db)).enLinea.minutosCobro).toBe(30);
  });
});

describe('guardarMinutosApartado', () => {
  const bitacora = async () => (await db.select({ summary: auditLog.summary }).from(auditLog).where(eq(auditLog.entityId, 'minutosApartado'))).map((a) => a.summary);
  it('de 5 a 20, con su renglón de bitácora; lo mismo no escribe', async () => {
    expect(await guardarMinutosApartado(db, duena, 15, NOW)).toEqual({ antes: 10, despues: 15, cambio: true });
    expect((await getBookingRules(db)).minutosApartado).toBe(15);
    expect(await guardarMinutosApartado(db, duena, 15, NOW)).toEqual({ antes: 15, despues: 15, cambio: false });
    expect(await bitacora()).toEqual(['Cambió «Tiempo del lugar apartado»: de 10 a 15 minutos']);
    for (const malo of [0, 25, 7.5, 7]) expect((await errorDe(guardarMinutosApartado(db, duena, malo, NOW)))?.message).toBe('Revisa los datos.');
  });
  it('nunca más que el pago: dice cuánto dura el pago ahora', async () => {
    pasarela.conductor = null;
    await guardarCobroEnLinea(db, duena, { activo: false, formas: [], minutosCobro: 15 }, NOW, { env: ENV });
    expect(await errorDe(guardarMinutosApartado(db, duena, 20, NOW))).toMatchObject({
      message: 'El tiempo para pagar ya es de 15 min. Su lugar no puede durar\u00a0más.',
      field: 'minutosApartado',
    });
    expect((await getBookingRules(db)).minutosApartado).toBe(10);
  });
  it('pide «Cambiar las políticas»', async () => {
    expect((await errorDe(guardarMinutosApartado(db, recepcion, 15, NOW)))?.message).toBe(SIN_PERMISO);
  });
});
