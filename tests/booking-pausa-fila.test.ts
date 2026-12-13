import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, creditMovement, setting, studentPackage, waitlistEntry } from '@/db/schema';
import { loadCongelar, loadPausas } from '@/lib/alumna/congelar';
import { loadMovimientos } from '@/lib/alumna/movimientos';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { runBookingTick } from '@/lib/booking/clock';
import { NoCreditError, balanceOf } from '@/lib/booking/core';
import { pickPackage, type PackageView } from '@/lib/booking/decide';
import { liftFreeze, requestFreeze, resolveFreeze } from '@/lib/booking/freeze';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { acceptOffer, joinWaitlist } from '@/lib/booking/waitlist';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { invariantesReservas } from './helpers/invariantes-reservas';

/*
 * Tarea 29 del 2d: la pausa mueve la fila (decidido por el usuario el 2026-12-04, duda 1 de Fable).
 * Al aceptar la pausa del primero: sus clases de esos días se cancelan con cualquier paquete y regresan al suyo; las del
 * de la fila que caen dentro del vencimiento nuevo del de adelante pasan a ese, si las puede tomar; la fila se recorre.
 * Los paquetes de prueba duran 30 días: A, dado el 23 de noviembre, vence el 23 de diciembre; B espera del 24.
 */

let db: Db;
let studio: Studio;
let sofia: string;
const NOW = at('2026-11-23', '10:00');
const EL20 = at('2026-12-20', '10:00');

const clases = new Map<string, string>();
async function clase(date: string, time = '07:00'): Promise<string> {
  const key = `${date} ${time}`;
  let id = clases.get(key);
  if (!id) {
    id = await makeClass(db, studio, date, time);
    clases.set(key, id);
  }
  return id;
}
const dar = (typeKey: string, now = NOW) => grantPackage(db, SISTEMA, { studentId: sofia, typeKey }, now);
const reservar = async (date: string, now = EL20, time = '07:00') => book(db, alumna(sofia), { studentId: sofia, classId: await clase(date, time) }, now);
const pedir = (packageId: string, fromDate: string, toDate: string, now = NOW) =>
  requestFreeze(db, alumna(sofia), { studentId: sofia, packageId, fromDate, toDate, reason: 'viaje' }, now);
const aceptar = (requestId: string, now = EL20) => resolveFreeze(db, SISTEMA, { requestId, accept: true }, now);
const paquete = async (id: string) => {
  const [p] = await db.select({ startsOn: studentPackage.startsOn, expiresOn: studentPackage.expiresOn }).from(studentPackage).where(eq(studentPackage.id, id));
  return { ...p, saldo: await balanceOf(db, id) };
};
const reserva = async (id: string) => (await db.select({ status: booking.status, packageId: booking.packageId }).from(booking).where(eq(booking.id, id)))[0];
const movimientos = async (packageId: string) =>
  (await db.select({ r: creditMovement.reason, d: creditMovement.delta }).from(creditMovement).where(eq(creditMovement.packageId, packageId))).map((m) => `${m.r} ${m.d}`).sort();
const reglas = (cambios: Partial<typeof DEFAULT_BOOKING_RULES>) => db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, ...cambios } });
const todoCuadra = async (now: Date) => expect(await invariantesReservas(db, sofia, now)).toEqual([]);

beforeEach(async () => {
  clases.clear();
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
});

/** El caso del usuario: A de 12 vence el 23, B de 12 espera; reserva el 24 y el 27 con B; pausa de A del 22 al 26. */
async function elCaso(tipos: { a?: string; b?: string } = {}) {
  const a = await dar(tipos.a ?? '12');
  const b = await dar(tipos.b ?? '12');
  const { requestId } = await pedir(a, '2026-12-22', '2026-12-26');
  const r24 = await reservar('2026-12-24');
  const r27 = await reservar('2026-12-27');
  expect([r24.packageId, r27.packageId]).toEqual([b, b]);
  expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-24' });
  return { a, b, requestId, r24: r24.bookingId, r27: r27.bookingId };
}

