import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, gatewayEvent, moneyReview, sale, saleLine } from '@/db/schema';
import { NOTA_LARGA, NOTA_VACIA, aRevisarTx, cuantasPorRevisar, porRevisar, yaLoRevise, type Causa } from '@/lib/dinero/revisar';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { at, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { avisoGuardadoDePrueba, pagoEnLineaPagadoDePrueba, pagoPendienteDePrueba, reembolsoPasarelaDePrueba, ventaAbiertaDePrueba } from './helpers/dinero';
import { makeEquipo } from './helpers/equipo';

/*
 * «Por revisar» (spec del dinero, §7): cada cosa nace en la transacción de su causa, con su `cause_id`, y la misma causa
 * sin revisar no se repite (único parcial de A1).
 */
const NOW = at('2026-11-23', '10:00');
const LUEGO = at('2026-11-23', '12:00');
let db: Db;
let ana: string;
let gerencia: Equipo;
let recepcion: Equipo;
beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  gerencia = await makeEquipo(db, 'duena');
  recepcion = await makeEquipo(db, 'recepcion');
});

afterEach(() => vi.unstubAllEnvs());

const alta = (causa: Causa) => db.transaction((tx) => aRevisarTx(tx, causa));

/** Una venta en línea ya pagada (sin entregar: eso es de D3), con su referencia. */
async function pagada(typeKey = '12') {
  const v = await ventaAbiertaDePrueba(db, { studentId: ana, typeKey, minutos: 30, now: NOW, pendiente: { referencia: `ch_${randomUUID().slice(0, 8)}` } });
  await pagoEnLineaPagadoDePrueba(db, { paymentId: v.paymentId!, now: NOW });
  return { ...v, paymentId: v.paymentId! };
}

describe('aRevisarTx', () => {
  it('guarda cada causa con su cause_id y sus columnas', async () => {
    const v = await pagada();
    const noCuadra = await avisoGuardadoDePrueba(db, { result: 'no_cuadra', processedAt: NOW });
    const conError = await avisoGuardadoDePrueba(db, { result: 'error', attempts: 1, nextTryAt: LUEGO });
    const fallido = await reembolsoPasarelaDePrueba(db, { saleId: v.saleId, paymentId: v.paymentId, montoCents: 50000, status: 'fallido', now: NOW });
    const callado = await reembolsoPasarelaDePrueba(db, { saleId: v.saleId, paymentId: v.paymentId, montoCents: 30000, now: NOW });
    await alta({ kind: 'aviso_no_cuadra', gatewayEventId: noCuadra });
    await alta({ kind: 'aviso_error', gatewayEventId: conError });
    await alta({ kind: 'pago_de_mas', paymentId: v.paymentId, saleId: v.saleId });
    await alta({ kind: 'sin_entregar', saleLineId: v.saleLineId, saleId: v.saleId });
    await alta({ kind: 'reembolso_fallido', refundId: fallido, saleId: v.saleId });
    await alta({ kind: 'reembolso_sin_respuesta', refundId: callado, saleId: v.saleId });

    const filas = await db.select().from(moneyReview);
    expect(filas.map((f) => `${f.kind} ${f.causeId}`).sort()).toEqual(
      [
        `aviso_error ${conError}`,
        `aviso_no_cuadra ${noCuadra}`,
        `pago_de_mas ${v.paymentId}`,
        `reembolso_fallido ${fallido}`,
        `reembolso_sin_respuesta ${callado}`,
        `sin_entregar ${v.saleLineId}`,
      ].sort(),
    );
    expect(filas.find((f) => f.kind === 'aviso_error')).toMatchObject({ gatewayEventId: conError, saleId: null, paymentId: null, refundId: null, saleLineId: null });
    expect(filas.find((f) => f.kind === 'pago_de_mas')).toMatchObject({ paymentId: v.paymentId, saleId: v.saleId, gatewayEventId: null, saleLineId: null, refundId: null });
    expect(filas.find((f) => f.kind === 'sin_entregar')).toMatchObject({ saleLineId: v.saleLineId, saleId: v.saleId });
    expect(filas.find((f) => f.kind === 'reembolso_fallido')).toMatchObject({ refundId: fallido, saleId: v.saleId });
    expect(filas.every((f) => f.reviewedAt === null && f.reviewedBy === null && f.reviewNote === null)).toBe(true);
  });

  it('la misma causa sin revisar no se repite; ya revisada, puede volver a entrar', async () => {
    const v = await pagada();
    const causa: Causa = { kind: 'pago_de_mas', paymentId: v.paymentId, saleId: v.saleId };
    expect(await alta(causa)).toBe(true);
    expect(await alta(causa)).toBe(false); // dice si la anotó: el reloj solo escribe su frase con true (revisión del dinero, 13)
    expect(await db.select().from(moneyReview)).toHaveLength(1);
    const [f] = await db.select().from(moneyReview);
    await db.update(moneyReview).set({ reviewedBy: 'gerencia', reviewedAt: LUEGO, reviewNote: 'Se le devolvió' }).where(eq(moneyReview.id, f.id));
    expect(await alta(causa)).toBe(true);
    expect(await db.select().from(moneyReview)).toHaveLength(2);
  });

  it('nace en la transacción de su causa: si esa se deshace, no queda', async () => {
    const v = await pagada();
    await expect(
      db.transaction(async (tx) => {
        await aRevisarTx(tx, { kind: 'sin_entregar', saleLineId: v.saleLineId, saleId: v.saleId });
        throw new Error('se deshace');
      }),
    ).rejects.toThrow('se deshace');
    expect(await db.select().from(moneyReview)).toEqual([]);
  });
});

