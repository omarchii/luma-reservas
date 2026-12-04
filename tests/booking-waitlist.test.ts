import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, reformer, setting, student, studentNotification, studentPackage, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking, changeReformer } from '@/lib/booking/cancel';
import { expireOffers } from '@/lib/booking/clock';
import { ClassFullError, NoCreditError, balanceOf } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { notices, tiempoKey } from '@/lib/booking/notices';
import { NOT_IN_LIST, NotInListError, SIN_CLASE_PARA_ANOTARSE, TODAVIA_HAY_LUGAR, acceptOffer, joinWaitlist, leaveWaitlist } from '@/lib/booking/waitlist';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Filled, type Studio } from './helpers/booking';

let db: Db;
let studio: Studio;
let cls: string;
let llena: Filled[];
let sofia: string;
let mariana: string;
let pkgSofia: string;
const NOW = at('2026-11-23', '10:00');
/** El momento en que alguien cancela y se libera un lugar. */
const T = at('2026-11-24', '09:00');
const MIN = 60_000;

const entryOf = async (id: string) => (await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, id)))[0];
const noticesOf = async (studentId: string, kind: string) =>
  db
    .select()
    .from(studentNotification)
    .where(and(eq(studentNotification.studentId, studentId), eq(studentNotification.kind, kind)));
const join = (studentId: string, now = NOW) => joinWaitlist(db, alumna(studentId), { studentId, classId: cls }, now);
const cancelFirst = (now: Date, expected?: 'tarde') =>
  cancelBooking(db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId, expected }, now);

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '18:00');
  llena = await fillClass(db, cls, NOW);
  sofia = await makeStudent(db, 'Sofía');
  mariana = await makeStudent(db, 'Mariana');
  pkgSofia = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
  await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
});

describe('anotarse', () => {
  it('en una clase llena, sin que cueste', async () => {
    const { entryId } = await join(sofia);
    expect((await entryOf(entryId)).status).toBe('esperando');
    expect(await balanceOf(db, pkgSofia)).toBe(12);
  });

  it('no si la clase todavía tiene lugar', async () => {
    const vacia = await makeClass(db, studio, '2026-11-25', '19:00');
    await expect(joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: vacia }, NOW)).rejects.toThrow('Esta clase todavía tiene lugar: resérvala.');
  });

  it('no sin una clase disponible para ese día', async () => {
    const nueva = await makeStudent(db, 'Nueva');
    await expect(join(nueva)).rejects.toBeInstanceOf(NoCreditError);
    await expect(join(nueva)).rejects.toThrow('Para anotarte necesitas tener una clase disponible para ese día.');
  });

  it('no dos veces, ni si ya tiene lugar en la clase', async () => {
    await join(sofia);
    await expect(join(sofia)).rejects.toThrow('Ya estás en la lista de esta clase.');
    await expect(join(llena[0].studentId)).rejects.toThrow('Ya tienes lugar en esta clase.');
  });

  it('también en la última hora: si ahí se libera un lugar, le llega el aviso para todas', async () => {
    const { entryId } = await join(sofia, at('2026-11-25', '17:00'));
    expect((await entryOf(entryId)).status).toBe('esperando');
  });
});

