import { and, eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { booking, waitlistEntry } from '@/db/schema';
import { salirDeLista, tomarLugar, type SalirResult, type TomarResult } from '@/lib/alumna/espera';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { ClassFullError, HOLDING, NoCreditError, balanceOf } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { NotInListError, joinWaitlist } from '@/lib/booking/waitlist';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { startRealPostgres } from './helpers';
import { holdClass, holdStudent, overlapTools, reason } from './overlap';

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
const NOW = at('2026-11-23', '10:00');
/** Cuando se libera el lugar: más de 6 horas antes de cualquier clase de abajo, así que cancelar es a tiempo y va por turnos. */
const T = new Date(NOW.getTime() + 60 * 60_000);

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
});
afterAll(async () => ctx?.stop());

const { overlap } = overlapTools(() => ctx);

/** Cada clase en su propia hora (un solo salón por hora): seis por día, de 8:00 a 18:00 cada dos horas. */
let n = 0;
const nextSlot = () => ({ date: `2026-11-${String(24 + Math.floor(n / 6)).padStart(2, '0')}`, time: `${String(8 + (n++ % 6) * 2).padStart(2, '0')}:00` });

async function withPackage(name: string, typeKey = '12') {
  const id = await makeStudent(ctx.db, name);
  const pkg = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey }, NOW);
  return { id, pkg };
}

/** Una clase llena con la alumna en la fila (y las que se pidan detrás); al cancelar la primera, el lugar se le ofrece. */
async function conOferta(quien: { id: string }, detras: { id: string }[] = []) {
  const { date, time } = nextSlot();
  const cls = await makeClass(ctx.db, studio, date, time);
  const llena = await fillClass(ctx.db, cls, NOW);
  const { entryId } = await joinWaitlist(ctx.db, alumna(quien.id), { studentId: quien.id, classId: cls }, NOW);
  for (const d of detras) await joinWaitlist(ctx.db, alumna(d.id), { studentId: d.id, classId: cls }, NOW);
  await cancelBooking(ctx.db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId }, T);
  return { cls, date, entryId, reformerNumber: llena[0].reformerNumber };
}

const reservadas = (studentId: string, classId: string) =>
  ctx.db
    .select()
    .from(booking)
    .where(and(eq(booking.classId, classId), eq(booking.studentId, studentId), eq(booking.status, 'reservada')));
const filaDe = async (entryId: string) => (await ctx.db.select().from(waitlistEntry).where(eq(waitlistEntry.id, entryId)))[0];
const filaDeAlumna = async (classId: string, studentId: string) =>
  (
    await ctx.db
      .select()
      .from(waitlistEntry)
      .where(and(eq(waitlistEntry.classId, classId), eq(waitlistEntry.studentId, studentId)))
  )[0];
/** Sus reservas que siguen ocupando lugar en esa clase (`HOLDING`: reservada, tomada o falta). */
const vivas = (studentId: string, classId: string) =>
  ctx.db
    .select()
    .from(booking)
    .where(and(eq(booking.classId, classId), eq(booking.studentId, studentId), inArray(booking.status, HOLDING)));

