import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, creditMovement, setting, studentNotification, waitlistEntry } from '@/db/schema';
import { loadMovimientos } from '@/lib/alumna/movimientos';
import { deliverableUntil } from '@/lib/avisos/vigencia';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { CLASE_YA_EMPEZO, cancelClass, cancelClassInTx, closeDay } from '@/lib/booking/class-cancel';
import { closeFinishedClasses } from '@/lib/booking/clock';
import { NoCreditError, balanceOf } from '@/lib/booking/core';
import { notices } from '@/lib/booking/notices';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { createTestDb, makeMember } from './helpers/db';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';

let db: Db;
let studio: Studio;
let cls: string;
const NOW = at('2026-11-23', '10:00');

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '18:00');
});

const avisosDe = async (kind: string) => (await db.select().from(studentNotification)).filter((n) => n.kind === kind);

describe('el estudio cancela una clase', () => {
  it('regresa todas las reservas, cierra la fila y avisa a cada alumna', async () => {
    const llena = await fillClass(db, cls, NOW);
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const w = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    const r = await cancelClass(db, SISTEMA, { classId: cls, reason: '  La coach se enfermó  ' }, at('2026-11-25', '15:00'));
    expect(r.returned).toBe(5);
    const [c] = await db.select().from(classSession).where(eq(classSession.id, cls));
    expect(c).toMatchObject({ status: 'cancelada', cancelReason: 'La coach se enfermó' });
    const rows = await db.select().from(booking).where(eq(booking.classId, cls));
    expect(rows.every((b) => b.status === 'cancelada')).toBe(true);
    expect(await balanceOf(db, rows[0].packageId)).toBe(12);
    const avisos = await avisosDe('clase_cancelada');
    expect(avisos).toHaveLength(5);
    expect(avisos.map((n) => n.studentId).sort()).toEqual(llena.map((l) => l.studentId).sort());
    expect(avisos[0]).toMatchObject({ title: 'El estudio canceló tu clase', body: 'Mié 25 nov · 6:00 PM con Gaby. La clase regresó a tu paquete. Mensaje del estudio: La coach se enfermó' });
    const [e] = await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, w.entryId));
    expect(e.status).toBe('vencida');
    // Cada reserva deja su movimiento de clase cancelada.
    const movs = (await db.select().from(creditMovement)).filter((m) => m.reason === 'clase_cancelada');
    expect(movs).toHaveLength(5);
    expect(movs.every((m) => m.delta === 1 && m.actorKind === 'sistema')).toBe(true);
  });

  it('regresa la clase aunque falten menos de 6 horas, y libera el día del Ilimitado', async () => {
    const vero = await makeStudent(db, 'Vero');
    const packageId = await grantPackage(db, SISTEMA, { studentId: vero, typeKey: 'ilimitado' }, NOW);
    await book(db, alumna(vero), { studentId: vero, classId: cls }, NOW);
    const r = await cancelClass(db, SISTEMA, { classId: cls }, at('2026-11-25', '17:30'));
    expect(r.returned).toBe(1);
    const movs = (await db.select().from(creditMovement)).filter((m) => m.reason === 'clase_cancelada');
    expect(movs).toMatchObject([{ packageId, studentId: vero, delta: 0 }]);
    expect(await avisosDe('clase_cancelada')).toHaveLength(1);
    const otra = await makeClass(db, studio, '2026-11-25', '19:00');
    await book(db, alumna(vero), { studentId: vero, classId: otra }, at('2026-11-25', '17:35'));
  });

  // Duda 3 de Fable, decidido por el usuario el 2026-12-04: si el estudio cancela una clase que ella ya había cancelado
  // tarde, se le regresa lo que le costó cancelarla tarde y se le dice por qué.
  it('una reserva que ella ya canceló tarde: la clase regresa a su paquete, con su movimiento y su aviso', async () => {
    const llena = await fillClass(db, cls, NOW);
    const ella = llena[0];
    await cancelBooking(db, alumna(ella.studentId), { studentId: ella.studentId, bookingId: ella.bookingId, expected: 'tarde' }, at('2026-11-25', '14:00'));
    const [antes] = await db.select().from(booking).where(eq(booking.id, ella.bookingId));
    expect(await balanceOf(db, antes.packageId)).toBe(11);
    const r = await cancelClass(db, SISTEMA, { classId: cls }, at('2026-11-25', '15:00'));
    expect(r.returned).toBe(5);
    const [b] = await db.select().from(booking).where(eq(booking.id, ella.bookingId));
    // Queda como las que canceló el estudio: ningún contador la ve gastada. La hora en que la canceló ella no cambia.
    expect(b).toMatchObject({ status: 'cancelada', cancelledAt: antes.cancelledAt });
    expect(await balanceOf(db, b.packageId)).toBe(12);
    const movs = (await db.select().from(creditMovement)).filter((m) => m.bookingId === ella.bookingId).map((m) => `${m.reason} ${m.delta}`).sort();
    expect(movs).toEqual(['cancelacion_tarde 0', 'clase_cancelada 1', 'reserva -1']);
    const avisos = await avisosDe('clase_cancelada');
    expect(avisos.map((n) => n.studentId).sort()).toEqual(llena.map((l) => l.studentId).sort());
    expect(avisos.find((n) => n.studentId === ella.studentId)).toMatchObject({
      title: 'El estudio canceló tu clase',
      body: 'El estudio canceló la clase del miércoles 25 a las 6:00 PM que cancelaste tarde. Te devolvimos la clase a tu paquete.',
      href: '/mis-clases',
      dedupeKey: `cancelada:${ella.bookingId}`,
    });
    // En «Ver movimientos», como cualquier clase que el estudio canceló: regresó a su paquete, en tierra.
    const grupos = (await loadMovimientos(db, ella.studentId, at('2026-11-25', '15:05'))).grupos;
    expect(grupos[0].filas.slice(0, 2)).toMatchObject([
      { titulo: 'El estudio canceló una clase', detalle: 'Hoy, 6:00 PM · regresó a tu paquete', delta: 1, regreso: true },
      { titulo: 'Cancelaste tarde', detalle: 'Hoy, 6:00 PM · esa clase no regresa', delta: null },
    ]);
    expect(grupos[0].derecha).toBe('te quedan 12');
    // Cancelarla otra vez no regresa nada más.
    await expect(cancelClass(db, SISTEMA, { classId: cls }, at('2026-11-25', '15:10'))).rejects.toThrow('Esta clase ya estaba cancelada.');
    expect(await balanceOf(db, b.packageId)).toBe(12);
  });

  it('con Ilimitado, le regresa el día: puede reservar otra clase ese día', async () => {
    const vero = await makeStudent(db, 'Vero');
    const packageId = await grantPackage(db, SISTEMA, { studentId: vero, typeKey: 'ilimitado' }, NOW);
    const b = await book(db, alumna(vero), { studentId: vero, classId: cls }, NOW);
    await cancelBooking(db, alumna(vero), { studentId: vero, bookingId: b.bookingId, expected: 'tarde' }, at('2026-11-25', '14:00'));
    const otra = await makeClass(db, studio, '2026-11-25', '19:00');
    await expect(book(db, alumna(vero), { studentId: vero, classId: otra }, at('2026-11-25', '14:30'))).rejects.toThrow(NoCreditError);
    expect(await cancelClass(db, SISTEMA, { classId: cls }, at('2026-11-25', '15:00'))).toEqual({ returned: 1, avisadas: 1 });
    const movs = (await db.select().from(creditMovement)).filter((m) => m.reason === 'clase_cancelada');
    expect(movs).toMatchObject([{ packageId, studentId: vero, delta: 0, bookingId: b.bookingId }]);
    expect(await avisosDe('clase_cancelada')).toMatchObject([
      { studentId: vero, title: 'El estudio canceló tu clase', body: 'El estudio canceló la clase del miércoles 25 a las 6:00 PM que cancelaste tarde. Te devolvimos tu día: puedes reservar otra.', href: '/mis-clases' },
    ]);
    expect((await book(db, alumna(vero), { studentId: vero, classId: otra }, at('2026-11-25', '15:05'))).packageId).toBe(packageId);
  });

  it('con Ilimitado y el ajuste que no gasta el día apagado: queda como cancelada por el estudio, sin aviso (no le costó nada)', async () => {
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, ilimitadoTardeGastaDia: false } });
    const vero = await makeStudent(db, 'Vero');
    await grantPackage(db, SISTEMA, { studentId: vero, typeKey: 'ilimitado' }, NOW);
    const b = await book(db, alumna(vero), { studentId: vero, classId: cls }, NOW);
    await cancelBooking(db, alumna(vero), { studentId: vero, bookingId: b.bookingId, expected: 'tarde' }, at('2026-11-25', '14:00'));
    expect(await cancelClass(db, SISTEMA, { classId: cls }, at('2026-11-25', '15:00'))).toEqual({ returned: 1, avisadas: 0 });
    const [x] = await db.select().from(booking).where(eq(booking.id, b.bookingId));
    expect(x.status).toBe('cancelada');
    expect(await avisosDe('clase_cancelada')).toEqual([]);
  });

  // Revisión del 2026-12-05 (M2, decidido por el usuario): si canceló tarde y volvió a reservar la misma clase, un solo
  // aviso, el de siempre; lo de la cancelada tarde se le regresa igual, sin otro aviso.
  it('canceló tarde y volvió a reservar la misma clase: las dos regresan, con un solo aviso, el de siempre', async () => {
    const sofia = await makeStudent(db, 'Sofía');
    const packageId = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const primera = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: primera.bookingId, expected: 'tarde' }, at('2026-11-25', '14:00'));
    const otra = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, at('2026-11-25', '14:05'));
    expect(await balanceOf(db, packageId)).toBe(10);
    expect(await cancelClass(db, SISTEMA, { classId: cls }, at('2026-11-25', '15:00'))).toEqual({ returned: 2, avisadas: 1 });
    expect(await balanceOf(db, packageId)).toBe(12);
    expect(await avisosDe('clase_cancelada')).toMatchObject([{ studentId: sofia, body: 'Mié 25 nov · 6:00 PM con Gaby. La clase regresó a tu paquete.', dedupeKey: `cancelada:${otra.bookingId}` }]);
    const estados = (await db.select().from(booking).where(eq(booking.classId, cls))).map((b) => b.status);
    expect(estados).toEqual(['cancelada', 'cancelada']);
  });

  // Revisión del 2026-12-05 (N1): canceló tarde dos veces la misma clase (la volvió a reservar entre una y otra): las dos
  // regresan y le llega un solo aviso.
  it('canceló tarde, volvió a reservar y canceló tarde otra vez: las dos regresan, con un solo aviso', async () => {
    const sofia = await makeStudent(db, 'Sofía');
    const packageId = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const primera = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: primera.bookingId, expected: 'tarde' }, at('2026-11-25', '14:00'));
    const segunda = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, at('2026-11-25', '14:05'));
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: segunda.bookingId, expected: 'tarde' }, at('2026-11-25', '14:10'));
    expect(await balanceOf(db, packageId)).toBe(10);
    expect(await cancelClass(db, SISTEMA, { classId: cls }, at('2026-11-25', '15:00'))).toEqual({ returned: 2, avisadas: 1 });
    expect(await balanceOf(db, packageId)).toBe(12);
    const avisos = await avisosDe('clase_cancelada');
    expect(avisos).toHaveLength(1);
    expect(avisos[0].body).toBe('El estudio canceló la clase del miércoles 25 a las 6:00 PM que cancelaste tarde. Te devolvimos la clase a tu paquete.');
  });

  it('una reserva que canceló a tiempo no recibe nada más: ya le había regresado su clase', async () => {
    const sofia = await makeStudent(db, 'Sofía');
    const packageId = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const b = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: b.bookingId, expected: 'a_tiempo' }, NOW);
    expect(await cancelClass(db, SISTEMA, { classId: cls }, at('2026-11-25', '15:00'))).toEqual({ returned: 0, avisadas: 0 });
    expect(await balanceOf(db, packageId)).toBe(12);
    const movs = (await db.select().from(creditMovement)).filter((m) => m.bookingId === b.bookingId).map((m) => `${m.reason} ${m.delta}`).sort();
    expect(movs).toEqual(['cancelacion 1', 'reserva -1']);
    expect(await avisosDe('clase_cancelada')).toEqual([]);
  });

  it('una alumna que canceló y volvió a reservar recibe un solo aviso y recupera su clase', async () => {
    const sofia = await makeStudent(db, 'Sofía');
    const packageId = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const first = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: first.bookingId }, NOW);
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    expect(await cancelClass(db, SISTEMA, { classId: cls }, NOW)).toEqual({ returned: 1, avisadas: 1 });
    expect(await balanceOf(db, packageId)).toBe(12);
    expect(await avisosDe('clase_cancelada')).toHaveLength(1);
  });

  it('cierra una oferta en pie sin avisar «Se acabó el tiempo»', async () => {
    const llena = await fillClass(db, cls, NOW);
    const sofia = await makeStudent(db, 'Sofía');
    const packageId = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '3' }, NOW);
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    const ws = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    const wa = await joinWaitlist(db, alumna(ana), { studentId: ana, classId: cls }, NOW);
    const t = at('2026-11-24', '10:00');
    await cancelBooking(db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId }, t);
    const [offered] = await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, ws.entryId));
    expect(offered.status).toBe('ofrecida');
    // La oferta sigue en pie (vence a las 10:30): al cancelar la clase se cierra sin aviso.
    const r = await cancelClass(db, SISTEMA, { classId: cls }, at('2026-11-24', '10:10'));
    expect(r.returned).toBe(4);
    const entries = await db.select().from(waitlistEntry).where(eq(waitlistEntry.classId, cls));
    expect(entries.map((e) => [e.id, e.status]).sort()).toEqual(
      [
        [ws.entryId, 'vencida'],
        [wa.entryId, 'vencida'],
      ].sort(),
    );
    expect(await avisosDe('tiempo_acabado')).toHaveLength(0);
    // Las que estaban en la fila no tenían reserva: no reciben el aviso de clase cancelada ni movimiento.
    const avisos = await avisosDe('clase_cancelada');
    expect(avisos.map((n) => n.studentId)).not.toContain(sofia);
    expect(avisos.map((n) => n.studentId)).not.toContain(ana);
    expect(await balanceOf(db, packageId)).toBe(3);
  });

  it('la oferta cerrada ya no aparta su clase: el lugar que se libera en otra clase se le ofrece', async () => {
    const otra = await makeClass(db, studio, '2026-11-25', '19:00');
    const llena = await fillClass(db, cls, NOW);
    const llenaOtra = await fillClass(db, otra, NOW);
    // Una sola clase: mientras tenga la oferta en `cls`, no puede apartar otro lugar.
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: 'muestra' }, NOW);
    const enCls = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    const enOtra = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: otra }, NOW);
    const statusOf = async (id: string) => (await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, id)))[0].status;
    const free = (l: { studentId: string; bookingId: string }, t: Date) => cancelBooking(db, alumna(l.studentId), { studentId: l.studentId, bookingId: l.bookingId }, t);

    await free(llena[0], at('2026-11-24', '10:00'));
    expect(await statusOf(enCls.entryId)).toBe('ofrecida');
    // Con la oferta en pie, el lugar que se libera en la otra clase no se le ofrece.
    await free(llenaOtra[0], at('2026-11-24', '10:05'));
    expect(await statusOf(enOtra.entryId)).toBe('esperando');

    await cancelClass(db, SISTEMA, { classId: cls }, at('2026-11-24', '10:10'));
    expect(await statusOf(enCls.entryId)).toBe('vencida');
    // Ya sin la oferta, el siguiente lugar que se libera en la otra clase sí es para ella.
    await free(llenaOtra[1], at('2026-11-24', '10:15'));
    expect(await statusOf(enOtra.entryId)).toBe('ofrecida');
  });

  it('una clase que ya terminó se cancela hasta que acaba ese día; al día siguiente, ya no (decisión del usuario, 2026-12-06; casos de Fable del panel, 1)', async () => {
    // La clase de las 18:00 dura 50 minutos.
    expect(await cancelClass(db, SISTEMA, { classId: cls }, at('2026-11-25', '18:49'))).toEqual({ returned: 0, avisadas: 0 });
    const otra = await makeClass(db, studio, '2026-11-25', '20:00');
    expect(await cancelClass(db, SISTEMA, { classId: otra }, at('2026-11-25', '23:59'))).toEqual({ returned: 0, avisadas: 0 });
    const tercera = await makeClass(db, studio, '2026-11-24', '18:00');
    await expect(cancelClass(db, SISTEMA, { classId: tercera }, at('2026-11-25', '00:00'))).rejects.toThrow('Esta clase ya terminó.');
  });

  it('desde el Inicio (F9, `soloSinEmpezar`) la que ya empezó no se cancela; la que aún no empieza, sí; en Clases, la que ya empezó hoy sigue cancelándose (decisión del usuario, 2026-12-16)', async () => {
    const llena = await fillClass(db, cls, NOW);
    // A la hora en punto ya empezó: no se cancela nada ni se avisa a nadie.
    for (const t of [at('2026-11-25', '18:00'), at('2026-11-25', '18:20'), at('2026-11-25', '18:55')]) {
      await expect(cancelClass(db, SISTEMA, { classId: cls, soloSinEmpezar: true }, t)).rejects.toThrow(CLASE_YA_EMPEZO);
    }
    expect((await db.select().from(classSession).where(eq(classSession.id, cls)))[0].status).toBe('programada');
    expect((await db.select().from(booking).where(eq(booking.classId, cls))).every((b) => b.status === 'reservada')).toBe(true);
    expect(await avisosDe('clase_cancelada')).toHaveLength(0);
    // Un minuto antes, sí.
    const otra = await makeClass(db, studio, '2026-11-25', '20:00');
    expect(await cancelClass(db, SISTEMA, { classId: otra, soloSinEmpezar: true }, at('2026-11-25', '19:59'))).toEqual({ returned: 0, avisadas: 0 });
    // Clases no pasa la opción: la que ya empezó hoy (la coach no llegó) se cancela como siempre.
    expect(await cancelClass(db, SISTEMA, { classId: cls }, at('2026-11-25', '18:20'))).toEqual({ returned: llena.length, avisadas: llena.length });
    // Ya cancelada, dice eso aunque venga del Inicio.
    await expect(cancelClass(db, SISTEMA, { classId: cls, soloSinEmpezar: true }, at('2026-11-25', '18:30'))).rejects.toThrow('Esta clase ya estaba cancelada.');
  });

  it('el reloj ya la cerró: el mismo día se cancela y regresa la clase a todas (tomada, falta y en pie), limpia la lista, quita las metas que ya no tiene y avisa (casos de Fable del panel, 1)', async () => {
    const llena = await fillClass(db, cls, NOW);
    // Una marcada «falta» por la coach; las demás quedan tomadas al cerrar. Para todas es su primera clase: meta 1.
    await db.update(booking).set({ attendance: 'falta' }).where(eq(booking.id, llena[0].bookingId));
    await db.update(booking).set({ attendance: 'llego' }).where(eq(booking.id, llena[1].bookingId));
    await closeFinishedClasses(db, at('2026-11-25', '18:55'));
    const estados = (await db.select().from(booking).where(eq(booking.classId, cls))).map((b) => b.status).sort();
    expect(estados).toEqual(['falta', 'tomada', 'tomada', 'tomada', 'tomada']);
    expect((await avisosDe('meta')).length).toBe(4);
    const saldos = await Promise.all(llena.map(async (f) => balanceOf(db, (await db.select().from(booking).where(eq(booking.id, f.bookingId)))[0].packageId)));
    expect(saldos).toEqual([11, 11, 11, 11, 11]);

    const r = await cancelClass(db, SISTEMA, { classId: cls, reason: 'La coach no llegó' }, at('2026-11-25', '20:00'));
    expect(r.returned).toBe(5);
    const rows = await db.select().from(booking).where(eq(booking.classId, cls));
    expect(rows.every((b) => b.status === 'cancelada' && b.attendance === null && b.attendanceAt === null && b.attendanceBy === null)).toBe(true);
    const despues = await Promise.all(rows.map((b) => balanceOf(db, b.packageId)));
    expect(despues).toEqual([12, 12, 12, 12, 12]);
    // «Llegaste a tu primera clase» ya no es cierto: se quita de su bandeja; volverá a salir cuando la tome de verdad.
    expect(await avisosDe('meta')).toEqual([]);
    expect(await avisosDe('clase_cancelada')).toHaveLength(5);
    expect((await db.select().from(classSession).where(eq(classSession.id, cls)))[0].status).toBe('cancelada');
    // El aviso sale aunque la clase ya terminó: hasta que acaba ese día.
    const [aviso] = await avisosDe('clase_cancelada');
    expect(await deliverableUntil(db, aviso, at('2026-11-25', '20:01'))).toEqual(at('2026-11-26', '00:00'));
    expect(await deliverableUntil(db, aviso, at('2026-11-26', '00:00'))).toBeNull();
  });

  it('con Ilimitado: la clase que el reloj ya cerró y se cancela el mismo día deja libre su día (casos de Fable del panel, 1, revisión)', async () => {
    const vero = await makeStudent(db, 'Vero');
    const packageId = await grantPackage(db, SISTEMA, { studentId: vero, typeKey: 'ilimitado' }, NOW);
    const { bookingId } = await book(db, alumna(vero), { studentId: vero, classId: cls }, NOW);
    await closeFinishedClasses(db, at('2026-11-25', '18:55'));
    expect((await db.select().from(booking).where(eq(booking.id, bookingId)))[0].status).toBe('tomada');
    const noche = await makeClass(db, studio, '2026-11-25', '21:00');
    // Con su clase del día ya tomada, no reserva otra ese día.
    await expect(book(db, alumna(vero), { studentId: vero, classId: noche }, at('2026-11-25', '19:30'))).rejects.toBeInstanceOf(NoCreditError);
    expect((await cancelClass(db, SISTEMA, { classId: cls }, at('2026-11-25', '20:00'))).returned).toBe(1);
    expect((await db.select().from(booking).where(eq(booking.id, bookingId)))[0]).toMatchObject({ status: 'cancelada', attendance: null });
    const movs = (await db.select().from(creditMovement)).filter((m) => m.reason === 'clase_cancelada');
    expect(movs).toMatchObject([{ packageId, studentId: vero, delta: 0 }]);
    expect(await avisosDe('clase_cancelada')).toHaveLength(1);
    expect(await avisosDe('meta')).toEqual([]);
    // El día queda libre: ya reserva la de la noche.
    await book(db, alumna(vero), { studentId: vero, classId: noche }, at('2026-11-25', '20:05'));
  });

  it('una meta que ya tenía por otras clases no se quita', async () => {
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const antes = await makeClass(db, studio, '2026-11-24', '18:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: antes }, NOW);
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await closeFinishedClasses(db, at('2026-11-24', '19:00'));
    await closeFinishedClasses(db, at('2026-11-25', '19:00'));
    expect((await avisosDe('meta')).map((n) => n.dedupeKey)).toEqual(['meta:1']);
    await cancelClass(db, SISTEMA, { classId: cls }, at('2026-11-25', '20:00'));
    expect((await avisosDe('meta')).map((n) => n.dedupeKey)).toEqual(['meta:1']);
  });

  it('una clase cancelada ya no se reserva ni se cancela otra vez', async () => {
    const llena = await fillClass(db, cls, NOW);
    await cancelClass(db, SISTEMA, { classId: cls }, NOW);
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW)).rejects.toThrow('El estudio canceló esta clase.');
    await expect(cancelClass(db, SISTEMA, { classId: cls }, NOW)).rejects.toThrow('Esta clase ya estaba cancelada.');
    // La segunda vez no regresa nada de más ni repite avisos.
    expect(await balanceOf(db, (await db.select().from(booking).where(eq(booking.id, llena[0].bookingId)))[0].packageId)).toBe(12);
    expect(await avisosDe('clase_cancelada')).toHaveLength(5);
  });

  it('una alumna no cancela una clase', async () => {
    const llena = await fillClass(db, cls, NOW);
    const as = alumna(llena[0].studentId) as never;
    await expect(cancelClass(db, as, { classId: cls }, NOW)).rejects.toThrow('No encontramos esa clase.');
    const [c] = await db.select().from(classSession).where(eq(classSession.id, cls));
    expect(c.status).toBe('programada');
    expect((await db.select().from(booking).where(eq(booking.classId, cls))).every((b) => b.status === 'reservada')).toBe(true);
    expect(await avisosDe('clase_cancelada')).toHaveLength(0);
  });

  it('el equipo también la cancela, y una clase que no existe da un error amable', async () => {
    await expect(cancelClass(db, SISTEMA, { classId: 'no-es-una-clase' }, NOW)).rejects.toThrow('Esa clase ya no está en el horario.');
    // Una cuenta de verdad: la clase guarda quién la canceló (`cancelled_by`, plan de la 2b, tarea 5).
    const quien = await makeMember(db, { permissions: [] });
    const r = await cancelClass(db, { kind: 'equipo', id: quien.id }, { classId: cls }, NOW);
    expect(r.returned).toBe(0);
    const [c] = await db.select().from(classSession).where(eq(classSession.id, cls));
    expect(c).toMatchObject({ status: 'cancelada', cancelReason: null, cancelledBy: quien.id, cancelOrigen: 'clase' });
  });
});

