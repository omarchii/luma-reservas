import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Tx } from '@/db';
import { folioCounter, sale } from '@/db/schema';
import { bloquearVentas, candadoCaja } from '@/lib/dinero/candados';
import { formatoFolio } from '@/lib/dinero/folio';
import { siguienteFolioTx } from '@/lib/dinero/folios';
import { emitirReciboPagoTx } from '@/lib/dinero/recibo';
import { DEFAULT_REGLAS_DINERO } from '@/lib/dinero/reglas';
import { at, makeStudent, makeStudio } from '../helpers/booking';
import { pagoPendienteDePrueba, ventaAbiertaDePrueba, ventaDeCajaDePrueba } from '../helpers/dinero';
import { startRealPostgres } from './helpers';
import { overlapTools, reason } from './overlap';

/*
 * D1 con Postgres real (spec §9 y §18): el candado de caja (carrera 8), ventas en orden y con FOR NO KEY UPDATE (I1) y el
 * folio con dos a la vez (carrera 16).
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let ana: string;
const NOW = at('2026-11-23', '10:00');

beforeAll(async () => {
  ctx = await startRealPostgres();
  await makeStudio(ctx.db);
  ana = await makeStudent(ctx.db, 'Ana');
});
afterEach(async () => ctx.closeExtras());
afterAll(async () => ctx?.stop());

const { lockWaiters, overlap } = overlapTools(() => ctx);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Otra conexión toma algo y lo tiene hasta `soltar()`. */
function tener(hold: (tx: Tx) => Promise<unknown>) {
  let suelta!: () => void;
  const puerta = new Promise<void>((r) => (suelta = r));
  let listo!: () => void;
  const tomado = new Promise<void>((r) => (listo = r));
  const fin = ctx.newDb().transaction(async (tx) => {
    await hold(tx);
    listo();
    await puerta;
  });
  return { tomado, soltar: async () => { suelta(); await fin; } };
}

/** 'pasó' si `op` termina antes de 3 s (no esperó a nadie); si no, 'esperó'. */
const sinEsperar = (op: Promise<unknown>) => Promise.race([op.then(() => 'pasó' as const), sleep(3000).then(() => 'esperó' as const)]);

describe('el candado de caja (spec §9, carrera 8)', () => {
  it('dos cobros a la vez no se esperan (compartido)', async () => {
    const a = tener((tx) => candadoCaja(tx, 'compartido'));
    await a.tomado;
    const b = ctx.newDb().transaction((tx) => candadoCaja(tx, 'compartido'));
    // Se suelta aunque falle: si no, la otra conexión se queda con el candado y el archivo no termina.
    try {
      expect(await sinEsperar(b)).toBe('pasó');
    } finally {
      await a.soltar();
    }
  });

  it('el corte espera a los cobros en curso, y los que llegan después esperan al corte', async () => {
    const orden: string[] = [];
    const r = await overlap(
      (tx) => candadoCaja(tx, 'compartido'),
      [
        () => ctx.newDb().transaction(async (tx) => { await candadoCaja(tx, 'exclusivo'); orden.push('corte'); }),
        () => ctx.newDb().transaction(async (tx) => { await candadoCaja(tx, 'compartido'); orden.push('cobro'); }),
      ],
      { inOrder: true },
    );
    expect(r.map(reason)).toEqual([null, null]);
    expect(orden).toEqual(['corte', 'cobro']);
  });
});