describe('la pausa mueve la fila (tarea 29)', () => {
  it('el caso del usuario: A vence el 28, B empieza el 29, la del 24 regresa a B y la del 27 pasa a A', async () => {
    const c = await elCaso();
    await aceptar(c.requestId);

    expect(await paquete(c.a)).toMatchObject({ expiresOn: '2026-12-28', saldo: 11 });
    expect(await paquete(c.b)).toMatchObject({ startsOn: '2026-12-29', expiresOn: '2027-01-28', saldo: 12 });
    expect(await reserva(c.r24)).toEqual({ status: 'cancelada', packageId: c.b });
    expect(await reserva(c.r27)).toEqual({ status: 'reservada', packageId: c.a });
    expect(await movimientos(c.a)).toEqual(['alta 12', 'reserva -1']);
    expect(await movimientos(c.b)).toEqual(['alta 12', 'pausa 1', 'pausa 1', 'reserva -1', 'reserva -1']);
    await todoCuadra(EL20);

    // En los días de la pausa ya no reserva con ninguno; el 28 sale de A, que ya lo cubre.
    await expect(reservar('2026-12-25')).rejects.toBeInstanceOf(NoCreditError);
    await expect(reservar('2026-12-24', EL20, '19:00')).rejects.toBeInstanceOf(NoCreditError);
    expect((await reservar('2026-12-27', EL20, '19:00')).packageId).toBe(c.a);
    await todoCuadra(EL20);
  });

  it('«Ver movimientos»: el lado que soltó la clase y el que la tomó, cada uno con su texto', async () => {
    const c = await elCaso();
    await aceptar(c.requestId);
    const { grupos } = await loadMovimientos(db, sofia, EL20);
    const deA = grupos.find((g) => g.id === c.a)!;
    const deB = grupos.find((g) => g.id === c.b)!;
    const ver = (f: { titulo: string; detalle: string | null; delta: number | null; regreso: boolean }) => [f.titulo, f.detalle, f.delta, f.regreso];
    expect(deA.filas.filter((f) => f.icono === 'reserva').map(ver)).toEqual([
      ['Tu pausa pasó una clase a este paquete', 'Dom 27 dic, 7:00 AM con Gaby', -1, false],
    ]);
    expect(deA.filas.find((f) => f.titulo === 'Tu pausa pasó una clase a este paquete')?.icono).toBe('reserva');
    const deBSinAlta = deB.filas.filter((f) => f.icono !== 'paquete').map(ver);
    expect(deBSinAlta).toContainEqual(['Tu pausa pasó una clase a tu otro paquete', 'Dom 27 dic, 7:00 AM · regresó a tu paquete', 1, true]);
    expect(deBSinAlta).toContainEqual(['Tu pausa regresó una clase', 'Jue 24 dic, 7:00 AM · regresó a tu paquete', 1, true]);
    // Las dos reservas originales siguen como «Reservaste una clase».
    expect(deBSinAlta.filter((f) => f[0] === 'Reservaste una clase')).toHaveLength(2);
    expect(deB.derecha).toBe('te quedan 12');
    expect(deA.derecha).toBe('te quedan 11');
  });

  it('la clase movida se cancela después con A: regresa a A y «Ver movimientos» sigue diciendo que la pausa la pasó', async () => {
    const c = await elCaso();
    await aceptar(c.requestId);
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: c.r27 }, EL20);
    expect(await paquete(c.a)).toMatchObject({ saldo: 12 });
    expect(await paquete(c.b)).toMatchObject({ saldo: 12, startsOn: '2026-12-29' });
    const deA = (await loadMovimientos(db, sofia, EL20)).grupos.find((g) => g.id === c.a)!;
    expect(deA.filas.map((f) => f.titulo)).toContain('Tu pausa pasó una clase a este paquete');
    expect(deA.filas.map((f) => f.titulo)).toContain('Cancelaste a tiempo');
    await todoCuadra(EL20);
  });

  it('A sin clases al aceptar: B ya había empezado, nada pasa a A; sus clases de B de esos días se cancelan y las puede volver a reservar con B', async () => {
    const a = await dar('3');
    const b = await dar('12');
    for (const d of ['2026-11-24', '2026-11-25', '2026-11-26']) await reservar(d, NOW);
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-11-23', expiresOn: '2026-12-23' });
    const el30 = at('2026-11-30', '10:00');
    const { requestId } = await pedir(a, '2026-12-01', '2026-12-05', el30);
    const r3 = await reservar('2026-12-03', el30);
    const r7 = await reservar('2026-12-07', el30);
    expect([r3.packageId, r7.packageId]).toEqual([b, b]);
    await aceptar(requestId, el30);

    expect(await paquete(a)).toMatchObject({ expiresOn: '2026-12-28', saldo: 0 });
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-11-23', expiresOn: '2026-12-23', saldo: 11 });
    expect(await reserva(r3.bookingId)).toEqual({ status: 'cancelada', packageId: b });
    expect(await reserva(r7.bookingId)).toEqual({ status: 'reservada', packageId: b });
    expect(await movimientos(a)).toEqual(['alta 3', 'reserva -1', 'reserva -1', 'reserva -1']);
    // B corre y no está en pausa: ese día lo cubre.
    expect((await reservar('2026-12-03', el30, '19:00')).packageId).toBe(b);
    await todoCuadra(el30);
  });

  it('A con su última clase: la del 27 pasa a A, A se queda sin clases y B empieza el día de aceptar (regla 1)', async () => {
    const a = await dar('3');
    const b = await dar('12');
    await reservar('2026-11-24', NOW);
    await reservar('2026-11-25', NOW);
    const { requestId } = await pedir(a, '2026-12-22', '2026-12-26');
    const r24 = await reservar('2026-12-24');
    const r27 = await reservar('2026-12-27');
    await aceptar(requestId);

    expect(await paquete(a)).toMatchObject({ expiresOn: '2026-12-28', saldo: 0 });
    expect(await reserva(r27.bookingId)).toEqual({ status: 'reservada', packageId: a });
    expect(await reserva(r24.bookingId)).toEqual({ status: 'cancelada', packageId: b });
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-20', expiresOn: '2027-01-19', saldo: 12 });
    // Lo mismo que si la pausa hubiera llegado antes y ella reservara el 27 con la última de A.
    expect((await reservar('2026-12-25')).packageId).toBe(b);
    await todoCuadra(EL20);
  });

  it('A Ilimitado: toma la del 27 a las 7 (su movimiento queda en 0); la de las 7 PM ya no cabe ese día y B empieza el 27', async () => {
    const a = await dar('ilimitado');
    const b = await dar('12');
    const { requestId } = await pedir(a, '2026-12-22', '2026-12-26');
    const manana = await reservar('2026-12-27');
    const noche = await reservar('2026-12-27', EL20, '19:00');
    expect([manana.packageId, noche.packageId]).toEqual([b, b]);
    await aceptar(requestId);

    expect(await paquete(a)).toMatchObject({ expiresOn: '2026-12-28', saldo: 0 });
    expect(await reserva(manana.bookingId)).toEqual({ status: 'reservada', packageId: a });
    expect(await reserva(noche.bookingId)).toEqual({ status: 'reservada', packageId: b });
    expect(await movimientos(a)).toEqual(['alta 0', 'reserva 0']);
    expect(await movimientos(b)).toEqual(['alta 12', 'pausa 1', 'reserva -1', 'reserva -1']);
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-27', expiresOn: '2027-01-26', saldo: 11 });
    await todoCuadra(EL20);
  });

  it('B Ilimitado: la del 24 regresa (0), la del 27 pasa a A, que gasta una; B empieza el 29', async () => {
    const c = await elCaso({ b: 'ilimitado' });
    await aceptar(c.requestId);
    expect(await reserva(c.r27)).toEqual({ status: 'reservada', packageId: c.a });
    expect(await paquete(c.a)).toMatchObject({ expiresOn: '2026-12-28', saldo: 11 });
    expect(await paquete(c.b)).toMatchObject({ startsOn: '2026-12-29', expiresOn: '2027-01-28', saldo: 0 });
    expect(await movimientos(c.b)).toEqual(['alta 0', 'pausa 0', 'pausa 0', 'reserva 0', 'reserva 0']);
    const deB = (await loadMovimientos(db, sofia, EL20)).grupos.find((g) => g.id === c.b)!;
    // En el Ilimitado no regresa ninguna clase: sin «regresó a tu paquete» y sin tierra.
    expect(deB.filas.find((f) => f.titulo === 'Tu pausa pasó una clase a tu otro paquete')).toMatchObject({ detalle: 'Dom 27 dic, 7:00 AM con Gaby', delta: null, regreso: false });
    await todoCuadra(EL20);
  });

  it('los dos Ilimitado: la del 27 pasa a A sin gastar nada; el tope del día cuenta a los dos', async () => {
    const c = await elCaso({ a: 'ilimitado', b: 'ilimitado' });
    await aceptar(c.requestId);
    expect(await reserva(c.r27)).toEqual({ status: 'reservada', packageId: c.a });
    expect(await paquete(c.b)).toMatchObject({ startsOn: '2026-12-29' });
    await expect(reservar('2026-12-27', EL20, '19:00')).rejects.toBeInstanceOf(NoCreditError);
    await todoCuadra(EL20);
  });

  it('en cadena A → B → C: B se recorre detrás de A y las de C que caen en el vencimiento nuevo de B pasan a B', async () => {
    await reglas({ abreDias: 60 });
    const a = await dar('12');
    const b = await dar('3');
    const c = await dar('12');
    const { requestId } = await pedir(a, '2026-12-22', '2026-12-26');
    const r24 = await reservar('2026-12-24');
    const r27 = await reservar('2026-12-27');
    const e24 = await reservar('2027-01-24');
    const e25 = await reservar('2027-01-25');
    const e30 = await reservar('2027-01-30');
    expect([r24, r27, e24, e25, e30].map((r) => r.packageId)).toEqual([b, b, c, c, c]);
    expect(await paquete(c)).toMatchObject({ startsOn: '2027-01-24' });
    await aceptar(requestId);

    expect(await paquete(a)).toMatchObject({ expiresOn: '2026-12-28', saldo: 11 });
    expect(await paquete(b)).toMatchObject({ startsOn: '2026-12-29', expiresOn: '2027-01-28', saldo: 1 });
    expect(await paquete(c)).toMatchObject({ startsOn: '2027-01-29', expiresOn: '2027-02-28', saldo: 11 });
    expect(await reserva(r27.bookingId)).toEqual({ status: 'reservada', packageId: a });
    expect(await reserva(e24.bookingId)).toEqual({ status: 'reservada', packageId: b });
    expect(await reserva(e25.bookingId)).toEqual({ status: 'reservada', packageId: b });
    expect(await reserva(e30.bookingId)).toEqual({ status: 'reservada', packageId: c });
    expect(await movimientos(c)).toEqual(['alta 12', 'pausa 1', 'pausa 1', 'reserva -1', 'reserva -1', 'reserva -1']);
    await todoCuadra(EL20);
  });

  it('quitar la pausa después: A regresa hasta su clase del 27 (el tope), B se acomoda detrás y la del 27 se queda con A', async () => {
    const c = await elCaso();
    await aceptar(c.requestId);
    const pausas = await loadPausas(db, sofia, EL20);
    expect(pausas.get(c.a)).toMatchObject({ estado: 'pausa', venceSiQuita: '2026-12-27' });
    expect(await liftFreeze(db, alumna(sofia), { studentId: sofia, requestId: c.requestId, expectedExpiry: '2026-12-27' }, EL20)).toEqual({ ok: true, newExpiry: '2026-12-27' });
    expect(await paquete(c.a)).toMatchObject({ expiresOn: '2026-12-27', saldo: 11 });
    expect(await paquete(c.b)).toMatchObject({ startsOn: '2026-12-28', expiresOn: '2027-01-27', saldo: 12 });
    expect(await reserva(c.r27)).toEqual({ status: 'reservada', packageId: c.a });
    // La que canceló la pausa no vuelve sola.
    expect(await reserva(c.r24)).toEqual({ status: 'cancelada', packageId: c.b });
    await todoCuadra(EL20);
  });

  it('quitar la pausa ya empezada: termina ayer y A vence el 27, no antes de su clase', async () => {
    const c = await elCaso();
    await aceptar(c.requestId);
    const el24 = at('2026-12-24', '10:00');
    expect(await liftFreeze(db, alumna(sofia), { studentId: sofia, requestId: c.requestId }, el24)).toEqual({ ok: true, newExpiry: '2026-12-27' });
    expect(await paquete(c.b)).toMatchObject({ startsOn: '2026-12-28' });
    await todoCuadra(el24);
  });

  it('el reloj al terminar la pausa no mueve nada: la fila ya quedó con el vencimiento de A', async () => {
    const c = await elCaso();
    await aceptar(c.requestId);
    const el27 = at('2026-12-27', '06:00');
    const out = await runBookingTick(db, el27);
    expect(out.pausas).toBe(0);
    expect(await paquete(c.a)).toMatchObject({ expiresOn: '2026-12-28', saldo: 11 });
    expect(await paquete(c.b)).toMatchObject({ startsOn: '2026-12-29', expiresOn: '2027-01-28', saldo: 12 });
    await todoCuadra(el27);
  });

  it('sus listas de espera: sale de las de los días de la pausa; el lugar que le apartan el 28 se lo toma A', async () => {
    await reglas({ abreDias: 14 });
    const c = await elCaso();
    const antes = at('2026-12-20', '10:30');
    const x25 = await clase('2026-12-25', '19:00');
    await fillClass(db, x25, antes);
    const espera25 = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: x25 }, antes);
    const x28 = await clase('2026-12-28', '19:00');
    const [llena] = await fillClass(db, x28, antes);
    const oferta = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: x28 }, antes);
    await cancelBooking(db, alumna(llena.studentId), { studentId: llena.studentId, bookingId: llena.bookingId }, antes);
    const estadoDe = async (id: string) => (await db.select({ s: waitlistEntry.status }).from(waitlistEntry).where(eq(waitlistEntry.id, id)))[0].s;
    expect(await estadoDe(oferta.entryId)).toBe('ofrecida');

    await aceptar(c.requestId, at('2026-12-20', '10:35'));
    expect(await estadoDe(espera25.entryId)).toBe('retirada');
    expect(await estadoDe(oferta.entryId)).toBe('ofrecida');
    const r = await acceptOffer(db, alumna(sofia), { studentId: sofia, entryId: oferta.entryId }, at('2026-12-20', '10:40'));
    expect(r).toMatchObject({ ok: true, booking: { packageId: c.a } });
    expect(await paquete(c.b)).toMatchObject({ startsOn: '2026-12-29' });
    await todoCuadra(at('2026-12-20', '10:40'));
  });

  it('Congelar: lo que regresaría y lo que regresó cuentan las clases de esos días de cualquiera de sus paquetes', async () => {
    const c = await elCaso();
    const antes = (await loadCongelar(db, sofia, EL20)).find((p) => p.id === c.a)!;
    expect(antes.pausa).toMatchObject({ estado: 'revision', reservas: [{ bookingId: c.r24, date: '2026-12-24', time: '07:00' }] });
    expect(antes.reservas.map((r) => r.bookingId)).toEqual([c.r24, c.r27]);
    await aceptar(c.requestId);
    expect((await loadPausas(db, sofia, EL20)).get(c.a)).toMatchObject({ estado: 'pausa', reservas: [{ bookingId: c.r24, date: '2026-12-24', time: '07:00' }] });
  });
});

