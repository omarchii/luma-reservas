import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, booking, classSession, creditMovement, setting, student, studentHealth, studentNotification, teamMember } from '@/db/schema';
import { hayTextosPendientes } from '@/lib/alumna/textos-pendientes';
import { DEFAULT_LEGAL_TEXTS, LEGAL_TEXTS_KEY } from '@/lib/legal/texts';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { moveBooking } from '@/lib/booking/move';
import { grantPackage } from '@/lib/booking/packages';
import { fueraDelPaquete, type PackageView } from '@/lib/booking/decide';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import * as reservas from '@/lib/equipo/reservas';
import { buscarAlumnas, paraEquipo } from '@/lib/equipo/reservas';
import { YA_CANCELADA } from '@/lib/panel/reservar';
import { ponContacto } from './helpers/contacto';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, idDeAlumna, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

// Red general: todo mensaje que sale de las tres acciones en este archivo se revisa. «No tienes permiso…» queda fuera:
// le habla a quien está en el panel y sale antes, del permiso, no de los servicios de reservas.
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
const reservarPorAlumna = red(reservas.reservarPorAlumna);
const cambiarPorAlumna = red(reservas.cambiarPorAlumna);
const cancelarPorAlumna = red(reservas.cancelarPorAlumna);
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => {
  expect(revisados).toBeGreaterThan(5); // la red sí atrapó mensajes
});

let db: Db;
let studio: Studio;
let cls: string;
let ana: string;
const NOW = at('2026-11-23', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '08:00');
  ana = await makeStudent(db, 'Ana');
  await db.update(student).set({ lastName: 'Pérez' }).where(eq(student.id, ana));
  await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
});

