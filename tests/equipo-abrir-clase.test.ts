import { eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, classSession, nominaClase, notification, setting, teamMember, waitlistEntry } from '@/db/schema';
import { MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { abrirClaseSola, cerrarClaseSola } from '@/lib/booking/abrir-dias';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { closeDay } from '@/lib/booking/class-cancel';
import { abrirClase, deshacerClaseExtra } from '@/lib/booking/clase-extra';
import { grantPackage } from '@/lib/booking/packages';
import { FUERA_DE_HORA } from '@/lib/booking/huecos';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import * as abrir from '@/lib/equipo/abrir';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { avisarExtras } from '@/lib/equipo/avisos-coach';
import { cuadroAbrirClase } from '@/lib/equipo/cuadro-abrir';
import { cambiarCoach, cancelarClase, moverClase } from '@/lib/equipo/clases';
import { rowsFromWeek, type Semana, type Turno as TurnoAtencion } from '@/lib/settings/hours';
import { writeState } from '@/lib/system-state';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

// Red general: todo mensaje que sale de abrir y deshacer en este archivo se revisa (menos el del permiso).
const mensajes: string[] = [];
const red =
  <A extends unknown[], R>(fn: (...a: A) => Promise<R>) =>
  async (...a: A): Promise<R> => {
    try {
      return await fn(...a);
    } catch (err) {
      if (err instanceof Error && err.message !== SIN_PERMISO) mensajes.push(err.message);
      throw err;
    }
  };
const abrirClaseEquipo = red(abrir.abrirClaseEquipo);
const deshacerClaseExtraEquipo = red(abrir.deshacerClaseExtraEquipo);
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => expect(revisados).toBeGreaterThan(3)); // la red sí atrapó mensajes

const NOW = at('2026-11-25', '10:00'); // miércoles: las alumnas ven hasta el 2 dic; el reloj ya creó las clases hasta el 9 dic
const VIERNES = '2026-11-27';
/** El horario de atención (Estudio): de lunes a sábado de 6 a 11 y de 5 a 10; el domingo, cerrado. */
const TURNOS: TurnoAtencion[] = [['06:00', '11:00'], ['17:00', '22:00']];
const ATENCION: Semana = [TURNOS, TURNOS, TURNOS, TURNOS, TURNOS, TURNOS, []];
const minutosDespues = (m: number) => new Date(NOW.getTime() + m * 60_000);

let db: Db;
let studio: Studio;
let gerencia: Equipo;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  await db.insert(setting).values({ key: 'horario', value: { renglones: rowsFromWeek(ATENCION) } });
  // Lo que el reloj ya creó (hoy + `horizonteDias`): se abre hasta aquí (`armadoHasta`).
  await writeState(db, 'reservas.clases_hasta', '2026-12-09');
  gerencia = await makeEquipo(db, 'duena');
});

const clase = async (id: string) => (await db.select().from(classSession).where(eq(classSession.id, id)))[0];
const bitacora = async (action: string) => (await db.select().from(auditLog)).filter((a) => a.action === action);
const conPaquete = async () => {
  const s = await makeStudent(db);
  await grantPackage(db, SISTEMA, { studentId: s, typeKey: '12' }, NOW);
  return s;
};
const otraCoach = async (name: string, kind: 'instructora' | 'fundadora' = 'instructora') =>
  (await db.insert(teamMember).values({ name, role: kind === 'instructora' ? 'Instructora' : 'Fundadora', kind, sortOrder: 2 }).returning({ id: teamMember.id }))[0].id;