describe('el aviso de una clase que canceló tarde y el estudio canceló (duda 3)', () => {
  it('con clases y con Ilimitado, el día con su nombre y la hora; a la 1, «a la»', () => {
    expect(notices.claseCanceladaTarde('b1', '2026-12-03', '08:00', false)).toEqual({
      kind: 'clase_cancelada',
      title: 'El estudio canceló tu clase',
      body: 'El estudio canceló la clase del jueves 3 a las 8:00 AM que cancelaste tarde. Te devolvimos la clase a tu paquete.',
      href: '/mis-clases',
      dedupeKey: 'cancelada:b1',
    });
    expect(notices.claseCanceladaTarde('b1', '2026-12-03', '08:00', true).body).toBe('El estudio canceló la clase del jueves 3 a las 8:00 AM que cancelaste tarde. Te devolvimos tu día: puedes reservar otra.');
    expect(notices.claseCanceladaTarde('b1', '2026-12-05', '13:00', false).body).toBe('El estudio canceló la clase del sábado 5 a la 1:00 PM que cancelaste tarde. Te devolvimos la clase a tu paquete.');
  });
});

describe('el mensaje del equipo en el aviso («Qué les decimos», duda 27 del plan de Hoy y Clases)', () => {
  const clase = { when: 'Mié 25 nov · 6:00 PM', time: '6:00 PM', coach: 'Gaby' };
  const SIEMPRE = 'Mié 25 nov · 6:00 PM con Gaby. La clase regresó a tu paquete.';
  const TARDE = 'El estudio canceló la clase del jueves 3 a las 8:00 AM que cancelaste tarde. Te devolvimos la clase a tu paquete.';

  it('va al final, después de lo de siempre; sin mensaje, el aviso queda como siempre', () => {
    expect(notices.claseCancelada('b1', clase)).toEqual({ kind: 'clase_cancelada', title: 'El estudio canceló tu clase', body: SIEMPRE, href: '/mis-clases', dedupeKey: 'cancelada:b1' });
    for (const nada of [undefined, '', '  \n ']) {
      expect(notices.claseCancelada('b1', clase, nada)).toEqual(notices.claseCancelada('b1', clase));
      expect(notices.claseCanceladaTarde('b1', '2026-12-03', '08:00', false, nada).body).toBe(TARDE);
    }
    expect(notices.claseCancelada('b1', clase, 'Gaby se enfermó. Una disculpa.')).toEqual({
      ...notices.claseCancelada('b1', clase),
      body: `${SIEMPRE} Mensaje del estudio: Gaby se enfermó. Una disculpa.`,
    });
    expect(notices.claseCanceladaTarde('b1', '2026-12-03', '08:00', false, 'Una disculpa.').body).toBe(`${TARDE} Mensaje del estudio: Una disculpa.`);
  });

  it('en un solo renglón: los saltos de línea y los espacios de más quedan en un espacio', () => {
    expect(notices.claseCancelada('b1', clase, '  Gaby se enfermó.\r\n\r\nUna\tdisculpa.\u0007 ').body).toBe(`${SIEMPRE} Mensaje del estudio: Gaby se enfermó. Una disculpa.`);
  });

  it('cancelar la clase lo manda a las que tenían lugar y a la que canceló tarde; regresa a cuántas avisó', async () => {
    const llena = await fillClass(db, cls, NOW);
    const ella = llena[0];
    await cancelBooking(db, alumna(ella.studentId), { studentId: ella.studentId, bookingId: ella.bookingId, expected: 'tarde' }, at('2026-11-25', '14:00'));
    const r = await cancelClass(db, SISTEMA, { classId: cls, reason: 'Se fue la luz.\nUna disculpa.' }, at('2026-11-25', '15:00'));
    expect(r).toEqual({ returned: 5, avisadas: 5 });
    const avisos = await avisosDe('clase_cancelada');
    expect(avisos).toHaveLength(5);
    expect(avisos.every((n) => n.body.endsWith(' a tu paquete. Mensaje del estudio: Se fue la luz. Una disculpa.'))).toBe(true);
    expect(avisos.find((n) => n.studentId === ella.studentId)!.body).toContain('que cancelaste tarde');
    // El panel conserva lo escrito tal cual.
    expect((await db.select().from(classSession).where(eq(classSession.id, cls)))[0].cancelReason).toBe('Se fue la luz.\nUna disculpa.');
  });

  it('al cerrar el día también; a la que tenía dos clases la cuenta una vez', async () => {
    const ocho = await makeClass(db, studio, '2026-11-26', '08:00');
    const diez = await makeClass(db, studio, '2026-11-26', '10:00');
    const [sofia, vero] = [await makeStudent(db, 'Sofía'), await makeStudent(db, 'Vero')];
    for (const id of [sofia, vero]) await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
    await book(db, alumna(sofia), { studentId: sofia, classId: ocho }, NOW);
    await book(db, alumna(sofia), { studentId: sofia, classId: diez }, NOW);
    await book(db, alumna(vero), { studentId: vero, classId: diez }, NOW);
    const r = await closeDay(db, SISTEMA, { date: '2026-11-26', reason: 'Cerramos por el huracán.' }, NOW);
    expect(r).toEqual({ classes: [ocho, diez], returned: 3, avisadas: 2 });
    const avisos = await avisosDe('clase_cancelada');
    expect(avisos).toHaveLength(3);
    expect(avisos.every((n) => n.body.endsWith(' Mensaje del estudio: Cerramos por el huracán.'))).toBe(true);
  });

  it('un motivo que no escribió el equipo (la quitó un horario nuevo) se guarda, pero no les llega', async () => {
    await fillClass(db, cls, NOW);
    await db.transaction(async (tx) => {
      const [fila] = await tx.select().from(classSession).where(eq(classSession.id, cls));
      await cancelClassInTx(tx, SISTEMA, fila, 'Ya no está en el horario', NOW, 'horario');
    });
    expect((await db.select().from(classSession).where(eq(classSession.id, cls)))[0].cancelReason).toBe('Ya no está en el horario');
    expect((await avisosDe('clase_cancelada')).map((n) => n.body)).toEqual(Array(5).fill(SIEMPRE));
  });
});

