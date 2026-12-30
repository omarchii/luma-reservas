import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, gatewayEvent, moneyReview, receipt, refund, sale, simulatedCharge } from '@/db/schema';
import { compraParaAlumna } from '@/lib/compra/leer';
import { reciboDeAlumna, reciboDeVenta, recibosDeAlumna } from '@/lib/compra/recibos';
import { NOTA_DEVUELTO_FUERA, anotarDevueltoFuera } from '@/lib/dinero/devuelto-fuera';
import { leerRecibo } from '@/lib/dinero/recibo';
import { NO_ESTA, aRevisarTx, porRevisar, yaLoRevise, yaRevisadas } from '@/lib/dinero/revisar';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { ConflictError } from '@/lib/errors';
import { recibirAviso } from '@/lib/pagos/aviso';
import { conductorSimulado, accionSimulada } from '@/lib/pagos/simulado';
import type { DevolucionHecha, EstadoCobro } from '@/lib/pagos/tipos';
import { tarjetaDe } from '@/lib/panel/por-revisar/frases';
import { cobroEs } from './helpers/avisos';
import { at, makeStudent, makeStudio } from './helpers/booking';
import { compraDePrueba, pagarCompraDePrueba } from './helpers/compra';
import { createTestDb } from './helpers/db';
import { avisoGuardadoDePrueba, pagoEnLineaPagadoDePrueba, pagoPendienteDePrueba, reembolsoPasarelaDePrueba } from './helpers/dinero';
import { makeEquipo } from './helpers/equipo';
import { nuevoConductorFalso, type ConductorFalso } from './helpers/pagos-falso';

/*
 * Anotar un pago de más que ya se devolvió desde el panel de la pasarela (spec 3 §7; plan del servidor de la 2, 2026-12-22):
 * solo con lo que la pasarela confirma en esa misma petición, una sola vez por el mismo dinero, y sin mover dinero.
 */
const T0 = at('2026-11-23', '10:00');
const min = (n: number) => new Date(T0.getTime() + n * 60_000);
const NOW = min(60);
const TOTAL = 210_000;

let db: Db;
let ana: string;
let gerencia: Equipo;
let otra: Equipo;
let pasarela: ConductorFalso;
beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  gerencia = await makeEquipo(db, 'duena');
  otra = await makeEquipo(db, 'duena');
  pasarela = nuevoConductorFalso();
  hechas = [];
});
afterEach(() => {
  expect(pasarela.reembolsar).not.toHaveBeenCalled(); // esto nunca mueve dinero
  vi.unstubAllEnvs();
});

type DeMas = { saleId: string; paymentId: string; referencia: string; cosa: string };
/** Una compra que se cerró y cuyo pago entró después, de más, con su «Por revisar». */
async function deMas(status: 'cancelada' | 'vencida' = 'cancelada'): Promise<DeMas> {
  const v = await compraDePrueba(db, { studentId: ana, now: T0, status });
  await pagoEnLineaPagadoDePrueba(db, { paymentId: v.paymentId, excess: true, detail: { marca: 'visa', ultimos4: '4242' }, now: min(8) });
  await db.transaction((tx) => aRevisarTx(tx, { kind: 'pago_de_mas', paymentId: v.paymentId, saleId: v.saleId }));
  return { saleId: v.saleId, paymentId: v.paymentId, referencia: v.referencia!, cosa: await cosaDe({ paymentId: v.paymentId }) };
}
const cosaDe = async (por: { paymentId: string } | { avisoId: string }) =>
  (await db.select().from(moneyReview).where('paymentId' in por ? eq(moneyReview.paymentId, por.paymentId) : eq(moneyReview.gatewayEventId, por.avisoId)))[0].id;