describe('reservar por una alumna', () => {
  it('Recepción la busca por nombre o apellido, sin acentos, y reserva; el movimiento dice que fue el equipo', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    expect((await buscarAlumnas(db, recepcion, 'perez')).map((a) => a.id)).toEqual([ana]);
    const r = await reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW);
    expect(r.reformerNumber).toBeGreaterThan(0);
    const [m] = (await db.select().from(creditMovement)).filter((x) => x.reason === 'reserva');
    expect(m).toMatchObject({ actorKind: 'equipo', actorId: recepcion.id });
  });

  it('la búsqueda no distingue mayúsculas ni acentos, escapa % y _, pide 2 letras y solo trae alumnas activas', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    expect((await buscarAlumnas(db, recepcion, 'PÉREZ')).map((a) => a.id)).toEqual([ana]);
    expect((await buscarAlumnas(db, recepcion, 'ana pér')).map((a) => a.id)).toEqual([ana]);
    expect(await buscarAlumnas(db, recepcion, '%%')).toEqual([]);
    expect(await buscarAlumnas(db, recepcion, '__')).toEqual([]);
    expect(await buscarAlumnas(db, recepcion, 'a')).toEqual([]);
    const [fila] = await buscarAlumnas(db, recepcion, 'ana');
    expect(Object.keys(fila).sort()).toEqual(['email', 'id', 'lastName', 'name', 'phone']);
    await db.update(student).set({ active: false }).where(eq(student.id, ana));
    expect(await buscarAlumnas(db, recepcion, 'ana')).toEqual([]);
  });

  it('trae hasta 20', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    for (let i = 0; i < 22; i++) await makeStudent(db, `Mariana ${i}`);
    expect(await buscarAlumnas(db, recepcion, 'mariana')).toHaveLength(20);
  });

  it('cancela tarde con la regla de siempre, y cambia de clase', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW);
    const otra = await makeClass(db, studio, '2026-11-26', '08:00');
    await cambiarPorAlumna(db, recepcion, { studentId: ana, bookingId: r.bookingId, toClassId: otra }, NOW);
    const r2 = await reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW);
    expect((await cancelarPorAlumna(db, recepcion, { studentId: ana, bookingId: r2.bookingId, expected: 'tarde' }, at('2026-11-25', '05:00'))).kind).toBe('tarde');
  });

  it('«Deshacer» que se pide dos veces (la primera sin respuesta pero guardada): la segunda dice «Esta reserva ya está cancelada.» (`avisarCambio` lo toma por deshecho)', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW);
    const otra = await makeClass(db, studio, '2026-11-26', '08:00');
    const hecho = await cambiarPorAlumna(db, recepcion, { studentId: ana, bookingId: r.bookingId, toClassId: otra }, NOW);
    const deshacer = () => cambiarPorAlumna(db, recepcion, { studentId: ana, bookingId: hecho.bookingId, toClassId: cls, reformerId: r.reformerId }, NOW);
    await deshacer();
    await expect(deshacer()).rejects.toThrow(YA_CANCELADA);
  });

  it('si la pantalla dijo «a tiempo» y ya es tarde, no cancela', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW);
    await expect(cancelarPorAlumna(db, recepcion, { studentId: ana, bookingId: r.bookingId, expected: 'a_tiempo' }, at('2026-11-25', '05:00'))).rejects.toThrow('sí se usa de su paquete');
  });

  it('sin el permiso, ni buscar ni reservar, ni cambiar ni cancelar', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW);
    const otra = await makeClass(db, studio, '2026-11-26', '08:00');
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await expect(buscarAlumnas(db, coach, 'ana')).rejects.toThrow('No tienes permiso');
    await expect(reservarPorAlumna(db, coach, { studentId: ana, classId: cls }, NOW)).rejects.toThrow('No tienes permiso');
    await expect(cambiarPorAlumna(db, coach, { studentId: ana, bookingId: r.bookingId, toClassId: otra }, NOW)).rejects.toThrow('No tienes permiso');
    await expect(cancelarPorAlumna(db, coach, { studentId: ana, bookingId: r.bookingId, expected: 'a_tiempo' }, NOW)).rejects.toThrow('No tienes permiso');
  });

  /*
   * Pregunta 12 de la revisión 5a (decisión del usuario, 2026-12-14): el equipo sí reserva por una alumna que todavía no
   * acepta los Términos (la dio de alta el estudio, o no ha terminado «¿Cómo te llamas?») o que tiene un cambio de fondo
   * de Términos o Privacidad sin aceptar. Los textos los acepta ella en la app; lo demás se revisa igual (cuenta activa,
   * paquete, cupo).
   */
  it('sin los Términos aceptados o con un cambio de textos pendiente, el equipo la encuentra, la reserva y la cambia', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    // Ana nunca aceptó los Términos.
    expect((await db.select().from(student).where(eq(student.id, ana)))[0].termsAcceptedAt).toBeNull();
    // Bea los aceptó, y después cambiaron de fondo: le toca volver a aceptarlos.
    const bea = await makeStudent(db, 'Bea');
    await db.update(student).set({ lastName: 'Ruiz', termsAcceptedAt: NOW, termsVersion: DEFAULT_LEGAL_TEXTS.version, healthAskedAt: NOW }).where(eq(student.id, bea));
    await grantPackage(db, SISTEMA, { studentId: bea, typeKey: '12' }, NOW);
    const value = { ...DEFAULT_LEGAL_TEXTS, version: '2026-12-08', fondos: [{ documento: 'terminos', version: '2026-12-08', desde: '2026-12-08', cambiaron: ['Introducción'] }] };
    await db.insert(setting).values({ key: LEGAL_TEXTS_KEY, value }).onConflictDoUpdate({ target: setting.key, set: { value } });
    expect(await hayTextosPendientes(db, DEFAULT_LEGAL_TEXTS.version)).toBe(true);

    const otra = await makeClass(db, studio, '2026-11-26', '08:00');
    for (const [id, q] of [[ana, 'perez'], [bea, 'ruiz']] as const) {
      expect((await buscarAlumnas(db, recepcion, q)).map((a) => a.id)).toEqual([id]);
      const r = await reservarPorAlumna(db, recepcion, { studentId: id, classId: cls }, NOW);
      expect(r.bookingId).toBeTruthy();
      const hecho = await cambiarPorAlumna(db, recepcion, { studentId: id, bookingId: r.bookingId, toClassId: otra }, NOW);
      expect((await db.select().from(booking).where(eq(booking.id, hecho.bookingId)))[0]).toMatchObject({ studentId: id, classId: otra });
    }
    // Lo demás se revisa igual: desactivada, no.
    await db.update(student).set({ active: false }).where(eq(student.id, bea));
    const tercera = await makeClass(db, studio, '2026-11-27', '08:00');
    await expect(reservarPorAlumna(db, recepcion, { studentId: bea, classId: tercera }, NOW)).rejects.toThrow();
  });
});