describe('cerrar un día', () => {
  // El `cls` del beforeEach es del 25 a las 18:00: estas pruebas cierran el 26, así esa queda como «otro día».
  it('cancela en un solo paso las clases de ese día que aún no empiezan', async () => {
    const ocho = await makeClass(db, studio, '2026-11-26', '08:00');
    const diez = await makeClass(db, studio, '2026-11-26', '10:00');
    await fillClass(db, diez, NOW);
    const r = await closeDay(db, SISTEMA, { date: '2026-11-26', reason: 'Día festivo' }, at('2026-11-26', '09:00'));
    expect(r).toMatchObject({ classes: [diez], returned: 5 });
    const estados = await db.select({ id: classSession.id, status: classSession.status }).from(classSession);
    expect(estados.find((c) => c.id === ocho)!.status).toBe('programada'); // ya empezó: se queda
    expect(estados.find((c) => c.id === diez)!.status).toBe('cancelada');
    expect(estados.find((c) => c.id === cls)!.status).toBe('programada'); // otro día
  });

  it('con clases elegidas, solo esas; si una ya empezó, no cancela ninguna', async () => {
    const ocho = await makeClass(db, studio, '2026-11-26', '08:00');
    const diez = await makeClass(db, studio, '2026-11-26', '10:00');
    await expect(closeDay(db, SISTEMA, { date: '2026-11-26', classIds: [ocho, diez] }, at('2026-11-26', '08:30'))).rejects.toThrow('Alguna de esas clases ya empezó, ya no está o no es de esa parte del día. Carga otra vez el día.');
    expect((await db.select().from(classSession).where(eq(classSession.id, diez)))[0].status).toBe('programada');
    const r = await closeDay(db, SISTEMA, { date: '2026-11-26', classIds: [diez] }, at('2026-11-26', '08:30'));
    expect(r.classes).toEqual([diez]);
  });

  it('devuelve las clases por hora de inicio, no por id (revisión de la tarea 14)', async () => {
    // Ids a propósito al revés de la hora: la de las 19:00 tiene el id menor.
    const ids = { tarde: '00000000-0000-4000-8000-000000000001', manana: 'ffffffff-ffff-4fff-bfff-ffffffffffff', medio: '80000000-0000-4000-8000-000000000000' };
    const de = (id: string, time: string) => ({ id, localDate: '2026-11-26', startsAt: at('2026-11-26', time), durationMinutes: 50, coachId: studio.coachId });
    await db.insert(classSession).values([de(ids.tarde, '19:00'), de(ids.manana, '08:00'), de(ids.medio, '12:00')]);
    const r = await closeDay(db, SISTEMA, { date: '2026-11-26' }, NOW);
    expect(r.classes).toEqual([ids.manana, ids.medio, ids.tarde]);
    const elegidas = await closeDay(db, SISTEMA, { date: '2026-11-25', classIds: [cls] }, NOW);
    expect(elegidas.classes).toEqual([cls]);
  });

  it('una clase de otro día en la lista no se cancela', async () => {
    const diez = await makeClass(db, studio, '2026-11-26', '10:00');
    await expect(closeDay(db, SISTEMA, { date: '2026-11-26', classIds: [diez, cls] }, NOW)).rejects.toThrow('Alguna de esas clases ya empezó, ya no está o no es de esa parte del día. Carga otra vez el día.');
    expect((await db.select().from(classSession).where(eq(classSession.id, cls)))[0].status).toBe('programada');
  });

  it('si falla una clase, no queda nada a medias; luego avisa y regresa la clase a cada alumna de cada clase', async () => {
    const ocho = await makeClass(db, studio, '2026-11-26', '08:00');
    const diez = await makeClass(db, studio, '2026-11-26', '10:00');
    const llena = await fillClass(db, ocho, NOW);
    // Una alumna con lugar en las dos: se bloquea una vez, antes que todo, y recibe un aviso por clase.
    const ambas = llena[0].studentId;
    await book(db, alumna(ambas), { studentId: ambas, classId: diez }, NOW);
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: ocho }, NOW);
    const real = notices.claseCancelada;
    let n = 0;
    const spy = vi.spyOn(notices, 'claseCancelada').mockImplementation((...args) => {
      if (++n === 6) throw new Error('falla a media cancelación');
      return real(...args);
    });
    try {
      await expect(closeDay(db, SISTEMA, { date: '2026-11-26' }, NOW)).rejects.toThrow('falla a media cancelación');
    } finally {
      spy.mockRestore();
    }
    expect((await db.select().from(classSession)).every((c) => c.status === 'programada')).toBe(true);
    expect((await db.select().from(booking)).every((b) => b.status === 'reservada')).toBe(true);
    expect((await db.select().from(creditMovement)).filter((m) => m.reason === 'clase_cancelada')).toHaveLength(0);
    expect(await avisosDe('clase_cancelada')).toHaveLength(0);
    expect((await db.select().from(waitlistEntry))[0].status).toBe('esperando');

    const r = await closeDay(db, SISTEMA, { date: '2026-11-26', reason: 'Día festivo' }, NOW);
    expect(r.classes.sort()).toEqual([ocho, diez].sort());
    expect(r.returned).toBe(6);
    expect((await db.select().from(booking)).every((b) => b.status === 'cancelada')).toBe(true);
    expect((await avisosDe('clase_cancelada')).filter((a) => a.studentId === ambas)).toHaveLength(2);
    expect(await avisosDe('clase_cancelada')).toHaveLength(6);
    const [paquete] = await db.select().from(booking).where(eq(booking.studentId, ambas));
    expect(await balanceOf(db, paquete.packageId)).toBe(12);
    expect((await db.select().from(waitlistEntry))[0].status).toBe('vencida');
    expect((await db.select().from(classSession).where(eq(classSession.id, diez)))[0].cancelReason).toBe('Día festivo');
  });

  it('una fecha que no existe, un día pasado, ninguna clase elegida, un día sin clases o sin clases por cancelar', async () => {
    await expect(closeDay(db, SISTEMA, { date: '2026-02-30' }, NOW)).rejects.toThrow('Revisa la fecha.');
    await expect(closeDay(db, SISTEMA, { date: '26/11/2026' }, NOW)).rejects.toThrow('Revisa la fecha.');
    await expect(closeDay(db, SISTEMA, { date: '2026-11-22' }, NOW)).rejects.toThrow('Ese día ya pasó.');
    await expect(closeDay(db, SISTEMA, { date: '2026-11-25', classIds: [] }, NOW)).rejects.toThrow('Elige al menos una clase.');
    await expect(closeDay(db, SISTEMA, { date: '2026-11-24' }, NOW)).rejects.toThrow('Ese día no tiene clases.');
    // Con clases, pero una ya empezó y la otra ya estaba cancelada.
    await makeClass(db, studio, '2026-11-26', '08:00');
    const diez = await makeClass(db, studio, '2026-11-26', '10:00');
    await cancelClass(db, SISTEMA, { classId: diez }, NOW);
    await expect(closeDay(db, SISTEMA, { date: '2026-11-26' }, at('2026-11-26', '08:10'))).rejects.toThrow('Ese día ya no tiene clases por cancelar.');
  });

  it('con una reserva cancelada tarde y una oferta en pie: regresa lo de la tarde con su aviso y cierra la oferta sin «Se acabó el tiempo»', async () => {
    const doce = await makeClass(db, studio, '2026-11-26', '12:00');
    const llena = await fillClass(db, doce, NOW);
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const w = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: doce }, NOW);
    const ella = llena[0];
    await cancelBooking(db, alumna(ella.studentId), { studentId: ella.studentId, bookingId: ella.bookingId, expected: 'tarde' }, at('2026-11-26', '09:00'));
    const [antes] = await db.select().from(booking).where(eq(booking.id, ella.bookingId));
    expect(antes.status).toBe('cancelada_tarde');
    expect(await balanceOf(db, antes.packageId)).toBe(11);
    expect((await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, w.entryId)))[0].status).toBe('ofrecida');

    const r = await closeDay(db, SISTEMA, { date: '2026-11-26' }, at('2026-11-26', '09:10'));
    expect(r).toEqual({ classes: [doce], returned: 5, avisadas: 5 });
    expect((await db.select().from(booking).where(eq(booking.id, ella.bookingId)))[0].status).toBe('cancelada');
    expect(await balanceOf(db, antes.packageId)).toBe(12);
    const suyos = (await avisosDe('clase_cancelada')).filter((n) => n.studentId === ella.studentId);
    expect(suyos).toHaveLength(1);
    expect(suyos[0].body).toContain('que cancelaste tarde');
    expect((await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, w.entryId)))[0].status).toBe('vencida');
    expect(await avisosDe('tiempo_acabado')).toHaveLength(0);
    expect((await avisosDe('clase_cancelada')).map((n) => n.studentId)).not.toContain(sofia);
  });
});