describe('cuando se libera un lugar', () => {
  it('se le ofrece a la primera, con 30 minutos y ese reformer apartado', async () => {
    const s = await join(sofia);
    const m = await join(mariana);
    await cancelFirst(T);
    const e = await entryOf(s.entryId);
    expect(e.status).toBe('ofrecida');
    expect(e.reformerId).toBe(llena[0].reformerId);
    expect(e.offerExpiresAt).toEqual(new Date(T.getTime() + 30 * MIN));
    expect((await entryOf(m.entryId)).status).toBe('esperando');
    const [n] = await noticesOf(sofia, 'lugar_liberado');
    expect(n).toMatchObject({ title: 'Se liberó tu lugar', body: 'Mié 25 nov · 6:00 PM con Gaby. Tienes hasta las 9:30 AM para tomarlo.', href: `/clase/${cls}` });
  });

  it('salta a una cuenta desactivada, y esa no recibe nada', async () => {
    const s = await join(sofia);
    const m = await join(mariana);
    await db.update(student).set({ active: false }).where(eq(student.id, sofia));
    await cancelFirst(T);
    expect((await entryOf(s.entryId)).status).toBe('esperando');
    expect(await noticesOf(sofia, 'lugar_liberado')).toHaveLength(0);
    const next = await entryOf(m.entryId);
    expect(next.status).toBe('ofrecida');
    expect(next.reformerId).toBe(llena[0].reformerId);
  });

  it('mientras dura la oferta, nadie más puede reservar ese lugar', async () => {
    await join(sofia);
    await cancelFirst(T);
    const otra = await makeStudent(db, 'Otra');
    await grantPackage(db, SISTEMA, { studentId: otra, typeKey: '12' }, NOW);
    await expect(book(db, alumna(otra), { studentId: otra, classId: cls }, T)).rejects.toBeInstanceOf(ClassFullError);
    await expect(book(db, alumna(otra), { studentId: otra, classId: cls, reformerId: llena[0].reformerId }, T)).rejects.toBeInstanceOf(ClassFullError);
  });

  it('salta a quien ya no tiene clase para ese día, y esa sigue esperando', async () => {
    const vero = await makeStudent(db, 'Vero');
    await grantPackage(db, SISTEMA, { studentId: vero, typeKey: 'ilimitado' }, NOW);
    const v = await join(vero);
    const m = await join(mariana);
    // Vero usa su clase del día en otra hora.
    const manana = await makeClass(db, studio, '2026-11-25', '07:00');
    await book(db, alumna(vero), { studentId: vero, classId: manana }, NOW);
    await cancelFirst(T);
    expect((await entryOf(v.entryId)).status).toBe('esperando');
    expect((await entryOf(m.entryId)).status).toBe('ofrecida');
  });

  it('una cancelación tarde también libera y ofrece', async () => {
    const s = await join(sofia);
    const r = await cancelFirst(at('2026-11-25', '13:00'), 'tarde');
    expect(r.kind).toBe('tarde');
    expect((await entryOf(s.entryId)).status).toBe('ofrecida');
  });

  it('en la última hora no se aparta: el lugar queda en el horario y se avisa a las de la fila que pueden tomarlo', async () => {
    const s = await join(sofia);
    const m = await join(mariana);
    // Una de la fila sin clase para ese día (directo a la tabla: anotarse le pediría una).
    const sinClase = await makeStudent(db, 'Sin clase');
    await db.insert(waitlistEntry).values({ classId: cls, studentId: sinClase, createdAt: NOW, updatedAt: NOW });
    await cancelFirst(at('2026-11-25', '17:10'), 'tarde');
    expect((await entryOf(s.entryId)).status).toBe('esperando');
    expect((await entryOf(m.entryId)).status).toBe('esperando');
    const [n] = await noticesOf(sofia, 'lugar_para_todas');
    expect(n).toMatchObject({ title: 'Se liberó un lugar', body: 'Mié 25 nov · 6:00 PM con Gaby. Es de quien lo reserve primero.', href: `/clase/${cls}?aviso=lugar` });
    expect(await noticesOf(mariana, 'lugar_para_todas')).toHaveLength(1);
    expect(await noticesOf(sinClase, 'lugar_para_todas')).toHaveLength(0);
    expect(await noticesOf(sofia, 'lugar_liberado')).toHaveLength(0);
    // La primera que reserva se lo queda y sale de la fila; la otra sigue esperando y ya no hay lugar.
    const r = await book(db, alumna(mariana), { studentId: mariana, classId: cls }, at('2026-11-25', '17:15'));
    expect(r.reformerId).toBe(llena[0].reformerId);
    expect((await entryOf(m.entryId)).status).toBe('aceptada');
    expect((await entryOf(s.entryId)).status).toBe('esperando');
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: cls }, at('2026-11-25', '17:16'))).rejects.toBeInstanceOf(ClassFullError);
  });

  it('el aviso para todas no le llega a quien dijo que no ni a quien se le acabó el tiempo; si se vuelve a anotar, sí', async () => {
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    const s = await join(sofia);
    const m = await join(mariana);
    const a = await join(ana);
    // Faltan 75 minutos: todavía por turnos. Sofía dice que no y pasa a Mariana.
    await cancelFirst(at('2026-11-25', '16:45'), 'tarde');
    expect((await entryOf(s.entryId)).status).toBe('ofrecida');
    await leaveWaitlist(db, alumna(sofia), { studentId: sofia, entryId: s.entryId }, at('2026-11-25', '16:50'));
    expect((await entryOf(m.entryId)).status).toBe('ofrecida');
    // A Mariana se le acaba el tiempo a las 5:20, ya en la última hora: el lugar es para todas.
    await expireOffers(db, at('2026-11-25', '17:20'));
    expect((await entryOf(m.entryId)).status).toBe('vencida');
    expect((await entryOf(a.entryId)).status).toBe('esperando');
    expect(await noticesOf(ana, 'lugar_para_todas')).toHaveLength(1);
    expect(await noticesOf(sofia, 'lugar_para_todas')).toHaveLength(0);
    expect(await noticesOf(mariana, 'lugar_para_todas')).toHaveLength(0);
    // Ana lo reserva; Sofía se vuelve a anotar y, si se libera otro, a ella sí le llega.
    await book(db, alumna(ana), { studentId: ana, classId: cls }, at('2026-11-25', '17:21'));
    await join(sofia, at('2026-11-25', '17:25'));
    await cancelBooking(db, alumna(llena[1].studentId), { studentId: llena[1].studentId, bookingId: llena[1].bookingId, expected: 'tarde' }, at('2026-11-25', '17:30'));
    expect(await noticesOf(sofia, 'lugar_para_todas')).toHaveLength(1);
  });

  it('para todas, con la reserva ya cerrada (cierraMinutos) no se avisa: nadie podría reservarlo', async () => {
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, cierraMinutos: 15 } });
    await join(sofia);
    // Faltan 20 minutos: la reserva sigue abierta y le llega el aviso.
    await cancelFirst(at('2026-11-25', '17:40'), 'tarde');
    expect(await noticesOf(sofia, 'lugar_para_todas')).toHaveLength(1);
    // Faltan 10: la reserva ya se cerró; el lugar que se libera no se avisa.
    await cancelBooking(db, alumna(llena[1].studentId), { studentId: llena[1].studentId, bookingId: llena[1].bookingId, expected: 'tarde' }, at('2026-11-25', '17:50'));
    expect(await noticesOf(sofia, 'lugar_para_todas')).toHaveLength(1);
  });

  it('con «sin turnos», el lugar es para todas desde que alguien cancela, aunque falten días', async () => {
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, esperaSinTurnos: true } });
    const s = await join(sofia);
    await cancelFirst(T);
    expect((await entryOf(s.entryId)).status).toBe('esperando');
    expect(await noticesOf(sofia, 'lugar_para_todas')).toHaveLength(1);
    expect(await noticesOf(sofia, 'lugar_liberado')).toHaveLength(0);
  });

  it('para todas, cambiarse de reformer no libera otro lugar: no se vuelve a avisar', async () => {
    await join(sofia);
    await cancelFirst(at('2026-11-25', '17:10'), 'tarde');
    expect(await noticesOf(sofia, 'lugar_para_todas')).toHaveLength(1);
    await changeReformer(db, alumna(llena[1].studentId), { studentId: llena[1].studentId, bookingId: llena[1].bookingId, reformerId: llena[0].reformerId }, at('2026-11-25', '17:12'));
    expect(await noticesOf(sofia, 'lugar_para_todas')).toHaveLength(1);
  });

  it('para todas, reservar el reformer que se le había apartado no libera otro lugar: no se vuelve a avisar', async () => {
    const s = await join(sofia);
    await join(mariana);
    // Faltan 75 minutos: por turnos, a Sofía se le aparta el lugar hasta las 5:15.
    await cancelFirst(at('2026-11-25', '16:45'), 'tarde');
    expect((await entryOf(s.entryId)).status).toBe('ofrecida');
    // Ya en la última hora se libera otro: es para todas y a Mariana le llega.
    await cancelBooking(db, alumna(llena[1].studentId), { studentId: llena[1].studentId, bookingId: llena[1].bookingId, expected: 'tarde' }, at('2026-11-25', '17:05'));
    expect(await noticesOf(mariana, 'lugar_para_todas')).toHaveLength(1);
    // Sofía reserva el suyo: el otro sigue libre, pero no se liberó nada nuevo.
    const r = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, at('2026-11-25', '17:06'));
    expect(r.reformerId).toBe(llena[0].reformerId);
    expect(await noticesOf(mariana, 'lugar_para_todas')).toHaveLength(1);
  });

  it('dos lugares libres de una vez se ofrecen a dos alumnas distintas', async () => {
    const tercera = await makeStudent(db, 'Tercera');
    await grantPackage(db, SISTEMA, { studentId: tercera, typeKey: '12' }, NOW);
    const s = await join(sofia);
    const m = await join(mariana);
    const t = await join(tercera);
    // Un reformer más en el salón deja un lugar libre sin que nadie lo ofrezca; la cancelación libera el segundo.
    const [seis] = await db.insert(reformer).values({ number: 6 }).returning({ id: reformer.id });
    await cancelFirst(T);
    const es = await entryOf(s.entryId);
    const em = await entryOf(m.entryId);
    expect(es.status).toBe('ofrecida');
    expect(em.status).toBe('ofrecida');
    expect(new Set([es.reformerId, em.reformerId])).toEqual(new Set([llena[0].reformerId, seis.id]));
    expect((await entryOf(t.entryId)).status).toBe('esperando');
    expect(await noticesOf(sofia, 'lugar_liberado')).toHaveLength(1);
    expect(await noticesOf(mariana, 'lugar_liberado')).toHaveLength(1);
  });

  it('una alumna con una sola clase no aparta lugar en dos clases a la vez: el segundo pasa a la siguiente', async () => {
    const otraClase = await makeClass(db, studio, '2026-11-25', '19:00');
    const llenaB = await fillClass(db, otraClase, NOW);
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, NOW);
    const a1 = await join(ana);
    const a2 = await joinWaitlist(db, alumna(ana), { studentId: ana, classId: otraClase }, NOW);
    const m2 = await joinWaitlist(db, alumna(mariana), { studentId: mariana, classId: otraClase }, NOW);
    await cancelFirst(T);
    await cancelBooking(db, alumna(llenaB[0].studentId), { studentId: llenaB[0].studentId, bookingId: llenaB[0].bookingId }, T);
    expect((await entryOf(a1.entryId)).status).toBe('ofrecida');
    expect((await entryOf(a2.entryId)).status).toBe('esperando');
    const em = await entryOf(m2.entryId);
    expect(em.status).toBe('ofrecida');
    expect(em.reformerId).toBe(llenaB[0].reformerId);
    expect(await noticesOf(ana, 'lugar_liberado')).toHaveLength(1);
  });

  it('la oferta nunca pasa de la hora en que empieza la clase', async () => {
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, esperaDejaDeOfrecerMinutos: 10, esperaMinutosOferta: 30 } });
    const s = await join(sofia);
    await cancelFirst(at('2026-11-25', '17:40'), 'tarde');
    const e = await entryOf(s.entryId);
    expect(e.status).toBe('ofrecida');
    expect(e.offerExpiresAt).toEqual(at('2026-11-25', '18:00'));
  });

  it('con turnos hasta el inicio, la segunda oferta a la misma fila avisa aunque venza a la misma hora (la de la clase) (G18)', async () => {
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, esperaDejaDeOfrecerMinutos: 0, esperaMinutosOferta: 30 } });
    const s = await join(sofia);
    await cancelFirst(at('2026-11-25', '17:40'), 'tarde');
    expect((await entryOf(s.entryId)).offerExpiresAt).toEqual(at('2026-11-25', '18:00'));
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.id, llena[0].reformerId));
    expect(await acceptOffer(db, alumna(sofia), { studentId: sofia, entryId: s.entryId }, at('2026-11-25', '17:42'))).toEqual({ ok: false, reason: 'sin_lugar' });
    await cancelBooking(db, alumna(llena[1].studentId), { studentId: llena[1].studentId, bookingId: llena[1].bookingId, expected: 'tarde' }, at('2026-11-25', '17:43'));
    expect(await entryOf(s.entryId)).toMatchObject({ status: 'ofrecida', reformerId: llena[1].reformerId, offerExpiresAt: at('2026-11-25', '18:00') });
    expect(await noticesOf(sofia, 'lugar_liberado')).toHaveLength(2);
  });
});

