import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, gatewayEvent, moneyReview, packageType, payment, paymentHold, receipt, sale, studentPackage } from '@/db/schema';
import type * as Book from '@/lib/booking/book';
import { book } from '@/lib/booking/book';
import { moveClass } from '@/lib/booking/class-move';
import { runBookingTick } from '@/lib/booking/clock';
import { ClassFullError, inBookingTx } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { sacarReformerEnTx } from '@/lib/booking/reformer-fuera';
import { empezarCompra, reintentarCobro, type PedidoCompra } from '@/lib/compra/empezar';
import { compraParaAlumna } from '@/lib/compra/leer';
import { revisarCompra } from '@/lib/compra/revisar';
import { cuantasPorRevisar, porRevisar, yaLoRevise } from '@/lib/dinero/revisar';
import type * as Aplicar from '@/lib/pagos/aplicar';
import { NOTAS_AVISO } from '@/lib/pagos/aplicar';
import { recibirAviso } from '@/lib/pagos/aviso';
import type * as Conductores from '@/lib/pagos/conductores';
import { ConektaError } from '@/lib/pagos/conekta';
import { runPagosTick } from '@/lib/pagos/reloj';
import { CobroEnProcesoError, PasarelaLentaError, type AvisoNormalizado, type EstadoCobro } from '@/lib/pagos/tipos';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { avisoDe, cobroEs } from './helpers/avisos';
import { compraDePrueba, pagarCompraDePrueba, tipoDe, type CompraDePrueba, type CompraDePruebaInput } from './helpers/compra';
import { createTestDb } from './helpers/db';
import { pagoPendienteDePrueba, ventaDeCajaDePrueba } from './helpers/dinero';
import { makeEquipo } from './helpers/equipo';
import { CAPACIDADES_FALSAS, FIRMA_MALA, nuevoConductorFalso, type ConductorFalso } from './helpers/pagos-falso';

/*
 * Spec 3b §17, los casos que cruzan tareas sin carrera de Postgres (X1): 22P, 26, 28, 30, 41 y 42, y las cadenas que
 * pidieron las revisiones de N1, N2, N5, K2, K3 y Q2. Las carreras de verdad (5, 14 y 21) están en
 * `tests/pg/compra-casos.pg.test.ts`. La pasarela es la falsa: `consultarPago`, `consultarVencido`, el aviso y el reloj
 * toman `conductorDe` de su módulo, así que el mock les llega.
 */
const h = vi.hoisted(() => ({ conductor: null as unknown, fallasDespues: [] as unknown[], cobros: true, insertLanza: null as unknown }));
vi.mock('@/lib/pagos/conductores', async (importOriginal) => {
  const real = await importOriginal<typeof Conductores>();
  return {
    ...real,
    conductorDe: vi.fn((_db: unknown, proveedor: string) => (proveedor === 'simulado' ? h.conductor : null)),
    conductorParaCobrar: vi.fn(() => h.conductor),
  };
});
/* `h.fallasDespues`: la siguiente `aplicarAvisoTx` aplica de verdad y después lanza eso: la falla deshace la entrega entera. */
vi.mock('@/lib/pagos/aplicar', async (importOriginal) => {
  const real = await importOriginal<typeof Aplicar>();
  return {
    ...real,
    aplicarAvisoTx: vi.fn(async (...args: Parameters<typeof real.aplicarAvisoTx>) => {
      const r = await real.aplicarAvisoTx(...args);
      const despues = h.fallasDespues.shift();
      if (despues) throw despues; // ya entregó y reservó dentro de la transacción: la falla lo deshace todo
      return r;
    }),
  };
});
/* `h.insertLanza`: la siguiente `insertBooking` (la que usa la reserva al pagar) lanza eso, una vez. `book` no pasa por aquí. */
vi.mock('@/lib/booking/book', async (importOriginal) => {
  const real = await importOriginal<typeof Book>();
  return {
    ...real,
    insertBooking: vi.fn(async (...args: Parameters<typeof real.insertBooking>) => {
      const e = h.insertLanza;
      h.insertLanza = null;
      if (e) throw e;
      return real.insertBooking(...args);
    }),
  };
});
vi.mock('@/lib/compra/encender', () => ({ cobrarEnLineaActivo: async () => h.cobros }));

const NOW = at('2026-11-23', '10:00');
const min = (n: number) => new Date(NOW.getTime() + n * 60_000);
const seg = (n: number) => new Date(NOW.getTime() + n * 1_000);
let db: Db;
let studio: Studio;
let ana: string;
let clase: string;
let pasarela: ConductorFalso;
let consola: MockInstance;
beforeEach(async () => {
  // Inventada aquí: la llave del simulado nunca va en un archivo de configuración del repo.
  vi.stubEnv('PAYMENTS_PROVIDER', 'simulado');
  vi.stubEnv('PAGOS_SIMULADO_LLAVE', 'k'.repeat(32));
  db = await createTestDb();
  studio = await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  clase = await makeClass(db, studio, '2026-11-24', '08:00');
  pasarela = nuevoConductorFalso();
  h.conductor = pasarela;
  h.fallasDespues = [];
  h.cobros = true;
  h.insertLanza = null;
  consola = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  consola.mockRestore();
});

const R = (i: number) => studio.reformers[i].id;
const reservasDe = (studentId: string, classId = clase) =>
  db.select({ reformerId: booking.reformerId, status: booking.status }).from(booking).where(and(eq(booking.studentId, studentId), eq(booking.classId, classId)));
