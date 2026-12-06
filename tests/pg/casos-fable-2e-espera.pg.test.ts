import { and, eq, inArray, like } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { booking, reformer, studentNotification, waitlistEntry } from '@/db/schema';
import { anotarme, salirDeLista, tomarLugar, type SalirResult, type TomarResult } from '@/lib/alumna/espera';
import { book, type BookResult } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { expireOffers, offerFreePlacesTick } from '@/lib/booking/clock';
import { ClassFullError, balanceOf } from '@/lib/booking/core';
import { moveBooking, type MoveResult } from '@/lib/booking/move';
import { grantPackage } from '@/lib/booking/packages';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { UserFacingError } from '@/lib/errors';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Filled, type Studio } from '../helpers/booking';
import { invariantesReservas } from '../helpers/invariantes-reservas';
import { startRealPostgres } from './helpers';
import { holdClass, holdStudent, overlapTools, reason } from './overlap';

/*
 * Casos para romper la lista de espera con dos operaciones a la vez, en Postgres real (2e-espera; spec 2A, regla 7 y
 * lecturas 6, 7 y 15 del plan). `overlap` detiene las operaciones con un candado hasta que todas esperan y las suelta:
 * se encimaron de verdad. En cada caso se revisa que ninguna se trabe, que el resultado sea el de hacerlas una después
 * de la otra (en el orden que sea, o en los dos cuando se puede forzar) y que el saldo y las filas cuadren
 * (`invariantesReservas`). Un caso que pasa es un `it`; el que enseña un error iría con `it.fails` y «ROMPE».
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
const MIN = 60_000;
const NOW = at('2026-11-23', '10:00');
/** Cuando se libera el lugar: más de 6 horas antes de cualquier clase de abajo, así que va por turnos. */
const T = new Date(NOW.getTime() + 60 * MIN);
/** La hora en que vence una oferta hecha en `T` (30 minutos). */
const FIN = new Date(T.getTime() + 30 * MIN);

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
type Alumna = Awaited<ReturnType<typeof withPackage>>;

/** Una clase llena con las alumnas en la fila, en ese orden. */
async function conFila(fila: Alumna[]) {
  const { date, time } = nextSlot();
  const cls = await makeClass(ctx.db, studio, date, time);
  const llena = await fillClass(ctx.db, cls, NOW);
  const entradas: string[] = [];
  for (const a of fila) entradas.push((await joinWaitlist(ctx.db, alumna(a.id), { studentId: a.id, classId: cls }, NOW)).entryId);
  return { cls, date, llena, entradas };
}
const soltar = (f: Filled, now = T) => cancelBooking(ctx.db, alumna(f.studentId), { studentId: f.studentId, bookingId: f.bookingId }, now);
/** Lo mismo, y al cancelar la primera que reservó, el lugar se le ofrece a la primera de la fila. */
async function conOferta(quien: Alumna, detras: Alumna[] = []) {
  const c = await conFila([quien, ...detras]);
  await soltar(c.llena[0]);
  return { ...c, entryId: c.entradas[0], reformerNumber: c.llena[0].reformerNumber };
}

const reservadas = (studentId: string, classId: string) =>
  ctx.db
    .select()
    .from(booking)
    .where(and(eq(booking.classId, classId), eq(booking.studentId, studentId), eq(booking.status, 'reservada')));
const filaDe = async (entryId: string) => (await ctx.db.select().from(waitlistEntry).where(eq(waitlistEntry.id, entryId)))[0];
const ofrecidas = (classId: string) =>
  ctx.db
    .select()
    .from(waitlistEntry)
    .where(and(eq(waitlistEntry.classId, classId), eq(waitlistEntry.status, 'ofrecida')));
/** Cuántos avisos tiene con esa clave («liberado:<fila>», «tiempo:<fila>»). */
const avisos = async (studentId: string, clave: string) =>
  (
    await ctx.db
      .select({ id: studentNotification.id })
      .from(studentNotification)
      .where(and(eq(studentNotification.studentId, studentId), like(studentNotification.dedupeKey, `${clave}%`)))
  ).length;