describe('si se corta la respuesta y se vuelve a tocar «Reservar» (B9)', () => {
  it('la segunda vez no reserva otra, aunque pida otro lugar: una reserva y una sola clase usada', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const [uno, dos] = studio.reformers;
    const { bookingId } = await reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls, reformerId: uno.id }, NOW);
    for (const reformerId of [uno.id, dos.id]) {
      await expect(reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls, reformerId }, NOW)).rejects.toThrow('Ya tiene lugar en esta clase.');
    }
    expect((await db.select().from(booking)).map((b) => [b.id, b.reformerId])).toEqual([[bookingId, uno.id]]);
    expect((await db.select().from(creditMovement)).filter((m) => m.reason === 'reserva').map((m) => m.delta)).toEqual([-1]);
  });
});

describe('con la reserva o la alumna equivocada', () => {
  const estado = async (id: string) => (await db.select({ s: booking.status }).from(booking).where(eq(booking.id, id)))[0].s;

  it('cancelar o cambiar con la reserva de otra alumna: «No encontramos esa reserva.» y la de ella sigue en pie', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const bea = await makeStudent(db, 'Bea');
    await grantPackage(db, SISTEMA, { studentId: bea, typeKey: '12' }, NOW);
    const deBea = await reservarPorAlumna(db, recepcion, { studentId: bea, classId: cls }, NOW);
    const otra = await makeClass(db, studio, '2026-11-26', '08:00');
    await expect(cancelarPorAlumna(db, recepcion, { studentId: ana, bookingId: deBea.bookingId, expected: 'a_tiempo' }, NOW)).rejects.toThrow('No encontramos esa reserva.');
    await expect(cambiarPorAlumna(db, recepcion, { studentId: ana, bookingId: deBea.bookingId, toClassId: otra }, NOW)).rejects.toThrow('No encontramos esa reserva.');
    expect(await estado(deBea.bookingId)).toBe('reservada');
  });

  it('una alumna inactiva, que no existe o con un id de otra forma: «No encontramos a esa alumna.»', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    // `student.id` es texto de Better Auth (no uuid): uno con otra forma no llega a la base.
    await expect(reservarPorAlumna(db, recepcion, { studentId: "x' or 1=1", classId: cls }, NOW)).rejects.toThrow('No encontramos a esa alumna.');
    await expect(cancelarPorAlumna(db, recepcion, { studentId: 'a'.repeat(65), bookingId: 'y', expected: 'a_tiempo' }, NOW)).rejects.toThrow('No encontramos a esa alumna.');
    await expect(reservarPorAlumna(db, recepcion, { studentId: idDeAlumna(), classId: cls }, NOW)).rejects.toThrow('No encontramos a esa alumna.');
    await db.update(student).set({ active: false }).where(eq(student.id, ana));
    await expect(reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW)).rejects.toThrow('No encontramos a esa alumna.');
    expect(await db.select().from(booking)).toEqual([]);
  });

  it('cancelar con «tarde» cuando aún es a tiempo: a tiempo, y la clase regresa', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW);
    expect((await cancelarPorAlumna(db, recepcion, { studentId: ana, bookingId: r.bookingId, expected: 'tarde' }, NOW)).kind).toBe('a_tiempo');
    expect(await estado(r.bookingId)).toBe('cancelada');
    const ms = (await db.select().from(creditMovement)).filter((m) => m.bookingId === r.bookingId);
    expect(ms.reduce((n, m) => n + m.delta, 0)).toBe(0);
  });
});