const paquetesDe = (studentId: string) => db.select({ id: studentPackage.id, classes: studentPackage.classes }).from(studentPackage).where(eq(studentPackage.studentId, studentId));
const recibosDe = (saleId: string) => db.select({ id: receipt.id, kind: receipt.kind }).from(receipt).where(eq(receipt.saleId, saleId));
const lugarDe = async (id: string) => (await db.select().from(paymentHold).where(eq(paymentHold.id, id)))[0];
const pagoDe = async (id: string) => (await db.select().from(payment).where(eq(payment.id, id)))[0];
const ventaDe = async (id: string) => (await db.select().from(sale).where(eq(sale.id, id)))[0];
const pagosDe = (saleId: string) => db.select().from(payment).where(eq(payment.saleId, saleId)).orderBy(payment.createdAt);
const estadoDe = async (saleId: string, now: Date, studentId = ana) => (await compraParaAlumna(db, studentId, saleId, now))!.vista.estado;
/** Una compra de Ana con su lugar apartado en R1 (vence a los 10 minutos) y su pago pendiente con referencia. */
const compra = () => compraDePrueba(db, { studentId: ana, classId: clase, reformerId: R(0), now: NOW });
/** Para el reloj: nace 10 minutos antes de NOW, así que su lugar vence a NOW y su venta a min(20). */
const compraDelReloj = (o: Partial<Omit<CompraDePruebaInput, 'pendiente'>> & { referencia?: string } = {}) =>
  compraDePrueba(db, { studentId: ana, classId: clase, reformerId: R(0), now: min(-10), pendiente: { referencia: o.referencia ?? 'ch_1' }, ...o });
/** El aviso tal como llega por la ruta: JSON, y `x-firma: mala` es una firma que no vale (`tests/helpers/pagos-falso.ts`). */
const recibir = (aviso: AvisoNormalizado, o: { firma?: string; now?: Date } = {}) =>
  recibirAviso(db, { proveedor: 'simulado', cuerpo: JSON.stringify(aviso), encabezados: new Headers(o.firma ? { 'x-firma': o.firma } : {}) }, o.now ?? min(2));
const pagado = (c: CompraDePrueba, extra: Partial<AvisoNormalizado> = {}) =>
  avisoDe({ tipo: 'cobro.pagado', referencia: c.referencia, pagoId: c.paymentId, montoCents: c.totalCents, cobradoEn: min(2), ...extra });
const confirma = (c: CompraDePrueba, extra: Partial<EstadoCobro> = {}) =>
  cobroEs({ estado: 'pagado', referencia: c.referencia, montoCents: c.totalCents, cobradoEn: min(2), detalle: { marca: 'visa', ultimos4: '4242' }, ...extra });
/** Lo que manda la pantalla: lo que vio es lo de la base, también la hora de la clase. */
async function pedido(key: string, classId?: string): Promise<PedidoCompra> {
  const t = await tipoDe(db, key);
  const [c] = classId ? await db.select({ startsAt: classSession.startsAt }).from(classSession).where(eq(classSession.id, classId)) : [];
  return {
    ventaId: randomUUID(),
    typeId: t.id,
    vio: { priceCents: t.priceCents, classes: t.classes, validityDays: t.validityDays, ...(c ? { startsAt: c.startsAt.toISOString() } : {}) },
    ...(classId ? { classId } : {}),
  };
}
/** Llena esos reformers de la clase con alumnas que reservan con su paquete. */
async function ocupar(indices: number[], now: Date) {
  for (const i of indices) {
    const s = await makeStudent(db, `Llena ${i + 1}`);
    await grantPackage(db, SISTEMA, { studentId: s, typeKey: '12' }, now);
    await book(db, alumna(s), { studentId: s, classId: clase, reformerId: R(i) }, now);
  }
}
/** La pasarela dice de cada cobro lo que diga `por(referencia)`; sin respuesta para él, «pendiente» (vivo, sin pagar). */
const pasarelaDice = (por: (referencia: string | null) => EstadoCobro | undefined) =>
  pasarela.consultarCobro.mockImplementation(async ({ referencia }) => por(referencia ?? null) ?? cobroEs({ estado: 'pendiente', referencia: referencia ?? null }));

