import { and, eq, inArray } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Tx } from '@/db';
import { auditLog, booking, classSession, creditMovement, setting, studentNotification, teamMember } from '@/db/schema';
import { deliverableUntil } from '@/lib/avisos/vigencia';
import { markAttendance } from '@/lib/booking/attendance';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { CLASE_YA_EMPEZO, cancelClass, closeDay } from '@/lib/booking/class-cancel';
import { changeClassCoach, moveClass } from '@/lib/booking/class-move';
import { closeFinishedClasses, sendReminders } from '@/lib/booking/clock';
import { balanceOf, notifyStudent } from '@/lib/booking/core';
import { notices } from '@/lib/booking/notices';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { joinWaitlist } from '@/lib/booking/waitlist';
import type { Equipo } from '@/lib/equipo/acceso';
import { cancelarClase } from '@/lib/equipo/clases';
import { pasarLista } from '@/lib/equipo/lista';
import { studioInstant, studioTime as studioTimeOf } from '@/lib/booking/time';
import { CONCURRENT_CHANGE } from '@/lib/errors';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { makeEquipo } from '../helpers/equipo';
import { invariantesReservas } from '../helpers/invariantes-reservas';
import { startRealPostgres } from './helpers';
import { holdClass, holdStudent, overlapTools, reason } from './overlap';