const pausa = () => new Promise((r) => setTimeout(r, 5));
/** Otro pago de la venta, del mismo monto, que entra como pago de más. */
async function pagoDeMas(v: { saleId: string; totalCents: number }) {
  const id = await pagoPendienteDePrueba(db, { saleId: v.saleId, amountCents: v.totalCents, referencia: `ch_${randomUUID().slice(0, 8)}`, now: NOW });
  await pagoEnLineaPagadoDePrueba(db, { paymentId: id, excess: true, now: NOW });
  return id;
}
const anular = (saleId: string) =>
  db.update(sale).set({ status: 'anulada', voidedAt: LUEGO, voidedBy: 'gerencia', voidKind: 'anulada', voidNote: 'Prueba' }).where(eq(sale.id, saleId));

describe('porRevisar', () => {
  it('pide ver los ingresos', async () => {
    await expect(porRevisar(db, recepcion)).rejects.toThrow(SIN_PERMISO);
    await expect(porRevisar(db, await makeEquipo(db, 'coach'))).rejects.toThrow(SIN_PERMISO);
    expect(await porRevisar(db, gerencia)).toEqual([]);
    // Cada permiso por separado (spec §14): ver los ingresos abre la lista; devolver dinero solo, no.
    expect(await porRevisar(db, await makeEquipo(db, 'recepcion', { permissions: ['caja.ingresos'] }))).toEqual([]);
    await expect(porRevisar(db, await makeEquipo(db, 'recepcion', { permissions: ['caja.reembolsar'] }))).rejects.toThrow(SIN_PERMISO);
  });

  it('de la más vieja a la más nueva, sin las ya revisadas', async () => {
    const v = await pagada();
    const w = await pagada('3');
    await alta({ kind: 'sin_entregar', saleLineId: w.saleLineId, saleId: w.saleId });
    await pausa();
    await alta({ kind: 'sin_entregar', saleLineId: v.saleLineId, saleId: v.saleId });
    await pausa();
    await alta({ kind: 'pago_de_mas', paymentId: v.paymentId, saleId: v.saleId });
    const [primera] = await db.select().from(moneyReview).where(eq(moneyReview.saleLineId, w.saleLineId));
    expect((await porRevisar(db, gerencia)).map((c) => c.renglon?.id ?? c.pago?.id)).toEqual([w.saleLineId, v.saleLineId, v.paymentId]);
    await yaLoRevise(db, gerencia, { id: primera.id, nota: 'Le dimos otra cosa' }, LUEGO);
    expect((await porRevisar(db, gerencia)).map((c) => c.kind)).toEqual(['sin_entregar', 'pago_de_mas']);
  });

  it('un pago de más enseña lo que le queda a la venta por devolver', async () => {
    const v = await pagada();
    const deMas = await pagoDeMas(v);
    await alta({ kind: 'pago_de_mas', paymentId: deMas, saleId: v.saleId });
    const [c] = await porRevisar(db, gerencia);
    expect(c).toEqual({
      id: expect.any(String),
      kind: 'pago_de_mas',
      createdAt: expect.any(Date),
      venta: {
        id: v.saleId, status: 'pagada', totalCents: 210000, alumna: { id: ana, nombre: 'Ana' },
        disponibleCents: 420000, porDevolverCents: 210000, reembolsoPendiente: false,
      },
      pago: { id: deMas, montoCents: 210000, method: 'en_linea', status: 'pagado', referencia: expect.any(String), excess: true },
      renglon: null,
      reembolso: null,
      aviso: null,
    });
  });

  it('un reembolso que no salió: si ya hay un reembolso pendiente y su reintento', async () => {
    const v = await pagada();
    const fallido = await reembolsoPasarelaDePrueba(db, { saleId: v.saleId, paymentId: v.paymentId, montoCents: 50000, status: 'fallido', now: NOW });
    await alta({ kind: 'reembolso_fallido', refundId: fallido, saleId: v.saleId });
    let [c] = await porRevisar(db, gerencia);
    // Los $500 que no salieron se le siguen debiendo a la alumna (spec §7: «lo que le queda a la venta por devolver»).
    expect(c.venta).toMatchObject({ disponibleCents: 210000, porDevolverCents: 50000, reembolsoPendiente: false });
    expect(c.reembolso).toEqual({ id: fallido, montoCents: 50000, status: 'fallido', referencia: null, reintento: null });
    const otra = await reembolsoPasarelaDePrueba(db, { saleId: v.saleId, paymentId: v.paymentId, montoCents: 50000, retryOf: fallido, now: LUEGO });
    [c] = await porRevisar(db, gerencia);
    expect(c.venta).toMatchObject({ disponibleCents: 160000, porDevolverCents: 0, reembolsoPendiente: true });
    expect(c.reembolso?.reintento).toEqual({ id: otra, status: 'pendiente' });
  });

  it('una devolución completa que no salió, o que la pasarela revirtió, en una venta pagada: todo está por devolver', async () => {
    const v = await pagada();
    // Revertida o fallida, queda `fallido` y no cuenta en lo devuelto: la venta sigue `pagada` con todo disponible.
    const fallido = await reembolsoPasarelaDePrueba(db, { saleId: v.saleId, paymentId: v.paymentId, montoCents: 210000, status: 'fallido', now: LUEGO });
    await alta({ kind: 'reembolso_fallido', refundId: fallido, saleId: v.saleId });
    const [c] = await porRevisar(db, gerencia);
    expect(c.venta).toMatchObject({ status: 'pagada', disponibleCents: 210000, porDevolverCents: 210000, reembolsoPendiente: false });
  });

  it('un reembolso sin respuesta no cuenta como otro reembolso pendiente', async () => {
    const v = await pagada();
    const callado = await reembolsoPasarelaDePrueba(db, { saleId: v.saleId, paymentId: v.paymentId, montoCents: 50000, now: NOW });
    await alta({ kind: 'reembolso_sin_respuesta', refundId: callado, saleId: v.saleId });
    const [c] = await porRevisar(db, gerencia);
    expect(c.venta).toMatchObject({ disponibleCents: 160000, porDevolverCents: 0, reembolsoPendiente: false });
  });

  it('en una venta anulada, todo lo disponible está por devolver (B3)', async () => {
    const v = await pagada();
    await anular(v.saleId);
    const fallido = await reembolsoPasarelaDePrueba(db, { saleId: v.saleId, paymentId: v.paymentId, montoCents: 210000, status: 'fallido', now: LUEGO });
    await alta({ kind: 'reembolso_fallido', refundId: fallido, saleId: v.saleId });
    const [c] = await porRevisar(db, gerencia);
    expect(c.venta).toMatchObject({ status: 'anulada', disponibleCents: 210000, porDevolverCents: 210000 });
  });

  it('un aviso: si ya se aplicó, su nota y sus intentos; si trae su pago, con su venta', async () => {
    const v = await pagada();
    const ev = await avisoGuardadoDePrueba(db, {
      tipo: 'cobro.pagado', result: 'error', attempts: 2, nextTryAt: LUEGO, paymentId: v.paymentId, note: 'Falla del programa: x', receivedAt: NOW,
    });
    await alta({ kind: 'aviso_error', gatewayEventId: ev });
    let [c] = await porRevisar(db, gerencia);
    // Su `raw` de prueba no lo lee ningún conductor: referencia y monto quedan vacíos, sin lanzar.
    expect(c.aviso).toEqual({
      id: ev, eventoId: expect.stringMatching(/^ev-/), tipo: 'cobro.pagado', result: 'error', aplicado: false, nota: 'Falla del programa: x', intentos: 2,
      recibido: NOW, referencia: null, montoCents: null,
    });
    expect(c.venta?.id).toBe(v.saleId);
    expect(c.pago?.id).toBe(v.paymentId);
    await db.update(gatewayEvent).set({ processedAt: LUEGO, result: 'aplicado', note: null }).where(eq(gatewayEvent.id, ev));
    [c] = await porRevisar(db, gerencia);
    expect(c.aviso).toMatchObject({ result: 'aplicado', aplicado: true });
  });

  it('un aviso enseña de qué cobro es: su id en la pasarela, la referencia y el monto que trae', async () => {
    const v = await pagada();
    // Una consulta del reloj (E3) guarda su aviso en `raw.lumaConsulta`; sin pago anotado, no hay venta.
    const ev = await avisoGuardadoDePrueba(db, {
      tipo: 'cobro.pagado', eventoId: `consulta:${v.paymentId}`, result: 'no_cuadra', processedAt: NOW, note: 'El monto no cuadra.', receivedAt: NOW,
      raw: { lumaConsulta: { eventoId: `consulta:${v.paymentId}`, tipo: 'cobro.pagado', referencia: 'ch_9', pagoId: v.paymentId, montoCents: 100 } },
    });
    await alta({ kind: 'aviso_no_cuadra', gatewayEventId: ev });
    const [c] = await porRevisar(db, gerencia);
    expect(c.aviso).toMatchObject({ id: ev, eventoId: `consulta:${v.paymentId}`, referencia: 'ch_9', montoCents: 100 });
    expect(c.venta).toBeNull();
  });

  it('un aviso de la pasarela con una llave `lumaConsulta` enseña lo que lee su conductor, no la llave', async () => {
    vi.stubEnv('PAYMENTS_PROVIDER', 'simulado');
    vi.stubEnv('PAGOS_SIMULADO_LLAVE', 'llave-de-prueba-del-simulado-0123456789');
    const ev = await avisoGuardadoDePrueba(db, {
      tipo: 'cobro.pagado', eventoId: 'ev-real', result: 'no_cuadra', processedAt: NOW, note: 'El monto no cuadra.', receivedAt: NOW,
      raw: { id: 'ev-real', tipo: 'cobro.pagado', ref: 'ch_real', montoCents: 5000, lumaConsulta: { referencia: 'ch_9', montoCents: 100 } },
    });
    await alta({ kind: 'aviso_no_cuadra', gatewayEventId: ev });
    const [c] = await porRevisar(db, gerencia);
    expect(c.aviso).toMatchObject({ id: ev, eventoId: 'ev-real', referencia: 'ch_real', montoCents: 5000 });
  });

  it('un renglón sin entregar enseña su porqué', async () => {
    const v = await pagada('muestra');
    await db.update(saleLine).set({ deliveryIssue: 'La clase muestra es una sola vez.' }).where(eq(saleLine.id, v.saleLineId));
    await alta({ kind: 'sin_entregar', saleLineId: v.saleLineId, saleId: v.saleId });
    const [c] = await porRevisar(db, gerencia);
    expect(c.renglon).toEqual({ id: v.saleLineId, nombre: 'Clase muestra', problema: 'La clase muestra es una sola vez.' });
  });
});

