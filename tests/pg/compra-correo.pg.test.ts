import { and, eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { receipt, sale } from '@/db/schema';
import { APARTADO_CORREO_MIN, mandarRecibosPendientes, type ArmarCorreoRecibo } from '@/lib/compra/correo-recibo';
import { cancelarReciboTx } from '@/lib/dinero/recibo';
import { at, makeStudent, makeStudio } from '../helpers/booking';
import { compraDePrueba, pagarCompraDePrueba } from '../helpers/compra';
import { startRealPostgres } from './helpers';

/*
 * N3 del 3b con Postgres real: el correo del recibo toma su fila con `FOR NO KEY UPDATE SKIP LOCKED` (spec 3b §8; cambios
 * al contrato, 9) y la aparta en una transacción corta; el correo sale fuera (decisión 8 de la sesión). Con dos vueltas del
 * reloj a la vez, la segunda se salta el recibo que la primera está mandando, y mientras se manda nada queda bloqueado.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
const NOW = at('2026-11-23', '10:00');

beforeAll(async () => {
  ctx = await startRealPostgres();
  await makeStudio(ctx.db);
});
afterEach(async () => ctx.closeExtras());
afterAll(async () => ctx?.stop());

async function pagadaEnLinea(studentId: string, cuando: Date, base: Db) {
  const c = await compraDePrueba(base, { studentId, typeKey: '12', now: cuando });
  expect(await pagarCompraDePrueba(base, c, cuando)).toMatchObject({ result: 'aplicado' });
  return c;
}
const armar: ArmarCorreoRecibo = ({ snapshot, liga, correo }) => ({ to: correo, subject: snapshot.folio, text: liga, html: liga });

describe('el correo del recibo con dos vueltas a la vez (spec 3b §8)', () => {
  it('SKIP LOCKED: con dos vueltas a la vez, el recibo sale una sola vez', async () => {
    await pagadaEnLinea(await makeStudent(ctx.db, 'Ana'), NOW, ctx.db);
    let soltar!: () => void;
    const espera = new Promise<void>((r) => (soltar = r));
    const enviados: string[] = [];
    const primero = mandarRecibosPendientes(ctx.newDb(), NOW, {
      armar,
      enviar: async (m) => {
        enviados.push(m.to);
        await espera;
      },
    });
    await vi.waitFor(() => expect(enviados).toHaveLength(1));
    expect(
      await mandarRecibosPendientes(ctx.newDb(), NOW, {
        armar,
        enviar: async (m) => {
          enviados.push(m.to);
        },
      }),
    ).toEqual({ mandados: 0, fallidos: 0 });
    soltar();
    expect(await primero).toEqual({ mandados: 1, fallidos: 0 });
    expect(enviados).toHaveLength(1);
    // Ya guardado: una tercera vuelta tampoco lo manda.
    expect(await mandarRecibosPendientes(ctx.newDb(), NOW, { armar, enviar: async () => {} })).toEqual({ mandados: 0, fallidos: 0 });
  });
  it('mientras se manda, nada queda tomado: otra transacción bloquea el recibo y su venta sin esperar (y lo puede cancelar)', async () => {
    const c = await pagadaEnLinea(await makeStudent(ctx.db, 'Bea'), NOW, ctx.db);
    let soltar!: () => void;
    const espera = new Promise<void>((r) => (soltar = r));
    let enviados = 0;
    const vuelta = mandarRecibosPendientes(ctx.newDb(), NOW, {
      armar,
      enviar: async () => {
        enviados++;
        await espera;
      },
    });
    await vi.waitFor(() => expect(enviados).toBe(1));
    // Como lo haría Anular del 3c a media entrega: NOWAIT lanza si la fila estuviera tomada.
    await ctx.newDb().transaction(async (tx) => {
      await tx.select({ id: sale.id }).from(sale).where(eq(sale.id, c.saleId)).for('update', { noWait: true });
      const [r] = await tx
        .select({ id: receipt.id, intentos: receipt.emailAttempts, siguiente: receipt.emailNextTryAt })
        .from(receipt)
        .where(and(eq(receipt.saleId, c.saleId), eq(receipt.kind, 'pago')))
        .for('update', { noWait: true });
      // Apartado: el intento ya contado y su siguiente hora adelante.
      expect(r).toMatchObject({ intentos: 1, siguiente: new Date(NOW.getTime() + APARTADO_CORREO_MIN * 60_000) });
      await cancelarReciboTx(tx, r.id);
    });
    soltar();
    expect(await vuelta).toEqual({ mandados: 1, fallidos: 0 });
    const [r] = await ctx.db
      .select({ status: receipt.status, mandado: receipt.emailedAt, intentos: receipt.emailAttempts })
      .from(receipt)
      .where(and(eq(receipt.saleId, c.saleId), eq(receipt.kind, 'pago')));
    expect(r).toEqual({ status: 'cancelado', mandado: NOW, intentos: 1 });
    expect(enviados).toBe(1);
  });
});
