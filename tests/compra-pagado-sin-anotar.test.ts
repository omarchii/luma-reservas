import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { moneyReview, payment, paymentAttempt, sale, studentPackage } from '@/db/schema';
import { AVISO_TARDA_MS } from '@/lib/compra/estado';
import { empezarCompra, reintentarCobro } from '@/lib/compra/empezar';
import { CONSULTA_CADA_MS, revisarCompra } from '@/lib/compra/revisar';
import { yaLoRevise } from '@/lib/dinero/revisar';
import { compraParaAlumna } from '@/lib/compra/leer';
import { recibirAviso } from '@/lib/pagos/aviso';
import { runPagosTick } from '@/lib/pagos/reloj';
import type * as Aplicar from '@/lib/pagos/aplicar';
import type * as Conductores from '@/lib/pagos/conductores';
import { CobroEnProcesoError, PasarelaLentaError, type EstadoCobro } from '@/lib/pagos/tipos';
import { makeStudent, makeStudio } from './helpers/booking';
import { avisoDe, cobroEs } from './helpers/avisos';
import { compraDePrueba, tipoDe } from './helpers/compra';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';
import { nuevoConductorFalso, type ConductorFalso } from './helpers/pagos-falso';

/*
 * La pasarela dice «pagado» y aquí no se puede anotar: la base falla, el programa falla, el monto no cuadra o el dinero ya
 * salió. El pago se quedaba con el `no_pagado` del sondeo de antes: a los 2 minutos volvía «Pagar» sobre la misma orden, ya
 * cobrada. No se sabe si la pasarela aceptaría otro cargo ahí, así que no se le ofrece.
 */
const h = vi.hoisted(() => ({ conductor: null as unknown, fallaAplicar: null as unknown }));
vi.mock('@/lib/email', () => ({ sendEmail: vi.fn(async () => {}) }));
vi.mock('@/lib/compra/encender', () => ({ cobrarEnLineaActivo: async () => true }));
vi.mock('@/lib/pagos/conductores', async (importOriginal) => {
  const real = await importOriginal<typeof Conductores>();
  return { ...real, conductorDe: vi.fn(() => h.conductor), conductorParaCobrar: vi.fn(() => h.conductor) };
});
/* `h.fallaAplicar`: mientras esté puesta, `aplicarAvisoTx` lanza eso. */
vi.mock('@/lib/pagos/aplicar', async (importOriginal) => {
  const real = await importOriginal<typeof Aplicar>();
  return {
    ...real,
    aplicarAvisoTx: vi.fn(async (...args: Parameters<typeof real.aplicarAvisoTx>) => {
      if (h.fallaAplicar) throw h.fallaAplicar;
      return real.aplicarAvisoTx(...args);
    }),
  };
});

const MIN = 60_000;
let db: Db;
let ana: string;
let now: Date;
let pasarela: ConductorFalso;
const en = (ms: number) => new Date(now.getTime() + ms);

beforeEach(async () => {
  vi.stubEnv('PAYMENTS_PROVIDER', 'simulado');
  vi.stubEnv('PAGOS_SIMULADO_LLAVE', 'k'.repeat(32));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  db = await createTestDb();
  await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  now = new Date();
  pasarela = nuevoConductorFalso();
  h.conductor = pasarela;
  h.fallaAplicar = null;
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

type Compra = { saleId: string; paymentId: string; totalCents: number };
const nueva = (): Promise<Compra> => compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: { referencia: 'ord_ana' } });
const pagoDe = async (id: string) => (await db.select().from(payment).where(eq(payment.id, id)))[0];
const dice = (e: Partial<EstadoCobro> & Pick<EstadoCobro, 'estado'>) => pasarela.consultarCobro.mockResolvedValue(cobroEs({ referencia: 'ord_ana', ...e }));
const revisa = (c: Compra, ms: number, opts: { vuelveDePagar?: boolean; escribiendo?: boolean; conPieza?: boolean } = {}) => revisarCompra(db, ana, c.saleId, en(ms), opts);
/** El sondeo con la pieza abierta, antes de que ella pague: anota `no_pagado`. */
async function abreLaPieza(c: Compra) {
  dice({ estado: 'pendiente' });
  expect((await revisa(c, 0, { conPieza: true }))?.vista.estado).toBe('por_pagar_sin_lugar');
  expect((await pagoDe(c.paymentId)).gatewayState).toBe('no_pagado');
}

