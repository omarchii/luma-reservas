import { and, eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { booking, studentPackage } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelClass } from '@/lib/booking/class-cancel';
import { HOLDING, balanceOf } from '@/lib/booking/core';
import { requestFreeze, resolveFreeze } from '@/lib/booking/freeze';
import { moveBooking } from '@/lib/booking/move';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { invariantesReservas } from '../helpers/invariantes-reservas';
import { startRealPostgres } from './helpers';
import { holdClass, holdStudent, overlapTools, reason } from './overlap';

/*
 * Tarea 29 del 2d con Postgres real: aceptar la pausa del primero (que mueve la fila y pasa al de adelante las clases del
 * de la fila que caen en su vencimiento nuevo) encimado de verdad con lo que ella o el estudio hacen con esas clases.
 * En cada orden: nada se traba, el resultado es el de hacerlas una después de la otra y todo cuadra.
 *
 * La alumna: A de 12 del 23 de noviembre al 23 de diciembre; B de 12 espera del 24. Pidió la pausa de A del 22 al 26 y el
 * 20 reservó el 24 con B. Aceptada, A vence el 28 y B empieza el 29.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
const NOW = at('2026-11-23', '10:00');
const EL20 = at('2026-12-20', '10:00');

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
});
afterAll(async () => ctx?.stop());

const { overlap } = overlapTools(() => ctx);
const message = (r: PromiseSettledResult<unknown>) => (reason(r) as Error | null)?.message;

const horas = new Map<string, number>();
/** Una clase ese día, cada una en su propia hora (un solo salón). */
const claseEl = (date: string) => {
  const n = horas.get(date) ?? 0;
  horas.set(date, n + 1);
  return makeClass(ctx.db, studio, date, `${String(7 + n).padStart(2, '0')}:00`);
};
const paquete = async (id: string) => {
  const [p] = await ctx.db.select({ startsOn: studentPackage.startsOn, expiresOn: studentPackage.expiresOn }).from(studentPackage).where(eq(studentPackage.id, id));
  return { ...p, saldo: await balanceOf(ctx.db, id) };
};
const enPie = (studentId: string) =>
  ctx.db
    .select({ classId: booking.classId, packageId: booking.packageId })
    .from(booking)
    .where(and(eq(booking.studentId, studentId), inArray(booking.status, HOLDING)));
const todoCuadra = async (studentId: string, now: Date) => expect(await invariantesReservas(ctx.db, studentId, now)).toEqual([]);

async function conFila(name: string) {
  const id = await makeStudent(ctx.db, name);
  const a = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
  const b = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
  const { requestId } = await requestFreeze(ctx.db, alumna(id), { studentId: id, packageId: a, fromDate: '2026-12-22', toDate: '2026-12-26', reason: 'viaje' }, NOW);
  const x24 = await claseEl('2026-12-24');
  const r24 = await book(ctx.db, alumna(id), { studentId: id, classId: x24 }, EL20);
  expect(r24.packageId).toBe(b);
  const aceptar = () => resolveFreeze(ctx.newDb(), SISTEMA, { requestId, accept: true }, EL20);
  return { id, a, b, x24, r24: r24.bookingId, aceptar };
}

