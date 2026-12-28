import { and, asc, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { cashMovement, gatewayEvent, moneyReview, payment, receipt, refund, saleLine, simulatedCharge, type EventType, type Provider } from '@/db/schema';
import { textosDeEstado } from '@/lib/alumna/compra-textos';
import { compraParaAlumna } from '@/lib/compra/leer';
import { recibosDeAlumna } from '@/lib/compra/recibos';
import { NOTA_DEVUELTO_FUERA, anotarDevueltoFuera } from '@/lib/dinero/devuelto-fuera';
import { dineroDeVenta } from '@/lib/dinero/disponible';
import { leerRecibo } from '@/lib/dinero/recibo';
import { NO_ESTA, aRevisarTx, porRevisar, yaLoRevise } from '@/lib/dinero/revisar';
import type { Equipo } from '@/lib/equipo/acceso';
import { ConflictError } from '@/lib/errors';
import { recibirAviso } from '@/lib/pagos/aviso';
import { estadoDeOrden } from '@/lib/pagos/conekta-traduce';
import { accionSimulada, conductorSimulado } from '@/lib/pagos/simulado';
import type { Conductor, DevolucionHecha, EstadoCobro } from '@/lib/pagos/tipos';
import { cobroEs } from './helpers/avisos';
import { at, makeStudent, makeStudio } from './helpers/booking';
import { compraDePrueba } from './helpers/compra';
import { createTestDb } from './helpers/db';
import { avisoGuardadoDePrueba, pagoEnLineaPagadoDePrueba, pagoPendienteDePrueba, reembolsoPasarelaDePrueba } from './helpers/dinero';
import { makeEquipo } from './helpers/equipo';
import { nuevoConductorFalso, type ConductorFalso } from './helpers/pagos-falso';

/*
 * Casos para romper `anotarDevueltoFuera` (Fable, 2026-12-22; arreglos de U4, antes de subir). No repite lo de
 * `devuelto-fuera.test.ts`, `pg/devuelto-fuera.pg.test.ts` ni `conekta-traduce.test.ts`: aquí van las secuencias raras (una
 * devolución que se revierte y se vuelve a hacer, el contracargo después, dos pagos de más en la misma venta, el cambio de
 * año), lo que lee la alumna y lo que cuenta el dinero en cada paso, y el día que se llene `DEVOLUCION_CONFIRMADA`.
 *
 * Cómo leer los títulos:
 *   [SIN SALIDA] pasa: el dinero queda del lado seguro, pero la alumna se queda leyendo algo que ya no es cierto y no hay
 *                camino para corregirlo antes del 3d. Para decidir, no para arreglar aquí.
 *   sin marca    aguantó, o ya se arregló.
 */
const T0 = at('2026-11-23', '10:00');
const min = (n: number) => new Date(T0.getTime() + n * 60_000);
/** El cobro de más entra a los 8 minutos (`payment.paid_at`). */
const COBRADO = min(8);
const NOW = min(60);
const TOTAL = 210_000;

let db: Db;
let ana: string;
let gerencia: Equipo;
let otra: Equipo;
let pasarela: ConductorFalso;
/** Lo que contesta la pasarela de mentira, por la referencia de cada cobro. */
let respuestas: Map<string, EstadoCobro>;
beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  gerencia = await makeEquipo(db, 'duena');
  otra = await makeEquipo(db, 'duena');
  respuestas = new Map();
  pasarela = nuevoConductorFalso();
  pasarela.consultarCobro.mockImplementation(async (q) => respuestas.get(q.referencia ?? '') ?? cobroEs({ estado: 'no_existe' }));
});
afterEach(() => {
  expect(pasarela.reembolsar).not.toHaveBeenCalled(); // esto nunca mueve dinero
  vi.unstubAllEnvs();
});

type DeMas = { saleId: string; paymentId: string; referencia: string; cosa: string };
const cosaDe = async (por: { paymentId: string } | { avisoId: string }) =>
  (await db.select().from(moneyReview).where('paymentId' in por ? eq(moneyReview.paymentId, por.paymentId) : eq(moneyReview.gatewayEventId, por.avisoId)))[0].id;
/** Una compra que se cerró y cuyo pago entró después, de más, con su «Por revisar». */
async function deMas(status: 'cancelada' | 'vencida' = 'cancelada'): Promise<DeMas> {
  const v = await compraDePrueba(db, { studentId: ana, now: T0, status });
  await pagoEnLineaPagadoDePrueba(db, { paymentId: v.paymentId, excess: true, detail: { marca: 'visa', ultimos4: '4242' }, now: COBRADO });
  await db.transaction((tx) => aRevisarTx(tx, { kind: 'pago_de_mas', paymentId: v.paymentId, saleId: v.saleId }));
  return { saleId: v.saleId, paymentId: v.paymentId, referencia: v.referencia!, cosa: await cosaDe({ paymentId: v.paymentId }) };
}
/** Otro pago de más en la misma venta (pagó tres veces: el bueno en su otra compra y dos tardíos en esta). */
async function otroPagoDeMas(v: DeMas, referencia: string): Promise<DeMas> {
  const paymentId = await pagoPendienteDePrueba(db, { saleId: v.saleId, amountCents: TOTAL, referencia, now: min(1) });
  await pagoEnLineaPagadoDePrueba(db, { paymentId, excess: true, now: min(9) });
  await db.transaction((tx) => aRevisarTx(tx, { kind: 'pago_de_mas', paymentId, saleId: v.saleId }));
  return { saleId: v.saleId, paymentId, referencia, cosa: await cosaDe({ paymentId }) };
}
/** El aviso de una devolución (o un contracargo) hecha en la pasarela, con su cosa. */
async function avisoDeFuera(paymentId: string, tipo: 'reembolso.externo' | 'contracargo' = 'reembolso.externo') {
  const avisoId = await avisoGuardadoDePrueba(db, { tipo, result: 'no_cuadra', processedAt: min(20), paymentId });
  await db.transaction((tx) => aRevisarTx(tx, { kind: 'aviso_no_cuadra', gatewayEventId: avisoId }));
  return cosaDe({ avisoId });
}
const parte = (id: string, montoCents: number, creadaEn: Date | null = null): DevolucionHecha => ({ id, montoCents, creadaEn });
const suma = (ps: DevolucionHecha[]) => ps.reduce((s, p) => s + p.montoCents, 0);
/** La pasarela dice que ese cobro está pagado y que ya devolvió esas partes. */
const dice = (v: DeMas, partes: DevolucionHecha[], o: Partial<EstadoCobro> & { devueltoCents?: number; pendiente?: boolean } = {}): EstadoCobro => {
  const { devueltoCents = suma(partes), pendiente = false, ...resto } = o;
  return cobroEs({ estado: 'pagado', referencia: v.referencia, montoCents: TOTAL, devolucion: { devueltoCents, pendiente, partes }, ...resto });
};
const responde = (v: DeMas, e: EstadoCobro) => respuestas.set(v.referencia, e);
const anotar = (id: string, e: Equipo = gerencia, now = NOW, conductor: Conductor = pasarela) => anotarDevueltoFuera(db, e, { id }, now, conductor);
const reembolsos = (paymentId: string) => db.select().from(refund).where(eq(refund.paymentId, paymentId)).orderBy(asc(refund.createdAt), asc(refund.amountCents));
const comprobantes = () => db.select().from(receipt).where(eq(receipt.kind, 'devolucion')).orderBy(asc(receipt.number));
const abiertas = async () => (await porRevisar(db, gerencia)).map((c) => [c.kind, c.aviso?.tipo ?? null, c.pago?.id ?? null, c.sePuedeAnotarDevuelto] as const);