type Caso = [string, (c: Compra) => void];
const SIN_ANOTAR: Caso[] = [
  ['la base falla un momento', (c) => {
    h.fallaAplicar = Object.assign(new Error('se cayó la conexión'), { code: '08006' });
    dice({ estado: 'pagado', montoCents: c.totalCents, cobradoEn: en(MIN) });
  }],
  ['falla el programa', (c) => {
    h.fallaAplicar = new Error('se rompió');
    dice({ estado: 'pagado', montoCents: c.totalCents, cobradoEn: en(MIN) });
  }],
  ['el monto no cuadra', (c) => void dice({ estado: 'pagado', montoCents: c.totalCents + 100, cobradoEn: en(MIN) })],
  ['ese dinero ya salió', (c) => void dice({ estado: 'pagado', montoCents: c.totalCents, cobradoEn: en(MIN), yaSalio: true })],
];

describe('pagado allá y sin anotar aquí: «Pagar» no vuelve', () => {
  it.each(SIN_ANOTAR)('%s: sigue «Confirmando», también pasados los 2 minutos y al recargar', async (_, preparar) => {
    const c = await nueva();
    await abreLaPieza(c);
    preparar(c);
    expect((await revisa(c, MIN, { vuelveDePagar: true }))?.vista.estado).toBe('confirmando');
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'pendiente', gatewayState: 'en_proceso', checkedAt: en(MIN) });

    // Entre una pregunta y otra contesta con lo guardado.
    const guardado = await revisa(c, MIN + CONSULTA_CADA_MS - 1, { conPieza: true });
    expect(guardado).toMatchObject({ sinTurno: true, pantalla: null, vista: { estado: 'confirmando' } });
    const recarga = await revisa(c, MIN + AVISO_TARDA_MS + 1, { conPieza: true });
    expect(recarga).toMatchObject({ pantalla: null, vista: { estado: 'confirmando' } });
    expect(pasarela.pantallaDeCobro).toHaveBeenCalledTimes(1); // solo la de `abreLaPieza`
    expect(await db.select().from(studentPackage)).toEqual([]);
  });

  it.each(SIN_ANOTAR)('%s: a su otro aparato, con la tarjeta a medio escribir, también le sale «Confirmando»', async (_, preparar) => {
    const c = await nueva();
    await abreLaPieza(c);
    preparar(c);
    expect((await revisa(c, MIN, { escribiendo: true }))?.vista.estado).toBe('confirmando');
  });

  it.each(SIN_ANOTAR)('%s: «Intentar otra vez» y volver a empezar no traen la pieza ni piden otro cobro', async (_, preparar) => {
    const c = await nueva();
    await abreLaPieza(c);
    preparar(c);
    await revisa(c, MIN);
    pasarela.pantallaDeCobro.mockClear();

    // Sin preguntar: la página recarga y, con lo guardado, dice «Confirmando».
    expect(await reintentarCobro(db, ana, c.saleId, en(MIN + AVISO_TARDA_MS))).toEqual({ abierta: true });
    expect(await revisa(c, MIN + AVISO_TARDA_MS, { conPieza: true })).toMatchObject({ pantalla: null, vista: { estado: 'confirmando' } });

    const t = await tipoDe(db, '3');
    const otra = await empezarCompra(db, ana, { ventaId: randomUUID(), typeId: t.id, vio: { priceCents: t.priceCents, classes: t.classes, validityDays: t.validityDays } }, en(4 * MIN));
    expect(otra).toEqual({ ok: false, motivo: 'confirmando', saleId: c.saleId });

    expect(pasarela.pantallaDeCobro).not.toHaveBeenCalled();
    expect(pasarela.crearCobro).not.toHaveBeenCalled();
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
    expect(await db.select().from(payment)).toHaveLength(1);
  });

  it('con un rechazo anotado antes: ni «No pasó» ni otro cobro', async () => {
    const c = await nueva();
    dice({ estado: 'pendiente', codigoFallo: 'fondos', intento: 'chr_1' });
    expect((await revisa(c, 0))?.vista.estado).toBe('no_paso');
    dice({ estado: 'pagado', montoCents: c.totalCents + 100, cobradoEn: en(MIN) });
    expect((await revisa(c, MIN))?.vista.estado).toBe('confirmando');
    expect(await reintentarCobro(db, ana, c.saleId, en(2 * MIN))).toEqual({ abierta: false });
    expect(await db.select().from(payment)).toHaveLength(1);
  });
});