describe('ventas: FOR NO KEY UPDATE y de menor a mayor (spec §9, I1)', () => {
  it('bloquear una venta no frena las altas que apuntan a ella (un pago nuevo)', async () => {
    const v = await ventaAbiertaDePrueba(ctx.db, { studentId: ana, typeKey: '12', minutos: 30, now: NOW });
    const a = tener((tx) => bloquearVentas(tx, [v.saleId]));
    await a.tomado;
    const alta = pagoPendienteDePrueba(ctx.newDb(), { saleId: v.saleId, amountCents: v.totalCents, now: NOW });
    // Se suelta aunque falle: si no, la otra conexión se queda con el candado y el archivo no termina.
    try {
      expect(await sinEsperar(alta)).toBe('pasó');
    } finally {
      await a.soltar();
    }
  });

  it('dos operaciones con las mismas ventas en distinto orden no se trancan: las dos bloquean de menor a mayor', async () => {
    const v1 = await ventaAbiertaDePrueba(ctx.db, { studentId: ana, typeKey: '12', minutos: 30, now: NOW });
    const v2 = await ventaAbiertaDePrueba(ctx.db, { studentId: ana, typeKey: '3', minutos: 30, now: NOW });
    const [menor, mayor] = [v1.saleId, v2.saleId].sort();
    // La primera en formarse pide [menor, mayor]; la segunda, [mayor, menor]. Sin ordenar, la segunda tomaría `mayor` y
    // esperaría `menor` mientras la primera, con `menor`, esperaría `mayor`: Postgres cortaría una (40P01).
    const r = await overlap(
      (tx) => tx.select({ id: sale.id }).from(sale).where(eq(sale.id, menor)).for('no key update'),
      [
        () => ctx.newDb().transaction((tx) => bloquearVentas(tx, [menor, mayor])),
        () => ctx.newDb().transaction((tx) => bloquearVentas(tx, [mayor, menor])),
      ],
      { inOrder: true },
    );
    expect(r.map(reason)).toEqual([null, null]);
    for (const x of r) if (x.status === 'fulfilled') expect([...x.value.keys()]).toEqual([menor, mayor]);
  });
});

describe('el folio con dos a la vez (spec §10, carrera 16)', () => {
  it('el segundo espera; si el primero se deshace, el segundo toma su número: sin huecos ni repetidos', async () => {
    const [antes] = await ctx.db.select({ n: folioCounter.nextNumber }).from(folioCounter).where(eq(folioCounter.kind, 'devolucion'));
    const n = antes?.n ?? 1;
    let suelta!: () => void;
    const puerta = new Promise<void>((r) => (suelta = r));
    let listo!: () => void;
    const tomado = new Promise<void>((r) => (listo = r));
    const primero = ctx.newDb().transaction(async (tx) => {
      expect((await siguienteFolioTx(tx, 'devolucion', DEFAULT_REGLAS_DINERO)).number).toBe(n);
      listo();
      await puerta;
      throw new Error('se deshace');
    });
    await tomado;
    const segundo = ctx.newDb().transaction((tx) => siguienteFolioTx(tx, 'devolucion', DEFAULT_REGLAS_DINERO));
    await lockWaiters(1);
    suelta();
    await expect(primero).rejects.toThrow('se deshace');
    expect((await segundo).number).toBe(n);
    expect((await ctx.db.transaction((tx) => siguienteFolioTx(tx, 'devolucion', DEFAULT_REGLAS_DINERO))).number).toBe(n + 1);
  });

  it('dos recibos a la vez y los dos se confirman: L-n y L-(n+1), en el orden en que pidieron folio, sin repetir (revisión del dinero 2, 5)', async () => {
    const a = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '3', now: NOW });
    const b = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '3', now: NOW });
    // La fila del contador ya está confirmada antes de la carrera; si no, el segundo esperaría al primero desde el alta de
    // la fila y un código que lee y luego escribe pasaría igual.
    await ctx.db.insert(folioCounter).values({ kind: 'pago', nextNumber: 1 }).onConflictDoNothing({ target: folioCounter.kind });
    const [antes] = await ctx.db.select({ n: folioCounter.nextNumber }).from(folioCounter).where(eq(folioCounter.kind, 'pago'));
    const n = antes.n;
    let suelta!: () => void;
    const puerta = new Promise<void>((r) => (suelta = r));
    let listo!: () => void;
    const tomado = new Promise<void>((r) => (listo = r));
    const primero = ctx.newDb().transaction(async (tx) => {
      const r = await emitirReciboPagoTx(tx, a.saleId, NOW);
      listo();
      await puerta;
      return r;
    });
    await tomado;
    const segundo = ctx.newDb().transaction((tx) => emitirReciboPagoTx(tx, b.saleId, NOW));
    await lockWaiters(1);
    suelta();
    expect((await primero)?.folio).toBe(formatoFolio('L-', n));
    expect((await segundo)?.folio).toBe(formatoFolio('L-', n + 1));
    const [despues] = await ctx.db.select({ n: folioCounter.nextNumber }).from(folioCounter).where(eq(folioCounter.kind, 'pago'));
    expect(despues.n).toBe(n + 2);
  });
});