/** Lo que lee la alumna: en Pago (estado, «Te vamos a devolver», «Te devolvimos») y en Pagos y recibos (estado, de más, devuelto). */
async function loQueLee(saleId: string, now = NOW) {
  const c = await compraParaAlumna(db, ana, saleId, now);
  const fila = (await recibosDeAlumna(db, ana, now)).find((r) => r.saleId === saleId);
  return { pago: [c?.vista.estado, c?.vista.devolverCents, c?.vista.devueltoCents], lista: [fila?.estado, fila?.deMasCents, fila?.devueltoCents] };
}
const leeDevolver = (cents: number, deMas = TOTAL, devuelto = deMas - cents) => ({ pago: ['cobrada_de_mas', cents, null], lista: ['cobrado_de_mas', deMas, devuelto] });
const leeDevuelto = (cents: number) => ({ pago: ['cobrada_de_mas', null, cents], lista: ['cobrado_de_mas', cents, cents] });

/* ============================== El simulado, de punta a punta ============================== */

const LLAVE = 'k'.repeat(32);
type Simulada = DeMas & { sim: Conductor; mandar: (cuerpo: string, encabezados: Headers) => Promise<number> };
/** Lo mismo que `deMas`, con su cobro en el simulado: lo que se haga «desde su panel» manda su aviso de verdad. */
async function deMasSimulada(): Promise<Simulada> {
  vi.stubEnv('PAGOS_SIMULADO_LLAVE', LLAVE);
  const v = await compraDePrueba(db, { studentId: ana, now: T0, status: 'cancelada', pendiente: {} });
  const sim = conductorSimulado(db, { llave: LLAVE });
  const { referencia } = await sim.crearCobro({ pagoId: v.paymentId, montoCents: TOTAL, alumna: null, descripcion: '12 clases', vence: min(30), forma: 'tarjeta', volverA: 'https://app.prueba/compra' });
  await db.update(simulatedCharge).set({ status: 'pagado' }).where(eq(simulatedCharge.ref, referencia));
  await pagoEnLineaPagadoDePrueba(db, { paymentId: v.paymentId, referencia, excess: true, now: COBRADO });
  await db.transaction((tx) => aRevisarTx(tx, { kind: 'pago_de_mas', paymentId: v.paymentId, saleId: v.saleId }));
  const mandar = (cuerpo: string, encabezados: Headers) => recibirAviso(db, { proveedor: 'simulado', cuerpo, encabezados }, NOW).then((r) => r.status);
  return { saleId: v.saleId, paymentId: v.paymentId, referencia, cosa: await cosaDe({ paymentId: v.paymentId }), sim, mandar };
}
const refsDelSimulado = async (s: Simulada) =>
  (await db.select({ ref: simulatedCharge.ref }).from(simulatedCharge).where(and(eq(simulatedCharge.kind, 'reembolso'), eq(simulatedCharge.paymentId, s.paymentId)))).map((r) => r.ref);
/** Gerencia devuelve desde el panel de la pasarela (o el banco reclama): llega su aviso. Devuelve la referencia de allá. */
async function desdeElPanel(s: Simulada, montoCents: number, accion: 'reembolso_externo' | 'contracargo' = 'reembolso_externo'): Promise<string> {
  const antes = new Set(await refsDelSimulado(s));
  expect(await accionSimulada(db, { ref: s.referencia, accion, montoCents }, s.mandar, NOW)).toEqual({ avisos: [200] });
  return (await refsDelSimulado(s)).find((r) => !antes.has(r))!;
}
/** La pasarela regresa una devolución ya hecha: el dinero volvió al estudio. */
const revertir = async (s: Simulada, ref: string) => expect(await accionSimulada(db, { ref, accion: 'reembolso_revertido' }, s.mandar, NOW)).toEqual({ avisos: [200] });
const anotarSim = (s: Simulada, id: string = s.cosa) => anotarDevueltoFuera(db, gerencia, { id }, NOW);
/** La cosa abierta del aviso de una devolución hecha desde el panel (la más nueva). */
const cosaDelAvisoExterno = async () => (await porRevisar(db, gerencia)).filter((c) => c.kind === 'aviso_no_cuadra' && c.aviso?.tipo === 'reembolso.externo').at(-1)!;