describe('tomar o pasar el lugar', () => {
  let s: { entryId: string };
  let m: { entryId: string };
  beforeEach(async () => {
    s = await join(sofia);
    m = await join(mariana);
    await cancelFirst(T);
  });

  it('lo reserva en el reformer apartado y ahí descuenta la clase', async () => {
    const r = await acceptOffer(db, alumna(sofia), { studentId: sofia, entryId: s.entryId }, new Date(T.getTime() + 10 * MIN));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.booking.reformerNumber).toBe(llena[0].reformerNumber);
    expect(await balanceOf(db, pkgSofia)).toBe(11);
    expect((await entryOf(s.entryId)).status).toBe('aceptada');
    expect((await entryOf(m.entryId)).status).toBe('esperando');
    expect(await noticesOf(sofia, 'reserva_hecha')).toHaveLength(1);
  });

  it('a los 30 minutos justos ya no: se acabó el tiempo y pasa a la siguiente', async () => {
    const late = new Date(T.getTime() + 30 * MIN);
    const r = await acceptOffer(db, alumna(sofia), { studentId: sofia, entryId: s.entryId }, late);
    expect(r).toEqual({ ok: false, reason: 'se_acabo_el_tiempo' });
    expect((await entryOf(s.entryId)).status).toBe('vencida');
    expect(await balanceOf(db, pkgSofia)).toBe(12);
    const [n] = await noticesOf(sofia, 'tiempo_acabado');
    expect(n.title).toBe('Se acabó el tiempo');
    const next = await entryOf(m.entryId);
    expect(next.status).toBe('ofrecida');
    expect(next.reformerId).toBe(llena[0].reformerId);
    expect(next.offerExpiresAt).toEqual(new Date(late.getTime() + 30 * MIN));
  });

  it('si ya no tiene clase al tomarlo, pasa a la siguiente', async () => {
    await db.update(studentPackage).set({ expiresOn: '2026-11-24' }).where(eq(studentPackage.id, pkgSofia));
    const r = await acceptOffer(db, alumna(sofia), { studentId: sofia, entryId: s.entryId }, new Date(T.getTime() + 5 * MIN));
    expect(r).toEqual({ ok: false, reason: 'sin_clase' });
    expect((await entryOf(s.entryId)).status).toBe('vencida');
    expect((await entryOf(m.entryId)).status).toBe('ofrecida');
    expect(await db.select().from(booking).where(eq(booking.studentId, sofia))).toHaveLength(0);
  });

  it('«No lo quiero» pasa el lugar a la siguiente', async () => {
    await leaveWaitlist(db, alumna(sofia), { studentId: sofia, entryId: s.entryId }, new Date(T.getTime() + 5 * MIN));
    expect((await entryOf(s.entryId)).status).toBe('retirada');
    expect((await entryOf(m.entryId)).status).toBe('ofrecida');
  });

  it('salir mientras espera no mueve nada', async () => {
    await leaveWaitlist(db, alumna(mariana), { studentId: mariana, entryId: m.entryId }, T);
    expect((await entryOf(m.entryId)).status).toBe('retirada');
    expect((await entryOf(s.entryId)).status).toBe('ofrecida');
    await expect(leaveWaitlist(db, alumna(mariana), { studentId: mariana, entryId: m.entryId }, T)).rejects.toThrow('Ya no estás en esa lista.');
  });

  it('no toma la oferta de otra, ni un lugar que no se le ha ofrecido', async () => {
    await expect(acceptOffer(db, alumna(mariana), { studentId: mariana, entryId: s.entryId }, T)).rejects.toThrow('Ya no estás en esa lista.');
    await expect(acceptOffer(db, alumna(mariana), { studentId: mariana, entryId: m.entryId }, T)).rejects.toThrow('Todavía no se libera un lugar para ti.');
  });

  it('una alumna no actúa por otra: ni la anota, ni la saca, ni toma su lugar', async () => {
    const otra = await makeStudent(db, 'Otra');
    await grantPackage(db, SISTEMA, { studentId: otra, typeKey: '12' }, NOW);
    const as = alumna(mariana);
    const soon = new Date(T.getTime() + 5 * MIN);
    await expect(joinWaitlist(db, as, { studentId: otra, classId: cls }, soon)).rejects.toThrow('No encontramos tu cuenta.');
    await expect(acceptOffer(db, as, { studentId: sofia, entryId: s.entryId }, soon)).rejects.toThrow('Ya no estás en esa lista.');
    await expect(leaveWaitlist(db, as, { studentId: sofia, entryId: s.entryId }, soon)).rejects.toThrow('Ya no estás en esa lista.');
    expect(await db.select().from(waitlistEntry).where(eq(waitlistEntry.studentId, otra))).toHaveLength(0);
    const e = await entryOf(s.entryId);
    expect(e.status).toBe('ofrecida');
    expect(e.reformerId).toBe(llena[0].reformerId);
    expect((await entryOf(m.entryId)).status).toBe('esperando');
    expect(await balanceOf(db, pkgSofia)).toBe(12);
    expect(await db.select().from(booking).where(eq(booking.studentId, sofia))).toHaveLength(0);
  });

  it('si la clase ya empezó, la oferta se cierra sin aviso y el lugar no pasa a nadie', async () => {
    const r = await acceptOffer(db, alumna(sofia), { studentId: sofia, entryId: s.entryId }, at('2026-11-25', '18:05'));
    expect(r).toEqual({ ok: false, reason: 'se_acabo_el_tiempo' });
    expect((await entryOf(s.entryId)).status).toBe('vencida');
    expect(await noticesOf(sofia, 'tiempo_acabado')).toHaveLength(0);
    expect((await entryOf(m.entryId)).status).toBe('esperando');
    expect(await noticesOf(mariana, 'lugar_liberado')).toHaveLength(0);
    expect(await balanceOf(db, pkgSofia)).toBe(12);
  });

  it('si el estudio canceló la clase, tampoco se toma, sin aviso y sin pasar el lugar', async () => {
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, cls));
    const r = await acceptOffer(db, alumna(sofia), { studentId: sofia, entryId: s.entryId }, new Date(T.getTime() + 5 * MIN));
    expect(r).toEqual({ ok: false, reason: 'se_acabo_el_tiempo' });
    expect((await entryOf(s.entryId)).status).toBe('vencida');
    expect(await noticesOf(sofia, 'tiempo_acabado')).toHaveLength(0);
    expect((await entryOf(m.entryId)).status).toBe('esperando');
    expect(await balanceOf(db, pkgSofia)).toBe(12);
  });

  it('una oferta vencida se vence al reservar aunque el reloj no haya pasado, y el lugar pasa a la siguiente', async () => {
    const otra = await makeStudent(db, 'Otra');
    await grantPackage(db, SISTEMA, { studentId: otra, typeKey: '12' }, NOW);
    const touch = new Date(T.getTime() + 35 * MIN);
    await expect(book(db, alumna(otra), { studentId: otra, classId: cls }, touch)).rejects.toBeInstanceOf(ClassFullError);
    expect((await entryOf(s.entryId)).status).toBe('vencida');
    expect(await noticesOf(sofia, 'tiempo_acabado')).toHaveLength(1);
    const next = await entryOf(m.entryId);
    expect(next.status).toBe('ofrecida');
    expect(next.reformerId).toBe(llena[0].reformerId);
    expect(next.offerExpiresAt).toEqual(new Date(touch.getTime() + 30 * MIN));
  });

  it('si nadie en la fila puede tomarlo, al vencerse queda libre y la reserva entra', async () => {
    await leaveWaitlist(db, alumna(mariana), { studentId: mariana, entryId: m.entryId }, T);
    const otra = await makeStudent(db, 'Otra');
    await grantPackage(db, SISTEMA, { studentId: otra, typeKey: '12' }, NOW);
    const r = await book(db, alumna(otra), { studentId: otra, classId: cls }, new Date(T.getTime() + 35 * MIN));
    expect(r.reformerId).toBe(llena[0].reformerId);
    expect((await entryOf(s.entryId)).status).toBe('vencida');
    expect(await noticesOf(sofia, 'tiempo_acabado')).toHaveLength(1);
  });

  it('también se vence al anotarse otra en la lista', async () => {
    const otra = await makeStudent(db, 'Otra');
    await grantPackage(db, SISTEMA, { studentId: otra, typeKey: '12' }, NOW);
    const o = await join(otra, new Date(T.getTime() + 35 * MIN));
    expect((await entryOf(s.entryId)).status).toBe('vencida');
    expect((await entryOf(m.entryId)).status).toBe('ofrecida');
    expect((await entryOf(o.entryId)).status).toBe('esperando');
  });

  it('si reserva por su cuenta otro reformer teniendo un lugar apartado, sale de la fila y el apartado pasa a la siguiente', async () => {
    const [seis] = await db.insert(reformer).values({ number: 6 }).returning({ id: reformer.id });
    // Sin pedir uno se quedaría con el apartado (booking-book.test.ts); aquí pide el 6.
    const r = await book(db, alumna(sofia), { studentId: sofia, classId: cls, reformerId: seis.id }, new Date(T.getTime() + 5 * MIN));
    expect(r.reformerId).toBe(seis.id);
    expect((await entryOf(s.entryId)).status).toBe('aceptada');
    const next = await entryOf(m.entryId);
    expect(next.status).toBe('ofrecida');
    expect(next.reformerId).toBe(llena[0].reformerId);
  });

  it('si el estudio dejó de usar el reformer apartado, lo toma en otro libre', async () => {
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.id, llena[0].reformerId));
    const [seis] = await db.insert(reformer).values({ number: 6 }).returning({ id: reformer.id });
    const r = await acceptOffer(db, alumna(sofia), { studentId: sofia, entryId: s.entryId }, new Date(T.getTime() + 5 * MIN));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.booking).toMatchObject({ reformerId: seis.id, reformerNumber: 6 });
    expect((await entryOf(s.entryId)).status).toBe('aceptada');
    expect(await balanceOf(db, pkgSofia)).toBe(11);
  });

  it('si el estudio dejó de usar el reformer apartado y no queda otro, vuelve a esperar con su turno y no descuenta nada (G18)', async () => {
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.id, llena[0].reformerId));
    const r = await acceptOffer(db, alumna(sofia), { studentId: sofia, entryId: s.entryId }, new Date(T.getTime() + 5 * MIN));
    expect(r).toEqual({ ok: false, reason: 'sin_lugar' });
    expect(await entryOf(s.entryId)).toMatchObject({ status: 'esperando', reformerId: null, offerExpiresAt: null });
    expect(await balanceOf(db, pkgSofia)).toBe(12);
    expect(await db.select().from(booking).where(eq(booking.studentId, sofia))).toHaveLength(0);
  });

  it('después de volver a esperar, el siguiente lugar es para ella primero y le llega otro aviso', async () => {
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.id, llena[0].reformerId));
    await acceptOffer(db, alumna(sofia), { studentId: sofia, entryId: s.entryId }, new Date(T.getTime() + 5 * MIN));
    await cancelBooking(db, alumna(llena[1].studentId), { studentId: llena[1].studentId, bookingId: llena[1].bookingId }, new Date(T.getTime() + 10 * MIN));
    expect(await entryOf(s.entryId)).toMatchObject({ status: 'ofrecida', reformerId: llena[1].reformerId });
    expect((await entryOf(m.entryId)).status).toBe('esperando');
    expect(await noticesOf(sofia, 'lugar_liberado')).toHaveLength(2);
  });

  it('después de que se le acabó el tiempo puede anotarse otra vez', async () => {
    const late = new Date(T.getTime() + 31 * MIN);
    await acceptOffer(db, alumna(sofia), { studentId: sofia, entryId: s.entryId }, late);
    const again = await join(sofia, late);
    expect((await entryOf(again.entryId)).status).toBe('esperando');
    expect(await noticesOf(sofia, 'tiempo_acabado')).toHaveLength(1);
  });
});