describe('abrir una clase', () => {
  it('en un hueco de un día que las alumnas ya ven: queda extra y se reserva desde ese momento', async () => {
    const { classId } = await abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '20:00', coachId: studio.coachId }, NOW);
    expect(await clase(classId)).toMatchObject({
      localDate: VIERNES,
      startsAt: at(VIERNES, '20:00'),
      durationMinutes: 50, // la más común del horario (sin horario, 50)
      coachId: studio.coachId,
      status: 'programada',
      extra: true,
      slotId: null,
      ajustadaAt: null,
      // El aviso a la coach queda pendiente: lo manda el reloj a los 5 minutos de `createdAt` (decisión 16).
      createdAt: NOW,
      avisoCoachAt: null,
    });
    const s = await conPaquete();
    await expect(book(db, alumna(s), { studentId: s, classId }, NOW)).resolves.toMatchObject({ bookingId: expect.any(String) });
    expect((await bitacora('clase.abrir'))[0]).toMatchObject({
      entity: 'clase',
      entityId: classId,
      actorId: gerencia.id,
      summary: 'Agregó una clase extra el 27 nov a las 8:00 PM con Gaby',
    });
  });

  it('en un día que las alumnas aún no ven: se crea, pero ellas la reservan hasta que el día se abra', async () => {
    const { classId } = await abrirClaseEquipo(db, gerencia, { date: '2026-12-04', time: '08:00', coachId: studio.coachId }, NOW);
    const s = await conPaquete();
    await expect(book(db, alumna(s), { studentId: s, classId }, NOW)).rejects.toThrow(/se abre/);
  });

  it('con otra duración, de 30 a 120 minutos; el horario de atención ya no la limita (D-50)', async () => {
    const { classId } = await abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '20:00', coachId: studio.coachId, durationMinutes: 90 }, NOW);
    expect((await clase(classId)).durationMinutes).toBe(90);
    for (const durationMinutes of [25, 121, 45.5]) {
      await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '08:00', coachId: studio.coachId, durationMinutes }, NOW)).rejects.toThrow('La clase dura de 30 a 120 minutos.');
    }
    // A las 9:00 PM con 120 minutos acaba a las 11:00 PM, después de que el estudio cierra (10:00 PM): se abre igual.
    await expect(abrirClaseEquipo(db, gerencia, { date: '2026-11-28', time: '21:00', coachId: studio.coachId, durationMinutes: 120 }, NOW)).resolves.toMatchObject({ classId: expect.any(String) });
  });

  it('a cualquier hora en punto de 6:00 AM a 9:00 PM, también fuera del horario de atención y en domingo; a otra hora, en una que ya pasó o más allá de lo armado, no', async () => {
    const pide = (date: string, time: string) => abrirClaseEquipo(db, gerencia, { date, time, coachId: studio.coachId }, NOW);
    // El estudio atiende de 6 a 11 y de 5 a 10: a las 12:00 también se abre (el horario de siempre es una ayuda, no un límite).
    for (const time of ['06:00', '12:00', '21:00']) await expect(pide(VIERNES, time)).resolves.toMatchObject({ classId: expect.any(String) });
    // El domingo el estudio no atiende: Gerencia abre igual (se quitó «Ese día el estudio está cerrado.»).
    await expect(pide('2026-11-29', '18:00')).resolves.toMatchObject({ classId: expect.any(String) });
    for (const time of ['05:00', '22:00', '23:00', '18:30', '10:15']) {
      await expect(pide(VIERNES, time)).rejects.toMatchObject({ message: FUERA_DE_HORA, field: 'time' });
    }
    await expect(pide('2026-11-25', '09:00')).rejects.toThrow('Esa hora ya pasó.');
    await expect(pide('2026-11-24', '18:00')).rejects.toThrow('Esa hora ya pasó.');
    await expect(pide('2026-12-10', '08:00')).rejects.toThrow('Ese día aún no tiene clases: se arman hasta el 9 dic.');
    await expect(pide('2026-02-30', '08:00')).rejects.toThrow('Revisa la fecha.');
    await expect(pide(VIERNES, '8pm')).rejects.toThrow('Revisa la hora.');
    await expect(pide(VIERNES, '24:00')).rejects.toThrow('Revisa la hora.');
    // El último día armado sí se puede.
    await expect(pide('2026-12-09', '08:00')).resolves.toMatchObject({ classId: expect.any(String) });
    expect((await db.select().from(classSession)).length).toBe(5);
  });

  it('una hora que ya no se puede reservar (dentro de cierraMinutos), no: nacería cerrada (decisión del usuario, 2026-12-08)', async () => {
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, cierraMinutos: 60 } });
    const pide = (time: string, now: Date) => abrirClaseEquipo(db, gerencia, { date: '2026-11-25', time, coachId: studio.coachId }, now);
    const cerrada = 'A esa hora ya no se puede reservar: las reservas cierran 60 minutos antes de la clase.';
    await expect(pide('17:00', at('2026-11-25', '16:30'))).rejects.toThrow(cerrada);
    await expect(pide('17:00', at('2026-11-25', '16:00'))).rejects.toThrow(cerrada); // justo en el corte ya cierra
    expect(await db.select().from(classSession)).toHaveLength(0);
    // Un minuto antes del corte sí, y nace reservable.
    await expect(pide('17:00', at('2026-11-25', '15:59'))).resolves.toMatchObject({ classId: expect.any(String) });
    // Con un minuto, en singular.
    await db.update(setting).set({ value: { ...DEFAULT_BOOKING_RULES, cierraMinutos: 1 } }).where(eq(setting.key, BOOKING_RULES_KEY));
    await expect(pide('19:00', at('2026-11-25', '18:59'))).rejects.toThrow('las reservas cierran 1 minuto antes de la clase.');
  });

  it('«hoy» es el día de Cancún: a las 19:30 del miércoles (ya jueves en UTC) se abre lo de hoy que sigue reservable', async () => {
    const noche = at('2026-11-25', '19:30'); // 00:30 UTC del 26
    const pide = (time: string) => abrirClaseEquipo(db, gerencia, { date: '2026-11-25', time, coachId: studio.coachId }, noche);
    await expect(pide('19:00')).rejects.toThrow('Esa hora ya pasó.');
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, cierraMinutos: 60 } });
    await expect(pide('20:00')).rejects.toThrow('A esa hora ya no se puede reservar: las reservas cierran 60 minutos antes de la clase.');
    await expect(pide('21:00')).resolves.toMatchObject({ classId: expect.any(String) });
    expect(await db.select().from(classSession)).toHaveLength(1);
  });

  it('el último día armado es lo que el reloj ya creó, no hoy + horizonteDias (revisión del plan, P1-I2)', async () => {
    const pide = (date: string) => abrirClaseEquipo(db, gerencia, { date, time: '09:00', coachId: studio.coachId }, NOW);
    // El reloj solo llegó al 5 dic: el 7 aún no tiene la clase de siempre de las 9:00, y una extra a las 9:00 chocaría
    // con ella cuando el reloj la creara. No se abre, aunque hoy + `horizonteDias` llegue al 9.
    await writeState(db, 'reservas.clases_hasta', '2026-12-05');
    await expect(pide('2026-12-07')).rejects.toThrow('Ese día aún no tiene clases: se arman hasta el 5 dic.');
    await expect(pide('2026-12-05')).resolves.toMatchObject({ classId: expect.any(String) });
    // Se bajó `abreDias` y el reloj ya había creado hasta el 11: ahí sí se abre (la cuenta diría hasta el 9).
    await writeState(db, 'reservas.clases_hasta', '2026-12-11');
    await expect(pide('2026-12-11')).resolves.toMatchObject({ classId: expect.any(String) });
    // Sin nada creado (el reloj nunca corrió), no se abre nada.
    await db.execute(sql`delete from system_state where key = 'reservas.clases_hasta'`);
    await expect(pide('2026-12-04')).rejects.toThrow('Ese día aún no tiene clases.');
    expect((await db.select().from(classSession)).length).toBe(2);
  });

  it('no se encima con otra clase en pie («Alguien acaba de agregar…»), sea de otra coach o de la misma, y la coach tiene que ser instructora', async () => {
    // De 5:30 a 6:20 PM (una movida, por ejemplo): tapa las 5:00 PM y las 6:00 PM.
    await makeClass(db, studio, VIERNES, '17:30');
    const mary = await otraCoach('Mary Tere');
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '18:00', coachId: mary }, NOW)).rejects.toMatchObject({
      message: 'Alguien acaba de agregar una clase a las 6:00 PM. Elige otra hora.',
      field: 'time',
    });
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '17:00', coachId: mary }, NOW)).rejects.toThrow('Alguien acaba de agregar una clase a las 5:00 PM. Elige otra hora.');
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '18:00', coachId: studio.coachId }, NOW)).rejects.toMatchObject({
      message: 'Alguien acaba de agregar una clase a las 6:00 PM. Elige otra hora.',
      field: 'time',
    });
    const lu = await otraCoach('Lu Pérez', 'fundadora');
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '20:00', coachId: lu }, NOW)).rejects.toThrow('Lu Pérez no da clases: elige a una coach.');
    await db.update(teamMember).set({ removedAt: NOW }).where(eq(teamMember.id, mary));
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '20:00', coachId: mary }, NOW)).rejects.toThrow('No encontramos a esa coach.');
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '20:00', coachId: 'no-es-uuid' }, NOW)).rejects.toThrow('No encontramos a esa coach.');
    // Donde la cancelada estaba, sí: una cancelada no ocupa su hora.
    const cancelada = await makeClass(db, studio, VIERNES, '08:00');
    await cancelarClase(db, gerencia, { classId: cancelada }, NOW);
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '08:00', coachId: studio.coachId }, NOW)).resolves.toMatchObject({ classId: expect.any(String) });
  });

  it('con una duración más larga que la del cuadro, si solo choca por esa duración, no dice «Alguien acaba de agregar…» (revisión de la 6b)', async () => {
    const mary = await otraCoach('Mary Tere');
    // A las 7:00 PM ya hay una: con 50 minutos (la del cuadro) las 6:00 PM están libres; con 90, se encima.
    await makeClass(db, studio, VIERNES, '19:00');
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '18:00', coachId: mary, durationMinutes: 90 }, NOW)).rejects.toMatchObject({
      message: 'A esa hora ya hay otra clase.',
      field: 'durationMinutes',
    });
    // Con la del cuadro también chocaría: entonces sí, alguien la abrió mientras se veía el cuadro.
    await makeClass(db, studio, VIERNES, '16:30');
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '17:00', coachId: mary, durationMinutes: 90 }, NOW)).rejects.toMatchObject({
      message: 'Alguien acaba de agregar una clase a las 5:00 PM. Elige otra hora.',
      field: 'time',
    });
    // Más corta, no cambia: lo que choca ya estaba ahí.
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '19:00', coachId: mary, durationMinutes: 30 }, NOW)).rejects.toThrow(
      'Alguien acaba de agregar una clase a las 7:00 PM. Elige otra hora.',
    );
    await expect(abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '18:00', coachId: mary, durationMinutes: 60 }, NOW)).resolves.toMatchObject({ classId: expect.any(String) });
  });

  it('si no se puede escribir la bitácora, no se abre', async () => {
    // `not valid`: la restricción no revisa los renglones que ya hubiera (como en `tests/equipo-reservas.test.ts`).
    await db.execute(sql`alter table audit_log add constraint sin_bitacora check (false) not valid`);
    await expect(abrir.abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '20:00', coachId: studio.coachId }, NOW)).rejects.toThrow();
    expect(await db.select().from(classSession)).toEqual([]);
  });
});