describe('una devolución que la pasarela regresa', () => {
  it('antes de anotarla: «no ha devuelto nada»; se vuelve a hacer y entonces sí se anota, y el aviso de la reversión se queda para una persona', async () => {
    const s = await deMasSimulada();
    const primera = await desdeElPanel(s, TOTAL);
    await revertir(s, primera); // no hay nada nuestro que revertir: el aviso queda «no cuadra»
    expect(await anotarSim(s)).toEqual({ tipo: 'sin_devolver' });
    expect(await reembolsos(s.paymentId)).toEqual([]);
    expect(await loQueLee(s.saleId)).toEqual(leeDevolver(TOTAL));

    const segunda = await desdeElPanel(s, TOTAL);
    expect(await anotarSim(s)).toMatchObject({ tipo: 'anotado', anotadoCents: TOTAL, faltaCents: 0 });
    expect((await reembolsos(s.paymentId)).map((r) => [r.providerRef, r.status])).toEqual([[segunda, 'hecho']]);
    expect(await loQueLee(s.saleId)).toEqual(leeDevuelto(TOTAL));
    // Se cerraron el pago de más y los avisos de sus dos devoluciones; el de la reversión no sale solo.
    expect((await abiertas()).map(([kind, tipo]) => [kind, tipo])).toEqual([['aviso_no_cuadra', 'reembolso.revertido']]);
  });

  it('[SIN SALIDA] ya anotada, se revierte y Gerencia la vuelve a hacer: no se puede anotar nunca y la alumna se queda en «Te vamos a devolver»', async () => {
    const s = await deMasSimulada();
    const primera = await desdeElPanel(s, TOTAL);
    expect(await anotarSim(s)).toMatchObject({ tipo: 'anotado', faltaCents: 0 });
    expect(await loQueLee(s.saleId)).toEqual(leeDevuelto(TOTAL));

    await revertir(s, primera);
    expect((await reembolsos(s.paymentId)).map((r) => r.status)).toEqual(['fallido']);
    expect((await comprobantes()).map((d) => d.status)).toEqual(['cancelado']);
    expect(await loQueLee(s.saleId)).toEqual(leeDevolver(TOTAL));
    expect((await dineroDeVenta(db, s.saleId)).disponibleCents).toBe(TOTAL);

    // Gerencia la vuelve a hacer desde el panel. La pasarela lo dice sin duda: una hecha, por todo, con otro id.
    const segunda = await desdeElPanel(s, TOTAL);
    expect((await s.sim.consultarCobro({ referencia: s.referencia, pagoId: s.paymentId })).devolucion).toMatchObject({ devueltoCents: TOTAL, pendiente: false, partes: [{ id: segunda, montoCents: TOTAL }] });
    // La lista ofrece «Ya se devolvió» en el aviso nuevo…
    const nueva = await cosaDelAvisoExterno();
    expect(nueva.sePuedeAnotarDevuelto).toBe(true);
    // …y el servicio contesta siempre lo mismo: no cuadra, por la revertida. Del lado seguro: nada se anota dos veces.
    expect(await anotarSim(s, nueva.id)).toEqual({ tipo: 'no_cuadra', motivo: 'revertido' });
    expect((await reembolsos(s.paymentId)).map((r) => r.status)).toEqual(['fallido']);
    expect((await comprobantes()).map((d) => d.status)).toEqual(['cancelado']); // no gasta otro folio
    // Lo que queda: ella ya tiene su dinero y sigue leyendo «Te vamos a devolver $2,100» hasta el 3d.
    expect(await loQueLee(s.saleId)).toEqual(leeDevolver(TOTAL));
  });

  it('se revierte mientras la pasarela contesta: la respuesta ya es vieja, se vuelve a preguntar y no se anota un dinero que volvió al estudio', async () => {
    const s = await deMasSimulada();
    const primera = await desdeElPanel(s, TOTAL);
    // La consulta sale antes de la reversión y su respuesta llega después (la ventana del tope: hasta 10 s).
    let preguntas = 0;
    const lenta: Conductor = {
      ...s.sim,
      consultarCobro: async (q) => {
        const respuesta = await s.sim.consultarCobro(q);
        if (++preguntas === 1) await revertir(s, primera);
        return respuesta;
      },
    };
    const r = await anotarDevueltoFuera(db, gerencia, { id: s.cosa }, NOW, lenta);
    // La pasarela ya no la tiene por hecha, y su aviso de reversión ya pasó (quedó «no cuadra»: no había nada nuestro).
    expect((await s.sim.consultarCobro({ referencia: s.referencia, pagoId: s.paymentId })).devolucion).toMatchObject({ devueltoCents: 0, partes: [] });
    // El aviso de la reversión no trae pago ni reembolso nuestros: no se puede buscar por ellos.
    const [aviso] = await db.select().from(gatewayEvent).where(eq(gatewayEvent.type, 'reembolso.revertido'));
    expect(aviso).toMatchObject({ result: 'no_cuadra', paymentId: null, refundId: null });
    expect(r).toEqual({ tipo: 'sin_devolver' });
    expect(preguntas).toBe(2);
    expect(await reembolsos(s.paymentId)).toEqual([]);
    expect(await loQueLee(s.saleId)).toEqual(leeDevolver(TOTAL));
  });
});