describe('casos de la spec 3b §17 que cruzan tareas', () => {
  it('caso 22P: el reformer sale de uso mientras paga, con otro libre; el lugar pasa a ese y al pagar queda reservada en ese', async () => {
    const c = await compra();
    await inBookingTx(db, (tx) => sacarReformerEnTx(tx, SISTEMA, R(0), min(1)));
    const pasado = await lugarDe(c.holdId!);
    expect(pasado.status).toBe('apartado');
    expect(pasado.reformerId).not.toBe(R(0));
    expect(await pagarCompraDePrueba(db, c, min(2))).toMatchObject({ result: 'aplicado' });
    expect(await reservasDe(ana)).toEqual([{ reformerId: pasado.reformerId, status: 'reservada' }]);
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'usado' });
  });

  it('caso 26: el precio cambia mientras paga; recibe lo que compró, al precio que pagó', async () => {
    const c = await compra();
    await db.update(packageType).set({ priceCents: c.totalCents + 10_000, classes: 20 }).where(eq(packageType.key, '12'));
    expect(await pagarCompraDePrueba(db, c, min(2))).toMatchObject({ result: 'aplicado' });
    expect(await paquetesDe(ana)).toEqual([expect.objectContaining({ classes: 12 })]);
    expect((await ventaDe(c.saleId)).totalCents).toBe(c.totalCents);
    expect(await reservasDe(ana)).toEqual([{ reformerId: R(0), status: 'reservada' }]);
  });

  it('caso 26, la otra mitad: el estudio deja de vender ese paquete mientras paga; recibe lo que compró y su clase (la entrega usa la copia de la venta)', async () => {
    const c = await compra();
    await db.update(packageType).set({ visible: false }).where(eq(packageType.key, '12'));
    expect(await pagarCompraDePrueba(db, c, min(2))).toMatchObject({ result: 'aplicado' });
    expect(await paquetesDe(ana)).toEqual([expect.objectContaining({ classes: 12 })]);
    expect((await ventaDe(c.saleId)).status).toBe('pagada');
    expect(await reservasDe(ana)).toEqual([{ reformerId: R(0), status: 'reservada' }]);
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'usado' });
  });

  it('caso 28 con empezarCompra real: el estudio le da un paquete mientras paga y con él reserva esa clase; al pagar, los dos paquetes y la clase una sola vez', async () => {
    const p = { ...(await pedido('12', clase)), reformerId: R(0) };
    expect(await empezarCompra(db, ana, p, NOW, { conductor: pasarela })).toEqual({ ok: true, saleId: p.ventaId, abierta: true });
    const [lugar] = await db.select().from(paymentHold).where(eq(paymentHold.saleId, p.ventaId));
    expect(lugar).toMatchObject({ status: 'apartado', reformerId: R(0) });
    // Recepción le da un paquete de 3 y con él queda reservada esa misma clase (por `bookTx`, el camino de siempre):
    // L2 suelta su lugar con `reservo_aparte` (`soltarPorReservaTx`).
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, min(1));
    await book(db, alumna(ana), { studentId: ana, classId: clase }, min(1));
    expect(await lugarDe(lugar.id)).toMatchObject({ status: 'soltado', closeReason: 'reservo_aparte' });
    // Llega el pago de la compra en línea: entrega su paquete y no reserva otra vez (`ya_tenia`).
    const [pg] = await pagosDe(p.ventaId);
    expect(await pagarCompraDePrueba(db, { paymentId: pg.id, referencia: pg.providerRef, totalCents: pg.amountCents }, min(2))).toMatchObject({ result: 'aplicado' });
    expect(await paquetesDe(ana)).toHaveLength(2);
    // En fila: el de la compra en línea sigue al de 3 que le dio el estudio.
    const delTres = (await tipoDe(db, '3')).id;
    const fila = await db.select({ id: studentPackage.id, typeId: studentPackage.typeId, followsId: studentPackage.followsId }).from(studentPackage).where(eq(studentPackage.studentId, ana));
    const tres = fila.find((x) => x.typeId === delTres)!;
    expect(fila.find((x) => x.typeId === p.typeId)).toMatchObject({ followsId: tres.id });
    expect(await reservasDe(ana)).toEqual([expect.objectContaining({ status: 'reservada' })]);
    expect(await lugarDe(lugar.id)).toMatchObject({ status: 'soltado', closeReason: 'reservo_aparte' });
  });

  it('caso 30: si la entrega falla a la mitad, se deshace todo (paquete, reserva y lugar) y el paso `avisos` del reloj la reintenta', async () => {
    const c = await compra();
    pasarela.consultarCobro.mockResolvedValue(confirma(c));
    h.fallasDespues.push(new Error('falla a media entrega'));
    // Una falla del programa (no pasajera) pasa por `anotarError`: la fila queda en `error`, con su espera, y la ruta
    // contesta 200 (`src/lib/pagos/aviso.ts`, `procesar` y `recibirAviso`). Solo una falla pasajera da 500.
    expect(await recibir(pagado(c))).toEqual({ status: 200 });
    const [g] = await db.select().from(gatewayEvent);
    expect(g).toMatchObject({ result: 'error', processedAt: null, attempts: 1, paymentId: c.paymentId });
    expect(await paquetesDe(ana)).toEqual([]);
    expect(await reservasDe(ana)).toEqual([]);
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'apartado' });
    expect((await pagoDe(c.paymentId)).status).toBe('pendiente');
    // A su hora (la primera espera, 5 minutos: aún antes de que venza el lugar), el reloj lo vuelve a confirmar y a aplicar.
    await runPagosTick(db, g.nextTryAt!);
    expect(await db.select({ result: gatewayEvent.result, processedAt: gatewayEvent.processedAt }).from(gatewayEvent)).toEqual([{ result: 'aplicado', processedAt: expect.any(Date) }]);
    expect(await paquetesDe(ana)).toHaveLength(1);
    expect(await reservasDe(ana)).toEqual([{ reformerId: R(0), status: 'reservada' }]);
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'usado' });
  });

  it('caso 41: un aviso de «pagado» con firma mala da 400 y no toca nada', async () => {
    const c = await compra();
    // `recibirAviso` contesta 400 con `FirmaInvalidaError` (`src/lib/pagos/aviso.ts`), no 401, y no guarda la fila.
    expect(await recibir(pagado(c), { firma: FIRMA_MALA })).toEqual({ status: 400 });
    expect(await db.select().from(gatewayEvent)).toEqual([]);
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
    expect(await paquetesDe(ana)).toEqual([]);
    expect(await reservasDe(ana)).toEqual([]);
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'apartado' });
    expect((await pagoDe(c.paymentId)).status).toBe('pendiente');
  });

  it('caso 42: un aviso real con otro monto no entrega y queda «Por revisar»', async () => {
    const c = await compra();
    const otro = c.totalCents - 100;
    pasarela.consultarCobro.mockResolvedValue(confirma(c, { montoCents: otro }));
    expect(await recibir(pagado(c, { montoCents: otro }))).toEqual({ status: 200 });
    expect(await db.select({ result: gatewayEvent.result, note: gatewayEvent.note }).from(gatewayEvent)).toEqual([{ result: 'no_cuadra', note: NOTAS_AVISO.monto }]);
    expect(await paquetesDe(ana)).toEqual([]);
    expect(await reservasDe(ana)).toEqual([]);
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'apartado' });
    expect(await cuantasPorRevisar(db, await makeEquipo(db, 'duena'))).toBe(1);
  });
});

