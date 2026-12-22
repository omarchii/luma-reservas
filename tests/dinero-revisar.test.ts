import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, gatewayEvent, moneyReview, refund, sale, saleLine, teamMember, user } from '@/db/schema';
import { NOTA_LARGA, NOTA_VACIA, aRevisarTx, cuantasPorRevisar, porRevisar, yaLoRevise, yaRevisadas, type Causa } from '@/lib/dinero/revisar';
import { cancelarReciboTx, emitirReciboDevolucionTx, emitirReciboPagoTx } from '@/lib/dinero/recibo';
import { SIN_PERMISO, comoEquipo, type Equipo } from '@/lib/equipo/acceso';
import { tarjetaDe } from '@/lib/panel/por-revisar/frases';
import { at, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb, makeMember } from './helpers/db';
import { avisoGuardadoDePrueba, pagoEnLineaPagadoDePrueba, pagoPendienteDePrueba, reembolsoPasarelaDePrueba, ventaAbiertaDePrueba } from './helpers/dinero';
import { makeEquipo } from './helpers/equipo';

/*
 * «Por revisar» (spec del dinero, §7): cada cosa nace en la transacción de su causa, con su `cause_id`, y la misma causa
 * sin revisar no se repite (único parcial de A1).
 */
const NOW = at('2026-11-23', '10:00');
const LUEGO = at('2026-11-23', '12:00');
let db: Db;
let studio: Studio;
let ana: string;
let gerencia: Equipo;
let recepcion: Equipo;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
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
        disponibleCents: 420000, porDevolverCents: 210000, reembolsoPendiente: false, conRecibo: false,
      },
      pago: { id: deMas, montoCents: 210000, method: 'en_linea', status: 'pagado', referencia: expect.any(String), excess: true, devolucionOContracargo: false, devueltoCents: 0, faltaCents: 210000 },
      renglon: null,
      reembolso: null,
      aviso: null,
      // De más, pero de una venta pagada: anotarlo así es del 3d.
      sePuedeAnotarDevuelto: false,
    });
  });

  it('un reembolso que no salió: si ya hay un reembolso pendiente y su reintento', async () => {
    const v = await pagada();
    const fallido = await reembolsoPasarelaDePrueba(db, { saleId: v.saleId, paymentId: v.paymentId, montoCents: 50000, status: 'fallido', now: NOW });
    await alta({ kind: 'reembolso_fallido', refundId: fallido, saleId: v.saleId });
    let [c] = await porRevisar(db, gerencia);
    // Los $500 que no salieron se le siguen debiendo a la alumna (spec §7: «lo que le queda a la venta por devolver»).
    expect(c.venta).toMatchObject({ disponibleCents: 210000, porDevolverCents: 50000, reembolsoPendiente: false });
    // Cuándo se pidió (`created_at`): «Pedida el sábado 5…» (revisión del plan de las pantallas, 3).
    expect(c.reembolso).toEqual({ id: fallido, montoCents: 50000, status: 'fallido', referencia: null, reintento: null, pedidoEn: NOW });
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

  it('un pago de más marca si ya llegó una devolución desde Conekta o un contracargo de ese pago (revisión de Fable de T1 y T2, 1)', async () => {
    // Tres pagos de más, cada uno en su venta: uno con una devolución desde Conekta, otro con un contracargo y otro con un
    // aviso que no es ninguno de los dos (no cuenta).
    const conAviso = new Map<string, 'reembolso.externo' | 'contracargo' | 'cobro.pagado'>();
    for (const tipo of ['reembolso.externo', 'contracargo', 'cobro.pagado'] as const) {
      const v = await pagada();
      const deMas = await pagoDeMas(v);
      await alta({ kind: 'pago_de_mas', paymentId: deMas, saleId: v.saleId });
      await avisoGuardadoDePrueba(db, { tipo, result: tipo === 'cobro.pagado' ? 'ignorado' : 'no_cuadra', processedAt: NOW, paymentId: deMas });
      conAviso.set(deMas, tipo);
    }
    const cosas = await porRevisar(db, gerencia);
    expect(cosas).toHaveLength(3);
    for (const c of cosas) {
      const tipo = conAviso.get(c.pago!.id);
      expect(c.pago?.devolucionOContracargo).toBe(tipo !== 'cobro.pagado');
      // «Sobran… No se han devuelto.» ya no sería cierto: la tarjeta queda con quién, cuánto y cuándo.
      if (tipo === 'cobro.pagado') expect(tarjetaDe(c, LUEGO)?.estado?.frase).toMatch(/^Sobran /);
      else expect(tarjetaDe(c, LUEGO)).toBeNull();
    }
  });

  it('dos pagos tardíos de la misma venta cancelada: cada tarjeta dice que sobra a lo más su pago (revisión de Fable de T1 y T2, 2)', async () => {
    const v = await ventaAbiertaDePrueba(db, { studentId: ana, typeKey: '12', minutos: 30, now: NOW, pendiente: { referencia: `ch_${randomUUID().slice(0, 8)}` } });
    await db.update(sale).set({ status: 'cancelada', closedAt: NOW }).where(eq(sale.id, v.saleId));
    await pagoEnLineaPagadoDePrueba(db, { paymentId: v.paymentId!, excess: true, now: LUEGO });
    const otro = await pagoPendienteDePrueba(db, { saleId: v.saleId, amountCents: 100000, referencia: `ch_${randomUUID().slice(0, 8)}`, now: NOW });
    await pagoEnLineaPagadoDePrueba(db, { paymentId: otro, excess: true, now: LUEGO });
    await alta({ kind: 'pago_de_mas', paymentId: v.paymentId!, saleId: v.saleId });
    await alta({ kind: 'pago_de_mas', paymentId: otro, saleId: v.saleId });
    const cosas = await porRevisar(db, gerencia);
    expect(cosas.map((c) => c.venta?.porDevolverCents)).toEqual([310000, 310000]);
    const porPago = new Map(cosas.map((c) => [c.pago?.id, tarjetaDe(c, LUEGO)]));
    expect(porPago.get(v.paymentId!)).toMatchObject({ montoCents: 210000, estado: { frase: 'Sobran $2,100. No se han devuelto.' } });
    expect(porPago.get(otro)).toMatchObject({ montoCents: 100000, estado: { frase: 'Sobran $1,000. No se han devuelto.' } });
  });

  it.each(['cancelada', 'vencida'] as const)('en una venta %s con un pago de más, todo lo disponible está por devolver (como anulada)', async (como) => {
    // La compra que se cerró (otra compra, el tiempo) y cuyo pago llegó después: su venta sigue `cancelada` o `vencida` y
    // el pago queda de más (respuestas del usuario A1 y M5). Armada a mano: no espera al cambio del aviso (T1).
    const v = await ventaAbiertaDePrueba(db, { studentId: ana, typeKey: '12', minutos: 30, now: NOW, pendiente: { referencia: `ch_${randomUUID().slice(0, 8)}` } });
    await db.update(sale).set({ status: como, closedAt: NOW }).where(eq(sale.id, v.saleId));
    await pagoEnLineaPagadoDePrueba(db, { paymentId: v.paymentId!, excess: true, now: LUEGO });
    await alta({ kind: 'pago_de_mas', paymentId: v.paymentId!, saleId: v.saleId });
    const [c] = await porRevisar(db, gerencia);
    expect(c.venta).toMatchObject({ status: como, totalCents: 210000, disponibleCents: 210000, porDevolverCents: 210000 });
    expect(c.pago).toMatchObject({ id: v.paymentId, excess: true, status: 'pagado' });
  });

  it('un aviso: si ya se aplicó, su nota y sus intentos; si trae su pago, con su venta', async () => {
    const v = await pagada();
    const ev = await avisoGuardadoDePrueba(db, {
      tipo: 'cobro.pagado', result: 'error', attempts: 2, nextTryAt: LUEGO, paymentId: v.paymentId, note: 'Falla del programa: x', receivedAt: NOW,
    });
    await alta({ kind: 'aviso_error', gatewayEventId: ev });
    let [c] = await porRevisar(db, gerencia);
    // Su `raw` de prueba no lo lee ningún conductor: referencia, monto y moneda quedan vacíos, sin lanzar.
    expect(c.aviso).toEqual({
      id: ev, eventoId: expect.stringMatching(/^ev-/), tipo: 'cobro.pagado', result: 'error', aplicado: false, nota: 'Falla del programa: x', intentos: 2,
      recibido: NOW, referencia: null, montoCents: null, moneda: null, siguienteIntento: LUEGO,
    });
    expect(c.venta?.id).toBe(v.saleId);
    expect(c.pago?.id).toBe(v.paymentId);
    await db.update(gatewayEvent).set({ processedAt: LUEGO, result: 'aplicado', note: null }).where(eq(gatewayEvent.id, ev));
    [c] = await porRevisar(db, gerencia);
    expect(c.aviso).toMatchObject({ result: 'aplicado', aplicado: true });
  });

  it('un aviso sin otro intento trae siguienteIntento en null', async () => {
    const ev = await avisoGuardadoDePrueba(db, { tipo: 'contracargo', result: 'no_cuadra', processedAt: NOW });
    await alta({ kind: 'aviso_no_cuadra', gatewayEventId: ev });
    const [c] = await porRevisar(db, gerencia);
    expect(c.aviso?.siguienteIntento).toBeNull();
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
      raw: { id: 'ev-real', tipo: 'cobro.pagado', ref: 'ch_real', montoCents: 5000, moneda: 'USD', lumaConsulta: { referencia: 'ch_9', montoCents: 100, moneda: 'MXN' } },
    });
    await alta({ kind: 'aviso_no_cuadra', gatewayEventId: ev });
    const [c] = await porRevisar(db, gerencia);
    expect(c.aviso).toMatchObject({ id: ev, eventoId: 'ev-real', referencia: 'ch_real', montoCents: 5000, moneda: 'USD' });
  });

  it('un renglón sin entregar enseña su porqué', async () => {
    const v = await pagada('muestra');
    await db.update(saleLine).set({ deliveryIssue: 'La clase muestra es una sola vez.' }).where(eq(saleLine.id, v.saleLineId));
    await alta({ kind: 'sin_entregar', saleLineId: v.saleLineId, saleId: v.saleId });
    const [c] = await porRevisar(db, gerencia);
    // Con el monto de ese renglón (no el total de la venta) y si es la muestra: «Por revisar» los usa (revisión de T3, 2; R1).
    const [l] = await db.select({ total: saleLine.totalCents }).from(saleLine).where(eq(saleLine.id, v.saleLineId));
    expect(c.renglon).toEqual({ id: v.saleLineId, nombre: 'Clase muestra', problema: 'La clase muestra es una sola vez.', montoCents: l.total, muestra: true });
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

  it('si otra persona ya la revisó: «<Nombre corto> ya lo revisó.» (choque) y no cambia nada', async () => {
    const f = await unaCosa();
    const ximena = await makeEquipo(db, 'recepcion', { permissions: ['caja.reembolsar'] });
    await db.update(user).set({ name: 'Ximena López Ruiz' }).where(eq(user.id, ximena.id));
    await yaLoRevise(db, ximena, { id: f.id, nota: 'Se le devolvió en caja' }, LUEGO);
    const otraVez = yaLoRevise(db, gerencia, { id: f.id, nota: 'Otra nota' }, new Date(LUEGO.getTime() + 60_000));
    // El texto aprobado (ELECCIONES-COMPRA, respuestas del usuario, 3); `conflict` para que la hoja quite la tarjeta.
    await expect(otraVez).rejects.toMatchObject({ name: 'ConflictError', code: 'conflict', message: 'Ximena ya lo revisó.' });
    expect((await db.select().from(moneyReview))[0]).toMatchObject({ reviewedBy: ximena.id, reviewedAt: LUEGO, reviewNote: 'Se le devolvió en caja' });
    expect(await db.select().from(auditLog).where(eq(auditLog.action, 'por_revisar.revisado'))).toHaveLength(1);
  });

  it('el choque nombra a una coach por su ficha, y a Soporte como Gerencia', async () => {
    const a = await unaCosa();
    const v = await pagada('3');
    await alta({ kind: 'sin_entregar', saleLineId: v.saleLineId, saleId: v.saleId });
    const b = (await db.select().from(moneyReview).where(eq(moneyReview.kind, 'sin_entregar')))[0];
    await db.update(teamMember).set({ name: 'Mary Tere' }).where(eq(teamMember.id, studio.coachId));
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId, permissions: ['caja.reembolsar'] });
    await yaLoRevise(db, coach, { id: a.id, nota: 'Listo' }, LUEGO);
    await expect(yaLoRevise(db, gerencia, { id: a.id, nota: 'Listo' }, LUEGO)).rejects.toThrow('Mary Tere ya lo revisó.');
    const soporte = await soporteCon(['caja.reembolsar']);
    await yaLoRevise(db, soporte, { id: b.id, nota: 'Listo' }, LUEGO);
    await expect(yaLoRevise(db, gerencia, { id: b.id, nota: 'Listo' }, LUEGO)).rejects.toThrow('Gerencia ya lo revisó.');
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

/** La cuenta de Soporte (sin puesto, oculta para el estudio) con estos permisos. */
async function soporteCon(permissions: ('caja.reembolsar' | 'caja.ingresos')[]): Promise<Equipo> {
  const m = await makeMember(db, { role: null, support: true, name: 'Soporte LÜMA', permissions });
  return comoEquipo(db, { ...m, role: null });
}

describe('si la venta tiene recibo vigente («Ver la venta», T8)', () => {
  const conReciboDe = async () => Object.fromEntries((await porRevisar(db, gerencia)).map((c) => [c.venta?.id ?? 'sin venta', c.venta?.conRecibo ?? null]));

  it('sí con el recibo vigente; no sin recibo, con él cancelado o con solo el comprobante de una devolución', async () => {
    const con = await pagada();
    const sin = await pagada('3');
    const cancelado = await pagada();
    const devuelta = await pagada();
    await db.transaction(async (tx) => {
      await emitirReciboPagoTx(tx, con.saleId, NOW);
      const r = await emitirReciboPagoTx(tx, cancelado.saleId, NOW);
      await cancelarReciboTx(tx, r!.receiptId);
    });
    const refundId = await reembolsoPasarelaDePrueba(db, { saleId: devuelta.saleId, paymentId: devuelta.paymentId, montoCents: 1000, referencia: 're_1', now: NOW });
    await db.transaction(async (tx) => {
      await tx.update(refund).set({ status: 'hecho', doneAt: NOW }).where(eq(refund.id, refundId));
      await emitirReciboDevolucionTx(tx, refundId, NOW);
    });
    for (const v of [con, sin, cancelado, devuelta]) await alta({ kind: 'sin_entregar', saleLineId: v.saleLineId, saleId: v.saleId });
    await alta({ kind: 'aviso_no_cuadra', gatewayEventId: await avisoGuardadoDePrueba(db, { result: 'no_cuadra', processedAt: NOW }) });
    expect(await conReciboDe()).toEqual({ [con.saleId]: true, [sin.saleId]: false, [cancelado.saleId]: false, [devuelta.saleId]: false, 'sin venta': null });
  });

  it('también en lo ya revisado', async () => {
    const v = await pagada();
    await db.transaction((tx) => emitirReciboPagoTx(tx, v.saleId, NOW));
    await alta({ kind: 'sin_entregar', saleLineId: v.saleLineId, saleId: v.saleId });
    const [c] = await porRevisar(db, gerencia);
    await yaLoRevise(db, gerencia, { id: c.id, nota: 'Listo' }, LUEGO);
    expect((await yaRevisadas(db, gerencia, { limite: 50 })).map((r) => r.venta?.conRecibo)).toEqual([true]);
  });
});

describe('yaRevisadas', () => {
  it('pide ver los ingresos, como porRevisar', async () => {
    await expect(yaRevisadas(db, recepcion, { limite: 50 })).rejects.toThrow(SIN_PERMISO);
    await expect(yaRevisadas(db, await makeEquipo(db, 'recepcion', { permissions: ['caja.reembolsar'] }), { limite: 50 })).rejects.toThrow(SIN_PERMISO);
    expect(await yaRevisadas(db, await makeEquipo(db, 'recepcion', { permissions: ['caja.ingresos'] }), { limite: 50 })).toEqual([]);
    expect(await yaRevisadas(db, gerencia, { limite: 50 })).toEqual([]);
  });

  it('solo las revisadas, de la más reciente a la más vieja por reviewed_at, hasta el límite', async () => {
    const v = await pagada();
    const w = await pagada('3');
    await alta({ kind: 'sin_entregar', saleLineId: v.saleLineId, saleId: v.saleId });
    await pausa();
    await alta({ kind: 'sin_entregar', saleLineId: w.saleLineId, saleId: w.saleId });
    await pausa();
    await alta({ kind: 'pago_de_mas', paymentId: v.paymentId, saleId: v.saleId }); // sin revisar: no sale
    const [primera, segunda] = await porRevisar(db, gerencia);
    // La más vieja de alta se revisa al último: el orden es el de «Ya lo revisé», no el de llegada.
    await yaLoRevise(db, gerencia, { id: segunda.id, nota: 'Primero' }, LUEGO);
    await yaLoRevise(db, gerencia, { id: primera.id, nota: 'Después' }, new Date(LUEGO.getTime() + 60_000));
    const lista = await yaRevisadas(db, gerencia, { limite: 50 });
    expect(lista.map((c) => c.id)).toEqual([primera.id, segunda.id]);
    expect(lista.map((c) => c.revision.nota)).toEqual(['Después', 'Primero']);
    expect((await yaRevisadas(db, gerencia, { limite: 1 })).map((c) => c.id)).toEqual([primera.id]);
    expect((await porRevisar(db, gerencia)).map((c) => c.kind)).toEqual(['pago_de_mas']);
  });

  it('un límite no válido (NaN, negativo, cero, con decimales) usa el de siempre, sin tronar', async () => {
    const v = await pagada();
    const w = await pagada('3');
    await alta({ kind: 'sin_entregar', saleLineId: v.saleLineId, saleId: v.saleId });
    await alta({ kind: 'sin_entregar', saleLineId: w.saleLineId, saleId: w.saleId });
    for (const c of await porRevisar(db, gerencia)) await yaLoRevise(db, gerencia, { id: c.id, nota: 'Listo' }, LUEGO);
    for (const limite of [Number.NaN, -1, 0, 1.5, Number.POSITIVE_INFINITY]) {
      expect(await yaRevisadas(db, gerencia, { limite }), String(limite)).toHaveLength(2);
    }
  });

  it('trae la misma cosa que porRevisar, más quién, cuándo y su nota', async () => {
    const v = await pagada();
    const deMas = await pagoDeMas(v);
    await alta({ kind: 'pago_de_mas', paymentId: deMas, saleId: v.saleId });
    const [antes] = await porRevisar(db, gerencia);
    await db.update(user).set({ name: 'Ximena López' }).where(eq(user.id, gerencia.id));
    await yaLoRevise(db, gerencia, { id: antes.id, nota: 'Se le devolvió en caja' }, LUEGO);
    const [c] = await yaRevisadas(db, gerencia, { limite: 50 });
    expect(c).toEqual({ ...antes, revision: { nota: 'Se le devolvió en caja', porNombre: 'Ximena', en: LUEGO } });
  });

  it('quién revisó: por su ficha de coach si la tiene; Soporte firma como Gerencia', async () => {
    const v = await pagada();
    const w = await pagada('3');
    await alta({ kind: 'sin_entregar', saleLineId: v.saleLineId, saleId: v.saleId });
    await pausa();
    await alta({ kind: 'sin_entregar', saleLineId: w.saleLineId, saleId: w.saleId });
    const [a, b] = await porRevisar(db, gerencia);
    // Con tres palabras o más, la ficha da la primera (`coachShortName`), aunque la cuenta se llame de otro modo.
    await db.update(teamMember).set({ name: 'Valeria de Santiago Ruiz' }).where(eq(teamMember.id, studio.coachId));
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId, permissions: ['caja.reembolsar'] });
    await yaLoRevise(db, coach, { id: a.id, nota: 'Listo' }, LUEGO);
    await yaLoRevise(db, await soporteCon(['caja.reembolsar']), { id: b.id, nota: 'Listo' }, new Date(LUEGO.getTime() + 60_000));
    expect((await yaRevisadas(db, gerencia, { limite: 50 })).map((c) => c.revision.porNombre)).toEqual(['Gerencia', 'Valeria']);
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