describe('una oferta vencida se vence al tocar la clase, aunque el reloj no haya pasado', () => {
  let s: { entryId: string };
  const late = new Date(T.getTime() + 35 * MIN);
  beforeEach(async () => {
    s = await join(sofia);
    await cancelFirst(T);
  });

  it('al cambiarse de reformer: el que tenía apartado se puede tomar', async () => {
    const r = await changeReformer(db, alumna(llena[1].studentId), { studentId: llena[1].studentId, bookingId: llena[1].bookingId, reformerId: llena[0].reformerId }, late);
    expect(r.reformerNumber).toBe(llena[0].reformerNumber);
    expect((await entryOf(s.entryId)).status).toBe('vencida');
    expect(await noticesOf(sofia, 'tiempo_acabado')).toHaveLength(1);
    const [b] = await db.select().from(booking).where(eq(booking.id, llena[1].bookingId));
    expect(b.reformerId).toBe(llena[0].reformerId);
  });

  it('al cancelar: el lugar apartado pasa a la siguiente', async () => {
    const m = await join(mariana);
    await cancelBooking(db, alumna(llena[1].studentId), { studentId: llena[1].studentId, bookingId: llena[1].bookingId }, late);
    expect((await entryOf(s.entryId)).status).toBe('vencida');
    expect(await noticesOf(sofia, 'tiempo_acabado')).toHaveLength(1);
    const next = await entryOf(m.entryId);
    expect(next.status).toBe('ofrecida');
    expect(next.reformerId).toBe(llena[0].reformerId);
  });

  it('al salir de la lista: si a la suya ya se le acabó el tiempo, se le avisa y ya no está', async () => {
    const m = await join(mariana);
    await expect(leaveWaitlist(db, alumna(sofia), { studentId: sofia, entryId: s.entryId }, late)).rejects.toThrow('Ya no estás en esa lista.');
    expect((await entryOf(s.entryId)).status).toBe('vencida');
    expect(await noticesOf(sofia, 'tiempo_acabado')).toHaveLength(1);
    expect((await entryOf(m.entryId)).status).toBe('ofrecida');
  });

  it('al salir otra de la lista: la vencida no se queda con el lugar', async () => {
    const m = await join(mariana);
    const otra = await makeStudent(db, 'Otra');
    await grantPackage(db, SISTEMA, { studentId: otra, typeKey: '12' }, NOW);
    const o = await join(otra);
    await leaveWaitlist(db, alumna(mariana), { studentId: mariana, entryId: m.entryId }, late);
    expect((await entryOf(m.entryId)).status).toBe('retirada');
    expect((await entryOf(s.entryId)).status).toBe('vencida');
    const next = await entryOf(o.entryId);
    expect(next.status).toBe('ofrecida');
    expect(next.reformerId).toBe(llena[0].reformerId);
  });
});