describe('y se destraba solo cuando se puede', () => {
  it('la falla se va: el reloj lo anota, se entrega una vez y ella ve su paquete', async () => {
    const c = await nueva();
    await abreLaPieza(c);
    h.fallaAplicar = new Error('se rompió');
    dice({ estado: 'pagado', montoCents: c.totalCents, cobradoEn: en(MIN) });
    await revisa(c, MIN);
    h.fallaAplicar = null;
    await runPagosTick(db, en(7 * MIN));
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'pagado' });
    expect(await db.select().from(studentPackage)).toHaveLength(1);
    expect((await revisa(c, 8 * MIN))?.vista.estado).toBe('pagada_sin_clase');
  });

  // No está escrito que una orden pagada no pueda contestar después otra cosa: con la compra abierta, nada de eso suelta «Pagar».
  it.each([
    ['que sigue sin pagar', { estado: 'pendiente' }],
    ['que se rechazó', { estado: 'pendiente', codigoFallo: 'fondos', intento: 'chr_1' }],
    ['que venció', { estado: 'vencido' }],
  ] as const)('si después la pasarela dice %s, no se le cree todavía: sigue «Confirmando»', async (_, luego) => {
    const c = await nueva();
    dice({ estado: 'pagado', montoCents: c.totalCents + 100, cobradoEn: en(MIN) });
    await revisa(c, MIN);
    dice(luego);
    expect(await revisa(c, 2 * MIN, { conPieza: true })).toMatchObject({ pantalla: null, vista: { estado: 'confirmando' } });
    expect((await pagoDe(c.paymentId)).gatewayState).toBe('en_proceso');
  });

  it('el monto no cuadra y la compra vence: una sola cosa en «Por revisar», y nunca «cerrada»', async () => {
    const c = await nueva();
    await abreLaPieza(c);
    dice({ estado: 'pagado', montoCents: c.totalCents + 100, cobradoEn: en(MIN) });
    await revisa(c, MIN);
    pasarela.cancelarCobro.mockRejectedValue(new CobroEnProcesoError('ord_ana')); // así contesta el de Conekta con una orden pagada
    expect((await runPagosTick(db, en(32 * MIN))).vencer).toBe(1);
    expect((await db.select({ status: sale.status }).from(sale).where(eq(sale.id, c.saleId)))[0].status).toBe('vencida');
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'en_proceso' });
    expect((await revisa(c, 33 * MIN))?.vista.estado).toBe('confirmando');
    expect(await db.select({ kind: moneyReview.kind }).from(moneyReview)).toEqual([{ kind: 'aviso_no_cuadra' }]);
  });

  // Hoy no hay una pantalla para «ya lo resolvió Gerencia» (falta su dibujo): se queda en «Confirmando», también con la compra
  // ya vencida. Lo que nunca dice es que no se le cobró.
  it('Gerencia ya lo revisó: sigue «Confirmando», con la compra abierta y ya vencida', async () => {
    const c = await nueva();
    dice({ estado: 'pagado', montoCents: c.totalCents + 100, cobradoEn: en(MIN) });
    await revisa(c, MIN);
    const [cosa] = await db.select().from(moneyReview);
    await yaLoRevise(db, await makeEquipo(db, 'duena'), { id: cosa.id, nota: 'Se le dio su paquete a mano' }, en(2 * MIN));
    pasarela.cancelarCobro.mockRejectedValue(new CobroEnProcesoError('ord_ana'));
    const visto = [(await revisa(c, 5 * MIN))?.vista.estado];
    await runPagosTick(db, en(33 * MIN));
    for (const horas of [1, 30, 30 * 24]) visto.push((await revisa(c, horas * 60 * MIN))?.vista.estado);
    expect(visto).toEqual(['confirmando', 'confirmando', 'confirmando', 'confirmando']);
    expect(await db.select().from(moneyReview)).toHaveLength(1);
    expect(await db.select().from(studentPackage)).toEqual([]);
  });
});