describe('pickPackage entre algunos de sus paquetes', () => {
  const p = (id: string, over: Partial<PackageView> = {}): PackageView => ({
    id,
    classes: 12,
    startsOn: '2026-12-01',
    expiresOn: '2026-12-31',
    balance: 5,
    pauses: [],
    followsId: null,
    validityDays: 30,
    ...over,
  });
  const rules = { ilimitadoPorDia: 1 };

  it('elige solo entre los que se le dicen, con el orden de la regla 1', () => {
    const pkgs = [p('a', { expiresOn: '2026-12-20' }), p('b'), p('c', { expiresOn: '2026-12-25' })];
    expect(pickPackage(pkgs, '2026-12-10', {}, rules)?.id).toBe('a');
    expect(pickPackage(pkgs, '2026-12-10', {}, rules, new Set(['b', 'c']))?.id).toBe('c');
    expect(pickPackage(pkgs, '2026-12-10', {}, rules, new Set(['x']))).toBeNull();
  });

  it('el tope del Ilimitado cuenta todos sus Ilimitados, también los que no se le dicen', () => {
    const pkgs = [p('a', { classes: null, balance: 0 }), p('b', { classes: null, balance: 0, expiresOn: '2027-01-30' })];
    expect(pickPackage(pkgs, '2026-12-10', { b: 1 }, rules, new Set(['a']))).toBeNull();
    expect(pickPackage(pkgs, '2026-12-10', {}, rules, new Set(['a']))?.id).toBe('a');
  });
});
