import { and, eq, inArray } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, paymentHold } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { inBookingTx, lockClasses, lockStudent } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { apartarLugarTx, cerrarLugarTx, usarLugarTx } from '@/lib/compra/lugar';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { tipoId, ventaDePrueba } from '../helpers/dinero-filas';
import { startRealPostgres } from './helpers';
import { holdClass, overlapTools, reason } from './overlap';

/*
 * L1 del 3b con Postgres real: las carreras del lugar apartado (spec 3b §17, casos 12, 13 y la parte del lugar del 14, y
 * el «una vez» del 23). La clase bloqueada por otra conexión obliga a que las operaciones se encimen de verdad.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
let tipo: string;
const NOW = at('2026-12-21', '10:00');
const R = (i: number) => studio.reformers[i].id;

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
  tipo = await tipoId(ctx.db, '12');
});
afterEach(async () => ctx.closeExtras());
afterAll(async () => ctx?.stop());

const { overlap } = overlapTools(() => ctx);

async function compradora(nombre: string) {
  const studentId = await makeStudent(ctx.db, nombre);
  const { saleId } = await ctx.db.transaction((tx) => ventaDePrueba(tx, { studentId, typeId: tipo, status: 'abierta' }));
  return { studentId, saleId };
}
const apartarEn = (db: Db, c: { studentId: string; saleId: string }, classId: string, reformerId: string, vistaA?: Date) =>
  inBookingTx(db, async (tx) => {
    const cls = (await lockClasses(tx, [classId])).get(classId)!;
    await lockStudent(tx, c.studentId);
    return apartarLugarTx(tx, { ...c, classId, reformerId, minutosApartado: 10, vistaA: vistaA ?? cls.startsAt }, NOW);
  });
const apartadosEn = async (classId: string, reformerId: string) =>
  ctx.db.select().from(paymentHold).where(and(eq(paymentHold.classId, classId), eq(paymentHold.reformerId, reformerId), eq(paymentHold.status, 'apartado')));

describe('el lugar apartado con dos a la vez (spec 3b §17)', () => {
  it('caso 12: dos alumnas tocan «Continuar» por el mismo reformer: una lo aparta, la otra sabe antes de la tarjeta', async () => {
    const clase = await makeClass(ctx.db, studio, '2026-12-22', '08:00');
    const [ana, bety] = [await compradora('Ana'), await compradora('Bety')];
    const r = await overlap(holdClass(clase), [() => apartarEn(ctx.newDb(), ana, clase, R(0)), () => apartarEn(ctx.newDb(), bety, clase, R(0))]);
    expect(r.every((x) => x.status === 'fulfilled')).toBe(true);
    const valores = r.map((x) => (x.status === 'fulfilled' ? x.value : undefined));
    expect(valores.filter((v) => v !== null)).toHaveLength(1);
    expect(await apartadosEn(clase, R(0))).toHaveLength(1);
  });

  it('caso 13: una lo aparta mientras otra lo reserva con su paquete: solo una', async () => {
    const clase = await makeClass(ctx.db, studio, '2026-12-22', '09:00');
    const ana = await compradora('Ana');
    const cris = await makeStudent(ctx.db, 'Cris');
    await grantPackage(ctx.db, SISTEMA, { studentId: cris, typeKey: '12' }, NOW);
    const r = await overlap<unknown>(holdClass(clase), [
      () => apartarEn(ctx.newDb(), ana, clase, R(0)),
      () => book(ctx.newDb(), alumna(cris), { studentId: cris, classId: clase, reformerId: R(0) }, NOW),
    ]);
    const reservas = await ctx.db.select().from(booking).where(and(eq(booking.classId, clase), eq(booking.reformerId, R(0)), inArray(booking.status, ['reservada'])));
    expect(reservas.length + (await apartadosEn(clase, R(0))).length).toBe(1);
    if (reservas.length === 1) expect(r[0]).toEqual({ status: 'fulfilled', value: null });
    else expect(String(reason(r[1]))).toContain('Alguien acaba de tomar ese lugar.');
  });

  it('caso 14, el lugar: paga en el último segundo y el reloj lo suelta en ese momento: gana uno solo', async () => {
    const clase = await makeClass(ctx.db, studio, '2026-12-22', '10:00');
    const ana = await compradora('Ana');
    const pkg = await grantPackage(ctx.db, SISTEMA, { studentId: ana.studentId, typeKey: '12' }, NOW);
    const h = await apartarEn(ctx.db, ana, clase, R(0));
    const vence = new Date(h!.expiresAt.getTime());
    const r = await overlap(holdClass(clase), [
      () => inBookingTx(ctx.newDb(), (tx) => cerrarLugarTx(tx, h!.id, { status: 'vencido', reason: 'tiempo', ofrecer: true }, vence)),
      () =>
        inBookingTx(ctx.newDb(), async (tx) => {
          await lockClasses(tx, [clase]);
          await lockStudent(tx, ana.studentId);
          const [b] = await tx.insert(booking).values({ studentId: ana.studentId, classId: clase, reformerId: R(0), packageId: pkg, createdAt: vence, updatedAt: vence }).returning({ id: booking.id });
          await usarLugarTx(tx, h!.id, b.id, vence);
          return true;
        }),
    ]);
    const [final] = await ctx.db.select().from(paymentHold).where(eq(paymentHold.id, h!.id));
    if (final.status === 'usado') expect(r[0]).toEqual({ status: 'fulfilled', value: false });
    else {
      expect(final.status).toBe('vencido');
      expect(String(reason(r[1]))).toContain('ya no está apartado');
      expect(await ctx.db.select().from(booking).where(eq(booking.classId, clase))).toEqual([]);
    }
  });

  it('caso 23, una vez: dos cierres a la vez, solo uno cierra', async () => {
    const clase = await makeClass(ctx.db, studio, '2026-12-22', '11:00');
    const h = await apartarEn(ctx.db, await compradora('Dani'), clase, R(0));
    const cierre = { status: 'vencido' as const, reason: 'tiempo' as const, ofrecer: true };
    const r = await overlap(holdClass(clase), [
      () => inBookingTx(ctx.newDb(), (tx) => cerrarLugarTx(tx, h!.id, cierre, NOW)),
      () => inBookingTx(ctx.newDb(), (tx) => cerrarLugarTx(tx, h!.id, cierre, NOW)),
    ]);
    expect(r.map((x) => (x.status === 'fulfilled' ? x.value : 'error')).sort()).toEqual([false, true]);
  });
});