describe('«Por revisar»: el número y la lista dicen lo mismo (revisión de N5)', () => {
  it('dos de tipos distintos, una ya revisada: cuantasPorRevisar es porRevisar(…).length', async () => {
    const duena = await makeEquipo(db, 'duena');
    // Uno que no cuadra (caso 42) y uno en error (caso 30), de dos compras.
    const c = await compra();
    pasarela.consultarCobro.mockResolvedValue(confirma(c, { montoCents: c.totalCents - 100 }));
    await recibir(pagado(c, { montoCents: c.totalCents - 100 }));
    const bea = await makeStudent(db, 'Bea');
    const b = await compraDePrueba(db, { studentId: bea, now: NOW });
    pasarela.consultarCobro.mockResolvedValue(confirma(b));
    h.fallasDespues.push(new Error('falla a media entrega'));
    await recibir(pagado(b));
    const lista = await porRevisar(db, duena);
    expect(new Set(lista.map((x) => x.kind))).toEqual(new Set(['aviso_no_cuadra', 'aviso_error']));
    expect(await cuantasPorRevisar(db, duena)).toBe(lista.length);
    await yaLoRevise(db, duena, { id: lista[0].id, nota: 'Revisado con la pasarela' }, min(3));
    const quedan = await porRevisar(db, duena);
    expect(quedan).toHaveLength(1);
    expect(await cuantasPorRevisar(db, duena)).toBe(quedan.length);
  });
});

describe('una falla que no es guarda deshace toda la entrega (revisión de N1, segunda vuelta)', () => {
  it('ClassFullError dentro de insertBooking: ni paquete, ni folio, ni recibo, ni reserva; el aviso queda para reintentar y el reloj entrega', async () => {
    const c = await compra();
    pasarela.consultarCobro.mockResolvedValue(confirma(c));
    h.insertLanza = new ClassFullError();
    expect(await recibir(pagado(c))).toEqual({ status: 200 });
    const [g] = await db.select().from(gatewayEvent);
    expect(g).toMatchObject({ result: 'error', processedAt: null, attempts: 1 });
    expect(await paquetesDe(ana)).toEqual([]);
    expect(await recibosDe(c.saleId)).toEqual([]); // el folio va con el recibo: sin recibo, sin folio
    expect(await reservasDe(ana)).toEqual([]);
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'apartado' });
    expect(await ventaDe(c.saleId)).toMatchObject({ status: 'abierta', paidAt: null });
    expect((await pagoDe(c.paymentId)).status).toBe('pendiente');
    await runPagosTick(db, g.nextTryAt!);
    expect(await paquetesDe(ana)).toHaveLength(1);
    expect(await recibosDe(c.saleId)).toEqual([expect.objectContaining({ kind: 'pago' })]);
    expect(await reservasDe(ana)).toEqual([{ reformerId: R(0), status: 'reservada' }]);
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'usado' });
  });
});