describe('el aviso a la coach (decisión 16: a los 5 minutos, por el reloj)', () => {
  const avisosDe = async (userId: string) =>
    db.select({ message: notification.message, href: notification.href }).from(notification).where(eq(notification.userId, userId));
  const mensajesDe = async (userId: string) => (await avisosDe(userId)).map((n) => n.message);
  const TE_TOCA = 'Te toca una clase nueva: el viernes 27 a las 8:00 PM.';

  it('abrir no le avisa al momento; el reloj, a los 5 minutos, una sola vez', async () => {
    const gaby = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const { classId } = await abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '20:00', coachId: studio.coachId }, NOW);
    expect(await mensajesDe(gaby.id)).toEqual([]);
    expect(await avisarExtras(db, minutosDespues(4))).toBe(0);
    expect(await avisarExtras(db, minutosDespues(5))).toBe(1);
    expect(await avisosDe(gaby.id)).toEqual([{ message: TE_TOCA, href: `/panel/clases?dia=${VIERNES}&clase=${classId}` }]);
    expect(await avisarExtras(db, minutosDespues(6))).toBe(0);
    expect(await mensajesDe(gaby.id)).toEqual([TE_TOCA]);
  });

  it('deshacerla antes del aviso: no le llega nada, ni después', async () => {
    const gaby = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const { classId } = await abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '20:00', coachId: studio.coachId }, NOW);
    await deshacerClaseExtraEquipo(db, gerencia, { classId }, minutosDespues(2));
    expect(await avisarExtras(db, minutosDespues(5))).toBe(0);
    expect(await mensajesDe(gaby.id)).toEqual([]);
  });

  it('deshacerla después del aviso: «Se quitó la clase extra…», con liga al día (la clase ya no existe)', async () => {
    const gaby = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const { classId } = await abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '20:00', coachId: studio.coachId }, NOW);
    await avisarExtras(db, minutosDespues(5));
    await deshacerClaseExtraEquipo(db, gerencia, { classId }, minutosDespues(10));
    expect(await avisosDe(gaby.id)).toEqual([
      { message: TE_TOCA, href: `/panel/clases?dia=${VIERNES}&clase=${classId}` },
      { message: 'Se quitó la clase extra del viernes 27 a las 8:00 PM.', href: `/panel/clases?dia=${VIERNES}` },
    ]);
    // «Te toca una clase nueva» queda leído (lleva a una clase que ya no existe); «Se quitó…», por leer.
    const leidos = await db.select({ message: notification.message, readAt: notification.readAt }).from(notification).where(eq(notification.userId, gaby.id));
    expect(leidos.find((n) => n.message === TE_TOCA)?.readAt).not.toBeNull();
    expect(leidos.find((n) => n.message !== TE_TOCA)?.readAt).toBeNull();
  });

  it('cancelarla mientras el aviso no sale: no le avisa, y el reloj ya no la anuncia', async () => {
    const gaby = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const { classId } = await abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '20:00', coachId: studio.coachId }, NOW);
    await cancelarClase(db, gerencia, { classId }, minutosDespues(1));
    expect(await avisarExtras(db, minutosDespues(5))).toBe(0);
    expect(await mensajesDe(gaby.id)).toEqual([]);
  });

  it('moverla o cambiarle la coach mientras el aviso no sale: nadie recibe nada; a los 5 minutos, la coach nueva, con la hora nueva', async () => {
    const gaby = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const fichaDeRoss = await otraCoach('Ross');
    const ross = await makeEquipo(db, 'coach', { coachId: fichaDeRoss });
    const { classId } = await abrirClaseEquipo(db, gerencia, { date: VIERNES, time: '20:00', coachId: studio.coachId }, NOW);
    await moverClase(db, gerencia, { classId, time: '21:00' }, minutosDespues(1));
    await cambiarCoach(db, gerencia, { classId, coachId: fichaDeRoss }, minutosDespues(2));
    expect(await mensajesDe(gaby.id)).toEqual([]);
    expect(await mensajesDe(ross.id)).toEqual([]);
    expect(await avisarExtras(db, minutosDespues(5))).toBe(1);
    expect(await mensajesDe(ross.id)).toEqual(['Te toca una clase nueva: el viernes 27 a las 9:00 PM.']);
    expect(await mensajesDe(gaby.id)).toEqual([]);
    // Ya avisada, mover le avisa como a cualquier clase.
    await moverClase(db, gerencia, { classId, time: '20:00' }, minutosDespues(7));
    expect(await mensajesDe(ross.id)).toEqual(['Te toca una clase nueva: el viernes 27 a las 9:00 PM.', 'Tu clase de las 9:00 PM del viernes 27 pasó a las 8:00 PM.']);
  });

  it('si quien abre es la cuenta de esa misma coach, el reloj no le avisa; si ella misma la deshace, tampoco', async () => {
    // Una de Gerencia que también da clases.
    const ella = await makeEquipo(db, 'duena', { coachId: studio.coachId });
    const { classId } = await abrirClaseEquipo(db, ella, { date: VIERNES, time: '20:00', coachId: studio.coachId }, NOW);
    expect((await db.select().from(classSession).where(eq(classSession.id, classId)))[0].avisoCoachAt).toEqual(NOW);
    expect(await avisarExtras(db, minutosDespues(5))).toBe(0);
    await deshacerClaseExtraEquipo(db, ella, { classId }, minutosDespues(10));
    expect(await mensajesDe(ella.id)).toEqual([]);
  });
});