/** Lo que hace la página al cargar: lee lo guardado, sin preguntarle a la pasarela. */
const carga = (c: Compra, ms: number) => compraParaAlumna(db, ana, c.saleId, en(ms), { conPieza: true });
const avisa = (c: Compra, ms: number) =>
  recibirAviso(db, { proveedor: 'simulado', cuerpo: JSON.stringify(avisoDe({ tipo: 'cobro.pagado', referencia: 'ord_ana', pagoId: c.paymentId, montoCents: c.totalCents })), encabezados: new Headers() }, en(ms));

describe('el «pagado» llega por aviso, con la página cerrada', () => {
  const AVISOS: Caso[] = [...SIN_ANOTAR, ['la pasarela no contesta al confirmarlo', () => void pasarela.consultarCobro.mockRejectedValue(new PasarelaLentaError(10_000))]];
  for (const conSondeo of [true, false]) {
    it.each(AVISOS)(`%s (${conSondeo ? 'con' : 'sin'} sondeo antes): al volver a entrar no está la pieza`, async (_, preparar) => {
      const c = await nueva();
      if (conSondeo) await abreLaPieza(c);
      preparar(c);
      await avisa(c, MIN);
      pasarela.pantallaDeCobro.mockClear();
      expect(await carga(c, 2 * MIN)).toMatchObject({ pantalla: null, vista: { estado: 'confirmando' } });
      await runPagosTick(db, en(8 * MIN));
      expect(await carga(c, 10 * MIN)).toMatchObject({ pantalla: null, vista: { estado: 'confirmando' } });
      expect(pasarela.pantallaDeCobro).not.toHaveBeenCalled();
      expect((await pagoDe(c.paymentId)).status).toBe('pendiente');
    });
  }

  it('la pasarela no contestó al confirmarlo y luego dice que sigue sin pagar: vuelve la pieza', async () => {
    const c = await nueva();
    pasarela.consultarCobro.mockRejectedValue(new PasarelaLentaError(10_000));
    await avisa(c, MIN);
    dice({ estado: 'pendiente' });
    expect((await revisa(c, 2 * MIN, { conPieza: true }))?.vista.estado).toBe('por_pagar_sin_lugar');
  });

  // El aviso y la consulta se contradicen: la consulta puede no reflejarlo todavía. Lo suelta la siguiente que lo diga.
  it.each(['pendiente', 'en_proceso'] as const)('al confirmarlo contesta %s: no está la pieza hasta que otra consulta lo aclare', async (estado) => {
    const c = await nueva();
    dice({ estado });
    await avisa(c, MIN);
    expect(await carga(c, 2 * MIN)).toMatchObject({ pantalla: null, vista: { estado: 'confirmando' } });
    dice({ estado: 'pendiente' });
    expect((await revisa(c, 3 * MIN))?.vista.estado).toBe('por_pagar_sin_lugar');
  });

  it.each(['cobro.fallido', 'cobro.rechazado'] as const)('después de un «pagado» sin anotar llega %s: cuenta el rechazo, y no se abre otro cobro', async (tipo) => {
    const c = await nueva();
    dice({ estado: 'pagado', montoCents: c.totalCents + 100, cobradoEn: en(MIN) });
    await revisa(c, MIN);
    const aviso = avisoDe({ tipo, referencia: 'ord_ana', pagoId: c.paymentId, codigoFallo: 'fondos', intento: 'chr_1' });
    expect(await recibirAviso(db, { proveedor: 'simulado', cuerpo: JSON.stringify(aviso), encabezados: new Headers() }, en(2 * MIN))).toEqual({ status: 200 });
    expect(await db.select().from(paymentAttempt)).toHaveLength(1);
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'pendiente', gatewayState: 'en_proceso' });
    expect((await carga(c, 3 * MIN))?.vista.estado).toBe('confirmando');
    await reintentarCobro(db, ana, c.saleId, en(3 * MIN));
    expect(pasarela.crearCobro).not.toHaveBeenCalled();
  });

  it.each(SIN_ANOTAR)('%s, con la compra ya cerrada y su cobro cancelado: nunca «No se te cobró nada»', async (_, preparar) => {
    const c = await nueva();
    await db.update(payment).set({ status: 'vencido', closedAt: en(31 * MIN), gatewayState: 'no_pagado' }).where(eq(payment.id, c.paymentId));
    await db.update(sale).set({ status: 'vencida', closedAt: en(31 * MIN) }).where(eq(sale.id, c.saleId));
    expect((await carga(c, 32 * MIN))?.vista.estado).toBe('cerrada');
    preparar(c);
    await avisa(c, 33 * MIN);
    expect((await carga(c, 34 * MIN))?.vista.estado).toBe('confirmando');
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'en_proceso' });
  });
});