/** El aviso de una devolución (o un contracargo) hecha en la pasarela, con su cosa. */
async function avisoDeFuera(paymentId: string, tipo: 'reembolso.externo' | 'contracargo' = 'reembolso.externo') {
  const avisoId = await avisoGuardadoDePrueba(db, { tipo, result: 'no_cuadra', processedAt: min(20), paymentId });
  await db.transaction((tx) => aRevisarTx(tx, { kind: 'aviso_no_cuadra', gatewayEventId: avisoId }));
  return cosaDe({ avisoId });
}
const parte = (id: string, montoCents: number, creadaEn: Date | null = null): DevolucionHecha => ({ id, montoCents, creadaEn });
/** Las devoluciones que la pasarela ya hizo en esta prueba: cada `dice` con más dinero suma la que falta. */
let hechas: DevolucionHecha[];
const suma = (ps: DevolucionHecha[]) => ps.reduce((s, p) => s + p.montoCents, 0);
const dice = (v: DeMas, devueltoCents: number, o: Partial<EstadoCobro> & { pendiente?: boolean; partes?: DevolucionHecha[] } = {}) => {
  const { pendiente = false, partes, ...resto } = o;
  if (!partes && devueltoCents > suma(hechas)) hechas = [...hechas, parte(`dev_${hechas.length + 1}`, devueltoCents - suma(hechas))];
  return cobroEs({ estado: 'pagado', referencia: v.referencia, montoCents: TOTAL, devolucion: { devueltoCents, pendiente, partes: partes ?? hechas }, ...resto });
};
const responde = (e: EstadoCobro) => pasarela.consultarCobro.mockResolvedValue(e);
const anotar = (id: string, e: Equipo = gerencia, now = NOW) => anotarDevueltoFuera(db, e, { id }, now, pasarela);
const reembolsos = (paymentId: string) => db.select().from(refund).where(eq(refund.paymentId, paymentId));
const cosas = () => db.select().from(moneyReview);
/** Nada cambió: ni devolución, ni comprobante, ni la lista. */
async function nadaAnotado() {
  expect(await db.select().from(refund)).toEqual([]);
  expect(await db.select().from(receipt).where(eq(receipt.kind, 'devolucion'))).toEqual([]);
  expect((await cosas()).every((c) => c.reviewedAt === null)).toBe(true);
}

describe('con dos cargos cobrados en la misma orden', () => {
  it.each([[['chr_1', 'chr_2']], [[null, null]]])('devuelto uno solo no cierra nada (%j)', async (cargosCobrados) => {
    const v = await deMas();
    responde(dice(v, TOTAL, { cargosCobrados }));
    expect(await anotar(v.cosa)).toEqual({ tipo: 'no_cuadra', motivo: 'varios_cargos' });
    await nadaAnotado();
  });

  it('con un solo cargo se anota como siempre', async () => {
    const v = await deMas();
    responde(dice(v, TOTAL, { cargosCobrados: ['chr_1'] }));
    expect(await anotar(v.cosa)).toMatchObject({ tipo: 'anotado', faltaCents: 0 });
  });
});