describe('cadenas de K2 (revisiones de K2)', () => {
  /** Ana rechazada y con «Intentar otra vez» cuya cancelación la pasarela no confirmó: el pago 1 vencido y marcado, el 2 pendiente.
   *  El 2 ya no se abre solo (R34): su cobro se pone a mano, como el de una compra de antes de ese arreglo. */
  async function rechazadaYReintentada() {
    const c = await compra();
    expect(await recibir(avisoDe({ tipo: 'cobro.rechazado', referencia: c.referencia, pagoId: c.paymentId, codigoFallo: 'fondos' }), { now: min(1) })).toEqual({ status: 200 });
    pasarela.cancelarCobro.mockResolvedValueOnce(false);
    pasarela.consultarCobro.mockResolvedValueOnce(cobroEs({ estado: 'pendiente', referencia: c.referencia, codigoFallo: 'fondos' }));
    expect(await reintentarCobro(db, ana, c.saleId, min(1), { conductor: pasarela })).toEqual({ abierta: false });
    expect(pasarela.crearCobro).not.toHaveBeenCalled();
    await db.update(payment).set({ providerRef: 'ch_segundo' }).where(and(eq(payment.saleId, c.saleId), eq(payment.status, 'pendiente')));
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta' });
    const segundo = (await pagosDe(c.saleId)).find((x) => x.id !== c.paymentId)!;
    expect(segundo).toMatchObject({ status: 'pendiente', providerRef: expect.any(String) });
    return { c, segundo };
  }

  it('rechazo → reintentarCobro sin cancelación confirmada → empezarCompra de otra: pregunta por el vencido, lo cancela y entonces sí cancela la anterior', async () => {
    const { c, segundo } = await rechazadaYReintentada();
    pasarelaDice(() => undefined); // los dos cobros siguen vivos allá; ahora sí confirma la cancelación
    const p = await pedido('3');
    expect(await empezarCompra(db, ana, p, min(2), { conductor: pasarela })).toMatchObject({ ok: true, saleId: p.ventaId });
    expect(await ventaDe(c.saleId)).toMatchObject({ status: 'cancelada' });
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'no_pagado' });
    expect(await pagoDe(segundo.id)).toMatchObject({ status: 'vencido' });
    // El del primer pago: una vez sin confirmar (reintentar) y otra confirmada (el paso 1); el del segundo, al final.
    expect(pasarela.cancelarCobro.mock.calls.map(([ref]) => ref)).toEqual([c.referencia, c.referencia, segundo.providerRef]);
  });

  it('rechazo → reintentarCobro sin cancelación confirmada → empezarCompra de otra, y la pasarela sigue sin confirmar: confirmando, sin cancelar nada', async () => {
    const { c, segundo } = await rechazadaYReintentada();
    pasarelaDice(() => undefined);
    pasarela.cancelarCobro.mockResolvedValue(false);
    const p = await pedido('3');
    expect(await empezarCompra(db, ana, p, min(2), { conductor: pasarela })).toEqual({ ok: false, motivo: 'confirmando', saleId: c.saleId });
    expect(await ventaDe(c.saleId)).toMatchObject({ status: 'abierta' });
    expect(await ventaDe(p.ventaId)).toBeUndefined();
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta' });
    expect(await pagoDe(segundo.id)).toMatchObject({ status: 'pendiente' });
  });

  it('el lugar retenido por ESPERA_LUGAR_MS cuando ella empieza otra compra: no la empieza, el lugar se queda y si el banco aprueba, reserva', async () => {
    const c = await compraDelReloj();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'en_proceso', referencia: 'ch_1' }));
    expect((await runPagosTick(db, seg(30))).lugares).toBe(0);
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'apartado' });
    const otra = await makeClass(db, studio, '2026-11-24', '18:00');
    const p = await pedido('3', otra);
    expect(await empezarCompra(db, ana, p, seg(60), { conductor: pasarela })).toEqual({ ok: false, motivo: 'confirmando', saleId: c.saleId });
    expect(await ventaDe(p.ventaId)).toBeUndefined();
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'apartado' });
    // El banco aprueba dentro de los 2 minutos: el lugar seguía suyo y la entrega lo usa.
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pagado', referencia: 'ch_1', montoCents: c.totalCents, cobradoEn: seg(90) }));
    await runPagosTick(db, seg(100));
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'usado' });
    expect(await reservasDe(ana)).toEqual([{ reformerId: R(0), status: 'reservada' }]);
  });

  it('en `lugares`, un pendiente que vence a media consulta: su marca se queda, su lugar espera la gracia y la vuelta sigue con los demás', async () => {
    const c = await compraDelReloj({ referencia: 'ch_ana' });
    const bea = await makeStudent(db, 'Bea');
    const b = await compraDelReloj({ studentId: bea, reformerId: R(1), referencia: 'ch_bea' });
    pasarela.consultarCobro.mockImplementation(async ({ referencia }) => {
      // Mientras se pregunta, «Intentar otra vez» (o el reloj) lo vence y su cancelación no se confirma.
      if (referencia === 'ch_ana') await db.update(payment).set({ status: 'vencido', closedAt: NOW, gatewayState: 'sin_respuesta' }).where(eq(payment.id, c.paymentId));
      return cobroEs({ estado: 'pendiente', referencia: referencia ?? null });
    });
    expect((await runPagosTick(db, NOW)).lugares).toBe(1);
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta', checkedAt: NOW });
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'apartado' }); // decisión 17: un vencido marcado da la gracia
    expect(await lugarDe(b.holdId!)).toMatchObject({ status: 'vencido', closeReason: 'tiempo' });
    expect((await runPagosTick(db, min(2))).lugares).toBe(1);
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'vencido', closeReason: 'tiempo' });
    expect((await pagoDe(c.paymentId)).gatewayState).toBe('sin_respuesta'); // lo sigue `seguimiento`
  });

  it('en `vencer`, un pendiente que vence a media consulta: su marca se queda y la vuelta vence las dos ventas', async () => {
    const c = await compraDePrueba(db, { studentId: ana, now: min(-40), pendiente: { referencia: 'ch_ana' } });
    const bea = await makeStudent(db, 'Bea');
    const b = await compraDePrueba(db, { studentId: bea, now: min(-40), pendiente: { referencia: 'ch_bea' } });
    pasarela.consultarCobro.mockImplementation(async ({ referencia }) => {
      if (referencia === 'ch_ana') await db.update(payment).set({ status: 'vencido', closedAt: NOW, gatewayState: 'sin_respuesta' }).where(eq(payment.id, c.paymentId));
      return cobroEs({ estado: 'pendiente', referencia: referencia ?? null });
    });
    expect((await runPagosTick(db, NOW)).vencer).toBe(2);
    expect(await ventaDe(c.saleId)).toMatchObject({ status: 'vencida' });
    expect(await ventaDe(b.saleId)).toMatchObject({ status: 'vencida' });
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta' });
    expect(await pagoDe(b.paymentId)).toMatchObject({ status: 'vencido' });
    expect(pasarela.cancelarCobro.mock.calls.map(([ref]) => ref)).toEqual(['ch_bea']);
  });

  it('una cancelación que `vencer` confirmó con la marca ya puesta: el siguiente `seguimiento` da muerto, quita la marca y la compra sale de «confirmando»', async () => {
    const c = await compraDePrueba(db, { studentId: ana, now: min(-40), pendiente: { referencia: 'ch_1' } });
    pasarela.consultarCobro.mockRejectedValue(new PasarelaLentaError(10_000));
    // Fuera de la gracia: la pasarela no contesta, se anota `sin_respuesta`, la venta vence y la cancelación sí se confirma.
    expect((await runPagosTick(db, NOW)).vencer).toBe(1);
    expect(pasarela.cancelarCobro).toHaveBeenCalledTimes(1);
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta' });
    expect(await estadoDe(c.saleId, min(1))).toBe('confirmando');
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'vencido', referencia: 'ch_1' }));
    expect((await runPagosTick(db, min(10))).seguimiento).toBe(1);
    expect(pasarela.cancelarCobro).toHaveBeenCalledTimes(1); // muerto: no se pide cancelar otra vez
    expect((await pagoDe(c.paymentId)).gatewayState).toBe('no_pagado');
    expect(await estadoDe(c.saleId, min(11))).not.toBe('confirmando');
  });
});