describe('un aviso que entra mientras la pasarela contesta', () => {
  type Entra = { tipo: EventType; proveedor?: Provider; sinAplicar?: boolean };
  /** En cada una de las primeras `veces` consultas entra ese aviso, sin pago ni reembolso anotados. */
  const conAviso = (v: DeMas, { tipo, proveedor, sinAplicar }: Entra, veces: number) => {
    let n = 0;
    pasarela.consultarCobro.mockClear().mockImplementation(async () => {
      // La hora del aviso no cuenta (relojes de máquinas distintas): aquí dice que llegó mucho antes de la consulta.
      if (++n <= veces) await avisoGuardadoDePrueba(db, { tipo, proveedor, receivedAt: min(2), ...(sinAplicar ? {} : { result: 'no_cuadra', processedAt: min(2) }) });
      return dice(v, [parte(`dev_${v.paymentId}`, TOTAL)]);
    });
  };

  it.each<[string, Entra]>([
    ['una reversión', { tipo: 'reembolso.revertido' }],
    ['una reversión guardada y todavía sin aplicar', { tipo: 'reembolso.revertido', sinAplicar: true }],
    ['un «falló» de una que ya estaba hecha', { tipo: 'reembolso.fallido' }],
    ['otra devolución, avisada como hecha', { tipo: 'reembolso.hecho' }],
    ['otra devolución, hecha fuera del sistema', { tipo: 'reembolso.externo' }],
    ['un contracargo que no se supo de qué pago es', { tipo: 'contracargo' }],
    ['uno que el sistema no entiende (así llegaría una reversión de Conekta)', { tipo: 'otro' }],
  ])('vuelve a preguntar y anota con la respuesta nueva: %s', async (_caso, entra) => {
    const v = await deMas();
    conAviso(v, entra, 1);
    expect(await anotar(v.cosa)).toMatchObject({ tipo: 'anotado', anotadoCents: TOTAL });
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(2);
    expect(await reembolsos(v.paymentId)).toHaveLength(1);
  });

  it('si entra uno en cada vuelta, no anota nada', async () => {
    const v = await deMas();
    conAviso(v, { tipo: 'reembolso.revertido' }, 99);
    expect(await anotar(v.cosa)).toEqual({ tipo: 'sin_respuesta' });
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(3);
    expect(await reembolsos(v.paymentId)).toEqual([]);
  });

  it.each<[string, Entra]>([
    ['de un cobro', { tipo: 'cobro.pagado' }],
    ['de otra pasarela', { tipo: 'reembolso.revertido', proveedor: 'conekta' }],
  ])('uno %s no la deja vieja: no pregunta de más', async (_caso, entra) => {
    const v = await deMas();
    conAviso(v, entra, 1);
    expect(await anotar(v.cosa)).toMatchObject({ tipo: 'anotado' });
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
  });
});

describe('el contracargo después de anotar', () => {
  it('con todo anotado: nada cambia solo, la alumna sigue en «Te devolvimos» y el contracargo espera a una persona', async () => {
    const s = await deMasSimulada();
    await desdeElPanel(s, TOTAL);
    expect(await anotarSim(s)).toMatchObject({ tipo: 'anotado', faltaCents: 0 });
    await desdeElPanel(s, TOTAL, 'contracargo');

    expect((await reembolsos(s.paymentId)).map((r) => r.status)).toEqual(['hecho']);
    expect((await comprobantes()).map((d) => d.status)).toEqual(['vigente']);
    expect(await loQueLee(s.saleId)).toEqual(leeDevuelto(TOTAL));
    expect((await dineroDeVenta(db, s.saleId)).disponibleCents).toBe(0);
    const lista = await porRevisar(db, gerencia);
    expect(lista.map((c) => [c.kind, c.aviso?.tipo, c.sePuedeAnotarDevuelto])).toEqual([['aviso_no_cuadra', 'contracargo', false]]);
    await expect(anotarSim(s, lista[0].id)).rejects.toThrow(NO_ESTA);
  });

  it('[SIN SALIDA] con una parte anotada: el resto ya no se puede anotar y la alumna sigue en «Te vamos a devolver» lo que el banco ya le regresó', async () => {
    const s = await deMasSimulada();
    await desdeElPanel(s, 60_000);
    expect(await anotarSim(s)).toMatchObject({ tipo: 'anotado', anotadoCents: 60_000, faltaCents: 150_000 });
    await desdeElPanel(s, 150_000, 'contracargo');

    // La pasarela ya no dice cuánto devolvió, y aquí ni se le pregunta.
    expect(await s.sim.consultarCobro({ referencia: s.referencia, pagoId: s.paymentId })).not.toHaveProperty('devolucion');
    expect((await abiertas()).map(([kind, tipo, , sePuede]) => [kind, tipo, sePuede])).toEqual([
      ['pago_de_mas', null, false],
      ['aviso_no_cuadra', 'reembolso.externo', false],
      ['aviso_no_cuadra', 'contracargo', false],
    ]);
    expect(await anotarSim(s)).toEqual({ tipo: 'no_cuadra', motivo: 'contracargo' });
    expect((await reembolsos(s.paymentId)).map((r) => [r.amountCents, r.status])).toEqual([[60_000, 'hecho']]);
    expect(await loQueLee(s.saleId)).toEqual(leeDevolver(150_000));
  });
});

describe('más devuelto que cobrado', () => {
  it('tres devoluciones desde el panel que pasan del cobro: no se anota ninguna, ni las dos que sí cabían', async () => {
    const s = await deMasSimulada();
    for (const monto of [100_000, 100_000, 100_000]) await desdeElPanel(s, monto);
    expect(await anotarSim(s)).toEqual({ tipo: 'no_cuadra', motivo: 'monto' });
    expect(await reembolsos(s.paymentId)).toEqual([]);
    expect(await loQueLee(s.saleId)).toEqual(leeDevolver(TOTAL));
    expect((await abiertas()).every(([, , , sePuede]) => sePuede)).toBe(true);
  });

  it('cabe en el pago, pero ya no en la venta (se le regresó una parte en efectivo): no se anota nada', async () => {
    const v = await deMas();
    await db.insert(refund).values({
      saleId: v.saleId, method: 'efectivo', amountCents: 50_000, status: 'hecho', classesEffect: 'dejar', note: 'Se lo devolvimos en caja', createdBy: gerencia.id, createdAt: min(20), doneAt: min(20),
    });
    responde(v, dice(v, [parte('dev_1', TOTAL)]));
    expect(await anotar(v.cosa)).toEqual({ tipo: 'no_cuadra', motivo: 'monto' });
    expect(await reembolsos(v.paymentId)).toEqual([]);
    // Lo que sí cabe, sí.
    responde(v, dice(v, [parte('dev_2', 160_000)]));
    expect(await anotar(v.cosa)).toMatchObject({ tipo: 'anotado', anotadoCents: 160_000, faltaCents: 0 });
  });
});

/* ============================== Dos pagos de más en la misma venta ============================== */