describe('anotar lo que la pasarela ya devolvió', () => {
  it('todo: un reembolso hecho, su comprobante «D-», la bitácora, y las cosas de ese pago cerradas con quién y cuándo', async () => {
    const v = await deMas();
    await avisoDeFuera(v.paymentId);
    responde(dice(v, TOTAL));
    const r = await anotar(v.cosa);
    expect(r).toEqual({ tipo: 'anotado', anotadoCents: TOTAL, devueltoCents: TOTAL, faltaCents: 0, folios: [expect.stringMatching(/^D-/)] });
    expect(pasarela.consultarCobro).toHaveBeenCalledExactlyOnceWith({ referencia: v.referencia, pagoId: v.paymentId });

    const [f, ...mas] = await reembolsos(v.paymentId);
    expect(mas).toEqual([]);
    expect(f).toMatchObject({
      saleId: v.saleId, method: 'pasarela', status: 'hecho', provider: 'simulado', providerRef: 'dev_1', amountCents: TOTAL, classesEffect: 'dejar', classesRemoved: 0,
      retryOf: null, createdBy: gerencia.id, createdAt: NOW, doneAt: NOW,
    });
    const [d] = await db.select().from(receipt).where(eq(receipt.refundId, f.id));
    expect(d).toMatchObject({ kind: 'devolucion', status: 'vigente', saleId: v.saleId });
    expect(leerRecibo(d.snapshot)).toMatchObject({ tipo: 'devolucion', devuelveDe: null, totalCents: TOTAL, pagos: [{ forma: 'pasarela', montoCents: TOTAL, marca: 'visa', ultimos4: '4242' }] });

    const lista = await cosas();
    expect(lista).toHaveLength(2);
    for (const c of lista) expect(c).toMatchObject({ reviewedBy: gerencia.id, reviewedAt: NOW, reviewNote: NOTA_DEVUELTO_FUERA });
    expect(await porRevisar(db, gerencia)).toEqual([]);
    expect(await yaRevisadas(db, gerencia, { limite: 50 })).toHaveLength(2);

    const frases = await db.select({ s: auditLog.summary }).from(auditLog).where(and(eq(auditLog.entity, 'venta'), eq(auditLog.actorId, gerencia.id)));
    expect(frases.map((x) => x.s)).toEqual([expect.stringMatching(/^Anotó una devolución de \$2,100 a Ana[^,]*, hecha desde Conekta \(D-\d+\)$/)]);
  });

  it('desde el aviso de la devolución, igual; y con la compra vencida', async () => {
    const v = await deMas('vencida');
    const cosa = await avisoDeFuera(v.paymentId);
    responde(dice(v, TOTAL));
    expect(await anotar(cosa)).toMatchObject({ tipo: 'anotado', faltaCents: 0 });
    expect((await cosas()).every((c) => c.reviewedAt !== null)).toBe(true);
  });

  it('una parte y luego otra: anota solo la diferencia, y cierra hasta que está todo', async () => {
    const v = await deMas();
    responde(dice(v, 50_000));
    expect(await anotar(v.cosa)).toMatchObject({ tipo: 'anotado', anotadoCents: 50_000, devueltoCents: 50_000, faltaCents: 160_000 });
    expect((await cosas()).map((c) => c.reviewedAt)).toEqual([null]);

    // Repetir sin nada nuevo: dice lo mismo y no anota otra vez.
    expect(await anotar(v.cosa, otra)).toEqual({ tipo: 'anotado', anotadoCents: 0, devueltoCents: 50_000, faltaCents: 160_000, folios: [] });
    expect(await reembolsos(v.paymentId)).toHaveLength(1);

    responde(dice(v, 80_000));
    expect(await anotar(v.cosa)).toMatchObject({ anotadoCents: 30_000, devueltoCents: 80_000, faltaCents: 130_000 });
    responde(dice(v, TOTAL));
    expect(await anotar(v.cosa)).toMatchObject({ anotadoCents: 130_000, devueltoCents: TOTAL, faltaCents: 0 });
    expect((await reembolsos(v.paymentId)).map((r) => r.amountCents).sort((a, b) => a - b)).toEqual([30_000, 50_000, 130_000]);
    expect((await cosas())[0].reviewedAt).toEqual(NOW);
  });

  it('repetir ya anotado: la misma persona, lo mismo sin preguntar otra vez; otra persona, «ya lo revisó»', async () => {
    const v = await deMas();
    responde(dice(v, TOTAL));
    await anotar(v.cosa);
    expect(await anotar(v.cosa)).toEqual({ tipo: 'anotado', anotadoCents: 0, devueltoCents: TOTAL, faltaCents: 0, folios: [] });
    await expect(anotar(v.cosa, otra)).rejects.toBeInstanceOf(ConflictError);
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
    expect(await reembolsos(v.paymentId)).toHaveLength(1);
  });

  it('la cerró a mano sin anotar el dinero: también es conflicto, no «anotado»', async () => {
    const v = await deMas();
    await yaLoRevise(db, gerencia, { id: v.cosa, nota: 'Ya quedó' }, NOW);
    responde(dice(v, TOTAL));
    await expect(anotar(v.cosa)).rejects.toBeInstanceOf(ConflictError);
    expect(await reembolsos(v.paymentId)).toEqual([]);
  });

  it('el aviso que llega después de anotarlo se cierra sin anotar otra vez', async () => {
    const v = await deMas();
    responde(dice(v, TOTAL));
    await anotar(v.cosa);
    const tarde = await avisoDeFuera(v.paymentId);
    expect((await porRevisar(db, gerencia)).map((c) => c.sePuedeAnotarDevuelto)).toEqual([true]);
    expect(await anotar(tarde)).toEqual({ tipo: 'anotado', anotadoCents: 0, devueltoCents: TOTAL, faltaCents: 0, folios: [] });
    expect(await reembolsos(v.paymentId)).toHaveLength(1);
    expect(await porRevisar(db, gerencia)).toEqual([]);
  });
});

