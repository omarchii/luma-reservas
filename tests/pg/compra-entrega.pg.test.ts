import { and, eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { booking, paymentHold, student, studentPackage } from '@/db/schema';
import { book, bookTx } from '@/lib/booking/book';
import { cancelClass } from '@/lib/booking/class-cancel';
import { ClassFullError, inBookingTx } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { compraDePrueba, pagarCompraDePrueba } from '../helpers/compra';
import { startRealPostgres } from './helpers';
import { holdClass, overlapTools, reason } from './overlap';

/* Spec 3b, §17, casos 13 y 20, de verdad en Postgres; y el orden de candados de la entrega (spec 3, §9). */
let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
});
afterEach(async () => ctx.closeExtras());
afterAll(async () => ctx?.stop());
const { conCambioEnMedio, overlap } = overlapTools(() => ctx);
const NOW = at('2026-11-23', '10:00');
const min = (n: number) => new Date(NOW.getTime() + n * 60_000);

async function preparar(dia: string) {
  const ana = await makeStudent(ctx.db, 'Ana');
  const clase = await makeClass(ctx.db, studio, dia, '08:00');
  // Todos los reformers ocupados menos el último, el que ella aparta. `fillClass` llena los 5, así que se reserva a mano.
  const libre = studio.reformers[studio.reformers.length - 1].id;
  for (const r of studio.reformers.slice(0, -1)) {
    const otra = await makeStudent(ctx.db, `Llena ${r.number}`);
    await grantPackage(ctx.db, SISTEMA, { studentId: otra, typeKey: '12' }, NOW);
    await book(ctx.db, alumna(otra), { studentId: otra, classId: clase, reformerId: r.id }, NOW);
  }
  const c = await compraDePrueba(ctx.db, { studentId: ana, classId: clase, reformerId: libre, now: NOW });
  // El cobro confirmado (revisión, hallazgo 5): con `confirmado: null`, `cobroPagadoTx` lanza y la carrera no se prueba.
  const pagar = () => pagarCompraDePrueba(ctx.newDb(), c, min(2), min(2));
  return { ana, clase, libre, c, pagar };
}

describe('la entrega en línea contra otras a la vez', () => {
  it('toma la clase antes que la alumna (spec 3, §9)', async () => {
    const { ana, clase, pagar } = await preparar('2026-11-24');
    let esperas: string[] = [];
    let alumnaLibre: unknown = 'sin probar';
    const r = await conCambioEnMedio<unknown>(
      holdClass(clase),
      [pagar],
      async () => {
        const q = await ctx.db.execute(sql`select query from pg_stat_activity where wait_event_type = 'Lock' and datname = current_database()`);
        esperas = (q.rows as { query: string }[]).map((x) => (x.query.includes('"class_session"') ? 'clase' : x.query.includes('"student"') ? 'alumna' : x.query));
        // Mientras el cobro espera la clase, la alumna sigue libre: si el cobro la hubiera bloqueado antes (y esperara la
        // clase más adelante, en la reserva), `nowait` fallaría aquí (revisión de N1, hallazgo 1).
        alumnaLibre = await ctx
          .newDb()
          .transaction((tx) => tx.select({ id: student.id }).from(student).where(eq(student.id, ana)).for('update', { noWait: true }))
          .then(
            () => true,
            (e: unknown) => e,
          );
      },
      [],
    );
    expect(esperas).toEqual(['clase']);
    expect(alumnaLibre).toBe(true);
    expect(r.map(reason)).toEqual([null]);
  });

  it.each([
    ['gana el cobro', true],
    ['gana Bea', false],
  ] as const)('caso 13: ella paga su lugar apartado mientras otra reserva la misma clase (%s): una sola se queda el lugar, y es ella', async (_, cobroPrimero) => {
    const { ana, clase, libre, pagar } = await preparar(cobroPrimero ? '2026-11-25' : '2026-11-28');
    const bea = await makeStudent(ctx.db, 'Bea');
    // Con paquete (revisión, hallazgo 35): sin él, Bea fallaría por crédito y la prueba no diría nada del lugar.
    await grantPackage(ctx.db, SISTEMA, { studentId: bea, typeKey: '12' }, NOW);
    const otra = () => inBookingTx(ctx.newDb(), (tx) => bookTx(tx, alumna(bea), { studentId: bea, classId: clase }, min(2)));
    const r = await overlap<unknown>(holdClass(clase), cobroPrimero ? [pagar, otra] : [otra, pagar], { inOrder: true });
    // Gane quien gane el candado, a Bea le dice que no hay lugar: antes, porque el lugar apartado cuenta como ocupado (L1);
    // después, porque Ana ya reservó.
    expect(r.map(reason)).toEqual(cobroPrimero ? [null, expect.any(ClassFullError)] : [expect.any(ClassFullError), null]);
    expect(await ctx.db.select({ studentId: booking.studentId, reformerId: booking.reformerId }).from(booking).where(eq(booking.classId, clase))).toContainEqual({ studentId: ana, reformerId: libre });
  });

  it.each([
    ['gana el cobro', true],
    ['gana la cancelación', false],
  ] as const)('caso 20: el estudio cancela la clase mientras paga (%s): paquete sí, reserva vigente no', async (_, cobroPrimero) => {
    const { ana, clase, c, pagar } = await preparar(cobroPrimero ? '2026-11-26' : '2026-11-27');
    const cancelar = () => cancelClass(ctx.newDb(), SISTEMA, { classId: clase }, min(2));
    const r = await overlap<unknown>(holdClass(clase), cobroPrimero ? [pagar, cancelar] : [cancelar, pagar], { inOrder: true });
    expect(r.map(reason)).toEqual([null, null]);
    // Si gana el cobro, reserva y la cancelación se la cancela (queda `cancelada`, no se borra).
    expect(await ctx.db.select().from(booking).where(and(eq(booking.studentId, ana), eq(booking.status, 'reservada')))).toEqual([]);
    expect(await ctx.db.select().from(studentPackage).where(eq(studentPackage.studentId, ana))).toHaveLength(1);
    const [h] = await ctx.db.select({ status: paymentHold.status }).from(paymentHold).where(eq(paymentHold.id, c.holdId!));
    expect(h.status).not.toBe('apartado');
  });
});