describe('dos pagos de más en la misma venta', () => {
  it('cada uno con lo suyo: su devolución, sus cosas, y la alumna lee lo que falta de los dos', async () => {
    const a = await deMas();
    const b = await otroPagoDeMas(a, 'ch_segundo');
    const avisoA = await avisoDeFuera(a.paymentId);
    const avisoB = await avisoDeFuera(b.paymentId);
    expect(await loQueLee(a.saleId)).toEqual(leeDevolver(2 * TOTAL, 2 * TOTAL));

    // Todo el primero. La pasarela del segundo todavía no devuelve nada.
    responde(a, dice(a, [parte('dev_a', TOTAL, min(30))]));
    responde(b, dice(b, []));
    expect(await anotar(a.cosa)).toEqual({ tipo: 'anotado', anotadoCents: TOTAL, devueltoCents: TOTAL, faltaCents: 0, folios: [expect.stringMatching(/^D-/)] });
    expect(await anotar(b.cosa)).toEqual({ tipo: 'sin_devolver' });
    const cosas = new Map((await db.select().from(moneyReview)).map((c) => [c.id, c.reviewNote]));
    expect([cosas.get(a.cosa), cosas.get(avisoA), cosas.get(b.cosa), cosas.get(avisoB)]).toEqual([NOTA_DEVUELTO_FUERA, NOTA_DEVUELTO_FUERA, null, null]);
    expect(await dineroDeVenta(db, a.saleId)).toEqual({ pagadoCents: 2 * TOTAL, excesoCents: 2 * TOTAL, traspasadoCents: 0, reembolsadoCents: TOTAL, disponibleCents: TOTAL });
    expect(await loQueLee(a.saleId)).toEqual(leeDevolver(TOTAL, 2 * TOTAL));

    // El segundo, desde su aviso y en dos partes: lo del primero no le quita ni le pone.
    responde(b, dice(b, [parte('dev_b1', 100_000, min(40))]));
    expect(await anotar(avisoB)).toMatchObject({ tipo: 'anotado', anotadoCents: 100_000, devueltoCents: 100_000, faltaCents: 110_000 });
    expect(await loQueLee(a.saleId)).toEqual(leeDevolver(110_000, 2 * TOTAL));
    responde(b, dice(b, [parte('dev_b1', 100_000, min(40)), parte('dev_b2', 110_000, min(50))]));
    expect(await anotar(avisoB, otra)).toMatchObject({ tipo: 'anotado', anotadoCents: 110_000, devueltoCents: TOTAL, faltaCents: 0 });

    expect((await reembolsos(a.paymentId)).map((r) => [r.providerRef, r.amountCents])).toEqual([['dev_a', TOTAL]]);
    expect((await reembolsos(b.paymentId)).map((r) => [r.providerRef, r.amountCents])).toEqual([['dev_b1', 100_000], ['dev_b2', 110_000]]);
    expect(await comprobantes()).toHaveLength(3);
    expect(await porRevisar(db, gerencia)).toEqual([]);
    expect(await dineroDeVenta(db, a.saleId)).toMatchObject({ reembolsadoCents: 2 * TOTAL, disponibleCents: 0 });
    expect(await loQueLee(a.saleId)).toEqual(leeDevuelto(2 * TOTAL));
    // Nada de esto es de caja: el corte no cuenta ninguna.
    expect(await db.select().from(cashMovement)).toEqual([]);
  });

  it('la pasarela del primero trae la devolución del segundo (ya anotada): no se anota otra vez con ese id', async () => {
    const a = await deMas();
    const b = await otroPagoDeMas(a, 'ch_segundo');
    responde(b, dice(b, [parte('dev_unica', TOTAL)]));
    expect(await anotar(b.cosa)).toMatchObject({ tipo: 'anotado', faltaCents: 0 });
    responde(a, dice(a, [parte('dev_unica', TOTAL)]));
    expect(await anotar(a.cosa)).toEqual({ tipo: 'no_cuadra', motivo: 'sin_empate' });
    expect(await reembolsos(a.paymentId)).toEqual([]);
    expect(await loQueLee(a.saleId)).toEqual(leeDevolver(TOTAL, 2 * TOTAL));
  });
});

/* ============================== El día, el año y el folio ============================== */

describe('la fecha del «D-» en Cancún y el folio', () => {
  it('dos devoluciones a los lados de la medianoche del 31 de diciembre, anotadas el 2 de enero: cada una con su día, y el folio sigue de corrido', async () => {
    const DIC = new Date('2027-01-01T04:59:59Z'); // 31 dic 2026, 23:59:59 en Cancún
    const ENE = new Date('2027-01-01T05:00:00Z'); // 1 ene 2027, 00:00:00 en Cancún
    const HOY = at('2027-01-02', '10:00');
    // Un «D-» de 2026, para ver que el número no vuelve a empezar.
    const antes = await deMas();
    responde(antes, dice(antes, [parte('dev_2026', TOTAL, min(30))]));
    await anotar(antes.cosa);

    const v = await deMas();
    responde(v, dice(v, [parte('dev_ene', 150_000, ENE), parte('dev_dic', 60_000, DIC)]));
    const r = await anotar(v.cosa, gerencia, HOY);
    expect(r).toMatchObject({ tipo: 'anotado', anotadoCents: TOTAL, faltaCents: 0 });
    const [d1, d2, d3] = await comprobantes();
    expect([d2, d3].map((d) => [d.number - d1.number, leerRecibo(d.snapshot).fecha, leerRecibo(d.snapshot).totalCents, d.issuedAt])).toEqual([
      [1, '2026-12-31', 60_000, HOY],
      [2, '2027-01-01', 150_000, HOY],
    ]);
    // El folio no lleva año: los de enero siguen a los de diciembre.
    expect(r).toMatchObject({ folios: [leerRecibo(d2.snapshot).folio, leerRecibo(d3.snapshot).folio] });
    expect((await reembolsos(v.paymentId)).map((f) => [f.providerRef, f.doneAt, f.createdAt])).toEqual([['dev_dic', DIC, HOY], ['dev_ene', ENE, HOY]]);
  });

  // `hora()` de conekta-traduce solo descarta el 0: un `created_at` de 1 es el 31 de diciembre de 1969 en Cancún.
  it.each<[string, Date]>([
    ['un `created_at` de 1 (1969)', new Date(1000)],
    ['un día antes del cobro', new Date(COBRADO.getTime() - 24 * 3_600_000)],
    ['un segundo antes del cobro', new Date(COBRADO.getTime() - 1000)],
  ])('una hora de la pasarela anterior al cobro (imposible) no se cree: se usa la de ahora: %s', async (_caso, creadaEn) => {
    const v = await deMas();
    responde(v, dice(v, [parte('dev_1', TOTAL, creadaEn)]));
    expect(await anotar(v.cosa)).toMatchObject({ tipo: 'anotado' });
    const [f] = await reembolsos(v.paymentId);
    const [pago] = await db.select({ paidAt: payment.paidAt }).from(payment).where(eq(payment.id, v.paymentId));
    const [d] = await db.select().from(receipt).where(eq(receipt.refundId, f.id));
    expect(pago.paidAt).toEqual(COBRADO);
    expect(f.doneAt).toEqual(NOW);
    expect(leerRecibo(d.snapshot).fecha).toBe('2026-11-23');
  });

  it('dos con la misma hora: el folio va por su id, no por el orden en que llegaron', async () => {
    const v = await deMas();
    responde(v, dice(v, [parte('dev_b', 150_000, min(30)), parte('dev_a', 60_000, min(30))]));
    await anotar(v.cosa);
    expect((await comprobantes()).map((d) => leerRecibo(d.snapshot).totalCents)).toEqual([60_000, 150_000]);
  });

  it('la hora justa del cobro sí se cree', async () => {
    const v = await deMas();
    responde(v, dice(v, [parte('dev_1', TOTAL, COBRADO)]));
    await anotar(v.cosa);
    expect((await reembolsos(v.paymentId))[0].doneAt).toEqual(COBRADO);
  });
});