describe('la búsqueda', () => {
  it('encuentra por correo y «pena» encuentra a «Peña»', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await db.update(student).set({ email: 'ana.luz@correo.mx', lastName: 'Peña' }).where(eq(student.id, ana));
    expect((await buscarAlumnas(db, recepcion, 'luz@CORREO')).map((a) => a.id)).toEqual([ana]);
    expect((await buscarAlumnas(db, recepcion, 'pena')).map((a) => a.id)).toEqual([ana]);
  });

  it('su correo y su teléfono, solo a quien tiene «Ver las alumnas»; buscar por ellos la encuentra igual (el usuario, 2026-12-09)', async () => {
    await db.update(student).set({ email: 'ana.luz@correo.mx', phone: '+52 998 111 5530' }).where(eq(student.id, ana));
    const soloReserva = await makeEquipo(db, 'recepcion', { permissions: ['reservas.alumnas'] });
    const veAlumnas = await makeEquipo(db, 'recepcion', { permissions: ['reservas.alumnas', 'alumnas.ver'] });
    for (const q of ['ana', 'perez', 'luz@correo', '998 111 5530', '1115530']) {
      expect(await buscarAlumnas(db, soloReserva, q), q).toEqual([{ id: ana, name: 'Ana', lastName: 'Pérez', email: null, phone: null }]);
      expect(await buscarAlumnas(db, veAlumnas, q), q).toEqual([{ id: ana, name: 'Ana', lastName: 'Pérez', email: 'ana.luz@correo.mx', phone: '+52 998 111 5530' }]);
    }
  });
});

describe('los mensajes le hablan al equipo de la alumna', () => {
  it('ya tiene lugar, no le quedan clases y ya es tarde para cancelar o cambiar', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW);
    await expect(reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW)).rejects.toThrow('Ya tiene lugar en esta clase.');
    await expect(cambiarPorAlumna(db, recepcion, { studentId: ana, bookingId: r.bookingId, toClassId: cls }, NOW)).rejects.toThrow('Elige una clase distinta a la que ya tiene.');
    const tarde = at('2026-11-25', '05:00');
    await expect(cancelarPorAlumna(db, recepcion, { studentId: ana, bookingId: r.bookingId, expected: 'a_tiempo' }, tarde)).rejects.toThrow('Ya es tarde: si la cancelas, la clase sí se usa de su paquete.');
    const otra = await makeClass(db, studio, '2026-11-26', '08:00');
    await expect(cambiarPorAlumna(db, recepcion, { studentId: ana, bookingId: r.bookingId, toClassId: otra }, tarde)).rejects.toThrow(/^Faltan menos de \d+ horas para su clase, así que ya no se puede cambiar\.$/);
    const bea = await makeStudent(db, 'Bea');
    await expect(reservarPorAlumna(db, recepcion, { studentId: bea, classId: cls }, NOW)).rejects.toThrow('No le quedan clases para este día.');
  });

  it('la tabla: cada texto de «fuera del paquete» tiene el suyo para el equipo, y lo demás pasa igual', () => {
    const DIA = '2026-11-25';
    const HOY = '2026-11-23';
    const pk = (o: Partial<PackageView> = {}): PackageView => ({
      id: 'p', classes: 12, startsOn: '2026-11-01', expiresOn: '2026-11-30', balance: 5, pauses: [], followsId: null, validityDays: 30, ...o,
    });
    const ilimitado = pk({ id: 'i', classes: null, balance: 0 });
    const casos: [string, string | null][] = [
      ['Ilimitado lleno con 1', fueraDelPaquete([ilimitado], DIA, { i: 1 }, { ilimitadoPorDia: 1 }, HOY)],
      ['Ilimitado lleno con varias', fueraDelPaquete([ilimitado], DIA, { i: 2 }, { ilimitadoPorDia: 2 }, HOY)],
      ['en pausa', fueraDelPaquete([pk({ pauses: [{ from: DIA, to: DIA }] })], DIA, {}, { ilimitadoPorDia: 1 }, HOY)],
      ['en pausa, con varios', fueraDelPaquete([pk({ pauses: [{ from: DIA, to: DIA }] }), pk({ id: 'q', startsOn: '2026-11-26' })], DIA, {}, { ilimitadoPorDia: 1 }, HOY)],
      ['vencido', fueraDelPaquete([pk({ expiresOn: '2026-11-24' })], DIA, {}, { ilimitadoPorDia: 1 }, HOY)],
      ['vencidos, varios', fueraDelPaquete([pk({ expiresOn: '2026-11-24' }), pk({ id: 'q', expiresOn: '2026-11-23' })], DIA, {}, { ilimitadoPorDia: 1 }, HOY)],
      ['todavía no empieza', fueraDelPaquete([pk({ startsOn: '2026-11-26' })], DIA, {}, { ilimitadoPorDia: 1 }, HOY)],
      ['sin clases', fueraDelPaquete([pk({ balance: 0 })], DIA, {}, { ilimitadoPorDia: 1 }, HOY)],
      ['sin clases, varios', fueraDelPaquete([pk({ balance: 0 }), pk({ id: 'q', balance: 0 })], DIA, {}, { ilimitadoPorDia: 1 }, HOY)],
      ['sin paquete', fueraDelPaquete([], DIA, {}, { ilimitadoPorDia: 1 }, HOY)],
    ];
    for (const [caso, texto] of casos) {
      expect(texto, caso).not.toBeNull();
      expect(texto, caso).toMatch(A_LA_ALUMNA); // el de la alumna sí le habla a ella…
      expect(paraEquipo(texto!), caso).not.toMatch(A_LA_ALUMNA); // …y el del equipo ya no
    }
    expect(paraEquipo('No encontramos tu cuenta.')).toBe('No encontramos a esa alumna.');
    expect(paraEquipo(casos[0][1]!)).toBe('Ese día ya tiene su clase del Ilimitado.');
    expect(paraEquipo('Esta clase está llena.')).toBe('Esta clase está llena.');
  });
});

