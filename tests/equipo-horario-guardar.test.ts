import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { and, count, eq, inArray, sql } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, booking, classSession, diaAbierto, notification, scheduleSlot, scheduleVersion, studentNotification, teamMember, waitlistEntry } from '@/db/schema';
import { CambioMientrasError, MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { loadHorario } from '@/lib/alumna/horario';
import { book } from '@/lib/booking/book';
import { generateSessionsIfDue } from '@/lib/booking/clock';
import { bloquearFechas } from '@/lib/booking/horario-cambio';
import { balanceOf, type ClassRow } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { studioTime } from '@/lib/booking/time';
import * as abrir from '@/lib/equipo/abrir';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { cambiarCoach, cancelarClase, cerrarDia, reabrirDia } from '@/lib/equipo/clases';
import * as horario from '@/lib/equipo/horario';
import { cancelarPorAlumna, reservarPorAlumna } from '@/lib/equipo/reservas';
import { memoryStorage } from '@/lib/photos/storage';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, makeStudent } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';
import { LUNES, claseEn, de, semanaDePrueba, type Semana } from './helpers/horario';
import { SON_CUATRO } from '@/lib/equipo/horario';
import { invariantesReservas } from './helpers/invariantes-reservas';

// Solo para ver qué fechas bloquea el guardado (revisión de calidad de la tarea 12, I2): hace lo mismo que siempre.
vi.mock('@/lib/booking/horario-cambio', async (importOriginal) => {
  const m = await importOriginal<typeof import('@/lib/booking/horario-cambio')>();
  return { ...m, bloquearFechas: vi.fn(m.bloquearFechas) };
});

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

// Red: todo mensaje de error de `guardarHorario` se revisa («No tienes permiso…» queda fuera: sale del permiso). La
// prueba de la bitácora rota llama al servicio sin la red (el error de Postgres trae el texto de la consulta).
const mensajes: string[] = [];
const guardarHorario = async (...a: Parameters<typeof horario.guardarHorario>) => {
  try {
    return await horario.guardarHorario(...a);
  } catch (err) {
    if (err instanceof Error && err.message !== SIN_PERMISO) mensajes.push(err.message);
    throw err;
  }
};
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => {
  expect(revisados).toBeGreaterThan(3); // la red sí atrapó mensajes
});

let db: Db;
let s: Semana;
let gerencia: Equipo;
let ana: string;
let bea: string;
let anaPkg: string;
const storage = memoryStorage();
beforeEach(async () => {
  db = await createTestDb();
  s = await semanaDePrueba(db);
  gerencia = await makeEquipo(db, 'duena');
  // Ana tiene lugar el lunes 14 a las 6 PM y Bea a las 7 PM: un día que las alumnas ya ven (el horario nuevo no lo toca).
  ana = await makeStudent(db, 'Ana');
  anaPkg = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, LUNES);
  await book(db, alumna(ana), { studentId: ana, classId: (await claseEn(db, '2026-12-14', '18:00')).id }, LUNES);
  bea = await makeStudent(db, 'Bea');
  await grantPackage(db, SISTEMA, { studentId: bea, typeKey: '12' }, LUNES);
  await book(db, alumna(bea), { studentId: bea, classId: (await claseEn(db, '2026-12-14', '19:00')).id }, LUNES);
});

const H = (time: string, coachId: string, durationMinutes = 50) => ({ time, coachId, durationMinutes });
const lunesTarde = (desde: string, coachId: string | null, horas: string[]) => ({ weekday: 0, turno: 'tarde' as const, desde, horas: coachId ? de(coachId, horas) : [] });
/** La marca del lunes en la tarde, como la leería la pantalla a esa hora. */
const marca = async (now = LUNES) => (await horario.leerHorario(db, gerencia, now, { storage })).turnos.find((t) => t.weekday === 0 && t.turno === 'tarde')!.marca;
const guardar = async (input: horario.EntradaHorario, now = LUNES) =>
  guardarHorario(db, gerencia, { ...input, marca: await marca(now) }, now);
/** Las clases de la tarde de esa fecha, en orden («18:00 José», «18:00 cancelada horario»). */
async function tarde(fecha: string) {
  const nombres = new Map([[s.jose, 'José'], [s.andy, 'Andy'], [s.ross, 'Ross'], [s.studio.coachId, 'Gaby']]);
  const rows: ClassRow[] = await db.select().from(classSession).where(eq(classSession.localDate, fecha));
  return rows
    .filter((c) => studioTime(c.startsAt) >= '14:00')
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime() || a.status.localeCompare(b.status) || String(a.cancelOrigen).localeCompare(String(b.cancelOrigen)))
    .map((c) => `${studioTime(c.startsAt)} ${c.status === 'programada' ? nombres.get(c.coachId) : `cancelada ${c.cancelOrigen}`}`);
}
/** Lo de siempre del lunes en la tarde: así sigue lo que las alumnas ya ven. */
const comoSiempre = ['18:00 José', '19:00 José', '20:00 José'];
/** Los avisos de un cambio de clase a las alumnas: con la regla del 2026-12-08, el horario no manda ninguno. */
const avisosDeCambio = async () =>
  (await db.select({ n: count() }).from(studentNotification).where(inArray(studentNotification.kind, ['clase_cancelada', 'coach_cambiada', 'clase_movida'])))[0].n;
const versiones = async () => (await db.select({ n: count() }).from(scheduleVersion))[0].n;
/** El equipo le reserva a una alumna en un día que ella aún no ve (decisión 5). */
async function reservaDelEquipo(nombre: string, fecha: string, hora: string) {
  const id = await makeStudent(db, nombre);
  const pkg = await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, LUNES);
  const { bookingId } = await reservarPorAlumna(db, gerencia, { studentId: id, classId: (await claseEn(db, fecha, hora)).id }, LUNES);
  return { id, pkg, bookingId };
}