describe('la pausa mueve la fila, con Postgres real (tarea 29)', () => {
  it('aceptar la pausa mientras reserva el 27 con B, en los dos órdenes: la clase del 27 queda con A y B empieza el 29', async () => {
    for (const primero of ['reservar', 'aceptar'] as const) {
      const p = await conFila(`T29a ${primero}`);
      const x27 = await claseEl('2026-12-27');
      const reservar = () => book(ctx.db, alumna(p.id), { studentId: p.id, classId: x27 }, EL20);
      const r = await overlap<unknown>(holdStudent(p.id), primero === 'reservar' ? [reservar, p.aceptar] : [p.aceptar, reservar], { inOrder: true });
      expect(r.map((v) => v.status), primero).toEqual(['fulfilled', 'fulfilled']);
      expect(await enPie(p.id), primero).toEqual([{ classId: x27, packageId: p.a }]);
      expect(await paquete(p.a), primero).toMatchObject({ expiresOn: '2026-12-28', saldo: 11 });
      expect(await paquete(p.b), primero).toMatchObject({ startsOn: '2026-12-29', expiresOn: '2027-01-28', saldo: 12 });
      await todoCuadra(p.id, EL20);
    }
  });

  it('aceptar la pausa mientras cambia su clase del 24 (con B) al 27, en los dos órdenes: o la cambia y la pausa la pasa a A, o la pausa ya la canceló', async () => {
    for (const primero of ['cambiar', 'aceptar'] as const) {
      const p = await conFila(`T29b ${primero}`);
      const x27 = await claseEl('2026-12-27');
      const cambiar = () => moveBooking(ctx.db, alumna(p.id), { studentId: p.id, bookingId: p.r24, toClassId: x27 }, EL20);
      const r = await overlap<unknown>(holdStudent(p.id), primero === 'cambiar' ? [cambiar, p.aceptar] : [p.aceptar, cambiar], { inOrder: true });
      const [rCambio, rPausa] = primero === 'cambiar' ? r : [r[1], r[0]];
      expect(rPausa.status, primero).toBe('fulfilled');
      if (primero === 'cambiar') {
        // Cambió con B (A todavía no cubría el 27) y la pausa, al aceptarse, la pasó a A.
        expect(rCambio.status).toBe('fulfilled');
        expect(await enPie(p.id)).toEqual([{ classId: x27, packageId: p.a }]);
        expect(await paquete(p.a)).toMatchObject({ saldo: 11 });
      } else {
        expect(message(rCambio)).toBe('Esta reserva ya está cancelada.');
        expect(await enPie(p.id)).toEqual([]);
        expect(await paquete(p.a)).toMatchObject({ saldo: 12 });
      }
      expect(await paquete(p.a), primero).toMatchObject({ expiresOn: '2026-12-28' });
      expect(await paquete(p.b), primero).toMatchObject({ startsOn: '2026-12-29', expiresOn: '2027-01-28', saldo: 12 });
      await todoCuadra(p.id, EL20);
    }
  });

  it('aceptar la pausa mientras el estudio cancela la clase del 27 que tenía con B, en los dos órdenes: la clase regresa una sola vez, al paquete que la tenía', async () => {
    for (const primero of ['estudio', 'aceptar'] as const) {
      const p = await conFila(`T29c ${primero}`);
      const x27 = await claseEl('2026-12-27');
      expect((await book(ctx.db, alumna(p.id), { studentId: p.id, classId: x27 }, EL20)).packageId).toBe(p.b);
      const estudio = () => cancelClass(ctx.db, SISTEMA, { classId: x27 }, EL20);
      const r = await overlap<unknown>(holdClass(x27), primero === 'estudio' ? [estudio, p.aceptar] : [p.aceptar, estudio], { inOrder: true });
      expect(r.map((v) => v.status), primero).toEqual(['fulfilled', 'fulfilled']);
      const [x] = await ctx.db.select({ status: booking.status, packageId: booking.packageId }).from(booking).where(eq(booking.classId, x27));
      // Si la pausa llegó primero, la clase ya era de A cuando el estudio la canceló, y le regresó a A.
      expect(x, primero).toEqual({ status: 'cancelada', packageId: primero === 'estudio' ? p.b : p.a });
      expect(await enPie(p.id), primero).toEqual([]);
      expect(await paquete(p.a), primero).toMatchObject({ expiresOn: '2026-12-28', saldo: 12 });
      expect(await paquete(p.b), primero).toMatchObject({ startsOn: '2026-12-29', expiresOn: '2027-01-28', saldo: 12 });
      await todoCuadra(p.id, EL20);
    }
  });
});