describe('deshacer una clase extra', () => {
  const abrirExtra = async (date = VIERNES, time = '20:00') => (await abrirClase(db, SISTEMA, { date, time, coachId: studio.coachId }, NOW)).classId;

  it('sin reservas ni lista de espera se borra, y una segunda vez ya no está', async () => {
    const id = await abrirExtra();
    await deshacerClaseExtraEquipo(db, gerencia, { classId: id }, NOW);
    expect(await db.select().from(classSession)).toEqual([]);
    expect((await bitacora('clase.abrir_deshacer'))[0]).toMatchObject({ entity: 'clase', entityId: id, summary: 'Deshizo la clase extra del 27 nov a las 8:00 PM' });
    await expect(deshacerClaseExtraEquipo(db, gerencia, { classId: id }, NOW)).rejects.toThrow('Esa clase ya no está en el horario.');
  });

  /** Lo que Gerencia decidió de esa clase en el pago a coaches. */
  const decidir = async (classId: string, que: Pick<typeof nominaClase.$inferInsert, 'tipo' | 'estado' | 'pagar' | 'motivo'>) =>
    db.insert(nominaClase).values({ claseId: classId, coachId: (await clase(classId)).coachId, ...que, por: 'Ana', porId: 'u1', createdAt: NOW });

  it('con la seña de suplencia quitada en el pago a coaches también se borra, la de ahora y la que ya se anuló', async () => {
    const id = await abrirExtra();
    const otra = await abrirExtra(VIERNES, '21:00');
    for (const c of [id, otra]) {
      await cambiarCoach(db, gerencia, { classId: c, coachId: await otraCoach('Ross') }, NOW);
      await decidir(c, { tipo: 'suplencia' });
    }
    // Con otro cambio de coach, la base anula la primera y Gerencia quita la nueva.
    await cambiarCoach(db, gerencia, { classId: id, coachId: await otraCoach('Andy') }, NOW);
    await decidir(id, { tipo: 'suplencia' });
    expect((await db.select().from(nominaClase).where(eq(nominaClase.claseId, id))).map((f) => f.anuladaAt === null).sort()).toEqual([false, true]);
    await deshacerClaseExtraEquipo(db, gerencia, { classId: id }, NOW);
    // Las señas de la otra clase no se tocan.
    expect((await db.select({ id: classSession.id }).from(classSession)).map((c) => c.id)).toEqual([otra]);
    expect((await db.select().from(nominaClase)).map((f) => f.claseId)).toEqual([otra]);
  });

  it('con una decisión de pagarla o no, no se borra ni se pierde nada', async () => {
    const id = await abrirExtra();
    await decidir(id, { tipo: 'suplencia' });
    await decidir(id, { tipo: 'pago', estado: 'vacia', pagar: true, motivo: 'x' });
    await expect(deshacerClaseExtra(db, SISTEMA, { classId: id }, NOW)).rejects.toMatchObject({ cause: { constraint: 'nomina_clase_clase_id_class_session_id_fk' } });
    expect(await clase(id)).toBeDefined();
    expect((await db.select().from(nominaClase)).map((f) => f.tipo).sort()).toEqual(['pago', 'suplencia']);
  });

  it('con una reserva, aunque ya se haya cancelado, no se borra', async () => {
    const id = await abrirExtra();
    const s = await conPaquete();
    const { bookingId } = await book(db, alumna(s), { studentId: s, classId: id }, NOW);
    const yaReservada = 'Alguien ya la reservó: ya no se puede deshacer. Si hace falta, cancélala.';
    await expect(deshacerClaseExtraEquipo(db, gerencia, { classId: id }, NOW)).rejects.toThrow(yaReservada);
    await cancelBooking(db, alumna(s), { studentId: s, bookingId }, NOW);
    await expect(deshacerClaseExtraEquipo(db, gerencia, { classId: id }, NOW)).rejects.toThrow(yaReservada);
    expect((await clase(id)).status).toBe('programada');
  });

  it('con alguien en su lista de espera (en cualquier estado), no se borra', async () => {
    const id = await abrirExtra();
    await db.insert(waitlistEntry).values({ classId: id, studentId: await makeStudent(db), status: 'retirada' });
    await expect(deshacerClaseExtraEquipo(db, gerencia, { classId: id }, NOW)).rejects.toThrow(
      'Alguien ya se anotó en su lista de espera: ya no se puede deshacer. Si hace falta, cancélala.',
    );
    expect(await clase(id)).toBeDefined();
  });

  it('abierta sola mientras tanto (crítica 1, F1), no se borra: las alumnas ya la ven; cerrada otra vez, sí', async () => {
    const id = await abrirExtra('2026-12-04', '08:00');
    await abrirClaseSola(db, SISTEMA, { classId: id }, NOW);
    await expect(deshacerClaseExtraEquipo(db, gerencia, { classId: id }, NOW)).rejects.toThrow(MIENTRAS_LO_VEIAS);
    expect(await clase(id)).toMatchObject({ status: 'programada', abiertaSolaAt: NOW });
    expect(await bitacora('clase.abrir_deshacer')).toEqual([]);
    await cerrarClaseSola(db, SISTEMA, { classId: id }, NOW);
    await deshacerClaseExtraEquipo(db, gerencia, { classId: id }, NOW);
    expect(await clase(id)).toBeUndefined();
  });

  it('cerrar el día mientras se deshace una extra del mismo día: se salta la que ya no está y cierra las demás', async () => {
    const deSiempre = await makeClass(db, studio, VIERNES, '08:00');
    const id = await abrirExtra();
    // `closeDay` lee las clases del día antes de su transacción; justo antes de abrirla, otra persona deshace la extra.
    const enCarrera = new Proxy(db, {
      get(t, p) {
        const v = Reflect.get(t, p);
        if (p !== 'transaction') return typeof v === 'function' ? v.bind(t) : v;
        return async (...a: Parameters<Db['transaction']>) => {
          if ((await db.select().from(classSession).where(eq(classSession.id, id))).length) await deshacerClaseExtra(db, SISTEMA, { classId: id }, NOW);
          return t.transaction(...a);
        };
      },
    });
    const r = await closeDay(enCarrera, SISTEMA, { date: VIERNES }, NOW);
    expect(r.classes).toEqual([deSiempre]);
    expect(await db.select({ id: classSession.id, status: classSession.status }).from(classSession)).toEqual([{ id: deSiempre, status: 'cancelada' }]);
  });

  it('una del horario de siempre, una cancelada o una que ya empezó, no', async () => {
    const deSiempre = await makeClass(db, studio, VIERNES, '08:00');
    await expect(deshacerClaseExtraEquipo(db, gerencia, { classId: deSiempre }, NOW)).rejects.toThrow(
      'Esa clase es del horario de siempre: no se puede deshacer. Si hace falta, cancélala.',
    );
    const cancelada = await abrirExtra();
    await cancelarClase(db, gerencia, { classId: cancelada }, NOW);
    await expect(deshacerClaseExtraEquipo(db, gerencia, { classId: cancelada }, NOW)).rejects.toThrow('Esta clase ya estaba cancelada.');
    const hoy = await abrirExtra('2026-11-25', '20:00');
    await expect(deshacerClaseExtraEquipo(db, gerencia, { classId: hoy }, at('2026-11-25', '20:10'))).rejects.toThrow('Esta clase ya empezó.');
    expect((await db.select().from(classSession)).length).toBe(3);
  });
});