describe('guardar el horario de un turno', () => {
  it('el ejemplo del usuario desde el 21 (el primer lunes que las alumnas aún no ven): quita la de las 6 PM y cambia la coach de las otras; lo que ya ven no cambia', async () => {
    const r = await guardar(lunesTarde('2026-12-21', s.andy, ['19:00', '20:00']));
    expect(r.cambios).toEqual({ mover: 0, coach: 2, cancelar: 1, crear: 0 });
    expect(r.soloSeGuarda).toBe(false);
    expect(r.turno).toMatchObject({
      weekday: 0, turno: 'tarde',
      hoy: [H('18:00', s.jose), H('19:00', s.jose), H('20:00', s.jose)],
      cambios: [{ desde: '2026-12-21', horas: [H('19:00', s.andy), H('20:00', s.andy)] }],
      marca: await marca(),
    });
    for (const f of ['2026-12-07', '2026-12-14']) expect(await tarde(f)).toEqual(comoSiempre);
    expect(await tarde('2026-12-21')).toEqual(['18:00 cancelada horario', '19:00 Andy', '20:00 Andy']);
    expect(await claseEn(db, '2026-12-21', '18:00')).toMatchObject({ status: 'cancelada', cancelOrigen: 'horario', cancelledBy: gerencia.id });
    expect(await claseEn(db, '2026-12-21', '19:00')).toMatchObject({ ajustadaAt: null, extra: false });
    // Las que siguen quedan en el renglón de la versión nueva.
    const [v] = await db
      .select()
      .from(scheduleVersion)
      .where(and(eq(scheduleVersion.weekday, 0), eq(scheduleVersion.turno, 'tarde'), eq(scheduleVersion.desde, '2026-12-21')));
    const renglones = await db.select().from(scheduleSlot).where(eq(scheduleSlot.versionId, v.id));
    expect((await claseEn(db, '2026-12-21', '20:00')).slotId).toBe(renglones.find((x) => x.startTime === '20:00')!.id);
    // A Ana y a Bea (el lunes 14, que ya ven) no les cambió nada; ninguna alumna recibe aviso.
    expect(await balanceOf(db, anaPkg)).toBe(11);
    expect(await avisosDeCambio()).toBe(0);
    expect(await db.select().from(auditLog)).toEqual([
      expect.objectContaining({
        actorId: gerencia.id, action: 'horario.guardar', entity: 'horario', entityId: '0-tarde',
        summary: 'Cambió el lunes en la tarde desde el lun 21 dic: Andy, 7:00 PM y 8:00 PM',
      }),
    ]);
    for (const id of [ana, bea]) expect(await invariantesReservas(db, id, LUNES)).toEqual([]);
  });

  it('si las alumnas ya ven esa fecha, no guarda nada y dice desde cuándo puede empezar', async () => {
    const antes = await versiones();
    for (const desde of ['2026-12-07', '2026-12-14']) {
      await expect(guardar(lunesTarde(desde, s.andy, ['19:00', '20:00']))).rejects.toMatchObject({
        message: 'Las alumnas ya ven ese día; el horario nuevo puede empezar desde el lun 21 dic.',
        field: 'desde',
      });
    }
    // Un día abierto antes también lo ven: el siguiente que no ven es el 28.
    await db.insert(diaAbierto).values({ localDate: '2026-12-21', lote: null, por: gerencia.id, createdAt: LUNES });
    await expect(guardar(lunesTarde('2026-12-21', s.andy, ['19:00', '20:00']))).rejects.toMatchObject({
      message: 'Las alumnas ya ven ese día; el horario nuevo puede empezar desde el lun 28 dic.',
      field: 'desde',
    });
    expect(await versiones()).toBe(antes);
    for (const f of ['2026-12-14', '2026-12-21']) expect(await tarde(f)).toEqual(comoSiempre);
    expect(await db.select().from(auditLog)).toEqual([]);
  });

  it('un día posterior que las alumnas ya ven (abierto antes) no se toca', async () => {
    // El reloj del lunes 14 deja creado hasta el 28; el 28 se abrió antes. Desde el 21, solo cambia el 21.
    await generateSessionsIfDue(db, at('2026-12-14', '00:10'));
    await db.insert(diaAbierto).values({ localDate: '2026-12-28', lote: null, por: gerencia.id, createdAt: LUNES });
    vi.mocked(bloquearFechas).mockClear();
    const r = await guardar(lunesTarde('2026-12-21', s.andy, ['19:00', '20:00']));
    expect(r.cambios).toEqual({ mover: 0, coach: 2, cancelar: 1, crear: 0 });
    // El orden de los candados (revisión de calidad de la tarea 12, I2): antes de borrar versiones se bloquean también los
    // días que ya ven (el 28): borrar vacía el renglón de sus clases, y así ninguna se bloquea después que sus alumnas.
    expect(vi.mocked(bloquearFechas).mock.calls[0]?.[1]).toEqual(['2026-12-21', '2026-12-28']);
    expect(await tarde('2026-12-21')).toEqual(['18:00 cancelada horario', '19:00 Andy', '20:00 Andy']);
    expect(await tarde('2026-12-28')).toEqual(comoSiempre);
  });

  it('una clase con alumnas en un día que aún no ven se queda como está; las demás se acomodan', async () => {
    // El equipo le reservó a Carla el lunes 21 a las 6 PM y Dani espera lugar en la de las 8 PM.
    const carla = await reservaDelEquipo('Carla', '2026-12-21', '18:00');
    const dani = await makeStudent(db, 'Dani');
    await db.insert(waitlistEntry).values({ classId: (await claseEn(db, '2026-12-21', '20:00')).id, studentId: dani });
    const r = await guardar(lunesTarde('2026-12-21', s.andy, ['19:00', '20:00']));
    // Solo la de las 7 cambia de coach; la de las 6 se queda sin hora nueva y la de las 8, con José.
    expect(r.cambios).toEqual({ mover: 0, coach: 1, cancelar: 0, crear: 0 });
    expect(await tarde('2026-12-21')).toEqual(['18:00 José', '19:00 Andy', '20:00 José']);
    expect((await db.select().from(booking).where(eq(booking.id, carla.bookingId)))[0].status).toBe('reservada');
    expect((await db.select().from(waitlistEntry).where(eq(waitlistEntry.studentId, dani)))[0].status).toBe('esperando');
    expect(await avisosDeCambio()).toBe(0);
    expect(await invariantesReservas(db, carla.id, LUNES)).toEqual([]);
  });

  it('una hora nueva que se encima con una clase con alumnas no deja guardar y dice cuál es', async () => {
    // Carla tiene la de las 6 PM del 21. Con 6:30 y 7:30, la de las 7 pasaría a las 6:30, encima de la suya.
    await reservaDelEquipo('Carla', '2026-12-21', '18:00');
    const antes = await versiones();
    await expect(guardar(lunesTarde('2026-12-21', s.andy, ['18:30', '19:30']))).rejects.toThrow(
      'El lun 21 dic la clase de las 6:00 PM ya tiene alumnas y quedaría encimada con la de las 6:30 PM del horario nuevo. Para guardar, primero hay que moverla o cancelarla desde Clases.',
    );
    expect(await versiones()).toBe(antes);
    expect(await tarde('2026-12-21')).toEqual(comoSiempre);
  });

  it('la que se queda sin hora y sin alumnas se cancela (aunque tenga reservas ya canceladas), sin regresar nada; la alumna no la ve cuando el día se abre', async () => {
    // Decidido al aplicar la regla del 2026-12-08: cancelar y no borrar, porque la app de la alumna no enseña canceladas.
    const carla = await reservaDelEquipo('Carla', '2026-12-21', '18:00');
    await cancelarPorAlumna(db, gerencia, { studentId: carla.id, bookingId: carla.bookingId, expected: 'a_tiempo' }, LUNES);
    expect(await balanceOf(db, carla.pkg)).toBe(12);
    await guardar(lunesTarde('2026-12-21', s.andy, ['19:00', '20:00']));
    expect(await claseEn(db, '2026-12-21', '18:00')).toMatchObject({ status: 'cancelada', cancelOrigen: 'horario' });
    expect((await db.select().from(booking).where(eq(booking.id, carla.bookingId)))[0].status).toBe('cancelada');
    expect(await balanceOf(db, carla.pkg)).toBe(12);
    expect(await avisosDeCambio()).toBe(0);
    // El lunes 14 el 21 ya entra en lo que ven: la de las 6 no sale.
    const h = await loadHorario(db, null, at('2026-12-14', '10:00'), { storage });
    expect(h.days.find((d) => d.date === '2026-12-21')!.classes.map((c) => c.time)).toEqual(['08:00', '09:00', '19:00', '20:00']);
    expect(await invariantesReservas(db, carla.id, LUNES)).toEqual([]);
  });

  it('mover y crear en un día que aún no ven: la de las 6 PM pasa a las 5 PM y se crea la de las 9 PM', async () => {
    const r = await guardar(lunesTarde('2026-12-21', s.andy, ['17:00', '19:00', '20:00', '21:00']));
    expect(r.cambios).toEqual({ mover: 1, coach: 3, cancelar: 0, crear: 1 });
    expect(await tarde('2026-12-21')).toEqual(['17:00 Andy', '19:00 Andy', '20:00 Andy', '21:00 Andy']);
    expect(await tarde('2026-12-14')).toEqual(comoSiempre);
    expect(await claseEn(db, '2026-12-21', '17:00')).toMatchObject({ movedFrom: at('2026-12-21', '18:00'), ajustadaAt: null });
    expect(await claseEn(db, '2026-12-21', '21:00')).toMatchObject({ extra: false, slotId: expect.any(String), durationMinutes: 50 });
    expect(await avisosDeCambio()).toBe(0);
  });

  it('lo hecho a mano gana: la ajustada, la cancelada a mano y la extra no se tocan ni se duplican', async () => {
    await cambiarCoach(db, gerencia, { classId: (await claseEn(db, '2026-12-21', '18:00')).id, coachId: s.ross }, LUNES);
    await cancelarClase(db, gerencia, { classId: (await claseEn(db, '2026-12-21', '20:00')).id }, LUNES);
    await db.insert(classSession).values({ localDate: '2026-12-21', startsAt: at('2026-12-21', '21:00'), durationMinutes: 50, coachId: s.studio.coachId, extra: true });
    // «Cambiar coach» del panel la marca ajustada (tarea 5).
    expect((await claseEn(db, '2026-12-21', '18:00')).ajustadaAt).not.toBeNull();
    const r = await guardar(lunesTarde('2026-12-21', s.andy, ['19:00', '20:00', '21:00']));
    // Solo la de las 7 cambia de coach.
    expect(r.cambios).toEqual({ mover: 0, coach: 1, cancelar: 0, crear: 0 });
    expect(await tarde('2026-12-21')).toEqual(['18:00 Ross', '19:00 Andy', '20:00 cancelada clase', '21:00 Gaby']);
  });

  it('más allá de lo creado solo se guarda; el reloj arma esa fecha con la versión nueva', async () => {
    const r = await guardar(lunesTarde('2026-12-28', s.andy, ['19:00', '20:00']));
    expect(r).toMatchObject({ cambios: { mover: 0, coach: 0, cancelar: 0, crear: 0 }, soloSeGuarda: true });
    expect(await tarde('2026-12-21')).toEqual(comoSiempre);
    await generateSessionsIfDue(db, at('2026-12-15', '00:10'));
    expect(await tarde('2026-12-28')).toEqual(['19:00 Andy', '20:00 Andy']);
  });

  it('guardar desde antes reemplaza un cambio que ya estaba guardado para después', async () => {
    await guardar(lunesTarde('2026-12-28', s.andy, ['19:00', '20:00']));
    const r = await guardar(lunesTarde('2026-12-21', s.ross, ['18:00', '19:00']));
    expect(r.cambios).toEqual({ mover: 0, coach: 2, cancelar: 1, crear: 0 });
    expect(r.turno.cambios).toEqual([{ desde: '2026-12-21', horas: [H('18:00', s.ross), H('19:00', s.ross)] }]);
    await generateSessionsIfDue(db, at('2026-12-15', '00:10'));
    expect(await tarde('2026-12-28')).toEqual(['18:00 Ross', '19:00 Ross']);
  });

  it('dos personas a la vez: con la marca vieja no se guarda y se devuelve el turno de ahora', async () => {
    const vieja = await marca();
    await guardarHorario(db, gerencia, { ...lunesTarde('2026-12-21', s.andy, ['19:00', '20:00']), marca: vieja }, LUNES);
    const err = await guardarHorario(db, gerencia, { ...lunesTarde('2026-12-28', s.ross, ['18:00']), marca: vieja }, LUNES).catch((x: unknown) => x);
    expect(err).toBeInstanceOf(CambioMientrasError);
    expect(err).toMatchObject({ code: 'conflict', message: MIENTRAS_LO_VEIAS });
    expect((err as CambioMientrasError).actual).toMatchObject({ weekday: 0, turno: 'tarde', cambios: [{ desde: '2026-12-21' }], marca: await marca() });
    expect(await tarde('2026-12-21')).toEqual(['18:00 cancelada horario', '19:00 Andy', '20:00 Andy']);
    expect(await db.select().from(auditLog)).toHaveLength(1);
  });

  it('quitar el turno, «Así ya está» y volver al de siempre (las canceladas por horario no cuentan)', async () => {
    await expect(guardar(lunesTarde('2026-12-21', s.jose, ['18:00', '19:00', '20:00']))).rejects.toThrow('Así ya está el horario desde esa fecha.');
    const quitar = await guardar(lunesTarde('2026-12-21', null, []));
    expect(quitar.cambios).toEqual({ mover: 0, coach: 0, cancelar: 3, crear: 0 });
    expect(quitar.turno.cambios).toEqual([{ desde: '2026-12-21', horas: [] }]);
    expect((await db.select().from(auditLog))[0].summary).toBe('Quitó las clases del lunes en la tarde desde el lun 21 dic');
    await expect(guardar(lunesTarde('2026-12-21', null, []))).rejects.toThrow('Así ya está el horario desde esa fecha.');
    const vuelve = await guardar(lunesTarde('2026-12-21', s.jose, ['18:00', '19:00', '20:00']));
    expect(vuelve.cambios).toEqual({ mover: 0, coach: 0, cancelar: 0, crear: 3 });
    // Igual a la de siempre: no se enseña como cambio.
    expect(vuelve.turno.cambios).toEqual([]);
    expect(await tarde('2026-12-21')).toEqual([
      '18:00 cancelada horario', '18:00 José', '19:00 cancelada horario', '19:00 José', '20:00 cancelada horario', '20:00 José',
    ]);
    expect(await tarde('2026-12-14')).toEqual(comoSiempre);
    expect(await avisosDeCambio()).toBe(0);
    for (const id of [ana, bea]) expect(await invariantesReservas(db, id, LUNES)).toEqual([]);
  });

  it('si el día quedaría encimado, no se guarda nada', async () => {
    await db.insert(classSession).values({ localDate: '2026-12-21', startsAt: at('2026-12-21', '16:30'), durationMinutes: 50, coachId: s.studio.coachId, extra: true });
    const antes = await versiones();
    await expect(guardar(lunesTarde('2026-12-21', s.andy, ['17:00', '19:00', '20:00']))).rejects.toThrow(
      'El lun 21 dic quedarían encimadas la clase de las 4:30 PM y la de las 5:00 PM. Mueve o cancela una antes de guardar.',
    );
    expect(await versiones()).toBe(antes);
    expect(await tarde('2026-12-21')).toEqual(['16:30 Gaby', ...comoSiempre]);
  });

  it('todo o nada: si no se puede escribir la bitácora, no cambia ninguna clase ni la versión', async () => {
    const m = await marca();
    const antes = await versiones();
    // `not valid`: el `check` no revisa los renglones que ya están (el armado de la prueba puede haber escrito en la bitácora).
    await db.execute(sql`alter table audit_log add constraint sin_bitacora check (false) not valid`);
    await expect(horario.guardarHorario(db, gerencia, { ...lunesTarde('2026-12-21', s.andy, ['19:00', '20:00']), marca: m }, LUNES)).rejects.toThrow();
    expect(await versiones()).toBe(antes);
    expect(await tarde('2026-12-21')).toEqual(comoSiempre);
  });

  it('revisa lo que llega y pide «Cambiar el horario y los reformers»', async () => {
    await expect(guardar(lunesTarde('2026-12-15', s.andy, ['19:00']))).rejects.toMatchObject({ message: 'Esa fecha no cae en lunes.', field: 'desde' });
    for (const rol of ['recepcion', 'coach'] as const) {
      await expect(guardarHorario(db, await makeEquipo(db, rol), { ...lunesTarde('2026-12-21', s.andy, ['19:00']), marca: await marca() }, LUNES)).rejects.toThrow(SIN_PERMISO);
    }
  });

  it('la duración nueva se pone en las clases que aún no ven, sin avisos; lo que ya ven sigue igual', async () => {
    // Todo pasa a 60 minutos y la de las 6 PM a las 5:30 PM (de 5:30 a 6:30 no choca con la de las 7). La duración no
    // cuenta en el resumen; mover, sí.
    const r = await guardar({ ...lunesTarde('2026-12-21', s.jose, ['17:30', '19:00', '20:00']), durationMinutes: 60 });
    expect(r.cambios).toEqual({ mover: 1, coach: 0, cancelar: 0, crear: 0 });
    expect(await tarde('2026-12-21')).toEqual(['17:30 José', '19:00 José', '20:00 José']);
    for (const h of ['17:30', '19:00', '20:00']) expect((await claseEn(db, '2026-12-21', h)).durationMinutes).toBe(60);
    for (const h of ['18:00', '19:00']) expect((await claseEn(db, '2026-12-14', h)).durationMinutes).toBe(50);
    expect(await avisosDeCambio()).toBe(0);
  });

  it('una cancelada a mano no se queda con otra hora: la que sobra en pie pasa a la hora nueva y no se cancela', async () => {
    // Revisión del plan, P2-I3 (decidido por el usuario el 2026-12-07). Miércoles 16, que las alumnas aún no ven: la de
    // las 6 PM la canceló el equipo. El horario nuevo del miércoles en la tarde es solo 8 PM.
    await cancelarClase(db, gerencia, { classId: (await claseEn(db, '2026-12-16', '18:00')).id }, LUNES);
    const m = (await horario.leerHorario(db, gerencia, LUNES, { storage })).turnos.find((t) => t.weekday === 2 && t.turno === 'tarde')!.marca;
    const r = await guardarHorario(db, gerencia, { weekday: 2, turno: 'tarde', desde: '2026-12-16', horas: de(s.jose, ['20:00']), marca: m }, LUNES);
    // El 16: la de las 7 pasa a las 8; la cancelada a mano se queda como está. El miércoles 9 ya lo ven: sigue igual.
    expect(r.cambios).toEqual({ mover: 1, coach: 0, cancelar: 0, crear: 0 });
    expect(await tarde('2026-12-16')).toEqual(['18:00 cancelada clase', '20:00 José']);
    expect(await tarde('2026-12-09')).toEqual(['18:00 José', '19:00 José']);
  });

  it('a la coach con cuenta en el panel le llega a la campana lo que el horario le cancela, le quita o le da', async () => {
    // `cancelClassInTx`, `moveClassInTx` y `changeCoachInTx` ya avisan a la coach (`avisarCoach`, tabla `notification`);
    // las coaches de `semanaDePrueba` no tienen cuenta, así que en las demás pruebas no les llega nada.
    const jose = await makeEquipo(db, 'coach', { coachId: s.jose });
    const andy = await makeEquipo(db, 'coach', { coachId: s.andy });
    await guardar(lunesTarde('2026-12-21', s.andy, ['19:00', '20:00']));
    const campana = async (id: string) => (await db.select({ message: notification.message }).from(notification).where(eq(notification.userId, id))).map((n) => n.message).sort();
    // José: la de las 6 PM del 21 que se quita y las dos que ya no da. Andy: las dos que le tocan. A quien guardó, nada.
    expect(await campana(jose.id)).toHaveLength(3);
    const deAndy = await campana(andy.id);
    expect(deAndy).toHaveLength(2);
    expect(deAndy[0]).toMatch(/^Te toca la clase de las 7:00 PM del /);
    expect(await campana(gerencia.id)).toEqual([]);
  });

  it('mover y cambiar la coach de una misma clase: a cada coach un aviso, con la hora que conoce', async () => {
    // Revisión de calidad de la tarea 12, M4: antes, Andy recibía «Te toca la clase de las 6:00 PM» (que nunca fue suya) y
    // luego «Tu clase de las 6:00 PM pasó a 5:00 PM».
    const jose = await makeEquipo(db, 'coach', { coachId: s.jose });
    const andy = await makeEquipo(db, 'coach', { coachId: s.andy });
    await guardar(lunesTarde('2026-12-21', s.andy, ['17:00', '19:00', '20:00', '21:00']));
    const campana = async (id: string) => (await db.select({ message: notification.message }).from(notification).where(eq(notification.userId, id))).map((n) => n.message).sort();
    const deJose = await campana(jose.id);
    expect(deJose).toHaveLength(3);
    expect(deJose.filter((m) => m.startsWith('Ya no das la clase de las 6:00 PM del '))).toHaveLength(1);
    expect(deJose.filter((m) => m.includes('pasó a'))).toEqual([]);
    const deAndy = await campana(andy.id);
    expect(deAndy).toHaveLength(3);
    expect(deAndy.filter((m) => m.startsWith('Te toca la clase de las 5:00 PM del '))).toHaveLength(1);
    expect(deAndy.filter((m) => m.includes('6:00 PM'))).toEqual([]);
  });

  it('después de guardar (dos veces desde la misma fecha), el reloj no crea clases dobles', async () => {
    // Revisión de la tarea 5, (b): borrar una versión deja sus clases sin renglón y el índice (renglón, fecha) ya no las
    // cuida. El reloj solo crea fechas nuevas (`clases_hasta`) y el guardado les pone el renglón nuevo.
    await guardar(lunesTarde('2026-12-21', s.andy, ['19:00', '20:00']));
    await guardar(lunesTarde('2026-12-21', s.ross, ['19:00', '20:00']));
    for (const d of ['2026-12-08', '2026-12-14', '2026-12-15', '2026-12-21', '2026-12-22']) await generateSessionsIfDue(db, at(d, '00:10'));
    const dobles = await db
      .select({ startsAt: classSession.startsAt, n: count() })
      .from(classSession)
      .groupBy(classSession.startsAt)
      .having(sql`count(*) > 1`);
    // La única hora con dos renglones sería una cancelada junto a una en pie; aquí no hay ninguna.
    expect(dobles).toEqual([]);
    expect(await tarde('2026-12-21')).toEqual(['18:00 cancelada horario', '19:00 Ross', '20:00 Ross']);
    expect(await tarde('2026-12-28')).toEqual(['19:00 Ross', '20:00 Ross']);
    expect(await tarde('2027-01-04')).toEqual(['19:00 Ross', '20:00 Ross']);
    const sinRenglon = await db
      .select({ n: count() })
      .from(classSession)
      .where(and(eq(classSession.status, 'programada'), sql`${classSession.slotId} is null`, sql`${classSession.extra} = false`));
    expect(sinRenglon[0].n).toBe(0);
  });

  it('un día cerrado que aún no ven sigue cerrado; al volver a abrirlo sale el horario nuevo', async () => {
    // Revisión de la tarea 5: «cerrar el día» deja sus clases canceladas con origen `dia`. El horario nuevo no pone clases
    // en pie ese día; las del horario viejo pasan a canceladas por el horario (volver a abrir ya no las trae) y las horas
    // nuevas quedan cerradas igual que el día. Una igual (hora, coach y duración) se queda, con su renglón nuevo.
    await cerrarDia(db, gerencia, { date: '2026-12-21', reason: 'Posada' }, LUNES);
    const entrada = lunesTarde('2026-12-21', s.jose, ['17:00', '19:00']);
    const vista = await horario.vistaPreviaHorario(db, gerencia, entrada, LUNES);
    expect(vista).toMatchObject({ mover: 0, coach: 0, cancelar: 0, crear: 0, choque: null, seQuedan: [], cerrados: ['2026-12-21'] });
    const r = await guardar(entrada);
    expect(r.cambios).toEqual({ mover: 0, coach: 0, cancelar: 0, crear: 0 });
    expect(await tarde('2026-12-21')).toEqual(['17:00 cancelada dia', '18:00 cancelada horario', '19:00 cancelada dia', '20:00 cancelada horario']);
    const nueva = await claseEn(db, '2026-12-21', '17:00');
    expect(nueva).toMatchObject({ cancelReason: 'Posada', cancelledBy: gerencia.id, slotId: expect.any(String), coachId: s.jose });
    // La mañana (otro turno) sigue cerrada como estaba.
    expect((await db.select().from(classSession).where(eq(classSession.localDate, '2026-12-21'))).filter((c) => studioTime(c.startsAt) < '14:00').map((c) => c.cancelOrigen)).toEqual(['dia', 'dia']);
    expect(await avisosDeCambio()).toBe(0);
    const re = await reabrirDia(db, gerencia, { date: '2026-12-21', parte: 'tarde' }, LUNES);
    expect(re).toEqual({ reabiertas: 2, ocupadas: 0, sinCoach: 0 });
    expect(await tarde('2026-12-21')).toEqual(['17:00 José', '18:00 cancelada horario', '19:00 José', '20:00 cancelada horario']);
  });

  it('un día cerrado con una clase abierta a mano: la hora de esa clase no se repite', async () => {
    await cerrarDia(db, gerencia, { date: '2026-12-21' }, LUNES);
    await db.insert(classSession).values({ localDate: '2026-12-21', startsAt: at('2026-12-21', '17:00'), durationMinutes: 50, coachId: s.studio.coachId, extra: true });
    await guardar(lunesTarde('2026-12-21', s.andy, ['17:00', '19:00']));
    expect(await tarde('2026-12-21')).toEqual(['17:00 Gaby', '18:00 cancelada horario', '19:00 cancelada dia', '19:00 cancelada horario', '20:00 cancelada horario']);
  });

  /** Las clases de esa fecha y esa hora, también las canceladas. */
  const aLas = async (fecha: string, hora: string) => db.select().from(classSession).where(eq(classSession.startsAt, at(fecha, hora)));

  it('una hora cerrada sola (el turno no quedó cerrado entero) sin hora nueva: volver a abrir el día no la trae', async () => {
    // Revisión de calidad de la tarea 12, I1 (b). Se cierran solo la de las 8 AM y la de las 6 PM del 21 (origen `dia`).
    const ids = [(await claseEn(db, '2026-12-21', '08:00')).id, (await claseEn(db, '2026-12-21', '18:00')).id];
    await cerrarDia(db, gerencia, { date: '2026-12-21', classIds: ids, reason: 'Mantenimiento' }, LUNES);
    const entrada = lunesTarde('2026-12-21', s.andy, ['19:00', '20:00']);
    expect(await horario.vistaPreviaHorario(db, gerencia, entrada, LUNES)).toMatchObject({ mover: 0, coach: 2, cancelar: 0, crear: 0, cerrados: [] });
    const r = await guardar(entrada);
    expect(r.cambios).toEqual({ mover: 0, coach: 2, cancelar: 0, crear: 0 });
    expect(await tarde('2026-12-21')).toEqual(['18:00 cancelada horario', '19:00 Andy', '20:00 Andy']);
    // La de las 6 sigue cancelada como estaba (quién, cuándo y su motivo); solo su origen cambia.
    expect(await claseEn(db, '2026-12-21', '18:00')).toMatchObject({ cancelReason: 'Mantenimiento', cancelledBy: gerencia.id });
    expect(await avisosDeCambio()).toBe(0);
    // Volver a abrir el día trae la de las 8 AM y no la de las 6 PM, que el horario nuevo ya no tiene.
    expect(await reabrirDia(db, gerencia, { date: '2026-12-21', parte: 'dia' }, LUNES)).toEqual({ reabiertas: 1, ocupadas: 0, sinCoach: 0 });
    expect(await tarde('2026-12-21')).toEqual(['18:00 cancelada horario', '19:00 Andy', '20:00 Andy']);
    expect((await claseEn(db, '2026-12-21', '08:00')).status).toBe('programada');
  });

  it('una hora cerrada sola con otra coach en el horario nuevo: sigue cerrada y volver a abrir trae a la coach nueva', async () => {
    await cerrarDia(db, gerencia, { date: '2026-12-21', classIds: [(await claseEn(db, '2026-12-21', '18:00')).id], reason: 'Mantenimiento' }, LUNES);
    const vieja = (await claseEn(db, '2026-12-21', '18:00')).id;
    const entrada = lunesTarde('2026-12-21', s.andy, ['18:00', '19:00', '20:00']);
    expect(await horario.vistaPreviaHorario(db, gerencia, entrada, LUNES)).toMatchObject({ mover: 0, coach: 2, cancelar: 0, crear: 0, cerrados: ['2026-12-21'] });
    const r = await guardar(entrada);
    expect(r.cambios).toEqual({ mover: 0, coach: 2, cancelar: 0, crear: 0 });
    expect(await tarde('2026-12-21')).toEqual(['18:00 cancelada dia', '18:00 cancelada horario', '19:00 Andy', '20:00 Andy']);
    const nueva = (await aLas('2026-12-21', '18:00')).find((c) => c.id !== vieja)!;
    expect(nueva).toMatchObject({ status: 'cancelada', cancelOrigen: 'dia', cancelReason: 'Mantenimiento', cancelledBy: gerencia.id, coachId: s.andy, slotId: expect.any(String) });
    expect(await avisosDeCambio()).toBe(0);
    expect(await reabrirDia(db, gerencia, { date: '2026-12-21', parte: 'tarde' }, LUNES)).toEqual({ reabiertas: 1, ocupadas: 0, sinCoach: 0 });
    expect(await tarde('2026-12-21')).toEqual(['18:00 cancelada horario', '18:00 Andy', '19:00 Andy', '20:00 Andy']);
  });

  it('una hora cerrada sola igual a la del horario nuevo sigue cerrada y toma su renglón nuevo', async () => {
    await cerrarDia(db, gerencia, { date: '2026-12-21', classIds: [(await claseEn(db, '2026-12-21', '18:00')).id] }, LUNES);
    const cerrada = (await claseEn(db, '2026-12-21', '18:00')).id;
    await guardar(lunesTarde('2026-12-21', s.jose, ['18:00', '19:00']));
    expect(await tarde('2026-12-21')).toEqual(['18:00 cancelada dia', '19:00 José', '20:00 cancelada horario']);
    const [v] = await db.select().from(scheduleVersion).where(and(eq(scheduleVersion.weekday, 0), eq(scheduleVersion.turno, 'tarde'), eq(scheduleVersion.desde, '2026-12-21')));
    const renglon = (await db.select().from(scheduleSlot).where(eq(scheduleSlot.versionId, v.id))).find((x) => x.startTime === '18:00')!;
    expect((await aLas('2026-12-21', '18:00')).map((c) => [c.id, c.slotId])).toEqual([[cerrada, renglon.id]]);
  });

  it('un día cerrado entero cuyo turno no tenía clases: las horas nuevas nacen cerradas con el día', async () => {
    // Revisión de calidad de la tarea 12, M3 (a). La tarde del 21 se quita y luego se cierra el día (solo la mañana tenía
    // clases). Al poner otra vez la tarde, sus horas salen cerradas con el día y volver a abrir el día las trae.
    await guardar(lunesTarde('2026-12-21', null, []));
    await cerrarDia(db, gerencia, { date: '2026-12-21', reason: 'Posada' }, LUNES);
    const entrada = lunesTarde('2026-12-21', s.ross, ['18:00', '19:00']);
    expect(await horario.vistaPreviaHorario(db, gerencia, entrada, LUNES)).toMatchObject({ mover: 0, coach: 0, cancelar: 0, crear: 0, cerrados: ['2026-12-21'] });
    const r = await guardar(entrada);
    expect(r.cambios).toEqual({ mover: 0, coach: 0, cancelar: 0, crear: 0 });
    expect(await tarde('2026-12-21')).toEqual(['18:00 cancelada dia', '18:00 cancelada horario', '19:00 cancelada dia', '19:00 cancelada horario', '20:00 cancelada horario']);
    expect((await aLas('2026-12-21', '19:00')).find((c) => c.cancelOrigen === 'dia')).toMatchObject({ cancelReason: 'Posada', coachId: s.ross });
    expect(await reabrirDia(db, gerencia, { date: '2026-12-21', parte: 'dia' }, LUNES)).toEqual({ reabiertas: 4, ocupadas: 0, sinCoach: 0 });
    expect(await tarde('2026-12-21')).toEqual(['18:00 cancelada horario', '18:00 Ross', '19:00 cancelada horario', '19:00 Ross', '20:00 cancelada horario']);
  });

  it('la tarde que se volvió a abrir y luego se quitó no queda cerrada al ponerla otra vez', async () => {
    // Re-revisión de la tarea 12, R1, con los pasos de la pantalla: «Todo el día», «Volver a abrir la tarde», un horario que
    // quita la tarde y otro que la vuelve a poner. La mañana sigue cerrada, pero la tarde se abrió después del cierre.
    const min = (n: number) => new Date(LUNES.getTime() + n * 60_000);
    await cerrarDia(db, gerencia, { date: '2026-12-21', parte: 'dia', reason: 'Posada' }, LUNES);
    await reabrirDia(db, gerencia, { date: '2026-12-21', parte: 'tarde' }, min(1));
    await guardar(lunesTarde('2026-12-21', null, []), min(2));
    const r = await guardar(lunesTarde('2026-12-21', s.ross, ['18:00', '19:00']), min(3));
    expect(r.cambios).toEqual({ mover: 0, coach: 0, cancelar: 0, crear: 2 });
    expect(await tarde('2026-12-21')).toEqual(['18:00 cancelada horario', '18:00 Ross', '19:00 cancelada horario', '19:00 Ross', '20:00 cancelada horario']);
  });

  it('la tarde que solo tenía una extra y se volvió a abrir no queda cerrada', async () => {
    await guardar(lunesTarde('2026-12-21', null, []));
    await db.insert(classSession).values({ localDate: '2026-12-21', startsAt: at('2026-12-21', '17:00'), durationMinutes: 50, coachId: s.studio.coachId, extra: true });
    await cerrarDia(db, gerencia, { date: '2026-12-21', parte: 'dia' }, LUNES);
    await reabrirDia(db, gerencia, { date: '2026-12-21', parte: 'tarde' }, LUNES);
    const r = await guardar(lunesTarde('2026-12-21', s.ross, ['18:00', '19:00']));
    expect(r.cambios).toEqual({ mover: 0, coach: 0, cancelar: 0, crear: 2 });
    expect(await tarde('2026-12-21')).toEqual(['17:00 Gaby', '18:00 cancelada horario', '18:00 Ross', '19:00 cancelada horario', '19:00 Ross', '20:00 cancelada horario']);
  });

  it('un cierre de la mañana no cierra la tarde sin clases: sus horas nuevas nacen en pie', async () => {
    await guardar(lunesTarde('2026-12-21', null, []));
    await cerrarDia(db, gerencia, { date: '2026-12-21', parte: 'manana' }, LUNES);
    const r = await guardar(lunesTarde('2026-12-21', s.ross, ['18:00', '19:00']));
    expect(r.cambios).toEqual({ mover: 0, coach: 0, cancelar: 0, crear: 2 });
    expect(await tarde('2026-12-21')).toEqual(['18:00 cancelada horario', '18:00 Ross', '19:00 cancelada horario', '19:00 Ross', '20:00 cancelada horario']);
  });

  it('varias coaches en un turno (F3): cada hora con la suya, y la bitácora dice quién da cuáles', async () => {
    const r = await guardar({ weekday: 0, turno: 'tarde', desde: '2026-12-21', horas: [...de(s.jose, ['18:00']), ...de(s.andy, ['19:00', '20:00'])] });
    expect(r.turno.cambios).toEqual([{ desde: '2026-12-21', horas: [H('18:00', s.jose), H('19:00', s.andy), H('20:00', s.andy)] }]);
    expect(await tarde('2026-12-21')).toEqual(['18:00 José', '19:00 Andy', '20:00 Andy']);
    const [bitacora] = await db.select().from(auditLog).where(eq(auditLog.action, 'horario.guardar'));
    expect(bitacora.summary).toBe('Cambió el lunes en la tarde desde el lun 21 dic: José, 6:00 PM; Andy, 7:00 PM y 8:00 PM');
  });

  it('hasta cuatro coaches por turno; con cinco, «Son cuatro, lo más que caben en un turno.»', async () => {
    const [vero] = await db.insert(teamMember).values({ name: 'Vero', role: 'Instructora', kind: 'instructora', sortOrder: 7 }).returning({ id: teamMember.id });
    const cuatro = [...de(s.jose, ['17:00']), ...de(s.andy, ['18:00']), ...de(s.ross, ['19:00']), ...de(s.studio.coachId, ['20:00'])];
    await expect(guardar({ weekday: 0, turno: 'tarde', desde: '2026-12-21', horas: [...cuatro, ...de(vero.id, ['21:00'])] })).rejects.toMatchObject({ message: SON_CUATRO, field: 'horas' });
    const r = await guardar({ weekday: 0, turno: 'tarde', desde: '2026-12-21', horas: cuatro });
    expect(new Set(r.turno.cambios[0].horas.map((h) => h.coachId)).size).toBe(4);
  });

  it('una hora repetida, aunque la den dos coaches: «Hay una hora repetida.»', async () => {
    await expect(guardar({ weekday: 0, turno: 'tarde', desde: '2026-12-21', horas: [...de(s.jose, ['18:00']), ...de(s.andy, ['18:00'])] })).rejects.toMatchObject({
      message: 'Hay una hora repetida.',
      field: 'horas',
    });
  });
});