const todoCuadra = async (now: Date, ...quienes: Alumna[]) => {
  for (const a of quienes) expect(await invariantesReservas(ctx.db, a.id, now)).toEqual([]);
};
const valor = <V>(r: PromiseSettledResult<unknown>) => (r as PromiseFulfilledResult<V>).value;

describe('casos de Fable: la lista de espera con dos cosas a la vez', () => {
  // El último instante de la oferta. «Tomar» llega un milisegundo antes de su hora y el reloj corre justo a su hora
  // (lectura 6: una sola vez; regla 7: a su hora ya no). En cada orden, lo mismo que una después de la otra.
  for (const primero of ['tomar', 'reloj'] as const) {
    it(`«Tomar» un milisegundo antes de que venza y el reloj justo a su hora (llega antes ${primero}): o lo tomó o se le acabó, nunca las dos`, async () => {
      const a = await withPackage(`P1a-${primero}`);
      const b = await withPackage(`P1b-${primero}`);
      const o = await conOferta(a, [b]);
      const tomar = () => tomarLugar(primero === 'tomar' ? ctx.db : ctx.newDb(), a.id, { entryId: o.entryId }, new Date(FIN.getTime() - 1));
      const reloj = () => expireOffers(primero === 'reloj' ? ctx.db : ctx.newDb(), FIN);
      const ops: (() => Promise<unknown>)[] = primero === 'tomar' ? [tomar, reloj] : [reloj, tomar];
      const r = await overlap<unknown>(holdClass(o.cls), ops, { inOrder: true });
      expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
      const tomado = valor<TomarResult>(primero === 'tomar' ? r[0] : r[1]);
      if (primero === 'tomar') {
        expect(tomado).toEqual({ kind: 'hecha', classId: o.cls, reformerNumber: o.reformerNumber });
        expect((await filaDe(o.entryId)).status).toBe('aceptada');
        expect((await filaDe(o.entradas[1])).status).toBe('esperando');
        expect(await avisos(a.id, `tiempo:${o.entryId}`)).toBe(0);
        expect(await balanceOf(ctx.db, a.pkg)).toBe(11);
      } else {
        expect(tomado).toEqual({ kind: 'tiempo' });
        expect((await filaDe(o.entryId)).status).toBe('vencida');
        expect((await filaDe(o.entradas[1])).status).toBe('ofrecida');
        expect(await avisos(a.id, `tiempo:${o.entryId}`)).toBe(1);
        expect(await avisos(b.id, `liberado:${o.entradas[1]}`)).toBe(1);
        expect(await balanceOf(ctx.db, a.pkg)).toBe(12);
      }
      expect((await reservadas(a.id, o.cls)).length).toBe(primero === 'tomar' ? 1 : 0);
      expect(await ofrecidas(o.cls)).toHaveLength(primero === 'tomar' ? 0 : 1);
      await todoCuadra(FIN, a, b);
    });
  }

  // Otra alumna, que no estaba en la lista, quiere ese mismo lugar. Con la oferta en pie no lo puede reservar (regla 7:
  // «mientras dura la oferta, nadie más»); con la oferta ya vencida, sí, y a la de la oferta se le acabó el tiempo.
  for (const primero of ['tomar', 'reservar'] as const) {
    it(`«Tomar» a tiempo y otra alumna reserva la clase a la vez (llega antes ${primero}): el lugar es de la de la oferta`, async () => {
      const a = await withPackage(`P2a-${primero}`);
      const c = await withPackage(`P2c-${primero}`);
      const o = await conOferta(a);
      const tomar = () => tomarLugar(primero === 'tomar' ? ctx.db : ctx.newDb(), a.id, { entryId: o.entryId }, T);
      const reservar = () => book(primero === 'reservar' ? ctx.db : ctx.newDb(), alumna(c.id), { studentId: c.id, classId: o.cls }, T);
      const ops: (() => Promise<unknown>)[] = primero === 'tomar' ? [tomar, reservar] : [reservar, tomar];
      const r = await overlap<unknown>(holdClass(o.cls), ops, { inOrder: true });
      const [rTomar, rReservar] = primero === 'tomar' ? r : [r[1], r[0]];
      expect(valor<TomarResult>(rTomar)).toEqual({ kind: 'hecha', classId: o.cls, reformerNumber: o.reformerNumber });
      expect(reason(rReservar)).toBeInstanceOf(ClassFullError);
      expect([await balanceOf(ctx.db, a.pkg), await balanceOf(ctx.db, c.pkg)]).toEqual([11, 12]);
      await todoCuadra(T, a, c);
    });

    it(`«Tomar» tarde y otra alumna reserva la clase a la vez (llega antes ${primero}): se le acabó el tiempo una sola vez y la otra se queda el lugar`, async () => {
      const a = await withPackage(`P3a-${primero}`);
      const c = await withPackage(`P3c-${primero}`);
      const o = await conOferta(a);
      const tomar = () => tomarLugar(primero === 'tomar' ? ctx.db : ctx.newDb(), a.id, { entryId: o.entryId }, FIN);
      const reservar = () => book(primero === 'reservar' ? ctx.db : ctx.newDb(), alumna(c.id), { studentId: c.id, classId: o.cls }, FIN);
      const ops: (() => Promise<unknown>)[] = primero === 'tomar' ? [tomar, reservar] : [reservar, tomar];
      const r = await overlap<unknown>(holdClass(o.cls), ops, { inOrder: true });
      const [rTomar, rReservar] = primero === 'tomar' ? r : [r[1], r[0]];
      expect(valor<TomarResult>(rTomar)).toEqual({ kind: 'tiempo' });
      expect(valor<BookResult>(rReservar).reformerNumber).toBe(o.reformerNumber);
      expect((await filaDe(o.entryId)).status).toBe('vencida');
      expect(await avisos(a.id, `tiempo:${o.entryId}`)).toBe(1);
      expect([await balanceOf(ctx.db, a.pkg), await balanceOf(ctx.db, c.pkg)]).toEqual([12, 11]);
      await todoCuadra(FIN, a, c);
    });
  }

  // Dos lugares apartados en dos clases y una sola clase en el paquete: toca «Tomar» en los dos a la vez (dos aparatos).
  // Regla 7 y lectura 14: una clase, un lugar; el otro pasa a quien seguía y no se cobra.
  it('dos lugares apartados y una sola clase: «Tomar» en los dos a la vez toma uno, el otro pasa a la siguiente y el saldo no baja de cero', async () => {
    const a = await withPackage('P4a', '3');
    const b1 = await withPackage('P4b1');
    const b2 = await withPackage('P4b2');
    const s = nextSlot();
    await book(ctx.db, alumna(a.id), { studentId: a.id, classId: await makeClass(ctx.db, studio, s.date, s.time) }, NOW);
    const o1 = await conOferta(a, [b1]);
    const o2 = await conOferta(a, [b2]);
    expect((await ofrecidas(o1.cls)).length + (await ofrecidas(o2.cls)).length).toBe(2);
    // Gasta otra: le queda una clase y dos lugares apartados.
    const s2 = nextSlot();
    await book(ctx.db, alumna(a.id), { studentId: a.id, classId: await makeClass(ctx.db, studio, s2.date, s2.time) }, T);
    expect(await balanceOf(ctx.db, a.pkg)).toBe(1);

    const r = await overlap<TomarResult>(holdStudent(a.id), [() => tomarLugar(ctx.db, a.id, { entryId: o1.entryId }, T), () => tomarLugar(ctx.newDb(), a.id, { entryId: o2.entryId }, T)]);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    expect(r.map((x) => valor<TomarResult>(x).kind).sort()).toEqual(['hecha', 'sin_clase']);
    const [gano, perdio] = valor<TomarResult>(r[0]).kind === 'hecha' ? [o1, o2] : [o2, o1];
    expect(await reservadas(a.id, gano.cls)).toHaveLength(1);
    expect(await reservadas(a.id, perdio.cls)).toHaveLength(0);
    expect((await filaDe(gano.entryId)).status).toBe('aceptada');
    expect((await filaDe(perdio.entryId)).status).toBe('vencida');
    // El lugar que no pudo tomar ya es de quien seguía en esa clase; en la otra, la que seguía sigue esperando.
    expect((await filaDe(perdio.entradas[1])).status).toBe('ofrecida');
    expect((await filaDe(gano.entradas[1])).status).toBe('esperando');
    expect(await balanceOf(ctx.db, a.pkg)).toBe(0);
    await todoCuadra(T, a, b1, b2);
  });

  // Anotarse desde dos aparatos a la vez. Lectura 1: anotarse no cuesta y es una sola fila; la segunda recibe un
  // mensaje para ella, no un error de la base.
  it('«Anotarme» desde dos aparatos a la vez: una sola fila y la otra recibe «Ya estás en la lista de esta clase.»', async () => {
    const a = await withPackage('P5a');
    const c = await conFila([]);
    const r = await overlap<{ entryId: string }>(holdClass(c.cls), [() => anotarme(ctx.db, a.id, { classId: c.cls }, NOW), () => anotarme(ctx.newDb(), a.id, { classId: c.cls }, NOW)]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    const error = reason(r.find((x) => x.status === 'rejected')!);
    expect(error).toBeInstanceOf(UserFacingError);
    expect((error as Error).message).toBe('Ya estás en la lista de esta clase.');
    expect(await ctx.db.select().from(waitlistEntry).where(eq(waitlistEntry.classId, c.cls))).toHaveLength(1);
    expect(await balanceOf(ctx.db, a.pkg)).toBe(12);
  });

  // La primera de la fila sale de la lista justo cuando alguien cancela. Regla 7: el lugar es de la primera que siga en
  // la fila. En los dos órdenes termina en manos de la segunda, con un solo lugar apartado.
  for (const primero of ['salir', 'cancelar'] as const) {
    it(`la primera sale de la lista y alguien cancela a la vez (llega antes ${primero}): el lugar termina con la segunda, una sola vez`, async () => {
      const a = await withPackage(`P6a-${primero}`);
      const b = await withPackage(`P6b-${primero}`);
      const c = await conFila([a, b]);
      const salir = () => salirDeLista(primero === 'salir' ? ctx.db : ctx.newDb(), a.id, { entryId: c.entradas[0] }, T);
      const cancelar = () => {
        const f = c.llena[0];
        return cancelBooking(primero === 'cancelar' ? ctx.db : ctx.newDb(), alumna(f.studentId), { studentId: f.studentId, bookingId: f.bookingId }, T);
      };
      const ops: (() => Promise<unknown>)[] = primero === 'salir' ? [salir, cancelar] : [cancelar, salir];
      const r = await overlap<unknown>(holdClass(c.cls), ops, { inOrder: true });
      expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
      expect(valor<SalirResult>(primero === 'salir' ? r[0] : r[1])).toEqual({ kind: 'fuera' });
      expect((await filaDe(c.entradas[0])).status).toBe('retirada');
      const enPie = await ofrecidas(c.cls);
      expect(enPie.map((e) => e.id)).toEqual([c.entradas[1]]);
      expect(enPie[0].reformerId).toBe(c.llena[0].reformerId);
      // A la primera se le alcanzó a ofrecer solo si la cancelación llegó antes; a la segunda, una vez en los dos casos.
      expect(await avisos(a.id, `liberado:${c.entradas[0]}`)).toBe(primero === 'cancelar' ? 1 : 0);
      expect(await avisos(b.id, `liberado:${c.entradas[1]}`)).toBe(1);
      await todoCuadra(T, a, b);
    });
  }

  // Dos cancelan a la vez en la misma clase, con dos en la fila: cada lugar va a una alumna distinta (regla 7), y las
  // dos lo toman a la vez sin estorbarse.
  it('dos cancelan a la vez con dos en la fila: un lugar para cada una, y las dos lo toman a la vez', async () => {
    const a = await withPackage('P7a');
    const b = await withPackage('P7b');
    const c = await conFila([a, b]);
    const cancelar = (f: Filled, db = ctx.db) => () => cancelBooking(db, alumna(f.studentId), { studentId: f.studentId, bookingId: f.bookingId }, T);
    const r = await overlap<unknown>(holdClass(c.cls), [cancelar(c.llena[0]), cancelar(c.llena[1], ctx.newDb())]);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    const enPie = await ofrecidas(c.cls);
    expect(enPie.map((e) => e.id).sort()).toEqual([...c.entradas].sort());
    expect(new Set(enPie.map((e) => e.reformerId))).toEqual(new Set([c.llena[0].reformerId, c.llena[1].reformerId]));
    expect([await avisos(a.id, `liberado:${c.entradas[0]}`), await avisos(b.id, `liberado:${c.entradas[1]}`)]).toEqual([1, 1]);

    const t = await overlap<TomarResult>(holdClass(c.cls), [() => tomarLugar(ctx.db, a.id, { entryId: c.entradas[0] }, T), () => tomarLugar(ctx.newDb(), b.id, { entryId: c.entradas[1] }, T)]);
    expect(t.map((x) => valor<TomarResult>(x).kind)).toEqual(['hecha', 'hecha']);
    const lugares = [...(await reservadas(a.id, c.cls)), ...(await reservadas(b.id, c.cls))].map((x) => x.reformerId);
    expect(new Set(lugares)).toEqual(new Set([c.llena[0].reformerId, c.llena[1].reformerId]));
    expect([await balanceOf(ctx.db, a.pkg), await balanceOf(ctx.db, b.pkg)]).toEqual([11, 11]);
    await todoCuadra(T, a, b);
  });

  // «Cambiar a otra clase» hacia la clase de su oferta y «Tomar mi lugar» a la vez (dos aparatos). Si gana el cambio,
  // no paga otra clase; si gana «Tomar», se queda con las dos clases y el cambio le dice que ya tiene lugar.
  for (const primero of ['tomar', 'cambiar'] as const) {
    it(`«Tomar» y cambiar otra reserva a esa misma clase a la vez (llega antes ${primero}): un solo lugar en la clase y el saldo de ese orden`, async () => {
      const a = await withPackage(`P8a-${primero}`);
      const s = nextSlot();
      const origen = await makeClass(ctx.db, studio, s.date, s.time);
      const suya = await book(ctx.db, alumna(a.id), { studentId: a.id, classId: origen }, NOW);
      const o = await conOferta(a);
      const tomar = () => tomarLugar(primero === 'tomar' ? ctx.db : ctx.newDb(), a.id, { entryId: o.entryId }, T);
      const cambiar = () => moveBooking(primero === 'cambiar' ? ctx.db : ctx.newDb(), alumna(a.id), { studentId: a.id, bookingId: suya.bookingId, toClassId: o.cls }, T);
      const ops: (() => Promise<unknown>)[] = primero === 'tomar' ? [tomar, cambiar] : [cambiar, tomar];
      const r = await overlap<unknown>(holdClass(o.cls), ops, { inOrder: true });
      const [rTomar, rCambiar] = primero === 'tomar' ? r : [r[1], r[0]];
      expect(valor<TomarResult>(rTomar)).toEqual({ kind: 'hecha', classId: o.cls, reformerNumber: o.reformerNumber });
      if (primero === 'tomar') {
        expect((reason(rCambiar) as Error).message).toBe('Ya tienes lugar en esta clase.');
        expect(await reservadas(a.id, origen)).toHaveLength(1);
        expect(await balanceOf(ctx.db, a.pkg)).toBe(10);
      } else {
        expect(valor<MoveResult>(rCambiar).reformerNumber).toBe(o.reformerNumber);
        expect(await reservadas(a.id, origen)).toHaveLength(0);
        expect(await balanceOf(ctx.db, a.pkg)).toBe(11);
      }
      expect(await reservadas(a.id, o.cls)).toHaveLength(1);
      expect((await filaDe(o.entryId)).status).toBe('aceptada');
      await todoCuadra(T, a);
    });
  }

  // «No lo quiero» un milisegundo antes de su hora y el reloj justo a su hora. Lectura 2: soltar pasa el lugar de una
  // vez; lectura 15: nada se repite. La segunda recibe el lugar una sola vez, con un solo aviso.
  for (const primero of ['salir', 'reloj'] as const) {
    it(`«No lo quiero» un milisegundo antes de que venza y el reloj a su hora (llega antes ${primero}): la segunda recibe el lugar una sola vez`, async () => {
      const a = await withPackage(`P9a-${primero}`);
      const b = await withPackage(`P9b-${primero}`);
      const o = await conOferta(a, [b]);
      const salir = () => salirDeLista(primero === 'salir' ? ctx.db : ctx.newDb(), a.id, { entryId: o.entryId }, new Date(FIN.getTime() - 1));
      const reloj = () => expireOffers(primero === 'reloj' ? ctx.db : ctx.newDb(), FIN);
      const ops: (() => Promise<unknown>)[] = primero === 'salir' ? [salir, reloj] : [reloj, salir];
      const r = await overlap<unknown>(holdClass(o.cls), ops, { inOrder: true });
      expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
      expect(valor<SalirResult>(primero === 'salir' ? r[0] : r[1])).toEqual({ kind: 'fuera' });
      expect((await filaDe(o.entryId)).status).toBe(primero === 'salir' ? 'retirada' : 'vencida');
      expect(await avisos(a.id, `tiempo:${o.entryId}`)).toBe(primero === 'salir' ? 0 : 1);
      const enPie = await ofrecidas(o.cls);
      expect(enPie.map((e) => e.id)).toEqual([o.entradas[1]]);
      expect(await avisos(b.id, `liberado:${o.entradas[1]}`)).toBe(1);
      expect(await ctx.db.select().from(booking).where(and(eq(booking.classId, o.cls), inArray(booking.studentId, [a.id, b.id])))).toHaveLength(0);
      expect([await balanceOf(ctx.db, a.pkg), await balanceOf(ctx.db, b.pkg)]).toEqual([12, 12]);
      await todoCuadra(FIN, a, b);
    });
  }

  // La vuelta del reloj por los lugares libres (DUDAS 2 y 3, decididas el 2026-12-05) contra alguien de fuera de la lista
  // que reserva ese mismo lugar. El reformer vuelve a estar en uso en una clase llena con fila. En cada orden: o se le
  // aparta a la primera de la fila (y la reserva de fuera choca con «llena»), o lo reservó la de fuera (y el reloj no
  // aparta nada). Nunca los dos, nada se traba y nadie paga dos veces.
  for (const primero of ['reloj', 'reservar'] as const) {
    it(`la vuelta del reloj por un reformer que vuelve a estar en uso contra reservarlo desde fuera (llega antes ${primero}): un solo dueño`, async () => {
      const a = await withPackage(`L1a-${primero}`);
      const b = await withPackage(`L1b-${primero}`);
      const c = await conFila([a]);
      const numero = c.llena[0].reformerNumber;
      const usar = (inUse: boolean) => ctx.db.update(reformer).set({ inUse }).where(eq(reformer.number, numero));
      await usar(false);
      await soltar(c.llena[0]);
      expect(await ofrecidas(c.cls)).toHaveLength(0);
      await usar(true);
      const ahora = new Date(T.getTime() + MIN);
      const reloj = () => offerFreePlacesTick(primero === 'reloj' ? ctx.db : ctx.newDb(), ahora);
      const reservar = () => book(primero === 'reservar' ? ctx.db : ctx.newDb(), alumna(b.id), { studentId: b.id, classId: c.cls }, ahora);
      const ops: (() => Promise<unknown>)[] = primero === 'reloj' ? [reloj, reservar] : [reservar, reloj];
      const r = await overlap<unknown>(holdClass(c.cls), ops, { inOrder: true });
      const [rReloj, rReservar] = primero === 'reloj' ? r : [r[1], r[0]];
      expect(rReloj.status).toBe('fulfilled');
      if (primero === 'reloj') {
        expect((await filaDe(c.entradas[0])).status).toBe('ofrecida');
        expect(reason(rReservar)).toBeInstanceOf(ClassFullError);
        expect(await reservadas(b.id, c.cls)).toHaveLength(0);
        expect(await avisos(a.id, `liberado:${c.entradas[0]}`)).toBe(1);
      } else {
        expect(rReservar.status).toBe('fulfilled');
        expect((await filaDe(c.entradas[0])).status).toBe('esperando');
        expect(await reservadas(b.id, c.cls)).toHaveLength(1);
        expect(await avisos(a.id, `liberado:${c.entradas[0]}`)).toBe(0);
      }
      expect(await balanceOf(ctx.db, a.pkg)).toBe(12);
      expect(await balanceOf(ctx.db, b.pkg)).toBe(primero === 'reloj' ? 12 : 11);
      await todoCuadra(ahora, a, b);
    });
  }
});