describe('quién puede', () => {
  it('Recepción y la coach no abren ni deshacen', async () => {
    const id = (await abrirClase(db, SISTEMA, { date: VIERNES, time: '20:00', coachId: studio.coachId }, NOW)).classId;
    for (const e of [await makeEquipo(db, 'recepcion'), await makeEquipo(db, 'coach', { coachId: studio.coachId })]) {
      await expect(abrirClaseEquipo(db, e, { date: VIERNES, time: '08:00', coachId: studio.coachId }, NOW)).rejects.toThrow(SIN_PERMISO);
      await expect(deshacerClaseExtraEquipo(db, e, { classId: id }, NOW)).rejects.toThrow(SIN_PERMISO);
    }
    expect((await db.select().from(classSession)).length).toBe(1);
  });

  it('con «Agregar clases y abrir días» pero sin «Ver todas las clases», no abre (como «Cerrar este día»; menor 7)', async () => {
    const e = await makeEquipo(db, 'coach', { coachId: studio.coachId, permissions: ['clases.ver_propias', 'clases.abrir'] });
    await expect(abrirClaseEquipo(db, e, { date: VIERNES, time: '08:00', coachId: studio.coachId }, NOW)).rejects.toThrow(SIN_PERMISO);
    expect(await db.select().from(classSession)).toEqual([]);
  });

  it('sin «Ver todas las clases», nada de lo que pide «Agregar clases y abrir días»: ni el cuadro, ni deshacer, ni abrir días o la semana (H-1 de la revisión de t-rama)', async () => {
    const id = (await abrirClase(db, SISTEMA, { date: VIERNES, time: '20:00', coachId: studio.coachId }, NOW)).classId;
    const e = await makeEquipo(db, 'coach', { coachId: studio.coachId, permissions: ['clases.ver_propias', 'clases.abrir'] });
    await expect(cuadroAbrirClase(db, e, VIERNES, NOW)).rejects.toThrow(SIN_PERMISO);
    await expect(deshacerClaseExtraEquipo(db, e, { classId: id }, NOW)).rejects.toThrow(SIN_PERMISO);
    await expect(abrir.abrirDiaEquipo(db, e, { fecha: VIERNES, conIntermedios: false }, NOW)).rejects.toThrow(SIN_PERMISO);
    await expect(abrir.abrirSemanaEquipo(db, e, { lunes: '2026-11-30' }, NOW)).rejects.toThrow(SIN_PERMISO);
    await expect(abrir.deshacerSemanaEquipo(db, e, { lote: '00000000-0000-4000-8000-000000000000' }, NOW)).rejects.toThrow(SIN_PERMISO);
    expect((await db.select().from(classSession)).length).toBe(1);
  });
});