describe('cada devolución de la pasarela, con su id, su monto y su hora', () => {
  it('varias a la vez: un reembolso y un «D-» por cada una', async () => {
    const v = await deMas();
    await avisoDeFuera(v.paymentId);
    responde(dice(v, TOTAL, { partes: [parte('dev_b', 150_000, min(30)), parte('dev_a', 60_000, min(20))] }));
    const r = await anotar(v.cosa);
    expect(r).toEqual({ tipo: 'anotado', anotadoCents: TOTAL, devueltoCents: TOTAL, faltaCents: 0, folios: [expect.stringMatching(/^D-/), expect.stringMatching(/^D-/)] });
    const filas = (await reembolsos(v.paymentId)).sort((a, b) => a.amountCents - b.amountCents);
    expect(filas.map((f) => [f.providerRef, f.amountCents, f.doneAt, f.createdAt])).toEqual([
      ['dev_a', 60_000, min(20), NOW],
      ['dev_b', 150_000, min(30), NOW],
    ]);
    expect(await db.select().from(receipt).where(eq(receipt.kind, 'devolucion'))).toHaveLength(2);
    expect(await porRevisar(db, gerencia)).toEqual([]);
  });

  it('la hora es la de la pasarela, y con ella el día del «D-»; sin ella, o si viene adelantada, la de ahora', async () => {
    const LUEGO = at('2026-11-25', '10:00');
    for (const [creadaEn, hecha, dia] of [
      [at('2026-11-24', '09:00'), at('2026-11-24', '09:00'), '2026-11-24'],
      [null, LUEGO, '2026-11-25'],
      [at('2026-11-26', '09:00'), LUEGO, '2026-11-25'],
    ] as const) {
      const v = await deMas();
      responde(dice(v, TOTAL, { partes: [parte(`dev_${v.paymentId}`, TOTAL, creadaEn)] }));
      expect(await anotar(v.cosa, gerencia, LUEGO)).toMatchObject({ tipo: 'anotado' });
      const [f] = await reembolsos(v.paymentId);
      expect(f).toMatchObject({ doneAt: hecha, createdAt: LUEGO });
      const [d] = await db.select().from(receipt).where(eq(receipt.refundId, f.id));
      expect(d.issuedAt).toEqual(LUEGO);
      expect(leerRecibo(d.snapshot).fecha).toBe(dia);
    }
  });

  it.each<[string, DevolucionHecha[]]>([
    ['no suman lo devuelto', [parte('dev_1', 40_000)]],
    ['ninguna', []],
    ['el mismo id dos veces', [parte('dev_1', 25_000), parte('dev_1', 25_000)]],
  ])('no se puede empatar: %s', async (_caso, partes) => {
    const v = await deMas();
    responde(dice(v, 50_000, { partes }));
    expect(await anotar(v.cosa)).toEqual({ tipo: 'no_cuadra', motivo: 'sin_empate' });
    await nadaAnotado();
  });

  it('lo ya anotado no está igual allá (otro id u otro monto): no se anota lo demás', async () => {
    const v = await deMas();
    responde(dice(v, 50_000));
    await anotar(v.cosa);
    for (const partes of [[parte('dev_otra', 50_000), parte('dev_2', 30_000)], [parte('dev_1', 20_000), parte('dev_2', 60_000)]]) {
      responde(dice(v, 80_000, { partes }));
      expect(await anotar(v.cosa)).toEqual({ tipo: 'no_cuadra', motivo: 'sin_empate' });
    }
    // Mismo total, otra devolución: tampoco «ya estaba anotado».
    responde(dice(v, 50_000, { partes: [parte('dev_otra', 50_000)] }));
    expect(await anotar(v.cosa)).toEqual({ tipo: 'no_cuadra', motivo: 'sin_empate' });
    expect(await reembolsos(v.paymentId)).toHaveLength(1);
  });

  it('un id que ya es de la devolución de otro pago: no se anota (y no truena el único de la referencia)', async () => {
    const a = await deMas();
    responde(dice(a, TOTAL));
    await anotar(a.cosa);
    const b = await deMas();
    responde(dice(b, TOTAL)); // la misma `dev_1`
    expect(await anotar(b.cosa)).toEqual({ tipo: 'no_cuadra', motivo: 'sin_empate' });
    expect(await reembolsos(b.paymentId)).toEqual([]);
  });
});

describe('un aviso en error de la misma devolución', () => {
  it('al anotar todo se cierra como «Ya lo revisé», con `processed_at`; con una parte no; y no se ofrece desde él', async () => {
    const v = await deMas();
    const avisoId = await avisoGuardadoDePrueba(db, { tipo: 'reembolso.externo', result: 'error', attempts: 1, nextTryAt: min(90), paymentId: v.paymentId });
    await db.transaction((tx) => aRevisarTx(tx, { kind: 'aviso_error', gatewayEventId: avisoId }));
    const cosa = await cosaDe({ avisoId });
    const procesado = async () => (await db.select({ p: gatewayEvent.processedAt }).from(gatewayEvent).where(eq(gatewayEvent.id, avisoId)))[0].p;
    expect((await porRevisar(db, gerencia)).map((c) => [c.kind, c.sePuedeAnotarDevuelto])).toEqual([['pago_de_mas', true], ['aviso_error', false]]);
    responde(dice(v, 50_000));
    await expect(anotar(cosa)).rejects.toThrow(NO_ESTA);
    await anotar(v.cosa);
    expect(await procesado()).toBeNull();
    responde(dice(v, TOTAL));
    await anotar(v.cosa);
    expect(await procesado()).toEqual(NOW);
    expect(await porRevisar(db, gerencia)).toEqual([]);
  });
});

