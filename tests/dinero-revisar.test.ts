import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { moneyReview } from '@/db/schema';
import { aRevisarTx, type Causa } from '@/lib/dinero/revisar';
import { at, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { avisoGuardadoDePrueba, pagoEnLineaPagadoDePrueba, reembolsoPasarelaDePrueba, ventaAbiertaDePrueba } from './helpers/dinero';

/*
 * «Por revisar» (spec del dinero, §7): cada cosa nace en la transacción de su causa, con su `cause_id`, y la misma causa
 * sin revisar no se repite (único parcial de A1).
 */
const NOW = at('2026-11-23', '10:00');
const LUEGO = at('2026-11-23', '12:00');
let db: Db;
let ana: string;
beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
});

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