describe('lo que se supo no se pierde', () => {
  it('la pasarela se calla después: a su otro aparato, escribiendo, le sigue saliendo «Confirmando»', async () => {
    const c = await nueva();
    await abreLaPieza(c);
    dice({ estado: 'pagado', montoCents: c.totalCents + 100, cobradoEn: en(MIN) });
    await revisa(c, MIN);
    pasarela.consultarCobro.mockRejectedValue(new PasarelaLentaError(10_000));
    for (const m of [2, 3]) expect((await revisa(c, m * MIN, { escribiendo: true }))?.vista.estado).toBe('confirmando');
  });

  it('en proceso y luego sin respuesta: tampoco le vuelve la tarjeta', async () => {
    const c = await nueva();
    dice({ estado: 'en_proceso' });
    await revisa(c, MIN);
    pasarela.consultarCobro.mockRejectedValue(new PasarelaLentaError(10_000));
    expect((await revisa(c, 2 * MIN, { escribiendo: true }))?.vista.estado).toBe('confirmando');
  });

  it('si tampoco se puede guardar que no se sabe, esa respuesta igual dice «Confirmando», sin pieza', async () => {
    const c = await nueva();
    await abreLaPieza(c);
    await db.execute(sql`create function falla_marca() returns trigger language plpgsql as $$ begin if new.gateway_state = 'en_proceso' then raise exception 'candado ocupado'; end if; return new; end $$`);
    await db.execute(sql`create trigger falla_marca before update on payment for each row execute function falla_marca()`);
    dice({ estado: 'pagado', montoCents: c.totalCents + 100, cobradoEn: en(MIN) });
    expect(await revisa(c, MIN, { conPieza: true })).toMatchObject({ pantalla: null, vista: { estado: 'confirmando' } });
    expect((await pagoDe(c.paymentId)).gatewayState).toBe('no_pagado');
  });
});