describe('lo que pidió la revisión de K3', () => {
  it('«No pasó» con una pasarela que reintenta en el mismo cobro: da la pieza', async () => {
    const c = await compra();
    await db.update(payment).set({ failureCode: 'fondos', gatewayState: 'rechazado' }).where(eq(payment.id, c.paymentId));
    pasarela.capacidades.mockReturnValue({ ...CAPACIDADES_FALSAS, reintentoMismoCobro: true });
    const v = await compraParaAlumna(db, ana, c.saleId, min(1), { conPieza: true, conductor: pasarela });
    expect(v!.vista.estado).toBe('no_paso');
    expect(v!.pantalla).toEqual({ tipo: 'redirigir', url: expect.stringContaining(c.referencia!) });
    expect(pasarela.pantallaDeCobro).toHaveBeenCalledTimes(1);
  });

  it('sin respuesta en cero: espera; pasados los 2 minutos, vencido', async () => {
    const c = await compra(); // su lugar vence a min(10)
    pasarela.consultarCobro.mockRejectedValue(new PasarelaLentaError(10_000));
    await revisarCompra(db, ana, c.saleId, min(11), { conductor: pasarela });
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'apartado' });
    await revisarCompra(db, ana, c.saleId, min(12), { conductor: pasarela });
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'vencido', closeReason: 'tiempo' });
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(2);
  });

  it('con la venta abierta, un pago anterior vencido y marcado: revisarCompra no lo pregunta, `seguimiento` sí (y lo cancela si vive) en 10 minutos como mucho', async () => {
    const c = await compraDePrueba(db, { studentId: ana, now: NOW, pendiente: { referencia: 'ch_1' } });
    await db.update(payment).set({ status: 'vencido', closedAt: NOW, gatewayState: 'sin_respuesta', checkedAt: NOW }).where(eq(payment.id, c.paymentId));
    await pagoPendienteDePrueba(db, { saleId: c.saleId, amountCents: c.totalCents, referencia: 'ch_2', now: seg(1) }); // el último de su venta
    pasarelaDice(() => undefined);
    await revisarCompra(db, ana, c.saleId, min(1), { conductor: pasarela });
    expect(pasarela.consultarCobro.mock.calls.map(([q]) => q.referencia)).toEqual(['ch_2']);
    expect((await runPagosTick(db, min(9))).seguimiento).toBe(0);
    expect((await runPagosTick(db, min(10))).seguimiento).toBe(1);
    expect(pasarela.consultarCobro.mock.calls.map(([q]) => q.referencia)).toContain('ch_1');
    expect(pasarela.cancelarCobro.mock.calls.map(([ref]) => ref)).toEqual(['ch_1']);
    expect((await pagoDe(c.paymentId)).gatewayState).toBe('no_pagado');
  });
});

describe('lo que pidió la revisión de Q2', () => {
  it('la pieza da «no existe» (un 404 de Conekta): la compra sigue por pagar con su cobro, sin abrir otro pago', async () => {
    const c = await compra();
    pasarelaDice(() => undefined);
    // Lo que lanza el conductor de Conekta ante un 404 (`src/lib/pagos/conekta.ts`, `pantallaDeCobro`).
    pasarela.pantallaDeCobro.mockRejectedValue(new Error('La orden de Conekta no existe'));
    const v = await revisarCompra(db, ana, c.saleId, min(1), { conductor: pasarela, conPieza: true });
    expect(v!.vista.estado).toBe('por_pagar_con_lugar'); // no «sin_abrir»: el cobro existe, solo no hay pieza
    expect(v!.pantalla).toBeNull();
    expect(await pagosDe(c.saleId)).toEqual([expect.objectContaining({ id: c.paymentId, status: 'pendiente', providerRef: c.referencia })]);
    expect(pasarela.crearCobro).not.toHaveBeenCalled();
  });

  describe('cancelar el cobro de la compra anterior da «en proceso» (un 200 con un cargo en curso)', () => {
    async function anteriorCancelada() {
      const a = await compraDePrueba(db, { studentId: ana, now: NOW, pendiente: { referencia: 'ch_a' } });
      pasarelaDice(() => undefined);
      pasarela.cancelarCobro.mockRejectedValue(new CobroEnProcesoError('ch_a'));
      const p = await pedido('3');
      // R34: la nueva queda guardada sin abrir su cobro; la lleva a la que se confirma.
      expect(await empezarCompra(db, ana, p, min(1), { conductor: pasarela })).toEqual({ ok: false, motivo: 'confirmando', saleId: a.saleId });
      expect(pasarela.crearCobro).not.toHaveBeenCalled();
      expect(await ventaDe(a.saleId)).toMatchObject({ status: 'cancelada' });
      // El pago no se da por cancelado: queda marcado para `seguimiento`, y la compra se ve «confirmando».
      expect(await pagoDe(a.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'en_proceso' });
      expect(await estadoDe(a.saleId, min(2))).toBe('confirmando');
      return a;
    }

    it('si el cobro entra: `seguimiento` lo aplica y la compra queda pagada y entregada', async () => {
      const a = await anteriorCancelada();
      pasarelaDice((ref) => (ref === 'ch_a' ? cobroEs({ estado: 'pagado', referencia: 'ch_a', montoCents: a.totalCents, cobradoEn: min(5) }) : undefined));
      expect((await runPagosTick(db, min(11))).seguimiento).toBe(1);
      expect(await ventaDe(a.saleId)).toMatchObject({ status: 'pagada' });
      expect(await paquetesDe(ana)).toHaveLength(1);
      expect(await recibosDe(a.saleId)).toEqual([expect.objectContaining({ kind: 'pago' })]);
    });

    it('si sigue en curso: queda marcada y se sigue consultando, nunca se cierra como cancelada', async () => {
      const a = await anteriorCancelada();
      pasarelaDice((ref) => (ref === 'ch_a' ? cobroEs({ estado: 'en_proceso', referencia: 'ch_a' }) : undefined));
      expect((await runPagosTick(db, min(11))).seguimiento).toBe(1);
      expect((await pagoDe(a.paymentId)).gatewayState).toBe('en_proceso');
      expect(await estadoDe(a.saleId, min(12))).toBe('confirmando');
      expect((await runPagosTick(db, min(21))).seguimiento).toBe(1);
    });
  });
});

