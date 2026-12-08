import { beforeEach, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, classSession, diaAbierto, reformer, waitlistEntry } from '@/db/schema';
import { semanas } from '@/components/alumna/horario/semanas';
import { loadCambio } from '@/lib/alumna/cambiar-clase';
import { loadClase } from '@/lib/alumna/clase';
import { loadEspera } from '@/lib/alumna/espera';
import { loadHorario } from '@/lib/alumna/horario';
import { book } from '@/lib/booking/book';
import { offerFreePlacesTick } from '@/lib/booking/clock';
import { bookingWindow, reservaCerrada } from '@/lib/booking/decide';
import { diasAbiertos, diasQueVe, veLaAlumna } from '@/lib/booking/dias-abiertos';
import { moveBooking } from '@/lib/booking/move';
import { grantPackage } from '@/lib/booking/packages';
import { DEFAULT_BOOKING_RULES as R } from '@/lib/booking/rules';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { acceso } from '@/lib/equipo/acceso';
import { cambiarPorAlumna, reservarPorAlumna } from '@/lib/equipo/reservas';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';

// Al equipo se le habla de las alumnas, nunca de «tú».
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;
/** Lunes 23 de noviembre, 10:00 AM. Con `abreDias` 7, la alumna ve hasta el lunes 30. */
const NOW = at('2026-11-23', '10:00');
const storage = { url: (key: string) => `/fotos/${key}` };
const NINGUNO: ReadonlySet<string> = new Set();

describe('qué días ve la alumna', () => {
  it('de hoy a hoy + abreDias, más los abiertos antes, aunque queden días sin abrir en medio', () => {
    expect(veLaAlumna('2026-11-30', '2026-11-23', R, NINGUNO)).toBe(true);
    expect(veLaAlumna('2026-12-01', '2026-11-23', R, NINGUNO)).toBe(false);
    const abiertos = new Set(['2026-12-03']);
    expect(veLaAlumna('2026-12-03', '2026-11-23', R, abiertos)).toBe(true);
    expect(veLaAlumna('2026-12-02', '2026-11-23', R, abiertos)).toBe(false);
    // Uno ya dentro de la ventana o que ya pasó no se repite ni se suma.
    expect(diasQueVe('2026-11-23', { abreDias: 2 }, new Set(['2026-12-03', '2026-11-24', '2026-11-20']))).toEqual(['2026-11-23', '2026-11-24', '2026-11-25', '2026-12-03']);
  });

  it('la ventana: abierta en un día abierto antes; lo cerrado sigue cerrado aunque el día esté abierto', () => {
    const lejos = at('2026-12-03', '08:00');
    expect(bookingWindow(lejos, NOW, R, NINGUNO)).toBe('aun_no');
    expect(bookingWindow(lejos, NOW, R, new Set(['2026-12-03']))).toBe('abierta');
    expect(bookingWindow(at('2026-11-23', '09:00'), NOW, R, new Set(['2026-11-23']))).toBe('cerrada');
    expect(reservaCerrada(at('2026-11-23', '10:30'), NOW, { cierraMinutos: 30 })).toBe(true);
    expect(reservaCerrada(at('2026-11-23', '10:31'), NOW, { cierraMinutos: 30 })).toBe(false);
  });
});