describe('sin confirmación no se anota nada', () => {
  it.each<[string, (v: DeMas) => EstadoCobro, unknown]>([
    ['dice que no ha devuelto nada', (v) => dice(v, 0), { tipo: 'sin_devolver' }],
    ['no dice si devolvió', (v) => dice(v, 0, { devolucion: undefined }), { tipo: 'no_cuadra', motivo: 'no_lo_dice' }],
    ['dice más de lo cobrado', (v) => dice(v, TOTAL + 1), { tipo: 'no_cuadra', motivo: 'monto' }],
    ['la devolución sigue pendiente', (v) => dice(v, TOTAL, { pendiente: true }), { tipo: 'pendiente' }],
    ['pendiente y todavía en cero', (v) => dice(v, 0, { pendiente: true }), { tipo: 'pendiente' }],
    ['otra moneda', (v) => dice(v, TOTAL, { moneda: 'USD' }), { tipo: 'no_cuadra', motivo: 'cobro' }],
    ['sin moneda', (v) => dice(v, TOTAL, { moneda: null }), { tipo: 'no_cuadra', motivo: 'cobro' }],
    ['otra referencia', (v) => dice(v, TOTAL, { referencia: 'ch_otra' }), { tipo: 'no_cuadra', motivo: 'cobro' }],
    ['otro monto cobrado', (v) => dice(v, TOTAL, { montoCents: TOTAL + 100 }), { tipo: 'no_cuadra', motivo: 'cobro' }],
    ['el cobro no está pagado', (v) => dice(v, TOTAL, { estado: 'en_proceso' }), { tipo: 'no_cuadra', motivo: 'cobro' }],
    ['no conoce el cobro', () => cobroEs({ estado: 'no_existe' }), { tipo: 'no_cuadra', motivo: 'cobro' }],
  ])('%s', async (_caso, estado, esperado) => {
    const v = await deMas();
    responde(estado(v));
    expect(await anotar(v.cosa)).toEqual(esperado);
    await nadaAnotado();
  });

  it('la pasarela tarda o falla: sin respuesta', async () => {
    const mudo = vi.spyOn(console, 'error').mockImplementation(() => {});
    const v = await deMas();
    pasarela.consultarCobro.mockRejectedValueOnce(new Error('500'));
    expect(await anotar(v.cosa)).toEqual({ tipo: 'sin_respuesta' });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      pasarela.consultarCobro.mockImplementationOnce(() => {
        queueMicrotask(() => void vi.advanceTimersByTimeAsync(10_001));
        return new Promise(() => {});
      });
      expect(await anotar(v.cosa)).toEqual({ tipo: 'sin_respuesta' });
    } finally {
      vi.useRealTimers();
      mudo.mockRestore();
    }
    await nadaAnotado();
  });

  it('con un contracargo de ese pago, no: ni se pregunta, y la lista no lo ofrece', async () => {
    const v = await deMas();
    const banco = await avisoDeFuera(v.paymentId, 'contracargo');
    responde(dice(v, TOTAL));
    expect((await porRevisar(db, gerencia)).map((c) => c.sePuedeAnotarDevuelto)).toEqual([false, false]);
    expect(await anotar(v.cosa)).toEqual({ tipo: 'no_cuadra', motivo: 'contracargo' });
    await expect(anotar(banco)).rejects.toThrow(NO_ESTA);
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
    await nadaAnotado();
  });

  it('la pasarela dice menos de lo ya anotado: no cuadra y no toca lo anotado', async () => {
    const v = await deMas();
    responde(dice(v, 50_000));
    await anotar(v.cosa);
    for (const menos of [0, 20_000]) {
      responde(dice(v, menos));
      expect(await anotar(v.cosa)).toEqual({ tipo: 'no_cuadra', motivo: 'monto' });
    }
    expect(await reembolsos(v.paymentId)).toHaveLength(1);
  });
});

describe('con otra devolución nuestra de ese pago', () => {
  it('pendiente: no se sabe si la pasarela ya la cuenta; no se anota ni se pregunta', async () => {
    const v = await deMas();
    await reembolsoPasarelaDePrueba(db, { saleId: v.saleId, paymentId: v.paymentId, montoCents: 50_000, now: min(20) });
    responde(dice(v, TOTAL));
    expect(await anotar(v.cosa)).toEqual({ tipo: 'pendiente' });
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
    expect(await reembolsos(v.paymentId)).toHaveLength(1);
  });

  it('una que nunca salió no cuenta: se anota lo que la pasarela confirma', async () => {
    const v = await deMas();
    await reembolsoPasarelaDePrueba(db, { saleId: v.saleId, paymentId: v.paymentId, montoCents: TOTAL, status: 'fallido', now: min(20) });
    responde(dice(v, TOTAL));
    expect(await anotar(v.cosa)).toMatchObject({ tipo: 'anotado', anotadoCents: TOTAL, faltaCents: 0 });
    expect((await reembolsos(v.paymentId)).map((r) => r.status).sort()).toEqual(['fallido', 'hecho']);
  });

  it('una que se hizo y se revirtió: no se sabe si la pasarela la descuenta; no cuadra', async () => {
    const v = await deMas();
    responde(dice(v, 50_000));
    await anotar(v.cosa);
    await db.update(refund).set({ status: 'fallido' }).where(eq(refund.paymentId, v.paymentId));
    expect(await anotar(v.cosa)).toEqual({ tipo: 'no_cuadra', motivo: 'revertido' });
    expect(await reembolsos(v.paymentId)).toHaveLength(1);
  });
});