describe('los nombres que usa la pantalla (2e-espera)', () => {
  it('salir de una lista en la que ya no está lanza NotInListError, con su texto', async () => {
    const { entryId } = await join(sofia);
    await leaveWaitlist(db, alumna(sofia), { studentId: sofia, entryId }, NOW);
    const err = await leaveWaitlist(db, alumna(sofia), { studentId: sofia, entryId }, NOW).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(NotInListError);
    expect((err as Error).message).toBe(NOT_IN_LIST);
  });

  it('una fila ajena o que no existe también es NotInListError', async () => {
    const { entryId } = await join(mariana);
    await expect(acceptOffer(db, alumna(sofia), { studentId: sofia, entryId }, NOW)).rejects.toBeInstanceOf(NotInListError);
    await expect(acceptOffer(db, alumna(sofia), { studentId: sofia, entryId: 'x' }, NOW)).rejects.toBeInstanceOf(NotInListError);
  });

  it('los textos de anotarse tienen nombre y no cambiaron', () => {
    expect(TODAVIA_HAY_LUGAR).toBe('Esta clase todavía tiene lugar: resérvala.');
    expect(SIN_CLASE_PARA_ANOTARSE).toBe('Para anotarte necesitas tener una clase disponible para ese día.');
  });

  it('la clave de «Se acabó el tiempo» sale de tiempoKey', () => {
    expect(notices.tiempoAcabado('fila-1', 'clase-1', { when: 'Mié 25 nov · 6:00 PM', time: '6:00 PM', coach: 'Gaby' }).dedupeKey).toBe(tiempoKey('fila-1'));
    expect(tiempoKey('fila-1')).toBe('tiempo:fila-1');
  });
});