describe('solo en las clases que ve (revisión final, importante 2)', () => {
  const estado = async (id: string) => (await db.select({ s: booking.status }).from(booking).where(eq(booking.id, id)))[0].s;

  it('una coach con «Reservar por una alumna» pero sin «Ver todas las clases» no reserva, ni cambia a, ni cancela desde una clase que no es suya; Recepción sí', async () => {
    const [mary] = await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    const suya = await makeClass(db, studio, '2026-11-26', '08:00');
    await db.update(classSession).set({ coachId: mary.id }).where(eq(classSession.id, suya));
    const coach = await makeEquipo(db, 'coach', { coachId: mary.id, permissions: ['clases.ver_propias', 'reservas.alumnas'] });
    const recepcion = await makeEquipo(db, 'recepcion');
    const bea = await makeStudent(db, 'Bea');
    await grantPackage(db, SISTEMA, { studentId: bea, typeKey: '12' }, NOW);
    const NO = 'No encontramos esa clase.';

    // Reservar: en la de otra coach no; en la suya sí.
    await expect(reservarPorAlumna(db, coach, { studentId: ana, classId: cls }, NOW)).rejects.toThrow(NO);
    expect(await db.select().from(booking)).toEqual([]);
    const enSuya = await reservarPorAlumna(db, coach, { studentId: ana, classId: suya }, NOW);
    // Cambiar desde la suya a una que no ve: no, y la reserva sigue donde estaba.
    await expect(cambiarPorAlumna(db, coach, { studentId: ana, bookingId: enSuya.bookingId, toClassId: cls }, NOW)).rejects.toThrow(NO);
    expect(await estado(enSuya.bookingId)).toBe('reservada');
    // Una reserva en una clase que no ve: ni cancelarla ni cambiarla a la suya.
    const enOtra = await reservarPorAlumna(db, recepcion, { studentId: bea, classId: cls }, NOW);
    await expect(cancelarPorAlumna(db, coach, { studentId: bea, bookingId: enOtra.bookingId, expected: 'a_tiempo' }, NOW)).rejects.toThrow(NO);
    await expect(cambiarPorAlumna(db, coach, { studentId: bea, bookingId: enOtra.bookingId, toClassId: suya }, NOW)).rejects.toThrow(NO);
    expect(await estado(enOtra.bookingId)).toBe('reservada');
    expect((await db.select().from(booking).where(eq(booking.studentId, bea))).map((b) => b.classId)).toEqual([cls]);

    // Recepción ve todas: cambia a Bea a la clase de Mary y luego la cancela.
    const cambio = await cambiarPorAlumna(db, recepcion, { studentId: bea, bookingId: enOtra.bookingId, toClassId: suya }, NOW);
    expect(await estado(enOtra.bookingId)).toBe('cancelada');
    expect((await cancelarPorAlumna(db, recepcion, { studentId: bea, bookingId: cambio.bookingId, expected: 'a_tiempo' }, NOW)).kind).toBe('a_tiempo');
  });
});