describe('entre la consulta y el candado', () => {
  /** Mientras la pasarela contesta, pasa `f`. */
  const mientras = (e: EstadoCobro, f: () => Promise<unknown>) =>
    pasarela.consultarCobro.mockImplementationOnce(async () => {
      await f();
      return e;
    });

  it('otra persona la cierra: conflicto, sin anotar', async () => {
    const v = await deMas();
    mientras(dice(v, TOTAL), () => yaLoRevise(db, otra, { id: v.cosa, nota: 'Ya quedó' }, NOW));
    await expect(anotar(v.cosa)).rejects.toBeInstanceOf(ConflictError);
    expect(await reembolsos(v.paymentId)).toEqual([]);
  });

  it('entra un contracargo: no se anota', async () => {
    const v = await deMas();
    mientras(dice(v, TOTAL), () => avisoDeFuera(v.paymentId, 'contracargo'));
    expect(await anotar(v.cosa)).toEqual({ tipo: 'no_cuadra', motivo: 'contracargo' });
    await nadaAnotado();
  });

  it('otra persona anota más (la respuesta quedó vieja): vuelve a preguntar y no anota dos veces', async () => {
    const v = await deMas();
    const vieja = dice(v, 50_000);
    responde(dice(v, 80_000));
    mientras(vieja, () => anotar(v.cosa, otra));
    expect(await anotar(v.cosa)).toEqual({ tipo: 'anotado', anotadoCents: 0, devueltoCents: 80_000, faltaCents: 130_000, folios: [] });
    expect((await reembolsos(v.paymentId)).map((r) => r.amountCents).sort((a, b) => a - b)).toEqual([30_000, 50_000]);
  });
});

describe('a qué no se le puede', () => {
  it('sin permiso, o sin una cosa que exista', async () => {
    const v = await deMas();
    responde(dice(v, TOTAL));
    await expect(anotar(v.cosa, await makeEquipo(db, 'recepcion'))).rejects.toThrow(SIN_PERMISO);
    // Ver los ingresos abre la lista, no devuelve dinero.
    await expect(anotar(v.cosa, await makeEquipo(db, 'recepcion', { permissions: ['caja.ingresos'] }))).rejects.toThrow(SIN_PERMISO);
    await expect(anotar('no-es-uuid')).rejects.toThrow(NO_ESTA);
    await expect(anotar(randomUUID())).rejects.toThrow(NO_ESTA);
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
    await nadaAnotado();
  });

  it('un pago que no es de más, una venta pagada o anulada, u otra causa: se niega y la lista no lo ofrece', async () => {
    const normal = await compraDePrueba(db, { studentId: ana, now: T0 });
    await pagarCompraDePrueba(db, normal, min(5));
    const delNormal = await avisoDeFuera(normal.paymentId);
    // De más sobre una venta que quedó pagada (otra vez el mismo cobro) y sobre una anulada: del 3d.
    const segunda = await compraDePrueba(db, { studentId: ana, now: T0 });
    await pagarCompraDePrueba(db, segunda, min(5));
    const { pagoPendienteDePrueba } = await import('./helpers/dinero');
    const extra = await pagoPendienteDePrueba(db, { saleId: segunda.saleId, amountCents: TOTAL, referencia: 'ch_extra', now: min(6) });
    await pagoEnLineaPagadoDePrueba(db, { paymentId: extra, excess: true, now: min(7) });
    await db.transaction((tx) => aRevisarTx(tx, { kind: 'pago_de_mas', paymentId: extra, saleId: segunda.saleId }));
    const deLaPagada = await cosaDe({ paymentId: extra });
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pagado', referencia: 'ch_extra', montoCents: TOTAL, devolucion: { devueltoCents: TOTAL, pendiente: false, partes: [parte('dev_x', TOTAL)] } }));

    expect((await porRevisar(db, gerencia)).map((c) => c.sePuedeAnotarDevuelto)).toEqual([false, false]);
    await expect(anotar(delNormal)).rejects.toThrow(NO_ESTA);
    await expect(anotar(deLaPagada)).rejects.toThrow(NO_ESTA);
    await db.update(sale).set({ status: 'anulada', voidedAt: NOW, voidedBy: 'gerencia', voidKind: 'anulada', voidNote: 'Prueba' }).where(eq(sale.id, segunda.saleId));
    await expect(anotar(deLaPagada)).rejects.toThrow(NO_ESTA);
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
    await nadaAnotado();
  });

  it('la lista lo ofrece en el pago de más y en su aviso; ya revisado, no', async () => {
    const v = await deMas();
    await avisoDeFuera(v.paymentId);
    expect((await porRevisar(db, gerencia)).map((c) => [c.kind, c.sePuedeAnotarDevuelto])).toEqual([
      ['pago_de_mas', true],
      ['aviso_no_cuadra', true],
    ]);
    responde(dice(v, TOTAL));
    await anotar(v.cosa);
    expect((await yaRevisadas(db, gerencia, { limite: 50 })).map((c) => c.sePuedeAnotarDevuelto)).toEqual([false, false]);
  });
});