describe('la lista de espera, con Postgres real', () => {
  it('dos toques a la vez en «Tomar mi lugar»: una reserva, una clase descontada, y los dos dicen hecho', async () => {
    const a = await withPackage('E1');
    const o = await conOferta(a);
    const r = await overlap<TomarResult>(holdClass(o.cls), [() => tomarLugar(ctx.db, a.id, { entryId: o.entryId }, T), () => tomarLugar(ctx.newDb(), a.id, { entryId: o.entryId }, T)]);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    for (const x of r) expect((x as PromiseFulfilledResult<TomarResult>).value).toEqual({ kind: 'hecha', classId: o.cls, reformerNumber: o.reformerNumber });
    expect(await reservadas(a.id, o.cls)).toHaveLength(1);
    expect(await balanceOf(ctx.db, a.pkg)).toBe(11);
  });

  it('toma el lugar con su última clase mientras reserva otra a la vez: solo una la usa y el saldo no baja de cero', async () => {
    const a = await withPackage('E2', 'muestra');
    const o = await conOferta(a);
    const s = nextSlot();
    const otra = await makeClass(ctx.db, studio, s.date, s.time);
    const r = await overlap<unknown>(holdStudent(a.id), [() => tomarLugar(ctx.db, a.id, { entryId: o.entryId }, T), () => book(ctx.newDb(), alumna(a.id), { studentId: a.id, classId: otra }, T)]);
    expect(r[0].status).toBe('fulfilled');
    const tomar = (r[0] as PromiseFulfilledResult<TomarResult>).value;
    if (tomar.kind === 'hecha') {
      expect(reason(r[1])).toBeInstanceOf(NoCreditError);
    } else {
      expect(tomar.kind).toBe('sin_clase');
      expect(r[1].status).toBe('fulfilled');
    }
    expect((await reservadas(a.id, o.cls)).length + (await reservadas(a.id, otra)).length).toBe(1);
    expect(await balanceOf(ctx.db, a.pkg)).toBe(0);
  });

  it('«Tomar» llega antes que «No lo quiero» (dos aparatos): tomó el lugar y salir se lo dice sin soltarlo', async () => {
    const a = await withPackage('E3');
    const b = await withPackage('B3');
    const o = await conOferta(a, [b]);
    const r = await overlap<unknown>(holdClass(o.cls), [() => tomarLugar(ctx.db, a.id, { entryId: o.entryId }, T), () => salirDeLista(ctx.newDb(), a.id, { entryId: o.entryId }, T)], { inOrder: true });
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    expect((r[1] as PromiseFulfilledResult<SalirResult>).value).toEqual({ kind: 'ya_tomado', classId: o.cls, reformerNumber: o.reformerNumber });
    expect((await filaDe(o.entryId)).status).toBe('aceptada');
    expect(await reservadas(a.id, o.cls)).toHaveLength(1);
    expect(await balanceOf(ctx.db, a.pkg)).toBe(11);
    // No se soltó nada: B sigue esperando.
    expect((await filaDeAlumna(o.cls, b.id)).status).toBe('esperando');
  });

  it('«No lo quiero» llega antes que «Tomar»: el lugar pasó a la siguiente y no se descontó nada', async () => {
    const a = await withPackage('E4');
    const b = await withPackage('B4');
    const o = await conOferta(a, [b]);
    const r = await overlap<unknown>(holdClass(o.cls), [() => salirDeLista(ctx.db, a.id, { entryId: o.entryId }, T), () => tomarLugar(ctx.newDb(), a.id, { entryId: o.entryId }, T)], { inOrder: true });
    expect(r[0].status).toBe('fulfilled');
    expect(reason(r[1])).toBeInstanceOf(NotInListError);
    expect((await filaDe(o.entryId)).status).toBe('retirada');
    expect(await reservadas(a.id, o.cls)).toHaveLength(0);
    expect(await balanceOf(ctx.db, a.pkg)).toBe(12);
    expect((await filaDeAlumna(o.cls, b.id)).status).toBe('ofrecida');
  });

  it('para todas: dos de la lista reservan a la vez el único lugar; una lo toma y la otra ve la clase llena', async () => {
    const a = await withPackage('E5');
    const b = await withPackage('B5');
    const { date, time } = nextSlot();
    const cls = await makeClass(ctx.db, studio, date, time);
    const llena = await fillClass(ctx.db, cls, NOW);
    for (const x of [a, b]) await joinWaitlist(ctx.db, alumna(x.id), { studentId: x.id, classId: cls }, NOW);
    // Media hora antes: ya es para todas (lectura 17). Se cancela tarde y nadie aparta el lugar.
    const casi = new Date(at(date, time).getTime() - 30 * 60_000);
    await cancelBooking(ctx.db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId, expected: 'tarde' }, casi);
    // Para todas: a ninguna se le apartó el lugar por turnos.
    for (const x of [a, b]) expect((await filaDeAlumna(cls, x.id)).status).toBe('esperando');
    const r = await overlap<unknown>(holdClass(cls), [() => book(ctx.db, alumna(a.id), { studentId: a.id, classId: cls }, casi), () => book(ctx.newDb(), alumna(b.id), { studentId: b.id, classId: cls }, casi)]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(reason(r.find((x) => x.status === 'rejected')!)).toBeInstanceOf(ClassFullError);
    expect((await reservadas(a.id, cls)).length + (await reservadas(b.id, cls)).length).toBe(1);
    expect((await balanceOf(ctx.db, a.pkg)) + (await balanceOf(ctx.db, b.pkg))).toBe(23);
  });

  for (const primero of ['tomar', 'cancelar'] as const) {
    it(`«Tomar» y el estudio cancela la clase a la vez (llega antes ${primero}): no se cobra nada y no queda reserva`, async () => {
      const a = await withPackage(`E6-${primero}`);
      const o = await conOferta(a);
      const tomar = () => tomarLugar(primero === 'tomar' ? ctx.db : ctx.newDb(), a.id, { entryId: o.entryId }, T);
      const cancelar = () => cancelClass(primero === 'cancelar' ? ctx.db : ctx.newDb(), SISTEMA, { classId: o.cls }, T);
      const ops: (() => Promise<unknown>)[] = primero === 'tomar' ? [tomar, cancelar] : [cancelar, tomar];
      const r = await overlap<unknown>(holdClass(o.cls), ops, { inOrder: true });
      expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
      const [rTomar, rCancelar] = primero === 'tomar' ? r : [r[1], r[0]];
      const tomado = (rTomar as PromiseFulfilledResult<TomarResult>).value;
      const devueltas = (rCancelar as PromiseFulfilledResult<{ returned: number }>).value.returned;
      if (primero === 'tomar') {
        // Tomó el lugar y se cobró; al cancelar el estudio, esa reserva regresa su clase.
        expect(tomado).toEqual({ kind: 'hecha', classId: o.cls, reformerNumber: o.reformerNumber });
        expect(devueltas).toBe(5);
      } else {
        expect(tomado).toEqual({ kind: 'tiempo' });
        expect(devueltas).toBe(4);
        expect((await filaDe(o.entryId)).status).toBe('vencida');
      }
      expect(await vivas(a.id, o.cls)).toHaveLength(0);
      expect(await balanceOf(ctx.db, a.pkg)).toBe(12);
    });
  }

  for (const primero of ['tomar', 'reservar'] as const) {
    it(`«Tomar» y reservar la misma clase en otro aparato a la vez (llega antes ${primero}): una reserva y una clase descontada`, async () => {
      const a = await withPackage(`E7-${primero}`);
      const o = await conOferta(a);
      const tomar = () => tomarLugar(primero === 'tomar' ? ctx.db : ctx.newDb(), a.id, { entryId: o.entryId }, T);
      const reservar = () => book(primero === 'reservar' ? ctx.db : ctx.newDb(), alumna(a.id), { studentId: a.id, classId: o.cls }, T);
      const ops: (() => Promise<unknown>)[] = primero === 'tomar' ? [tomar, reservar] : [reservar, tomar];
      const r = await overlap<unknown>(holdClass(o.cls), ops, { inOrder: true });
      const [rTomar, rReservar] = primero === 'tomar' ? r : [r[1], r[0]];
      // «Tomar» siempre dice hecho, con el reformer que se le apartó.
      expect(rTomar.status).toBe('fulfilled');
      expect((rTomar as PromiseFulfilledResult<TomarResult>).value).toEqual({ kind: 'hecha', classId: o.cls, reformerNumber: o.reformerNumber });
      if (primero === 'tomar') {
        expect((reason(rReservar) as Error).message).toBe('Ya tienes lugar en esta clase.');
      } else {
        expect(rReservar.status).toBe('fulfilled');
        expect((rReservar as PromiseFulfilledResult<{ reformerNumber: number }>).value.reformerNumber).toBe(o.reformerNumber);
      }
      expect((await filaDe(o.entryId)).status).toBe('aceptada');
      expect(await reservadas(a.id, o.cls)).toHaveLength(1);
      expect(await balanceOf(ctx.db, a.pkg)).toBe(11);
    });
  }
});
