import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, studentNotification, studentPackage, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { ClassFullError, NoCreditError, balanceOf } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { acceptOffer, joinWaitlist, leaveWaitlist } from '@/lib/booking/waitlist';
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
const cancelFirst = (now: Date) => cancelBooking(db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId }, now);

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

  it('no dentro de la última hora', async () => {
    await expect(join(sofia, at('2026-11-25', '17:00'))).rejects.toThrow('Ya falta poco para esta clase. Si se libera un lugar, lo verás en el horario.');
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
    expect(n).toMatchObject({ title: 'Se liberó tu lugar', body: 'Mié 25 nov · 6:00 PM con Gaby', href: `/clase/${cls}` });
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
    const r = await cancelFirst(at('2026-11-25', '13:00'));
    expect(r.kind).toBe('tarde');
    expect((await entryOf(s.entryId)).status).toBe('ofrecida');
  });

  it('en la última hora ya no se ofrece: el lugar queda en el horario para quien llegue', async () => {
    const s = await join(sofia);
    await cancelFirst(at('2026-11-25', '17:10'));
    expect((await entryOf(s.entryId)).status).toBe('esperando');
    const r = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, at('2026-11-25', '17:15'));
    expect(r.reformerId).toBe(llena[0].reformerId);
    expect((await entryOf(s.entryId)).status).toBe('aceptada');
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

  it('«Ya no puedo» pasa el lugar a la siguiente', async () => {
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

  it('después de que se le acabó el tiempo puede anotarse otra vez', async () => {
    const late = new Date(T.getTime() + 31 * MIN);
    await acceptOffer(db, alumna(sofia), { studentId: sofia, entryId: s.entryId }, late);
    const again = await join(sofia, late);
    expect((await entryOf(again.entryId)).status).toBe('esperando');
    expect(await noticesOf(sofia, 'tiempo_acabado')).toHaveLength(1);
  });
});