describe('lo que pidió la revisión de N2', () => {
  it('cancelarCobro lanza ConektaError dentro de `seguimiento`: el pago sigue marcado y se vuelve a consultar en la vuelta siguiente', async () => {
    const c = await compraDePrueba(db, { studentId: ana, now: NOW, minutos: 0, status: 'vencida', pendiente: { referencia: 'ch_1' } });
    await db.update(payment).set({ status: 'vencido', closedAt: NOW, gatewayState: 'sin_respuesta', checkedAt: NOW }).where(eq(payment.id, c.paymentId));
    pasarelaDice(() => undefined); // vivo allá
    pasarela.cancelarCobro.mockRejectedValueOnce(new ConektaError(200, 'cancelacion_sin_confirmar'));
    expect((await runPagosTick(db, min(10))).seguimiento).toBe(0);
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta', checkedAt: min(10) });
    expect((await runPagosTick(db, min(15))).seguimiento).toBe(0); // antes de sus 10 minutos no se pregunta
    expect((await runPagosTick(db, min(20))).seguimiento).toBe(1);
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(2);
    expect(pasarela.cancelarCobro).toHaveBeenCalledTimes(2);
    expect((await pagoDe(c.paymentId)).gatewayState).toBe('no_pagado');
  });

  it('una consulta pagada sin aplicar: `lugares` deja el lugar; si `avisos` tarda más de 2 minutos, la red `apartados` lo suelta y la compra entra pagada sin lugar', async () => {
    const c = await compraDelReloj();
    await ocupar([1, 2, 3, 4], min(-9)); // queda libre solo R1, el suyo
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pagado', referencia: 'ch_1', montoCents: c.totalCents, cobradoEn: min(-1) }));
    h.fallasDespues.push(new Error('falla a media entrega'));
    expect((await runPagosTick(db, seg(30))).lugares).toBe(0);
    const [g] = await db.select().from(gatewayEvent).where(eq(gatewayEvent.eventId, `consulta:${c.paymentId}`));
    expect(g).toMatchObject({ result: 'error', processedAt: null });
    expect((await runPagosTick(db, seg(90))).lugares).toBe(0); // ni la pregunta otra vez ni la cierra
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'apartado' });
    // La red del reloj de reservas, pasados los 2 minutos de su hora, lo suelta; otra alumna toma el reformer.
    expect((await runBookingTick(db, new Date(min(2).getTime() + 1))).apartados).toBe(1);
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'vencido', closeReason: 'tiempo' });
    const bea = await makeStudent(db, 'Bea');
    await grantPackage(db, SISTEMA, { studentId: bea, typeKey: '12' }, min(3));
    await book(db, alumna(bea), { studentId: bea, classId: clase }, min(3));
    expect(await reservasDe(bea)).toEqual([{ reformerId: R(0), status: 'reservada' }]);
    // A su hora, `avisos` la aplica: pagó con el lugar todavía apartado y ya no hay lugar (spec §6.2).
    await runPagosTick(db, g.nextTryAt!);
    expect(await ventaDe(c.saleId)).toMatchObject({ status: 'pagada' });
    expect(await paquetesDe(ana)).toHaveLength(1);
    expect(await reservasDe(ana)).toEqual([]);
    expect(await estadoDe(c.saleId, g.nextTryAt!)).toBe('pagada_perdio_lugar');
  });
});

/*
 * Revisión de Fable antes de subir (F1, IMPORTANTE 2; spec 3b §5.7 y caso 21): la reserva al pagar nunca cae a una hora que
 * ella no aceptó, tampoco cuando el lugar ya había vencido antes de que el estudio moviera la clase.
 */
describe('la clase se movió con el lugar ya vencido (Fable 2, F1)', () => {
  it('paga al 9, la pasarela calla, el reloj cierra el lugar al 12, el estudio la mueve al 13 y el pago llega al 14: paquete sin reserva y «clase pendiente»', async () => {
    const c = await compra();
    expect((await runBookingTick(db, new Date(min(12).getTime() + 1))).apartados).toBe(1);
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'vencido', closeReason: 'tiempo' });
    await moveClass(db, SISTEMA, { classId: clase, time: '09:30' }, min(13));
    expect(await pagarCompraDePrueba(db, c, min(9), min(14))).toMatchObject({ result: 'aplicado' });
    expect(await ventaDe(c.saleId)).toMatchObject({ status: 'pagada' });
    expect(await paquetesDe(ana)).toHaveLength(1);
    expect(await reservasDe(ana)).toEqual([]);
    // Como con el lugar soltado por `clase_movida`: «clase pendiente» con «el estudio cambió la hora», no «perdió el lugar».
    expect((await compraParaAlumna(db, ana, c.saleId, min(14)))!.vista).toMatchObject({ estado: 'pagada_clase_pendiente', porQuePerdio: 'clase_movida', claseDespues: 'reservar' });
  });

  it('contraprueba: sin mover la clase, el mismo pago tardío reserva su reformer', async () => {
    const c = await compra();
    expect((await runBookingTick(db, new Date(min(12).getTime() + 1))).apartados).toBe(1);
    expect(await pagarCompraDePrueba(db, c, min(9), min(14))).toMatchObject({ result: 'aplicado' });
    expect(await reservasDe(ana)).toEqual([{ reformerId: R(0), status: 'reservada' }]);
    expect(await estadoDe(c.saleId, min(14))).toBe('pagada_con_reserva');
  });
});

/** Paga el pago de esa compra como un aviso confirmado, a esa hora. */
const pagarPago = async (saleId: string, en: Date) => {
  const [pg] = await pagosDe(saleId);
  return pagarCompraDePrueba(db, { paymentId: pg.id, referencia: pg.providerRef, totalCents: pg.amountCents }, en);
};
const revisionesDe = (saleId: string) => db.select({ kind: moneyReview.kind }).from(moneyReview).where(eq(moneyReview.saleId, saleId));

/*
 * M5 de punta a punta (respuesta del usuario del 2026-12-20; revisión de 9ce19149, M2): el reloj de verdad vence la A
 * (`runPagosTick`, paso `vencer`, que llena `closed_at`), ella empieza la B con `empezarCompra`, la paga, y después llega
 * el cobro tardío de la A: pago de más, sin entregar. Una compra de caja pagada después no cuenta (la regla es solo en línea).
 */