/* ============================== «Ya lo revisé» y lo que viene después ============================== */

describe('cerrada a mano sin anotar', () => {
  it('con otro aviso de esa devolución sí hay camino: se anota desde él y la alumna pasa a «Te devolvimos»', async () => {
    const v = await deMas();
    await yaLoRevise(db, gerencia, { id: v.cosa, nota: 'Lo devolví desde Conekta' }, NOW);
    expect(await loQueLee(v.saleId)).toEqual(leeDevolver(TOTAL));
    responde(v, dice(v, [parte('dev_1', TOTAL)]));
    await expect(anotar(v.cosa)).rejects.toBeInstanceOf(ConflictError);
    expect(await loQueLee(v.saleId)).toEqual(leeDevolver(TOTAL));

    const aviso = await avisoDeFuera(v.paymentId);
    expect(await anotar(aviso, otra)).toMatchObject({ tipo: 'anotado', anotadoCents: TOTAL, faltaCents: 0 });
    expect(await loQueLee(v.saleId)).toEqual(leeDevuelto(TOTAL));
    // La que se cerró a mano conserva quién y su nota; la del aviso, la de anotar.
    const notas = new Map((await db.select().from(moneyReview)).map((c) => [c.id, [c.reviewedBy, c.reviewNote]]));
    expect([notas.get(v.cosa), notas.get(aviso)]).toEqual([[gerencia.id, 'Lo devolví desde Conekta'], [otra.id, NOTA_DEVUELTO_FUERA]]);
  });

  it('(para el 3d) la cerró ella misma con una devolución nuestra todavía en camino: el conflicto de siempre, nunca «anotado»', async () => {
    const v = await deMas();
    // Lo que deja «Devolver» del 3d: un reembolso a la pasarela, pendiente. Hoy nada en `src` lo crea.
    await reembolsoPasarelaDePrueba(db, { saleId: v.saleId, paymentId: v.paymentId, montoCents: TOTAL, now: min(20) });
    await yaLoRevise(db, gerencia, { id: v.cosa, nota: 'Ya pedí la devolución' }, NOW);
    // Lo que va en camino no falta por devolver, pero tampoco está hecho.
    await expect(anotar(v.cosa)).rejects.toBeInstanceOf(ConflictError);
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
    expect(await loQueLee(v.saleId)).toEqual({ pago: ['cobrada_de_mas', TOTAL, null], lista: ['cobrado_de_mas', TOTAL, 0] });
  });
});

/* ============================== La otra compra sin entregar ============================== */

describe('la alumna cuya otra compra está pagada y sin entregar (arreglos de U4, DIBUJO-u)', () => {
  /** Lo que escribe Pago, como lo arma `pago.tsx`. */
  async function pago(saleId: string) {
    const c = (await compraParaAlumna(db, ana, saleId, NOW))!;
    const v = c.vista;
    const textos = textosDeEstado(v.estado, {
      precioCents: c.totalCents, clases: c.paquete.classes, motivoRechazo: v.motivoRechazo, claseDespues: v.claseDespues, hora: null, tarda: false,
      devolverCents: v.devolverCents, devueltoCents: v.devueltoCents, enRevision: v.enRevision, otraSinEntregar: v.otraSinEntregar,
    });
    return { vista: v, lead: textos?.lead ?? null };
  }

  it('al anotar todo, Pago le dice solo «Te devolvimos…»: su otro paquete no lo tiene', async () => {
    const v = await deMas();
    const laOtra = await compraDePrueba(db, { studentId: ana, now: min(1) });
    await pagoEnLineaPagadoDePrueba(db, { paymentId: laOtra.paymentId, now: min(5) });
    await db.update(saleLine).set({ deliveryIssue: 'No se pudo entregar' }).where(eq(saleLine.id, laOtra.saleLineId));

    // Antes de devolver y con una parte: «Lo estamos revisando…», sin prometer nada.
    expect((await pago(v.saleId)).vista).toMatchObject({ estado: 'cobrada_de_mas', enRevision: true, devolverCents: null, devueltoCents: null });
    responde(v, dice(v, [parte('dev_1', 50_000)]));
    await anotar(v.cosa);
    expect((await pago(v.saleId)).vista).toMatchObject({ enRevision: true, devolverCents: null, devueltoCents: null });

    responde(v, dice(v, [parte('dev_1', 50_000), parte('dev_2', 160_000)]));
    expect(await anotar(v.cosa)).toMatchObject({ tipo: 'anotado', faltaCents: 0 });
    const fin = await pago(v.saleId);
    expect(fin.vista).toMatchObject({ estado: 'cobrada_de_mas', devueltoCents: TOTAL });
    // Su otra compra sigue sin entregar: decirle que ya tenía su paquete es falso (frase aprobada el 2026-12-22).
    expect(fin.lead).toBe('Te\u00a0devolvimos\u00a0$2,100.');
  });
});