describe('lo que el equipo hace por una alumna deja rastro y le avisa (casos de Fable del panel, 2)', () => {
  const avisosDe = async (id: string) => db.select().from(studentNotification).where(eq(studentNotification.studentId, id));
  const bitacora = () => db.select().from(auditLog);
  // `not valid`: los renglones de antes se quedan; solo falla uno nuevo.
  const sinBitacora = () => db.execute(sql`alter table audit_log add constraint sin_bitacora check (false) not valid`);

  it('reservar: queda en la bitácora con quién, qué alumna y qué clase', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW);
    expect(await bitacora()).toMatchObject([
      { actorId: recepcion.id, action: 'reserva.reservar', entity: 'reserva', entityId: r.bookingId, summary: 'Reservó a Ana Pérez en la clase del mié 25 nov · 8:00 AM' },
    ]);
  });

  it('cancelar tarde: la alumna recibe «El estudio canceló tu reserva» con que sí se usó de su paquete, y queda en la bitácora', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW);
    await cancelarPorAlumna(db, recepcion, { studentId: ana, bookingId: r.bookingId, expected: 'tarde' }, at('2026-11-25', '06:00'));
    const aviso = (await avisosDe(ana)).find((n) => n.kind === 'reserva_cancelada');
    expect(aviso).toMatchObject({
      title: 'El estudio canceló tu reserva',
      body: 'Mié 25 nov · 8:00 AM con Gaby. Ya era tarde para cancelarla, así que la clase sí se usó de tu paquete.',
      href: '/mis-clases',
      dedupeKey: `reserva-cancelada:${r.bookingId}`,
    });
    expect((await bitacora()).map((x) => x.summary)).toContain('Canceló tarde la reserva de Ana Pérez del mié 25 nov · 8:00 AM');
    expect((await bitacora()).find((x) => x.action === 'reserva.cancelar')).toMatchObject({ actorId: recepcion.id, entity: 'reserva', entityId: r.bookingId });
  });

  it('cancelar a tiempo: la clase regresó a su paquete', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW);
    await cancelarPorAlumna(db, recepcion, { studentId: ana, bookingId: r.bookingId, expected: 'a_tiempo' }, NOW);
    expect((await avisosDe(ana)).find((n) => n.kind === 'reserva_cancelada')).toMatchObject({ body: 'Mié 25 nov · 8:00 AM con Gaby. La clase regresó a tu paquete.' });
    expect((await bitacora()).map((x) => x.summary)).toContain('Canceló a tiempo la reserva de Ana Pérez del mié 25 nov · 8:00 AM');
  });

  it('con Ilimitado: a tiempo puede reservar otra ese día; tarde, cuenta como su clase de ese día', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const bea = await makeStudent(db, 'Bea');
    await grantPackage(db, SISTEMA, { studentId: bea, typeKey: 'ilimitado' }, NOW);
    const r1 = await reservarPorAlumna(db, recepcion, { studentId: bea, classId: cls }, NOW);
    await cancelarPorAlumna(db, recepcion, { studentId: bea, bookingId: r1.bookingId, expected: 'a_tiempo' }, NOW);
    const r2 = await reservarPorAlumna(db, recepcion, { studentId: bea, classId: cls }, NOW);
    await cancelarPorAlumna(db, recepcion, { studentId: bea, bookingId: r2.bookingId, expected: 'tarde' }, at('2026-11-25', '06:00'));
    const cuerpos = (await avisosDe(bea)).filter((n) => n.kind === 'reserva_cancelada').map((n) => n.body).sort();
    expect(cuerpos).toEqual([
      'Mié 25 nov · 8:00 AM con Gaby. Puedes reservar otra clase ese día.',
      'Mié 25 nov · 8:00 AM con Gaby. Ya era tarde para cancelarla, así que cuenta como tu clase de ese día.',
    ]);
  });

  it('cambiar: «El estudio cambió tu reserva» (no «Cambiaste tu reserva») y queda en la bitácora', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW);
    const otra = await makeClass(db, studio, '2026-11-26', '18:00');
    const c = await cambiarPorAlumna(db, recepcion, { studentId: ana, bookingId: r.bookingId, toClassId: otra }, NOW);
    const aviso = (await avisosDe(ana)).find((n) => n.kind === 'reserva_cambiada');
    expect(aviso).toMatchObject({ title: 'El estudio cambió tu reserva', body: `Ahora es el jue 26 nov · 6:00 PM con Gaby, en el reformer ${c.reformerNumber}.` });
    expect((await bitacora()).find((x) => x.action === 'reserva.cambiar')).toMatchObject({
      actorId: recepcion.id,
      entityId: c.bookingId,
      summary: 'Cambió la reserva de Ana Pérez del mié 25 nov · 8:00 AM a la del jue 26 nov · 6:00 PM',
    });
  });

  it('lo que hace la alumna sola no deja aviso: ni de cancelación ni de cambio, y nada en la bitácora', async () => {
    const r = await book(db, alumna(ana), { studentId: ana, classId: cls }, NOW);
    const otra = await makeClass(db, studio, '2026-11-26', '18:00');
    const c = await moveBooking(db, alumna(ana), { studentId: ana, bookingId: r.bookingId, toClassId: otra }, NOW);
    await cancelBooking(db, alumna(ana), { studentId: ana, bookingId: c.bookingId }, NOW);
    const avisos = await avisosDe(ana);
    expect(avisos.filter((n) => n.kind === 'reserva_cancelada')).toEqual([]);
    expect(avisos.filter((n) => n.kind === 'reserva_cambiada' || n.kind === 'reserva_hecha')).toEqual([]);
    expect(await bitacora()).toEqual([]);
  });

  it('nada de salud en la bitácora ni en los avisos', async () => {
    await db.insert(studentHealth).values({ studentId: ana, hasInjury: true, injury: 'Rodilla operada', pregnant: true, consentAt: NOW, consentVersion: '1' });
    await ponContacto(db, ana, 'Luis', '998 000 0000');
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW);
    const otra = await makeClass(db, studio, '2026-11-26', '18:00');
    const c = await cambiarPorAlumna(db, recepcion, { studentId: ana, bookingId: r.bookingId, toClassId: otra }, NOW);
    await cancelarPorAlumna(db, recepcion, { studentId: ana, bookingId: c.bookingId, expected: 'a_tiempo' }, NOW);
    const todo = JSON.stringify([await bitacora(), await avisosDe(ana)]);
    for (const dato of ['Rodilla', 'embaraz', 'Luis', '998 000 0000']) expect(todo).not.toContain(dato);
  });

  it('si no se puede escribir la bitácora, no se reserva, ni se cambia, ni se cancela, ni se avisa', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await reservarPorAlumna(db, recepcion, { studentId: ana, classId: cls }, NOW);
    const otra = await makeClass(db, studio, '2026-11-26', '18:00');
    const antes = (await avisosDe(ana)).length;
    await sinBitacora();
    await expect(reservarPorAlumna(db, recepcion, { studentId: ana, classId: otra }, NOW)).rejects.toThrow();
    await expect(cambiarPorAlumna(db, recepcion, { studentId: ana, bookingId: r.bookingId, toClassId: otra }, NOW)).rejects.toThrow();
    await expect(cancelarPorAlumna(db, recepcion, { studentId: ana, bookingId: r.bookingId, expected: 'a_tiempo' }, NOW)).rejects.toThrow();
    expect((await db.select().from(booking)).map((b) => [b.classId, b.status])).toEqual([[cls, 'reservada']]);
    expect(await avisosDe(ana)).toHaveLength(antes);
  });
});