describe('la compra vencida por el reloj y su pago tardío (T1, M5)', () => {
  async function venceLaA() {
    const p = await pedido('12');
    expect(await empezarCompra(db, ana, p, NOW, { conductor: pasarela })).toEqual({ ok: true, saleId: p.ventaId, abierta: true });
    pasarelaDice(() => undefined); // su cobro sigue vivo allá, sin pagar; la cancelación se confirma (`cancelarCobro` → true)
    const vence = new Date((await ventaDe(p.ventaId)).expiresAt!.getTime() + 3 * 60_000); // pasada la gracia de 2 minutos
    expect((await runPagosTick(db, vence)).vencer).toBe(1);
    expect(await ventaDe(p.ventaId)).toMatchObject({ status: 'vencida', closedAt: vence });
    return { a: p.ventaId, vence };
  }

  it('A vencida por el reloj → empezarCompra B → B pagada → el tardío de A: pago de más, un solo paquete', async () => {
    const { a, vence } = await venceLaA();
    const pb = await pedido('3');
    const luego = new Date(vence.getTime() + 5 * 60_000);
    expect(await empezarCompra(db, ana, pb, luego, { conductor: pasarela })).toMatchObject({ ok: true, saleId: pb.ventaId });
    expect(await pagarPago(pb.ventaId, new Date(luego.getTime() + 60_000))).toMatchObject({ result: 'aplicado' });

    expect(await pagarPago(a, new Date(luego.getTime() + 2 * 60_000))).toMatchObject({ result: 'aplicado' });
    expect(await ventaDe(a)).toMatchObject({ status: 'vencida', paidAt: null });
    expect((await pagosDe(a))[0]).toMatchObject({ status: 'pagado', excess: true });
    expect(await revisionesDe(a)).toEqual([{ kind: 'pago_de_mas' }]);
    expect(await paquetesDe(ana)).toEqual([expect.objectContaining({ classes: 3 })]);
  });

  it('A vencida por el reloj y una compra de caja pagada después: no cuenta, el tardío de A se entrega', async () => {
    const { a, vence } = await venceLaA();
    await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '3', now: new Date(vence.getTime() + 5 * 60_000) });

    expect(await pagarPago(a, new Date(vence.getTime() + 7 * 60_000))).toMatchObject({ result: 'aplicado' });
    expect(await ventaDe(a)).toMatchObject({ status: 'pagada' });
    expect((await pagosDe(a))[0]).toMatchObject({ status: 'pagado', excess: false });
    expect(await revisionesDe(a)).toEqual([]);
    expect(await paquetesDe(ana)).toHaveLength(2);
  });
});

/*
 * La carrera de la cancelada (respuesta del usuario del 2026-12-21): dos aparatos a la vez, y la petición que empezó antes
 * termina después, porque espera a la pasarela. `empezarCompra` guarda la hora en que empezó su petición, así que la compra
 * que gana puede llevar una hora anterior al cierre de la que se canceló, o a su creación. Se compara contra la más temprana
 * de las dos.
 */
describe('la compra cancelada con dos aparatos a la vez y su pago tardío (T1)', () => {
  const empezar = async (p: PedidoCompra, now: Date) => expect(await empezarCompra(db, ana, p, now, { conductor: pasarela })).toMatchObject({ ok: true, saleId: p.ventaId });
  /** Mientras la siguiente consulta a la pasarela no contesta, pasa `f` (el otro aparato). */
  const mientrasPregunta = (f: () => Promise<void>) =>
    pasarela.consultarCobro.mockImplementationOnce(async ({ referencia }) => {
      await f();
      return cobroEs({ estado: 'pendiente', referencia: referencia ?? null });
    });
  beforeEach(() => {
    pasarelaDice(() => undefined); // los cobros siguen vivos allá, sin pagar; cada cancelación se confirma
  });

  async function esPagoDeMas(saleId: string) {
    expect(await ventaDe(saleId)).toMatchObject({ status: 'cancelada', paidAt: null });
    expect(await pagosDe(saleId)).toEqual([expect.objectContaining({ status: 'pagado', excess: true })]);
    expect(await revisionesDe(saleId)).toEqual([{ kind: 'pago_de_mas' }]);
  }

  it('la C empezó antes que la B que canceló a la A, esperó, canceló a la B y se pagó: el tardío de A es pago de más, un solo paquete', async () => {
    const [a, b, c] = [await pedido('12'), await pedido('3'), await pedido('ilimitado')];
    await empezar(a, NOW);
    mientrasPregunta(() => empezar(b, seg(103)));
    await empezar(c, seg(100));
    // La C nació con una hora anterior al cierre de la A.
    expect(await ventaDe(a.ventaId)).toMatchObject({ status: 'cancelada', createdAt: NOW, closedAt: seg(103) });
    expect(await ventaDe(b.ventaId)).toMatchObject({ status: 'cancelada', closedAt: seg(100) });
    expect(await ventaDe(c.ventaId)).toMatchObject({ status: 'abierta', createdAt: seg(100) });
    expect(await pagarPago(c.ventaId, seg(160))).toMatchObject({ result: 'aplicado' });

    expect(await pagarPago(a.ventaId, seg(200))).toMatchObject({ result: 'aplicado' });
    await esPagoDeMas(a.ventaId);
    expect(await paquetesDe(ana)).toEqual([expect.objectContaining({ classes: null })]);
  });

  it('la B empezó antes que la A, se guardó después y la canceló, y se pagó: el tardío de A es pago de más, un solo paquete', async () => {
    const [previa, a, b] = [await pedido('12'), await pedido('3'), await pedido('ilimitado')];
    await empezar(previa, NOW); // la que hace que la B pregunte a la pasarela y espere
    mientrasPregunta(() => empezar(a, seg(103)));
    await empezar(b, seg(100));
    // La A quedó cerrada con una hora anterior a su propia creación.
    expect(await ventaDe(a.ventaId)).toMatchObject({ status: 'cancelada', createdAt: seg(103), closedAt: seg(100) });
    expect(await ventaDe(b.ventaId)).toMatchObject({ status: 'abierta', createdAt: seg(100) });
    expect(await pagarPago(b.ventaId, seg(160))).toMatchObject({ result: 'aplicado' });

    expect(await pagarPago(a.ventaId, seg(200))).toMatchObject({ result: 'aplicado' });
    await esPagoDeMas(a.ventaId);
    expect(await paquetesDe(ana)).toEqual([expect.objectContaining({ classes: null })]);
  });
});