/* ============================== Conekta: hoy y el día de las llaves ============================== */

describe('con la orden de Conekta (forma de github.com/conekta/openapi, leída el 2026-12-22)', () => {
  const ORDEN = 'ord_2tUigJ8DgBhbp6w5D';
  /** El `status` que confirma una devolución no está escrito: aquí es uno inventado, como en `conekta-traduce.test.ts`. */
  const BUENO = 'estado_bueno';
  const CONFIRMAN = new Set([BUENO]);
  const seg = (d: Date) => Math.floor(d.getTime() / 1000);
  type Dev = { id?: string; amount?: number; status?: string | null; created_at?: number; expires_at?: number };
  let pagoId: string;
  let saleId: string;
  let cosa: string;
  let conekta: ConductorFalso;
  /** La orden que contesta `GET /orders/{id}`. */
  let laOrden: unknown;

  const orden = (o: Record<string, unknown> = {}, devs: Dev[] | null = null, c: Record<string, unknown> = {}) => ({
    id: ORDEN, object: 'order', livemode: false, amount: TOTAL, currency: 'MXN', payment_status: 'paid', amount_refunded: 0, metadata: { pago_id: pagoId },
    charges: {
      object: 'list', has_more: false,
      data: [{
        id: 'chr_1', object: 'charge', status: 'paid', amount: TOTAL, currency: 'MXN', paid_at: seg(COBRADO), order_id: ORDEN,
        payment_method: { object: 'card_payment', type: 'credit', brand: 'visa', last4: '4242' },
        refunds: devs && { object: 'list', has_more: false, data: devs.map((d, i) => ({ object: 'refund', id: `ref_${i}`, amount: -50_000, created_at: seg(min(30)), status: BUENO, ...d })) },
        ...c,
      }],
    },
    ...o,
  });
  beforeEach(async () => {
    const v = await compraDePrueba(db, { studentId: ana, now: T0, status: 'cancelada', pendiente: null });
    saleId = v.saleId;
    pagoId = await pagoPendienteDePrueba(db, { saleId, amountCents: TOTAL, proveedor: 'conekta', referencia: ORDEN, now: T0 });
    await pagoEnLineaPagadoDePrueba(db, { paymentId: pagoId, excess: true, detail: { marca: 'visa', ultimos4: '4242' }, now: COBRADO });
    await db.transaction((tx) => aRevisarTx(tx, { kind: 'pago_de_mas', paymentId: pagoId, saleId }));
    cosa = await cosaDe({ paymentId: pagoId });
    conekta = nuevoConductorFalso('conekta');
    laOrden = orden();
  });
  /** `confirman`: con null, la lista de hoy (`DEVOLUCION_CONFIRMADA`, vacía). */
  const anotarConekta = (confirman: ReadonlySet<string> | null = CONFIRMAN, now = NOW) => {
    conekta.consultarCobro.mockImplementation(async () => (confirman ? estadoDeOrden(laOrden, confirman) : estadoDeOrden(laOrden)));
    return anotarDevueltoFuera(db, gerencia, { id: cosa }, now, conekta);
  };

  it('hoy, con la lista vacía: una orden devuelta no cuadra (o «pendiente», si Conekta dice `pending`); sin nada devuelto, «no ha devuelto nada»; con `status`, nunca anota', async () => {
    laOrden = orden({ payment_status: 'refunded', amount_refunded: TOTAL }, [{ amount: -TOTAL, status: 'refunded' }]);
    expect(await anotarConekta(null)).toEqual({ tipo: 'no_cuadra', motivo: 'estado_desconocido' });
    laOrden = orden({ payment_status: 'partially_refunded', amount_refunded: 50_000 }, [{ status: 'pending' }]);
    expect(await anotarConekta(null)).toEqual({ tipo: 'pendiente' });
    // No siempre es «pendiente»: sin devoluciones dice que no ha devuelto nada, y si la orden no las trae, que no lo dice.
    laOrden = orden();
    expect(await anotarConekta(null)).toEqual({ tipo: 'sin_devolver' });
    for (const amount_refunded of [TOTAL, 0, undefined]) {
      laOrden = orden({ payment_status: 'refunded', amount_refunded });
      expect(await anotarConekta(null)).toEqual({ tipo: 'no_cuadra', motivo: 'no_lo_dice' });
    }
    expect(await reembolsos(pagoId)).toEqual([]);
    expect(await loQueLee(saleId)).toEqual(leeDevolver(TOTAL));
  });

  // Así las manda Conekta (Q4a, 2026-12-28): sin `status`, la orden y su cargo devueltos, la más nueva primero.
  it('sin `status`, como en la cuenta de prueba: una parcial anotada antes y luego otras dos; cada una una vez', async () => {
    const una = { id: 'ref_a', status: undefined, created_at: seg(min(30)) };
    laOrden = orden({ payment_status: 'partially_refunded', amount_refunded: 50_000 }, [una], { status: 'partially_refunded' });
    expect(await anotarConekta(null)).toMatchObject({ tipo: 'anotado', anotadoCents: 50_000, faltaCents: 160_000 });
    laOrden = orden({ payment_status: 'refunded', amount_refunded: TOTAL }, [{ id: 'ref_c', amount: -100_000, status: undefined, created_at: seg(min(50)) }, { id: 'ref_b', amount: -60_000, status: undefined, created_at: seg(min(40)) }, una], { status: 'refunded' });
    expect(await anotarConekta(null)).toMatchObject({ tipo: 'anotado', anotadoCents: 160_000, devueltoCents: TOTAL, faltaCents: 0 });
    await anotarConekta(null);
    expect((await reembolsos(pagoId)).map((r) => [r.providerRef, r.amountCents, r.status]).sort()).toEqual([['ref_a', 50_000, 'hecho'], ['ref_b', 60_000, 'hecho'], ['ref_c', 100_000, 'hecho']]);
    expect(await comprobantes()).toHaveLength(3);
    expect(await loQueLee(saleId)).toEqual(leeDevuelto(TOTAL));
  });

  it('el día de las llaves, con un `status` que confirma: dos parciales seguidas, cada una con el id y la hora de allá', async () => {
    laOrden = orden({ payment_status: 'partially_refunded', amount_refunded: 50_000 }, [{ id: 'ref_a', created_at: seg(min(30)) }]);
    expect(await anotarConekta()).toMatchObject({ tipo: 'anotado', anotadoCents: 50_000, faltaCents: 160_000 });
    laOrden = orden({ payment_status: 'refunded', amount_refunded: TOTAL }, [{ id: 'ref_a', created_at: seg(min(30)) }, { id: 'ref_b', amount: -160_000, created_at: seg(min(45)) }]);
    expect(await anotarConekta()).toMatchObject({ tipo: 'anotado', anotadoCents: 160_000, devueltoCents: TOTAL, faltaCents: 0 });
    expect((await reembolsos(pagoId)).map((r) => [r.provider, r.providerRef, r.amountCents, r.status, r.doneAt])).toEqual([
      ['conekta', 'ref_a', 50_000, 'hecho', new Date(seg(min(30)) * 1000)],
      ['conekta', 'ref_b', 160_000, 'hecho', new Date(seg(min(45)) * 1000)],
    ]);
    expect((await comprobantes()).map((d) => leerRecibo(d.snapshot).pagos)).toEqual([
      [expect.objectContaining({ forma: 'pasarela', montoCents: 50_000, marca: 'visa', ultimos4: '4242' })],
      [expect.objectContaining({ forma: 'pasarela', montoCents: 160_000 })],
    ]);
    expect(await loQueLee(saleId)).toEqual(leeDevuelto(TOTAL));
  });

  it.each<[string, () => unknown, unknown]>([
    // Sin fuente de qué `status` lleva una devolución que no salió: cualquiera que no confirme ni sea `pending` no cuadra, para siempre.
    ['[SIN SALIDA] una devolución que falló en la lista, junto a la buena', () => orden({ payment_status: 'partially_refunded', amount_refunded: 60_000 }, [{ amount: -150_000, status: 'failed' }, { amount: -60_000 }]), { tipo: 'no_cuadra', motivo: 'estado_desconocido' }],
    ['una en camino, junto a la buena', () => orden({ payment_status: 'partially_refunded', amount_refunded: 60_000 }, [{ amount: -150_000, status: 'pending' }, { amount: -60_000 }]), { tipo: 'pendiente' }],
    ['una en camino y otra con un `status` desconocido: gana la desconocida', () => orden({ payment_status: 'partially_refunded', amount_refunded: 60_000 }, [{ status: 'pending' }, { status: 'failed' }, { amount: -60_000 }]), { tipo: 'no_cuadra', motivo: 'estado_desconocido' }],
    // Sin `status` solo se da por hecha si su cargo también se dice devuelto; aquí sigue `paid`.
    ['sin `status` y con el cargo todavía pagado', () => orden({ payment_status: 'refunded', amount_refunded: TOTAL }, [{ amount: -TOTAL, status: null }]), { tipo: 'no_cuadra', motivo: 'no_lo_dice' }],
    // No se sabe si `amount` («The total amount to be collected») baja al devolver: si baja, ya no es «este cobro».
    ['`amount` baja con lo devuelto', () => orden({ payment_status: 'partially_refunded', amount: TOTAL - 50_000, amount_refunded: 50_000 }, [{}]), { tipo: 'no_cuadra', motivo: 'cobro' }],
    // No se sabe si devolver el mismo día desde el Panel deja la orden devuelta o anulada.
    ['el Panel la anula en vez de devolverla (`voided`)', () => orden({ payment_status: 'voided', amount_refunded: TOTAL }, [{ amount: -TOTAL }], { status: 'voided' }), { tipo: 'no_cuadra', motivo: 'cobro' }],
    ['devuelta y después con contracargo', () => orden({ payment_status: 'refunded', amount_refunded: TOTAL }, [{ amount: -TOTAL }], { chargeback: { id: 'cb_1', status: 'pending' } }), { tipo: 'no_cuadra', motivo: 'no_lo_dice' }],
    ['la misma devolución dos veces en la lista', () => orden({ payment_status: 'refunded', amount_refunded: 100_000 }, [{ id: 'ref_x' }, { id: 'ref_x' }]), { tipo: 'no_cuadra', motivo: 'sin_empate' }],
  ])('el día de las llaves no se anota: %s', async (_caso, o, esperado) => {
    laOrden = o();
    expect(await anotarConekta()).toEqual(esperado);
    expect(await reembolsos(pagoId)).toEqual([]);
    expect(await loQueLee(saleId)).toEqual(leeDevolver(TOTAL));
  });

  it('[SIN SALIDA] Conekta regresa una devolución ya anotada (su conductor no traduce ningún aviso de reversión): no cuadra, y lo anotado se queda como devuelto', async () => {
    laOrden = orden({ payment_status: 'partially_refunded', amount_refunded: 50_000 }, [{ id: 'ref_a' }]);
    expect(await anotarConekta()).toMatchObject({ tipo: 'anotado', anotadoCents: 50_000, faltaCents: 160_000 });
    // Allá ya no está: ni en la lista ni en el total.
    laOrden = orden({ payment_status: 'paid', amount_refunded: 0 }, []);
    expect(await anotarConekta()).toEqual({ tipo: 'no_cuadra', motivo: 'monto' });
    // O sigue en la lista con otro `status`, que no se sabe qué dice.
    laOrden = orden({ payment_status: 'paid', amount_refunded: 0 }, [{ id: 'ref_a', status: 'reversed' }]);
    expect(await anotarConekta()).toEqual({ tipo: 'no_cuadra', motivo: 'estado_desconocido' });
    // Nada lo corrige: el reembolso sigue hecho, su «D-» vigente, y la alumna lee que le faltan $1,600 y no $2,100.
    expect((await reembolsos(pagoId)).map((r) => [r.amountCents, r.status])).toEqual([[50_000, 'hecho']]);
    expect((await comprobantes()).map((d) => d.status)).toEqual(['vigente']);
    expect(await loQueLee(saleId)).toEqual(leeDevolver(160_000));
  });
});