describe('lo que ve la alumna (R38)', () => {
  const loQueVe = async (v: DeMas) => {
    const c = await compraParaAlumna(db, ana, v.saleId, NOW);
    return { estado: c?.vista.estado, devolver: c?.vista.devolverCents, devuelto: c?.vista.devueltoCents };
  };

  it('con una parte, lo que falta; con todo, «te devolvimos»; y sus recibos no se rompen con el «D-»', async () => {
    const v = await deMas();
    expect(await loQueVe(v)).toEqual({ estado: 'cobrada_de_mas', devolver: TOTAL, devuelto: null });
    responde(dice(v, 50_000));
    await anotar(v.cosa);
    expect(await loQueVe(v)).toEqual({ estado: 'cobrada_de_mas', devolver: 160_000, devuelto: null });
    responde(dice(v, TOTAL));
    await anotar(v.cosa);
    expect(await loQueVe(v)).toEqual({ estado: 'cobrada_de_mas', devolver: null, devuelto: TOTAL });

    expect(await recibosDeAlumna(db, ana, NOW)).toEqual([
      expect.objectContaining({ saleId: v.saleId, folio: null, estado: 'cobrado_de_mas', deMasCents: TOTAL, devueltoCents: TOTAL }),
    ]);
    // No es un recibo de pago: ni ella ni el panel abren uno de esta venta.
    expect(await reciboDeAlumna(db, ana, v.saleId)).toBeNull();
    expect(await reciboDeVenta(db, v.saleId)).toBeNull();
    expect((await yaRevisadas(db, gerencia, { limite: 50 })).map((c) => c.venta?.conRecibo)).toEqual([false]);
  });
});

describe('lo devuelto y lo que falta de cada pago, para las frases de «Por revisar»', () => {
  const dinero = async () => new Map((await porRevisar(db, gerencia)).map((c) => [c.id, [c.pago?.devueltoCents, c.pago?.faltaCents]]));

  it('sale de lo anotado, no del aviso; y dos pagos de la misma venta no se mezclan', async () => {
    const v = await deMas();
    const segundo = await pagoPendienteDePrueba(db, { saleId: v.saleId, amountCents: TOTAL, referencia: 'ref_segundo', now: T0 });
    await pagoEnLineaPagadoDePrueba(db, { paymentId: segundo, excess: true, now: min(9) });
    await db.transaction((tx) => aRevisarTx(tx, { kind: 'pago_de_mas', paymentId: segundo, saleId: v.saleId }));
    const delSegundo = await cosaDe({ paymentId: segundo });
    const aviso = await avisoDeFuera(v.paymentId);
    expect(await dinero()).toEqual(new Map([[v.cosa, [0, TOTAL]], [delSegundo, [0, TOTAL]], [aviso, [0, TOTAL]]]));

    responde(dice(v, 100_000));
    expect(await anotar(v.cosa)).toMatchObject({ tipo: 'anotado', faltaCents: 110_000 });
    expect(await dinero()).toEqual(new Map([[v.cosa, [100_000, 110_000]], [delSegundo, [0, TOTAL]], [aviso, [100_000, 110_000]]]));
    expect(new Map((await porRevisar(db, gerencia)).map((c) => [c.id, tarjetaDe(c, NOW)?.estado?.frase]))).toEqual(
      new Map([
        [v.cosa, 'Sobran $1,100. Ya se devolvieron $1,000.'],
        [delSegundo, 'Sobran $2,100. No se han devuelto.'],
        [aviso, 'Ya está anotado. Sobran $1,100.'],
      ]),
    );
  });

  it('una que no se confirmó (en camino) no cuenta como devuelta, y una que falló no cuenta', async () => {
    const v = await deMas();
    await reembolsoPasarelaDePrueba(db, { saleId: v.saleId, paymentId: v.paymentId, montoCents: 60_000, status: 'fallido', now: NOW });
    expect(await dinero()).toEqual(new Map([[v.cosa, [0, TOTAL]]]));
    await reembolsoPasarelaDePrueba(db, { saleId: v.saleId, paymentId: v.paymentId, montoCents: 60_000, now: NOW });
    expect(await dinero()).toEqual(new Map([[v.cosa, [0, 150_000]]]));
  });
});