describe('yaLoRevise', () => {
  async function unaCosa() {
    const v = await pagada();
    await alta({ kind: 'pago_de_mas', paymentId: await pagoDeMas(v), saleId: v.saleId });
    return (await db.select().from(moneyReview))[0];
  }

  it('pide devolver dinero: solo Gerencia', async () => {
    const f = await unaCosa();
    await expect(yaLoRevise(db, recepcion, { id: f.id, nota: 'Listo' }, LUEGO)).rejects.toThrow(SIN_PERMISO);
    // Cada permiso por separado (spec §14): ver los ingresos no basta; devolver dinero, sí.
    await expect(yaLoRevise(db, await makeEquipo(db, 'recepcion', { permissions: ['caja.ingresos'] }), { id: f.id, nota: 'Listo' }, LUEGO)).rejects.toThrow(SIN_PERMISO);
    await yaLoRevise(db, await makeEquipo(db, 'recepcion', { permissions: ['caja.reembolsar'] }), { id: f.id, nota: 'Listo' }, LUEGO);
    expect((await db.select().from(moneyReview))[0].reviewedAt).toEqual(LUEGO);
  });

  it('la nota es obligatoria y de hasta 280 letras; lo que no existe no se encuentra', async () => {
    const f = await unaCosa();
    await expect(yaLoRevise(db, gerencia, { id: f.id, nota: '  ​ ' }, LUEGO)).rejects.toMatchObject({ message: NOTA_VACIA, field: 'nota' });
    await expect(yaLoRevise(db, gerencia, { id: f.id, nota: 'a'.repeat(281) }, LUEGO)).rejects.toMatchObject({ message: NOTA_LARGA, field: 'nota' });
    await expect(yaLoRevise(db, gerencia, { id: 'no-es-uuid', nota: 'Listo' }, LUEGO)).rejects.toThrow('No encontramos lo que buscas.');
    await expect(yaLoRevise(db, gerencia, { id: randomUUID(), nota: 'Listo' }, LUEGO)).rejects.toThrow('No encontramos lo que buscas.');
    await yaLoRevise(db, gerencia, { id: f.id, nota: 'a'.repeat(280) }, LUEGO);
  });

  it('anota quién, cuándo y su nota; dos veces no hace nada', async () => {
    const f = await unaCosa();
    await yaLoRevise(db, gerencia, { id: f.id, nota: '  Se le devolvió en caja  ' }, LUEGO);
    await yaLoRevise(db, gerencia, { id: f.id, nota: 'Otra nota' }, new Date(LUEGO.getTime() + 60_000));
    expect((await db.select().from(moneyReview))[0]).toMatchObject({ reviewedBy: gerencia.id, reviewedAt: LUEGO, reviewNote: 'Se le devolvió en caja' });
    expect(await db.select().from(auditLog).where(eq(auditLog.action, 'por_revisar.revisado'))).toMatchObject([
      { actorId: gerencia.id, entity: 'por_revisar', entityId: f.id, summary: 'Revisó un pago de más de $2,100 de Ana: Se le devolvió en caja' },
    ]);
  });

  it('un aviso en error queda cerrado: le pone processed_at y su resultado no cambia', async () => {
    const ev = await avisoGuardadoDePrueba(db, { tipo: 'cobro.pagado', result: 'error', attempts: 1, nextTryAt: LUEGO });
    await alta({ kind: 'aviso_error', gatewayEventId: ev });
    const [f] = await db.select().from(moneyReview);
    await yaLoRevise(db, gerencia, { id: f.id, nota: 'Se resolvió en el tablero de la pasarela' }, LUEGO);
    expect((await db.select().from(gatewayEvent))[0]).toMatchObject({ processedAt: LUEGO, result: 'error' });
    expect((await db.select().from(auditLog).where(eq(auditLog.action, 'por_revisar.revisado')))[0].summary).toBe(
      'Revisó el aviso de la pasarela: Se resolvió en el tablero de la pasarela',
    );
  });

  it('un aviso que ya estaba cerrado conserva su hora', async () => {
    const ev = await avisoGuardadoDePrueba(db, { tipo: 'contracargo', result: 'no_cuadra', processedAt: NOW });
    await alta({ kind: 'aviso_no_cuadra', gatewayEventId: ev });
    const [f] = await db.select().from(moneyReview);
    await yaLoRevise(db, gerencia, { id: f.id, nota: 'El banco lo resolvió' }, LUEGO);
    expect((await db.select().from(gatewayEvent))[0]).toMatchObject({ processedAt: NOW, result: 'no_cuadra' });
  });

  it('un aviso en error que el reloj ya aplicó: «Ya lo revisé» pasa y el aviso no cambia', async () => {
    const ev = await avisoGuardadoDePrueba(db, { tipo: 'cobro.pagado', result: 'error', attempts: 1, nextTryAt: LUEGO });
    await alta({ kind: 'aviso_error', gatewayEventId: ev });
    // El reloj lo aplicó antes de que Gerencia lo revisara: ya trae su hora y ya no se edita (gateway_event_inmutable).
    await db.update(gatewayEvent).set({ processedAt: NOW, result: 'aplicado', note: null }).where(eq(gatewayEvent.id, ev));
    const [f] = await db.select().from(moneyReview);
    await yaLoRevise(db, gerencia, { id: f.id, nota: 'Se aplicó solo' }, LUEGO);
    expect((await db.select().from(gatewayEvent))[0]).toMatchObject({ processedAt: NOW, result: 'aplicado' });
    expect((await db.select().from(moneyReview))[0]).toMatchObject({ reviewedAt: LUEGO, reviewNote: 'Se aplicó solo' });
  });

  it('las frases de las otras causas', async () => {
    const v = await pagada();
    const fallido = await reembolsoPasarelaDePrueba(db, { saleId: v.saleId, paymentId: v.paymentId, montoCents: 50000, status: 'fallido', now: NOW });
    const callado = await reembolsoPasarelaDePrueba(db, { saleId: v.saleId, paymentId: v.paymentId, montoCents: 30000, now: NOW });
    await alta({ kind: 'sin_entregar', saleLineId: v.saleLineId, saleId: v.saleId });
    await alta({ kind: 'reembolso_fallido', refundId: fallido, saleId: v.saleId });
    await alta({ kind: 'reembolso_sin_respuesta', refundId: callado, saleId: v.saleId });
    for (const f of await db.select().from(moneyReview)) await yaLoRevise(db, gerencia, { id: f.id, nota: 'Listo' }, LUEGO);
    const frases = (await db.select().from(auditLog).where(and(eq(auditLog.action, 'por_revisar.revisado'), eq(auditLog.entity, 'por_revisar'))))
      .map((a) => a.summary)
      .sort();
    expect(frases).toEqual(
      ['Revisó un paquete sin entregar de Ana: Listo', 'Revisó una devolución de $500 a Ana que no salió: Listo', 'Revisó una devolución de $300 a Ana sin respuesta: Listo'].sort(),
    );
  });
});

describe('cuantasPorRevisar', () => {
  it('cuenta las abiertas; sin caja.ingresos, 0 (sin lanzar)', async () => {
    const v = await pagada();
    await alta({ kind: 'pago_de_mas', paymentId: v.paymentId, saleId: v.saleId });
    expect(await cuantasPorRevisar(db, gerencia)).toBe(1);
    // El mismo permiso que la lista: con solo caja.ingresos, la cuenta y la lista dicen lo mismo.
    const soloIngresos = await makeEquipo(db, 'recepcion', { permissions: ['caja.ingresos'] });
    expect(await cuantasPorRevisar(db, soloIngresos)).toBe((await porRevisar(db, soloIngresos)).length);
    expect(await cuantasPorRevisar(db, await makeEquipo(db, 'coach'))).toBe(0);
  });
  it('las revisadas ya no cuentan', async () => {
    const v = await pagada();
    await alta({ kind: 'pago_de_mas', paymentId: v.paymentId, saleId: v.saleId });
    const [f] = await porRevisar(db, gerencia);
    await yaLoRevise(db, gerencia, { id: f.id, nota: 'Listo' }, LUEGO);
    expect(await cuantasPorRevisar(db, gerencia)).toBe(0);
  });
});