/*
 * Tarea 15 con Postgres real: lo del panel que se encima con el reloj o con lo que hace la alumna. Cada caso en las dos
 * órdenes (`inOrder`): otra conexión toma el candado, las operaciones se forman detrás y Postgres las deja pasar en ese
 * orden. Cada caso usa su propio día (una sola clase en pie por hora, y cerrar un día cancela todo el día).
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
let coach: Equipo;
let gerencia: Equipo;
const NOW = at('2026-11-23', '10:00');

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
  coach = await makeEquipo(ctx.db, 'coach', { coachId: studio.coachId });
  gerencia = await makeEquipo(ctx.db, 'duena');
});
afterEach(async () => ctx?.closeExtras());
afterAll(async () => ctx?.stop());

const { overlap } = overlapTools(() => ctx);

async function withPackage(name: string, now = NOW) {
  const id = await makeStudent(ctx.db, name);
  const pkg = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '12' }, now);
  return { id, pkg };
}

const reservar = async (studentId: string, classId: string, now = NOW) => (await book(ctx.db, alumna(studentId), { studentId, classId }, now)).bookingId;
const reservaDe = async (id: string) => (await ctx.db.select().from(booking).where(eq(booking.id, id)))[0];
const claseDe = async (id: string) => (await ctx.db.select().from(classSession).where(eq(classSession.id, id)))[0];
const avisos = (studentId: string) => ctx.db.select().from(studentNotification).where(eq(studentNotification.studentId, studentId));
const motivo = (r: PromiseSettledResult<unknown>) => (reason(r) as Error | null)?.message;
const sinTrabarse = (r: PromiseSettledResult<unknown>[]) => expect(r.map(motivo)).not.toContain(CONCURRENT_CHANGE);

describe('el panel con Postgres real', () => {
  it('pasar lista contra el reloj, en los dos órdenes: la falta de la coach queda falta, sin quedar a medias', async () => {
    const casos = [
      { primero: 'coach', time: '08:00', now: at('2026-11-24', '09:00') },
      { primero: 'reloj', time: '10:00', now: at('2026-11-24', '11:00') },
    ] as const;
    let cerradaPorElReloj = '';
    for (const { primero, time, now } of casos) {
      const a = await withPackage(`Lista ${primero}`);
      const cls = await makeClass(ctx.db, studio, '2026-11-24', time);
      const bookingId = await reservar(a.id, cls);
      const marcar = () => pasarLista(ctx.newDb(), coach, { bookingId, mark: 'falta' }, now);
      const reloj = () => closeFinishedClasses(ctx.newDb(), now);
      const r = await overlap<unknown>(holdClass(cls), primero === 'coach' ? [marcar, reloj] : [reloj, marcar], { inOrder: true });
      expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'fulfilled']);
      const b = await reservaDe(bookingId);
      // Nunca «tomada» con la falta marcada: la falta de la coach gana en los dos órdenes.
      expect(b, primero).toMatchObject({ status: 'falta', attendance: 'falta', attendanceBy: coach.id });
      expect(b.attendanceAt, primero).not.toBeNull();
      expect((await claseDe(cls)).closedAt, primero).not.toBeNull();
      // Pasar lista no toca el saldo: la clase se usó en los dos órdenes.
      expect(await balanceOf(ctx.db, a.pkg), primero).toBe(11);
      expect(await invariantesReservas(ctx.db, a.id, now), primero).toEqual([]);
      // Si el reloj cerró antes, la marca de la coach ya cambió el estado (tomada → falta): es corrección y va a la
      // bitácora (decisión 14). Si la coach fue antes, solo pasó lista: no va.
      const bitacora = await ctx.db.select().from(auditLog).where(and(eq(auditLog.action, 'lista.corregir'), eq(auditLog.entityId, cls)));
      expect(bitacora, primero).toHaveLength(primero === 'reloj' ? 1 : 0);
      if (primero === 'reloj') cerradaPorElReloj = bookingId;
    }
    // Al día siguiente la coach ya no corrige (tarea 5): se rechaza y nada cambia.
    await expect(pasarLista(ctx.db, coach, { bookingId: cerradaPorElReloj, mark: 'llego' }, at('2026-11-25', '07:00'))).rejects.toThrow('Esta lista ya solo la corrige Gerencia.');
    expect(await reservaDe(cerradaPorElReloj)).toMatchObject({ status: 'falta', attendance: 'falta' });
  });

  it('el reloj cierra una clase de la alumna mientras Gerencia corrige otra suya, en los dos órdenes: las metas se cuentan bien', async () => {
    // Con las metas en 1 y 2, la segunda clase tomada solo da «Llegaste a 2 clases» si quien cuenta al último ve las dos.
    const metas = { ...DEFAULT_BOOKING_RULES, metas: [1, 2] };
    await ctx.db.insert(setting).values({ key: BOOKING_RULES_KEY, value: metas }).onConflictDoUpdate({ target: setting.key, set: { value: metas } });
    try {
      const casos = [
        { primero: 'reloj', b: '08:00', a: '10:00', cierraB: at('2026-11-25', '09:00'), now: at('2026-11-25', '11:00') },
        { primero: 'correccion', b: '12:00', a: '14:00', cierraB: at('2026-11-25', '13:00'), now: at('2026-11-25', '15:00') },
      ] as const;
      for (const { primero, b, a, cierraB, now } of casos) {
        const s = await withPackage(`Metas ${primero}`);
        const claseB = await makeClass(ctx.db, studio, '2026-11-25', b);
        const claseA = await makeClass(ctx.db, studio, '2026-11-25', a);
        const enB = await reservar(s.id, claseB);
        const enA = await reservar(s.id, claseA);
        // La clase B cierra con falta (marcada antes del cierre); la A todavía no termina.
        await markAttendance(ctx.db, { kind: 'equipo', id: coach.id }, { bookingId: enB, mark: 'falta' }, cierraB);
        // El reloj cierra todas las clases ya terminadas de la base: se mira la de este caso, no cuántas cerró.
        expect(await closeFinishedClasses(ctx.db, cierraB)).toBeGreaterThanOrEqual(1);
        expect((await claseDe(claseB)).closedAt).not.toBeNull();
        expect(await reservaDe(enB)).toMatchObject({ status: 'falta' });
        // Ya terminó la A: el reloj la cierra (tomada) mientras Gerencia corrige la B a «Llegó» (tomada).
        const reloj = () => closeFinishedClasses(ctx.newDb(), now);
        const corregir = () => pasarLista(ctx.newDb(), gerencia, { bookingId: enB, mark: 'llego' }, now);
        // Otra conexión deja sin guardar «meta:1» de la alumna: quien cuente 1 se detiene al insertar la suya (índice único
        // `(student_id, dedupe_key)`), ya con su cuenta hecha. Sin el candado de la alumna en `revisarMetas`, la otra
        // cuenta también antes de que nada se guarde, las dos ven 1 y «meta:2» no sale nunca (comprobado quitándolo).
        // Con el candado, la segunda espera a la primera y cuenta 2. Al soltar, «meta:1» queda guardada por esta conexión.
        const hold = (tx: Tx) => notifyStudent(tx, s.id, notices.meta(1, 2));
        const r = await overlap<unknown>(hold, primero === 'reloj' ? [reloj, corregir] : [corregir, reloj], { inOrder: true });
        expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'fulfilled']);
        const cerro = r[primero === 'reloj' ? 0 : 1] as PromiseFulfilledResult<number>;
        expect(cerro.value, primero).toBeGreaterThanOrEqual(1);
        expect(await reservaDe(enA), primero).toMatchObject({ status: 'tomada' });
        expect(await reservaDe(enB), primero).toMatchObject({ status: 'tomada', attendance: 'llego', attendanceBy: gerencia.id });
        expect((await claseDe(claseA)).closedAt, primero).not.toBeNull();
        const suyas = (await avisos(s.id)).filter((n) => n.kind === 'meta').map((n) => n.dedupeKey);
        expect(suyas.sort(), primero).toEqual(['meta:1', 'meta:2']);
        expect(await balanceOf(ctx.db, s.pkg), primero).toBe(10);
        expect(await invariantesReservas(ctx.db, s.id, now), primero).toEqual([]);
      }
    } finally {
      await ctx.db.delete(setting).where(eq(setting.key, BOOKING_RULES_KEY));
    }
  });

  it('mover una clase con milisegundos: Postgres guarda la hora entera y los avisos siguen vigentes', async () => {
    const cls = await makeClass(ctx.db, studio, '2026-11-26', '10:00');
    const llena = await fillClass(ctx.db, cls, NOW);
    const espera = await withPackage('Espera movida');
    const { entryId } = await joinWaitlist(ctx.db, alumna(espera.id), { studentId: espera.id, classId: cls }, NOW);
    const now = new Date(at('2026-11-26', '08:00').getTime() + 123);
    expect(await moveClass(ctx.db, SISTEMA, { classId: cls, time: '12:00' }, now)).toEqual({ notified: 6 });
    // `moved_at` es timestamptz (microsegundos): los milisegundos no se cortan.
    expect((await claseDe(cls)).movedAt?.getTime()).toBe(now.getTime());
    const despues = new Date(now.getTime() + 60_000);
    const movida = (await avisos(llena[0].studentId)).find((n) => n.kind === 'clase_movida')!;
    expect(movida.dedupeKey).toBe(`movida:${llena[0].bookingId}:${now.getTime()}`);
    expect(await deliverableUntil(ctx.db, movida, despues)).toEqual(at('2026-11-26', '12:00'));
    const fila = (await avisos(espera.id)).find((n) => n.kind === 'espera_movida')!;
    expect(fila.dedupeKey).toBe(`espera-movida:${entryId}:${now.getTime()}`);
    expect(await deliverableUntil(ctx.db, fila, despues)).toEqual(at('2026-11-26', '12:00'));
    // La reserva hecha antes cancela sin costo aunque falten menos de 6 horas (`movidaDespues` con la misma hora guardada).
    const a = llena[0];
    expect(await cancelBooking(ctx.db, alumna(a.studentId), { studentId: a.studentId, bookingId: a.bookingId, expected: 'a_tiempo' }, despues)).toEqual({ kind: 'a_tiempo' });
  });

  it('cerrar un día contra reservar una de sus clases, en los dos órdenes: o entra y se regresa, o no entra', async () => {
    for (const [primero, date] of [
      ['reservar', '2026-11-27'],
      ['cerrar', '2026-11-28'],
    ] as const) {
      const cls = await makeClass(ctx.db, studio, date, '08:00');
      const otra = await makeClass(ctx.db, studio, date, '10:00');
      const vecina = await withPackage(`Vecina ${primero}`);
      await reservar(vecina.id, otra);
      const s = await withPackage(`Reserva ${primero}`);
      const reservarla = () => book(ctx.newDb(), alumna(s.id), { studentId: s.id, classId: cls }, NOW);
      const cerrar = () => closeDay(ctx.newDb(), SISTEMA, { date }, NOW);
      const r = await overlap<unknown>(holdClass(cls), primero === 'reservar' ? [reservarla, cerrar] : [cerrar, reservarla], { inOrder: true });
      const suyas = await ctx.db
        .select()
        .from(booking)
        .where(and(eq(booking.studentId, s.id), eq(booking.classId, cls)));
      if (primero === 'reservar') {
        expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
        expect((r[1] as PromiseFulfilledResult<{ returned: number }>).value.returned).toBe(2);
        expect(suyas.map((b) => b.status)).toEqual(['cancelada']);
      } else {
        expect(r.map((x) => x.status)).toEqual(['fulfilled', 'rejected']);
        expect(motivo(r[1])).toBe('El estudio canceló esta clase.');
        expect(suyas).toEqual([]);
      }
      expect((await claseDe(cls)).status, primero).toBe('cancelada');
      expect((await claseDe(otra)).status, primero).toBe('cancelada');
      for (const x of [s, vecina]) {
        expect(await balanceOf(ctx.db, x.pkg), primero).toBe(12);
        expect(await invariantesReservas(ctx.db, x.id, NOW), primero).toEqual([]);
      }
    }
  });

  it('mover una clase contra cancelarla tarde, en los dos órdenes: antes de mover se descuenta, después es sin costo', async () => {
    const casos = [
      { primero: 'cancelar', time: '12:00', to: '13:00', now: at('2026-11-29', '08:00') },
      { primero: 'mover', time: '16:00', to: '16:30', now: at('2026-11-29', '11:00') },
    ] as const;
    for (const { primero, time, to, now } of casos) {
      const s = await withPackage(`Mover ${primero}`);
      const cls = await makeClass(ctx.db, studio, '2026-11-29', time);
      const bookingId = await reservar(s.id, cls);
      // Faltan menos de 6 horas: sin mover, cancelar es tarde. La pantalla le preguntó con el texto de tarde.
      const cancelar = () => cancelBooking(ctx.newDb(), alumna(s.id), { studentId: s.id, bookingId, expected: 'tarde' }, now);
      const mover = () => moveClass(ctx.newDb(), SISTEMA, { classId: cls, time: to }, now);
      const r = await overlap<unknown>(holdClass(cls), primero === 'cancelar' ? [cancelar, mover] : [mover, cancelar], { inOrder: true });
      expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'fulfilled']);
      const cancelo = r[primero === 'cancelar' ? 0 : 1] as PromiseFulfilledResult<{ kind: string }>;
      const movio = r[primero === 'cancelar' ? 1 : 0] as PromiseFulfilledResult<{ notified: number }>;
      if (primero === 'cancelar') {
        expect(cancelo.value).toEqual({ kind: 'tarde' });
        expect(movio.value).toEqual({ notified: 0 });
        expect(await reservaDe(bookingId)).toMatchObject({ status: 'cancelada_tarde' });
        expect(await balanceOf(ctx.db, s.pkg)).toBe(11);
      } else {
        // `expected: 'tarde'` solo frena el caso contrario: si ya es sin costo, se regresa igual.
        expect(cancelo.value).toEqual({ kind: 'a_tiempo' });
        expect(movio.value).toEqual({ notified: 1 });
        expect(await reservaDe(bookingId)).toMatchObject({ status: 'cancelada' });
        expect(await balanceOf(ctx.db, s.pkg)).toBe(12);
        // «Tu clase cambió de hora» ya no sale: canceló.
        const movida = (await avisos(s.id)).find((n) => n.kind === 'clase_movida')!;
        expect(await deliverableUntil(ctx.db, movida, now)).toBeNull();
      }
      expect(await invariantesReservas(ctx.db, s.id, now), primero).toEqual([]);
    }
  });

  it('cerrar dos días con alumnas en común contra cancelar una de esas clases: nadie se traba y cada clase se cancela una vez', async () => {
    const NOW4 = at('2026-11-28', '10:00');
    const casos = [
      { primero: 'cerrar', d1: '2026-12-01', d2: '2026-12-02' },
      { primero: 'cancelar', d1: '2026-12-03', d2: '2026-12-04' },
    ] as const;
    for (const { primero, d1, d2 } of casos) {
      const x = await makeClass(ctx.db, studio, d1, '08:00');
      const y = await makeClass(ctx.db, studio, d1, '10:00');
      const z = await makeClass(ctx.db, studio, d2, '08:00');
      const w = await makeClass(ctx.db, studio, d2, '10:00');
      const alumnas = await Promise.all([1, 2, 3].map((i) => withPackage(`Común ${primero} ${i}`, NOW4)));
      const [s1, s2, s3] = alumnas;
      // s1 y s2 en las dos fechas; s1 en tres clases; s3 solo en la otra clase del primer día.
      for (const [s, cls] of [
        [s1, x],
        [s2, x],
        [s1, z],
        [s2, z],
        [s1, w],
        [s3, y],
      ] as const)
        await reservar(s.id, cls, NOW4);
      const comun = [s1, s2].map((s) => s.id).sort()[0];
      const hold = async (tx: Tx) => {
        await holdClass(x)(tx);
        await holdStudent(comun)(tx);
      };
      const cerrar1 = () => closeDay(ctx.newDb(), SISTEMA, { date: d1 }, NOW4);
      const cancelarX = () => cancelClass(ctx.newDb(), SISTEMA, { classId: x }, NOW4);
      const cerrar2 = () => closeDay(ctx.newDb(), SISTEMA, { date: d2 }, NOW4);
      const r = await overlap<unknown>(hold, primero === 'cerrar' ? [cerrar1, cancelarX, cerrar2] : [cancelarX, cerrar1, cerrar2], { inOrder: true });
      sinTrabarse(r);
      expect(r.map((v) => v.status), primero).toEqual(['fulfilled', 'rejected', 'fulfilled']);
      // Quien llega segunda a la clase x ya la encuentra cancelada. Cerrar un día que ya cambió no cancela nada de ese día.
      expect(motivo(r[1]), primero).toBe(primero === 'cerrar' ? 'Esta clase ya estaba cancelada.' : 'Alguna de esas clases ya empezó, ya no está o no es de esa parte del día. Carga otra vez el día.');
      const estados = await ctx.db.select({ id: classSession.id, status: classSession.status }).from(classSession).where(inArray(classSession.id, [x, y, z, w]));
      const de = (id: string) => estados.find((e) => e.id === id)!.status;
      expect([de(x), de(y), de(z), de(w)], primero).toEqual(['cancelada', primero === 'cerrar' ? 'cancelada' : 'programada', 'cancelada', 'cancelada']);
      // Cada reserva de una clase cancelada se regresó una sola vez.
      const reservas = await ctx.db.select().from(booking).where(inArray(booking.classId, [x, y, z, w]));
      const regresos = await ctx.db
        .select({ bookingId: creditMovement.bookingId })
        .from(creditMovement)
        .where(and(eq(creditMovement.reason, 'clase_cancelada'), inArray(creditMovement.bookingId, reservas.map((b) => b.id))));
      for (const b of reservas) {
        const veces = regresos.filter((m) => m.bookingId === b.id).length;
        const cancelada = de(b.classId) === 'cancelada';
        expect(veces, primero).toBe(cancelada ? 1 : 0);
        expect(b.status, primero).toBe(cancelada ? 'cancelada' : 'reservada');
      }
      expect(await balanceOf(ctx.db, s1.pkg), primero).toBe(12);
      expect(await balanceOf(ctx.db, s2.pkg), primero).toBe(12);
      expect(await balanceOf(ctx.db, s3.pkg), primero).toBe(primero === 'cerrar' ? 12 : 11);
      for (const s of alumnas) expect(await invariantesReservas(ctx.db, s.id, NOW4), primero).toEqual([]);
    }
  });

  it('mover una clase contra pasar lista, en los dos órdenes: la marca de la hora vieja no se queda, y después le dice desde qué hora', async () => {
    const casos = [
      { primero: 'coach', time: '10:00', to: '12:00', now: at('2026-12-05', '09:45') },
      { primero: 'mover', time: '14:00', to: '16:00', now: at('2026-12-05', '13:45') },
    ] as const;
    for (const { primero, time, to, now } of casos) {
      const s = await withPackage(`Lista movida ${primero}`);
      const cls = await makeClass(ctx.db, studio, '2026-12-05', time);
      const bookingId = await reservar(s.id, cls, at('2026-12-04', '10:00'));
      const marcar = () => pasarLista(ctx.newDb(), coach, { bookingId, mark: 'falta' }, now);
      const mover = () => moveClass(ctx.newDb(), SISTEMA, { classId: cls, time: to }, now);
      const r = await overlap<unknown>(holdClass(cls), primero === 'coach' ? [marcar, mover] : [mover, marcar], { inOrder: true });
      sinTrabarse(r);
      if (primero === 'coach') {
        // Marcó a la hora vieja y luego se movió: la lista se borra (se vuelve a pasar a la hora nueva).
        expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'fulfilled']);
      } else {
        // Ya movida más tarde, la lista todavía no abre: se lo dice con la hora (no «No tienes permiso»).
        expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'rejected']);
        expect(motivo(r[1]), primero).toBe('Podrás pasar lista desde las 3:30 PM.');
      }
      expect(await reservaDe(bookingId), primero).toMatchObject({ status: 'reservada', attendance: null, attendanceAt: null, attendanceBy: null });
      expect(studioTimeOf((await claseDe(cls)).startsAt), primero).toBe(to);
      expect(await ctx.db.select().from(auditLog).where(eq(auditLog.entityId, cls)), primero).toEqual([]);
      expect(await invariantesReservas(ctx.db, s.id, now), primero).toEqual([]);
    }
  });

  it('cambiar la coach contra pasar lista, en los dos órdenes: si el cambio va primero, la de antes recibe «Esta clase ya no es tuya.»', async () => {
    const casos = [
      { primero: 'coach', time: '10:00', now: at('2026-12-06', '09:45') },
      { primero: 'cambio', time: '14:00', now: at('2026-12-06', '13:45') },
    ] as const;
    for (const { primero, time, now } of casos) {
      const [nueva] = await ctx.db.insert(teamMember).values({ name: `Nueva ${primero}`, role: 'Instructora', kind: 'instructora', sortOrder: 9 }).returning();
      const s = await withPackage(`Lista coach ${primero}`);
      const cls = await makeClass(ctx.db, studio, '2026-12-06', time);
      const bookingId = await reservar(s.id, cls, at('2026-12-04', '10:00'));
      const marcar = () => pasarLista(ctx.newDb(), coach, { bookingId, mark: 'llego' }, now);
      const cambiar = () => changeClassCoach(ctx.newDb(), SISTEMA, { classId: cls, coachId: nueva.id }, now);
      const r = await overlap<unknown>(holdClass(cls), primero === 'coach' ? [marcar, cambiar] : [cambiar, marcar], { inOrder: true });
      sinTrabarse(r);
      expect((await claseDe(cls)).coachId, primero).toBe(nueva.id);
      if (primero === 'coach') {
        // Marcó mientras era suya; la lista se queda con el cambio (misma hora) y la nueva coach puede corregirla.
        expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'fulfilled']);
        expect(await reservaDe(bookingId), primero).toMatchObject({ status: 'reservada', attendance: 'llego', attendanceBy: coach.id });
      } else {
        expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'rejected']);
        expect(motivo(r[1]), primero).toBe('Esta clase ya no es tuya.');
        expect(await reservaDe(bookingId), primero).toMatchObject({ status: 'reservada', attendance: null, attendanceBy: null });
      }
      expect(await ctx.db.select().from(auditLog).where(eq(auditLog.entityId, cls)), primero).toEqual([]);
      expect(await invariantesReservas(ctx.db, s.id, now), primero).toEqual([]);
    }
  });

  it('el recordatorio contra mover la clase, en los dos órdenes: no sale con la hora vieja (casos de Fable del panel, 9)', async () => {
    const casos = [
      { primero: 'reloj', dia: '2026-12-07' },
      { primero: 'mover', dia: '2026-12-08' },
    ] as const;
    for (const { primero, dia } of casos) {
      const s = await withPackage(`Recordatorio ${primero}`);
      const cls = await makeClass(ctx.db, studio, dia, '18:00');
      const bookingId = await reservar(s.id, cls, studioInstant(dia, '08:00'));
      const now = studioInstant(dia, '15:00');
      const reloj = () => sendReminders(ctx.newDb(), now);
      const mover = () => moveClass(ctx.newDb(), SISTEMA, { classId: cls, time: '20:00' }, now);
      // Las dos se detienen al escribirle a la alumna: así se enciman de verdad.
      const r = await overlap<unknown>(holdStudent(s.id), primero === 'reloj' ? [reloj, mover] : [mover, reloj], { inOrder: true });
      sinTrabarse(r);
      expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'fulfilled']);
      expect(studioTimeOf((await claseDe(cls)).startsAt), primero).toBe('20:00');
      for (const n of (await avisos(s.id)).filter((x) => x.dedupeKey === `recordatorio:${bookingId}`)) {
        // Si sale, dice la hora nueva; uno con la de antes ya no sale.
        const until = await deliverableUntil(ctx.db, n, now);
        expect(until === null || n.body.startsWith('8:00 PM'), `${primero}: ${n.body}`).toBe(true);
      }
      // «Tu clase cambió de hora» sí le llega (el recordatorio no la tapa).
      expect((await avisos(s.id)).filter((x) => x.kind === 'clase_movida'), primero).toHaveLength(1);
    }
  });

  it('dos clases del mismo día movidas a la vez, en los dos órdenes: la segunda recibe «A esa hora ya hay otra clase.» (casos de Fable del panel, 10)', async () => {
    const casos = [
      { primero: 'ocho', dia: '2026-12-09' },
      { primero: 'nueve', dia: '2026-12-10' },
    ] as const;
    for (const { primero, dia } of casos) {
      const s = await withPackage(`Dos movidas ${primero}`);
      const ocho = await makeClass(ctx.db, studio, dia, '08:00');
      const nueve = await makeClass(ctx.db, studio, dia, '09:00');
      // La misma alumna en las dos: cada movimiento se detiene al avisarle.
      await reservar(s.id, ocho, studioInstant(dia, '06:00'));
      await reservar(s.id, nueve, studioInstant(dia, '06:00'));
      const now = studioInstant(dia, '06:30');
      const moverOcho = () => moveClass(ctx.newDb(), SISTEMA, { classId: ocho, time: '12:00' }, now);
      const moverNueve = () => moveClass(ctx.newDb(), SISTEMA, { classId: nueve, time: '12:30' }, now);
      const r = await overlap<unknown>(holdStudent(s.id), primero === 'ocho' ? [moverOcho, moverNueve] : [moverNueve, moverOcho], { inOrder: true });
      sinTrabarse(r);
      expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'rejected']);
      expect(motivo(r[1]), primero).toBe('A esa hora ya hay otra clase.');
      const horas = [studioTimeOf((await claseDe(ocho)).startsAt), studioTimeOf((await claseDe(nueve)).startsAt)];
      expect(horas, primero).toEqual(primero === 'ocho' ? ['12:00', '09:00'] : ['08:00', '12:30']);
    }
  });

  it('mover a una hora donde otra conexión está creando una clase: «A esa hora ya hay otra clase.», no «Algo salió mal» (casos de Fable del panel, 10)', async () => {
    const dia = '2026-12-11';
    const cls = await makeClass(ctx.db, studio, dia, '08:00');
    const now = studioInstant(dia, '06:30');
    // Otra conexión inserta una clase a las 12:00 y no confirma: el índice `class_session_start_idx` hace esperar al
    // movimiento, que no la vio al buscar choques, y al confirmar choca.
    const crear = (tx: Tx) => tx.insert(classSession).values({ localDate: dia, startsAt: studioInstant(dia, '12:00'), durationMinutes: 50, coachId: studio.coachId });
    const [r] = await overlap<unknown>(crear, [() => moveClass(ctx.newDb(), SISTEMA, { classId: cls, time: '12:00' }, now)]);
    expect(motivo(r)).toBe('A esa hora ya hay otra clase.');
    expect(studioTimeOf((await claseDe(cls)).startsAt)).toBe('08:00');
  });

  it('cancelar una clase que no se dio contra el reloj que la cierra, en los dos órdenes: la clase regresa y no queda meta (casos de Fable del panel, 1)', async () => {
    const casos = [
      { primero: 'reloj', dia: '2026-12-12' },
      { primero: 'cancelar', dia: '2026-12-13' },
    ] as const;
    for (const { primero, dia } of casos) {
      const s = await withPackage(`No se dio ${primero}`);
      const cls = await makeClass(ctx.db, studio, dia, '08:00');
      const bookingId = await reservar(s.id, cls, studioInstant(dia, '06:00'));
      const now = studioInstant(dia, '09:00');
      const reloj = () => closeFinishedClasses(ctx.newDb(), now);
      const cancelar = () => cancelarClase(ctx.newDb(), gerencia, { classId: cls, reason: 'La coach no llegó' }, now);
      const r = await overlap<unknown>(holdClass(cls), primero === 'reloj' ? [reloj, cancelar] : [cancelar, reloj], { inOrder: true });
      sinTrabarse(r);
      expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'fulfilled']);
      expect(await reservaDe(bookingId), primero).toMatchObject({ status: 'cancelada', attendance: null });
      expect((await claseDe(cls)).status, primero).toBe('cancelada');
      expect(await balanceOf(ctx.db, s.pkg), primero).toBe(12);
      expect((await avisos(s.id)).filter((n) => n.kind === 'meta'), primero).toEqual([]);
      expect((await avisos(s.id)).filter((n) => n.kind === 'clase_cancelada'), primero).toHaveLength(1);
      expect((await ctx.db.select().from(auditLog).where(eq(auditLog.entityId, cls))).map((a) => a.action), primero).toEqual(['clase.cancelar']);
      expect(await invariantesReservas(ctx.db, s.id, now), primero).toEqual([]);
    }
  });

  it('«Cancelar toda la clase» desde el Inicio (F9): la hoja se abrió antes y se manda ya empezada; se decide con la clase bloqueada, y Clases sí la cancela (decisión del usuario, 2026-12-16)', async () => {
    // 1. Se manda a las 8:05 (la hoja se abrió antes de las 8): espera el candado y no cancela; detrás, Clases sí.
    {
      const dia = '2026-12-14';
      const s = await withPackage('F9 ya empezó');
      const cls = await makeClass(ctx.db, studio, dia, '08:00');
      const bookingId = await reservar(s.id, cls, studioInstant(dia, '06:00'));
      const now = studioInstant(dia, '08:05');
      const inicio = () => cancelarClase(ctx.newDb(), gerencia, { classId: cls, soloSinEmpezar: true }, now);
      const clases = () => cancelarClase(ctx.newDb(), gerencia, { classId: cls, reason: 'La coach no llegó' }, now);
      const r = await overlap<unknown>(holdClass(cls), [inicio, clases], { inOrder: true });
      expect(motivo(r[0])).toBe(CLASE_YA_EMPEZO);
      expect(r[1].status).toBe('fulfilled');
      expect((await claseDe(cls)).status).toBe('cancelada');
      expect((await reservaDe(bookingId)).status).toBe('cancelada');
      expect(await balanceOf(ctx.db, s.pkg)).toBe(12);
      expect((await ctx.db.select().from(auditLog).where(eq(auditLog.entityId, cls))).map((a) => a.action)).toEqual(['clase.cancelar']);
    }
    // 2. Lo que se leyó antes del candado decía 9:00 (aún no empieza); mientras espera, la clase queda a las 8:00. A las 8:30
    // ya empezó: lo dice la fila bloqueada, no la de antes.
    {
      const dia = '2026-12-15';
      const s = await withPackage('F9 cambió la hora');
      const cls = await makeClass(ctx.db, studio, dia, '09:00');
      const bookingId = await reservar(s.id, cls, studioInstant(dia, '06:00'));
      const now = studioInstant(dia, '08:30');
      const aLasOcho = (tx: Tx) => tx.update(classSession).set({ startsAt: studioInstant(dia, '08:00') }).where(eq(classSession.id, cls));
      const inicio = () => cancelarClase(ctx.newDb(), gerencia, { classId: cls, soloSinEmpezar: true }, now);
      const r = await overlap<unknown>(aLasOcho, [inicio]);
      expect(motivo(r[0])).toBe(CLASE_YA_EMPEZO);
      expect((await claseDe(cls)).status).toBe('programada');
      expect((await reservaDe(bookingId)).status).toBe('reservada');
      expect(await balanceOf(ctx.db, s.pkg)).toBe(11);
      expect(await ctx.db.select().from(auditLog).where(eq(auditLog.entityId, cls))).toEqual([]);
      expect((await avisos(s.id)).filter((n) => n.kind === 'clase_cancelada')).toEqual([]);
    }
  });
});