describe('con el simulado, de punta a punta', () => {
  it('se devuelve por fuera en dos partes, llegan sus avisos y se anota; sin dar el conductor, usa el del pago', async () => {
    const LLAVE = 'k'.repeat(32);
    vi.stubEnv('PAGOS_SIMULADO_LLAVE', LLAVE);
    const v = await compraDePrueba(db, { studentId: ana, now: T0, status: 'cancelada', pendiente: {} });
    const sim = conductorSimulado(db, { llave: LLAVE });
    const { referencia } = await sim.crearCobro({ pagoId: v.paymentId, montoCents: TOTAL, alumna: null, descripcion: '12 clases', vence: min(30), forma: 'tarjeta', volverA: 'https://app.prueba/compra' });
    const mandar = (cuerpo: string, encabezados: Headers) => recibirAviso(db, { proveedor: 'simulado', cuerpo, encabezados }, NOW).then((r) => r.status);
    await db.update(simulatedCharge).set({ status: 'pagado' }).where(eq(simulatedCharge.ref, referencia));
    await pagoEnLineaPagadoDePrueba(db, { paymentId: v.paymentId, referencia, excess: true, now: min(8) });
    await db.transaction((tx) => aRevisarTx(tx, { kind: 'pago_de_mas', paymentId: v.paymentId, saleId: v.saleId }));
    const cosa = await cosaDe({ paymentId: v.paymentId });

    expect(await anotarDevueltoFuera(db, gerencia, { id: cosa }, NOW)).toEqual({ tipo: 'sin_devolver' });
    expect(await accionSimulada(db, { ref: referencia, accion: 'reembolso_externo', montoCents: 60_000 }, mandar, NOW)).toEqual({ avisos: [200] });
    expect(await anotarDevueltoFuera(db, gerencia, { id: cosa }, NOW)).toMatchObject({ tipo: 'anotado', anotadoCents: 60_000, faltaCents: 150_000 });
    await accionSimulada(db, { ref: referencia, accion: 'reembolso_externo', montoCents: 150_000 }, mandar, NOW);
    expect((await porRevisar(db, gerencia)).map((c) => [c.kind, c.sePuedeAnotarDevuelto])).toEqual([
      ['pago_de_mas', true],
      ['aviso_no_cuadra', true],
      ['aviso_no_cuadra', true],
    ]);
    expect(await anotarDevueltoFuera(db, gerencia, { id: cosa }, NOW)).toMatchObject({ tipo: 'anotado', anotadoCents: 150_000, faltaCents: 0 });
    expect(await porRevisar(db, gerencia)).toEqual([]);
    const loQueVe = async () => {
      const c = await compraParaAlumna(db, ana, v.saleId, NOW);
      return [c?.vista.devolverCents, c?.vista.devueltoCents];
    };
    expect(await loQueVe()).toEqual([null, TOTAL]);

    // La pasarela regresa una: su aviso la encuentra por su referencia, su «D-» se cancela y a la alumna se le vuelve a deber.
    const externa = (await reembolsos(v.paymentId)).find((r) => r.amountCents === 150_000)!;
    expect(externa.providerRef).toMatch(/^sim-externo-/);
    expect(await accionSimulada(db, { ref: externa.providerRef!, accion: 'reembolso_revertido' }, mandar, NOW)).toEqual({ avisos: [200] });
    expect((await reembolsos(v.paymentId)).map((r) => [r.amountCents, r.status]).sort()).toEqual([[150_000, 'fallido'], [60_000, 'hecho']]);
    expect((await db.select({ s: receipt.status }).from(receipt).where(eq(receipt.refundId, externa.id)))[0].s).toBe('cancelado');
    expect(await loQueVe()).toEqual([150_000, null]);
    expect((await porRevisar(db, gerencia)).map((c) => [c.kind, c.sePuedeAnotarDevuelto])).toEqual([['reembolso_fallido', false]]);
  });
});