describe('un día que las alumnas ya ven porque se abrió antes (caso 1 de Fable de la 2b, decisión del usuario del 2026-12-08)', () => {
  // El reloj del lunes 14 deja creado hasta el 28: así el lunes 28 se puede abrir antes y el 21 sigue sin verse.
  beforeEach(async () => {
    await generateSessionsIfDue(db, at('2026-12-14', '00:10'));
  });

  it('abierto antes con «Abrir ya»: la vista previa lo nombra y guardar no lo toca (y lo dice)', async () => {
    await abrir.abrirDiaEquipo(db, gerencia, { fecha: '2026-12-28', conIntermedios: false }, LUNES);
    const vista = await horario.vistaPreviaHorario(db, gerencia, lunesTarde('2026-12-21', s.andy, ['19:00', '20:00']), LUNES);
    expect(vista).toMatchObject({ coach: 2, cancelar: 1, diasQueSeQuedan: ['2026-12-28'] });
    const r = await guardar(lunesTarde('2026-12-21', s.andy, ['19:00', '20:00']));
    expect(r.diasQueSeQuedan).toEqual(['2026-12-28']);
    expect(await tarde('2026-12-21')).toEqual(['18:00 cancelada horario', '19:00 Andy', '20:00 Andy']);
    expect(await tarde('2026-12-28')).toEqual(comoSiempre);
  });

  it('«Deshacer» de la semana abierta: el día vuelve a «aún no lo ven» ya con el horario nuevo', async () => {
    const { lote, dias } = await abrir.abrirSemanaEquipo(db, gerencia, { lunes: '2026-12-28' }, LUNES);
    expect(dias).toEqual(['2026-12-28']);
    const r = await guardar(lunesTarde('2026-12-21', s.andy, ['19:00', '20:00']));
    expect(r.diasQueSeQuedan).toEqual(['2026-12-28']);
    expect(await tarde('2026-12-28')).toEqual(comoSiempre);
    expect(await abrir.deshacerSemanaEquipo(db, gerencia, { lote }, LUNES)).toEqual({ cerrados: ['2026-12-28'], siguenAbiertos: [], horasQueNoEntraron: [], diasSinPonerAlDia: [] });
    expect(await tarde('2026-12-28')).toEqual(['18:00 cancelada horario', '19:00 Andy', '20:00 Andy']);
    expect(await claseEn(db, '2026-12-28', '19:00')).toMatchObject({ ajustadaAt: null, extra: false });
    expect(await avisosDeCambio()).toBe(0);
    // La bitácora dice qué cambió (revisión del caso 1, M1).
    expect((await db.select().from(auditLog)).find((a) => a.action === 'semana.abrir_deshacer')?.summary).toBe(
      'Deshizo abrir antes la semana del 28 dic; lo puso al día con el horario (2 cambian de coach y 1 se cancela)',
    );
  });

  it('«Deshacer» sin cambio de horario de por medio deja las clases como estaban', async () => {
    const { lote } = await abrir.abrirSemanaEquipo(db, gerencia, { lunes: '2026-12-28' }, LUNES);
    const antes = await db.select().from(classSession).where(eq(classSession.localDate, '2026-12-28'));
    await abrir.deshacerSemanaEquipo(db, gerencia, { lote }, LUNES);
    expect(await db.select().from(classSession).where(eq(classSession.localDate, '2026-12-28'))).toEqual(antes);
    expect(await db.select().from(notification)).toEqual([]);
  });

  it('«Deshacer» con una hora nueva que se encimaría con una extra: el día se cierra igual, la extra se queda y esa hora no se crea (decisión del usuario del 2026-12-08)', async () => {
    const { lote } = await abrir.abrirSemanaEquipo(db, gerencia, { lunes: '2026-12-28' }, LUNES);
    await abrir.abrirClaseEquipo(db, gerencia, { date: '2026-12-28', time: '21:00', coachId: s.ross }, LUNES);
    // El 21 no tiene la extra: ahí se guarda sin encime. El 28 (abierto) se lo salta.
    await guardar(lunesTarde('2026-12-21', s.andy, ['19:00', '20:30']));
    // La de las 6 PM pasa a las 8:30 y la de las 8 PM se cancela.
    expect(await tarde('2026-12-21')).toEqual(['19:00 Andy', '20:00 cancelada horario', '20:30 Andy']);
    expect(await abrir.deshacerSemanaEquipo(db, gerencia, { lote }, LUNES)).toEqual({
      cerrados: ['2026-12-28'], siguenAbiertos: [], horasQueNoEntraron: [{ fecha: '2026-12-28', hora: '20:30' }], diasSinPonerAlDia: [],
    });
    expect(await db.select().from(diaAbierto).where(eq(diaAbierto.localDate, '2026-12-28'))).toEqual([]);
    // La de las 6 PM (que se habría movido a las 8:30) y la de las 8 PM se cancelan; la extra de las 9 PM se queda.
    expect(await tarde('2026-12-28')).toEqual(['18:00 cancelada horario', '19:00 Andy', '20:00 cancelada horario', '21:00 Ross']);
    expect((await db.select().from(auditLog)).find((a) => a.action === 'semana.abrir_deshacer')?.summary).toBe(
      'Deshizo abrir antes la semana del 28 dic; lo puso al día con el horario (1 cambia de coach y 2 se cancelan); no entró la clase de las 8:30 PM del lun 28 dic',
    );
  });

  it('«Deshacer» cuando la coach del horario ya no está en el equipo: el día se cierra igual, se queda como estaba y lo dice (revisión del caso 1, H1)', async () => {
    const { lote } = await abrir.abrirSemanaEquipo(db, gerencia, { lunes: '2026-12-28' }, LUNES);
    await guardar(lunesTarde('2026-12-21', s.andy, ['19:00', '20:00']));
    await db.update(teamMember).set({ removedAt: LUNES }).where(eq(teamMember.id, s.andy));
    expect(await abrir.deshacerSemanaEquipo(db, gerencia, { lote }, LUNES)).toEqual({
      cerrados: ['2026-12-28'], siguenAbiertos: [], horasQueNoEntraron: [], diasSinPonerAlDia: [{ fecha: '2026-12-28', motivo: 'No encontramos a esa coach.' }],
    });
    expect(await db.select().from(diaAbierto).where(eq(diaAbierto.localDate, '2026-12-28'))).toEqual([]);
    // Nada de ese día cambió: ni la tarde (que falló) ni la mañana (mismo punto de guardado), y ningún aviso a medias.
    expect(await tarde('2026-12-28')).toEqual(comoSiempre);
    expect(await db.select().from(notification)).toEqual([]);
    expect((await db.select().from(auditLog)).find((a) => a.action === 'semana.abrir_deshacer')?.summary).toBe(
      'Deshizo abrir antes la semana del 28 dic; el lun 28 dic se quedó como estaba (No encontramos a esa coach.)',
    );
  });

  it('guardar el horario sigue frenando ese mismo encime en un día que aún no ven', async () => {
    await abrir.abrirClaseEquipo(db, gerencia, { date: '2026-12-21', time: '21:00', coachId: s.ross }, LUNES);
    await expect(guardar(lunesTarde('2026-12-21', s.andy, ['19:00', '20:30']))).rejects.toThrow(/encimadas/);
  });

  it('«Deshacer» no toca el día que se queda abierto porque alguien ya reservó', async () => {
    const { lote } = await abrir.abrirSemanaEquipo(db, gerencia, { lunes: '2026-12-28' }, LUNES);
    await guardar(lunesTarde('2026-12-21', s.andy, ['19:00', '20:00']));
    await reservaDelEquipo('Cata', '2026-12-28', '08:00');
    expect(await abrir.deshacerSemanaEquipo(db, gerencia, { lote }, LUNES)).toEqual({ cerrados: [], siguenAbiertos: ['2026-12-28'], horasQueNoEntraron: [], diasSinPonerAlDia: [] });
    expect(await tarde('2026-12-28')).toEqual(comoSiempre);
  });
});