describe('con la base', () => {
  let db: Db;
  let studio: Studio;
  let sofia: string;
  const abrir = (...fechas: string[]) => db.insert(diaAbierto).values(fechas.map((localDate) => ({ localDate })));

  beforeEach(async () => {
    db = await createTestDb();
    studio = await makeStudio(db);
    sofia = await makeStudent(db);
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
  });

  it('diasAbiertos trae los de esa fecha en adelante', async () => {
    await abrir('2026-11-20', '2026-12-03', '2026-12-10');
    expect([...(await diasAbiertos(db, '2026-11-23'))].sort()).toEqual(['2026-12-03', '2026-12-10']);
    expect([...(await diasAbiertos(db, '2026-12-03'))].sort()).toEqual(['2026-12-03', '2026-12-10']);
  });

  it('la alumna no reserva un día que todavía no ve; sí uno que el equipo abrió antes', async () => {
    const lejos = await makeClass(db, studio, '2026-12-03', '08:00');
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: lejos }, NOW)).rejects.toThrow('Esta clase se abre 7 días antes.');
    await abrir('2026-12-03');
    expect((await book(db, alumna(sofia), { studentId: sofia, classId: lejos }, NOW)).bookingId).toBeTruthy();
  });

  it('días salteados: abrir el jueves 3 no abre el miércoles 2, ni para reservar ni para la lista de espera', async () => {
    const miercoles = await makeClass(db, studio, '2026-12-02', '08:00');
    const jueves = await makeClass(db, studio, '2026-12-03', '08:00');
    await abrir('2026-12-03');
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: miercoles }, NOW)).rejects.toThrow('Esta clase se abre 7 días antes.');
    await expect(joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: miercoles }, NOW)).rejects.toThrow('Esta clase se abre 7 días antes.');
    await book(db, alumna(sofia), { studentId: sofia, classId: jueves }, NOW);
  });

  it('cambiarse: la alumna, solo a un día que ve; el equipo, también a uno que ella todavía no ve', async () => {
    const martes = await makeClass(db, studio, '2026-11-24', '18:00');
    const lejos = await makeClass(db, studio, '2026-12-04', '08:00');
    const reserva = (await book(db, alumna(sofia), { studentId: sofia, classId: martes }, NOW)).bookingId;
    await expect(moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: lejos }, NOW)).rejects.toThrow('Esta clase se abre 7 días antes.');
    await cambiarPorAlumna(db, await makeEquipo(db, 'recepcion'), { studentId: sofia, bookingId: reserva, toClassId: lejos }, NOW);
    const [nueva] = await db.select({ status: booking.status }).from(booking).where(and(eq(booking.studentId, sofia), eq(booking.classId, lejos)));
    expect(nueva.status).toBe('reservada');
  });

  it('la alumna se cambia a una clase de un día abierto antes', async () => {
    const martes = await makeClass(db, studio, '2026-11-24', '18:00');
    const abierto = await makeClass(db, studio, '2026-12-04', '08:00');
    const reserva = (await book(db, alumna(sofia), { studentId: sofia, classId: martes }, NOW)).bookingId;
    await abrir('2026-12-04');
    await moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: abierto }, NOW);
    const [nueva] = await db.select({ status: booking.status }).from(booking).where(and(eq(booking.studentId, sofia), eq(booking.classId, abierto)));
    expect(nueva.status).toBe('reservada');
    const [vieja] = await db.select({ status: booking.status }).from(booking).where(eq(booking.id, reserva));
    expect(vieja.status).toBe('cancelada');
  });

  it('la lista de espera: en una clase llena de un día abierto antes se puede anotar; si el día se cierra, ya no', async () => {
    const lejos = await makeClass(db, studio, '2026-12-03', '08:00');
    await abrir('2026-12-03');
    await fillClass(db, lejos, NOW);
    expect(await loadEspera(db, lejos, sofia, NOW, { storage })).toMatchObject({ estado: 'nada', noPuedeAnotarse: null });
    await db.delete(diaAbierto).where(eq(diaAbierto.localDate, '2026-12-03'));
    expect(await loadEspera(db, lejos, sofia, NOW, { storage })).toMatchObject({ estado: 'nada', noPuedeAnotarse: 'Esta clase se abre 7 días antes.' });
  });

  it('el equipo reserva por ella un día que ella todavía no ve; una clase cerrada o cancelada, no', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const lejos = await makeClass(db, studio, '2026-12-08', '08:00');
    expect((await reservarPorAlumna(db, recepcion, { studentId: sofia, classId: lejos }, NOW)).bookingId).toBeTruthy();
    // Lo que dice `acceso` coincide con el servicio.
    const [c] = await db.select().from(classSession).where(eq(classSession.id, lejos));
    expect(acceso(recepcion, c, NOW, R).reservar).toBe(true);
    // Ya empezó: cerrada para todos, con un texto para el equipo.
    const empezada = await makeClass(db, studio, '2026-11-23', '09:30');
    const err = await reservarPorAlumna(db, recepcion, { studentId: sofia, classId: empezada }, NOW).then(
      () => null,
      (e: Error) => e.message,
    );
    expect(err).toBe('Esta clase ya empezó.');
    expect(err).not.toMatch(A_LA_ALUMNA);
    const cancelada = await makeClass(db, studio, '2026-12-09', '08:00');
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, cancelada));
    await expect(reservarPorAlumna(db, recepcion, { studentId: sofia, classId: cancelada }, NOW)).rejects.toThrow('El estudio canceló esta clase.');
  });

  it('el horario trae los días abiertos antes, salteados; `abiertos` dice cuáles pasan de `hasta`', async () => {
    await makeClass(db, studio, '2026-11-25', '08:00');
    await makeClass(db, studio, '2026-12-02', '08:00'); // no se ve
    await makeClass(db, studio, '2026-12-03', '08:00'); // abierto antes
    await makeClass(db, studio, '2026-12-05', '18:00'); // abierto antes
    // Uno dentro de la ventana y uno que ya pasó no cuentan en `abiertos`.
    await abrir('2026-11-20', '2026-11-27', '2026-12-03', '2026-12-05');
    const h = await loadHorario(db, sofia, NOW, { storage });
    expect(h.hasta).toBe('2026-11-30');
    expect(h.days.map((d) => d.date)).toEqual(['2026-11-25', '2026-12-03', '2026-12-05']);
    expect(h.abiertos).toEqual(['2026-12-03', '2026-12-05']);
    expect(h.days[1].classes[0]).toMatchObject({ state: 'libre', free: 5 });
    // En computadora, los días abiertos no salen apagados; los de en medio, sí.
    const cols = semanas(h).flatMap((s) => s.cols);
    const fuera = (date: string) => cols.find((c) => c.date === date)!.fuera;
    expect(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'].map(fuera)).toEqual([true, true, false, true, false]);
  });

  it('sin clases en la ventana, el horario trae igual el día abierto antes; sin nada, `abiertos` viene vacío', async () => {
    expect(await loadHorario(db, null, NOW, { storage })).toMatchObject({ days: [], abiertos: [] });
    await makeClass(db, studio, '2026-12-03', '08:00');
    await abrir('2026-12-03');
    expect((await loadHorario(db, null, NOW, { storage })).days.map((d) => d.date)).toEqual(['2026-12-03']);
  });

  it('Elegir lugar: un día abierto antes se reserva; en un día que no ve, con lugar que le dio el equipo, «Ya tienes lugar»', async () => {
    const abierto = await makeClass(db, studio, '2026-12-03', '08:00');
    const oculto = await makeClass(db, studio, '2026-12-04', '08:00');
    expect(await loadClase(db, abierto, sofia, NOW, { storage })).toMatchObject({ closed: 'Esta clase se abre 7 días antes.', razon: 'abre', abreEl: '2026-11-26' });
    await abrir('2026-12-03');
    expect(await loadClase(db, abierto, sofia, NOW, { storage })).toMatchObject({ closed: null, razon: null, abreEl: null });
    await reservarPorAlumna(db, await makeEquipo(db, 'recepcion'), { studentId: sofia, classId: oculto }, NOW);
    expect(await loadClase(db, oculto, sofia, NOW, { storage })).toMatchObject({ closed: 'Ya tienes lugar en esta clase.', razon: 'mia', abreEl: null });
  });

  it('Cambiar de clase ofrece también los días abiertos antes', async () => {
    const martes = await makeClass(db, studio, '2026-11-24', '18:00');
    const reserva = (await book(db, alumna(sofia), { studentId: sofia, classId: martes }, NOW)).bookingId;
    await abrir('2026-12-03');
    expect((await loadCambio(db, sofia, reserva, NOW))?.fechas).toEqual([
      '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-03',
    ]);
  });

  it('el paso de lugares libres del reloj solo ofrece en días que la alumna ve, con los abiertos antes', async () => {
    const lejos = await makeClass(db, studio, '2026-12-03', '08:00');
    await abrir('2026-12-03');
    // Cuatro reformers en uso y cuatro reservas: llena. Sofía se anota en la lista.
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.number, 5));
    for (let i = 1; i <= 4; i++) {
      const s = await makeStudent(db, `Llena ${i}`);
      await grantPackage(db, SISTEMA, { studentId: s, typeKey: '12' }, NOW);
      await book(db, alumna(s), { studentId: s, classId: lejos }, NOW);
    }
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: lejos }, NOW);
    const estado = async () => (await db.select({ s: waitlistEntry.status }).from(waitlistEntry).where(eq(waitlistEntry.id, entryId)))[0].s;
    // El reformer 5 vuelve a estar en uso: hay lugar.
    await db.update(reformer).set({ inUse: true }).where(eq(reformer.number, 5));
    // Si el día ya no estuviera abierto, no se le ofrece.
    await db.delete(diaAbierto).where(eq(diaAbierto.localDate, '2026-12-03'));
    expect(await offerFreePlacesTick(db, NOW)).toBe(0);
    expect(await estado()).toBe('esperando');
    await abrir('2026-12-03');
    expect(await offerFreePlacesTick(db, NOW)).toBe(1);
    expect(await estado()).toBe('ofrecida');
  });
});
