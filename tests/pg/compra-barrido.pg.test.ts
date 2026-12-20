import { and, eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { classSession, paymentHold } from '@/db/schema';
import { cancelClass } from '@/lib/booking/class-cancel';
import { moveClass } from '@/lib/booking/class-move';
import { inBookingTx, lockClasses, lockStudent } from '@/lib/booking/core';
import { sacarReformerEnTx } from '@/lib/booking/reformer-fuera';
import { apartarLugarTx } from '@/lib/compra/lugar';
import { SISTEMA, at, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { tipoId, ventaDePrueba } from '../helpers/dinero-filas';
import { startRealPostgres } from './helpers';
import { holdClass, overlapTools } from './overlap';

/* L2 del 3b con Postgres real: el estudio cambia la clase mientras alguien aparta (spec 3b §17, casos 20, 21 y 22). */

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
const apartados = (classId: string) => ctx.db.select().from(paymentHold).where(and(eq(paymentHold.classId, classId), eq(paymentHold.status, 'apartado')));

describe('el estudio cambia la clase mientras alguien aparta (spec 3b §17)', () => {
  it('caso 20: cancela la clase mientras aparta: no queda un lugar apartado en una clase cancelada', async () => {
    const clase = await makeClass(ctx.db, studio, '2026-12-22', '08:00');
    const ana = await compradora('Ana');
    const r = await overlap<unknown>(holdClass(clase), [() => apartarEn(ctx.newDb(), ana, clase, R(0)), () => cancelClass(ctx.newDb(), SISTEMA, { classId: clase }, NOW)]);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    const [c] = await ctx.db.select({ status: classSession.status }).from(classSession).where(eq(classSession.id, clase));
    expect(c.status).toBe('cancelada');
    expect(await apartados(clase)).toEqual([]);
  });

  it('caso 21: mueve la clase mientras aparta: nunca queda un lugar apartado a una hora que ella no aceptó (spec §5.7; hallazgo 17)', async () => {
    const clase = await makeClass(ctx.db, studio, '2026-12-22', '09:00');
    const ana = await compradora('Ana');
    // Ella vio la clase a las 9:00 (`vistaA`, como lo manda K2 con `vio.startsAt`).
    const vista = at('2026-12-22', '09:00');
    const r = await overlap<unknown>(holdClass(clase), [() => apartarEn(ctx.newDb(), ana, clase, R(0), vista), () => moveClass(ctx.newDb(), SISTEMA, { classId: clase, time: '09:30' }, NOW)]);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    const [c] = await ctx.db.select({ time: classSession.startsAt }).from(classSession).where(eq(classSession.id, clase));
    expect(c.time).toEqual(at('2026-12-22', '09:30'));
    // Si apartó antes, el cambio lo soltó (`clase_movida`); si llegó después, la hora ya no es la que vio y no aparta.
    expect(await apartados(clase)).toEqual([]);
    const [h] = await ctx.db.select().from(paymentHold).where(eq(paymentHold.classId, clase));
    if (h) expect(h).toMatchObject({ status: 'soltado', closeReason: 'clase_movida' });
  });

  it('caso 22: el reformer sale de uso mientras aparta: nunca un lugar apartado en un reformer fuera de uso', async () => {
    const clase = await makeClass(ctx.db, studio, '2026-12-22', '10:00');
    const ana = await compradora('Ana');
    const r = await overlap<unknown>(holdClass(clase), [
      () => apartarEn(ctx.newDb(), ana, clase, R(4)),
      () => inBookingTx(ctx.newDb(), (tx) => sacarReformerEnTx(tx, SISTEMA, R(4), NOW)),
    ]);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    const vivos = await apartados(clase);
    expect(vivos.every((h) => h.reformerId !== R(4))).toBe(true);
    expect(new Set(vivos.map((h) => h.reformerId)).size).toBe(vivos.length);
    // Si apartó antes, el lugar pasó a otro con el que tenía y por qué (T13); si llegó después, no apartó.
    for (const h of vivos) expect(h).toMatchObject({ reformerAntesId: R(4), reformerCambio: 'fuera' });
  });
});
