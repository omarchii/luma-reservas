import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, reformer, scheduleSlot, scheduleVersion, setting, teamMember } from '@/db/schema';
import { cancelClass } from '@/lib/booking/class-cancel';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { abrirClaseEquipo, abrirDiaEquipo } from '@/lib/equipo/abrir';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { cerrarDia, moverClase } from '@/lib/equipo/clases';
import * as semana from '@/lib/equipo/semana';
import { memoryStorage } from '@/lib/photos/storage';
import { rowsFromWeek, type Semana, type Turno as TurnoAtencion } from '@/lib/settings/hours';
import { writeState } from '@/lib/system-state';
import { createTestDb, makeMember } from './helpers/db';
import { SISTEMA, at, fillClass, makeClass, makeSlots, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

// Red general: todo mensaje que sale de leer la semana en este archivo se revisa (menos el del permiso).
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
const semanaParaEquipo = red(semana.semanaParaEquipo);
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => expect(revisados).toBeGreaterThan(2)); // la red sí atrapó mensajes

const NOW = at('2026-11-25', '10:00'); // miércoles: las alumnas ven hasta el 2 dic; el reloj ya creó las clases hasta el 9 dic
const LUNES = '2026-11-23';
const TURNOS: TurnoAtencion[] = [['06:00', '11:00'], ['17:00', '22:00']];
const ATENCION: Semana = [TURNOS, TURNOS, TURNOS, TURNOS, TURNOS, TURNOS, []];
/** El horario de siempre de prueba, de lunes a sábado con Gaby (lo carga `beforeEach`): los huecos salen de aquí (lectura 3). */
const SIEMPRE = ['08:00', '09:00', '18:00', '19:00', '20:00'];
const storage = memoryStorage();

let db: Db;
let studio: Studio;
let gerencia: Equipo;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  await db.insert(setting).values({ key: 'horario', value: { renglones: rowsFromWeek(ATENCION) } });
  // Lo que el reloj ya creó (hoy + `horizonteDias`): los huecos llegan hasta aquí (`armadoHasta`, tarea 6).
  await writeState(db, 'reservas.clases_hasta', '2026-12-09');
  await makeSlots(db, [0, 1, 2, 3, 4, 5].flatMap((weekday) => SIEMPRE.map((startTime) => ({ weekday, startTime, coachId: studio.coachId }))));
  gerencia = await makeEquipo(db, 'duena');
});

/**
 * La semana del 23 nov: el lunes una que ya pasó; el miércoles una terminada y una llena; el jueves la mañana cerrada por
 * Gerencia; el viernes una movida de 9:00 a 10:00; el sábado una extra.
 */
async function armar() {
  const lun = await makeClass(db, studio, '2026-11-23', '08:00');
  const mie8 = await makeClass(db, studio, '2026-11-25', '08:00');
  const mie18 = await makeClass(db, studio, '2026-11-25', '18:00');
  await fillClass(db, mie18, NOW);
  const jue8 = await makeClass(db, studio, '2026-11-26', '08:00');
  const jue18 = await makeClass(db, studio, '2026-11-26', '18:00');
  await cerrarDia(db, gerencia, { date: '2026-11-26', parte: 'manana' }, NOW);
  const vie = await makeClass(db, studio, '2026-11-27', '09:00');
  await moverClase(db, gerencia, { classId: vie, time: '10:00' }, NOW);
  const sab = (await abrirClaseEquipo(db, gerencia, { date: '2026-11-28', time: '18:00', coachId: studio.coachId }, NOW)).classId;
  return { lun, mie8, mie18, jue8, jue18, vie, sab };
}

describe('la semana para Gerencia', () => {
  it('cada día con sus clases: pasadas, terminadas, llenas, cerradas, ajustadas y extra, y sus huecos', async () => {
    const c = await armar();
    const s = await semanaParaEquipo(db, gerencia, LUNES, NOW, { storage });
    expect(s.lunes).toBe(LUNES);
    expect(s.vistaHasta).toBe('2026-12-02');
    expect(s.dias.map((d) => d.fecha)).toEqual(['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28']);
    const [lun, mar, mie, jue, vie, sab] = s.dias;
    expect(lun).toMatchObject({ pasado: true, abierto: false, abreEl: null, abiertoAntes: false, huecos: [] });
    expect(lun.clases).toMatchObject([{ id: c.lun, time: '08:00', status: 'programada', terminada: true }]);
    expect(mar).toMatchObject({ pasado: true, clases: [], huecos: [] });
    // Hoy: de las horas de siempre, sin las que ya pasaron y sin la de las 18:00, que tiene clase.
    expect(mie).toMatchObject({ pasado: false, abierto: true, abreEl: null, abiertoAntes: false, huecos: ['19:00', '20:00'] });
    expect(mie.clases).toEqual([
      expect.objectContaining({ id: c.mie8, time: '08:00', durationMinutes: 50, terminada: true, ocupados: 0, faltaron: 0, cupo: 5, extra: false, ajustada: false, cancelada: null }),
      expect.objectContaining({ id: c.mie18, time: '18:00', terminada: false, ocupados: 5, faltaron: null, cupo: 5, coach: expect.objectContaining({ id: studio.coachId, name: 'Gaby' }) }),
    ]);
    // La mañana cerrada: la de las 8:00 dice cómo y quién, y su hora vuelve a ser un hueco.
    expect(jue.clases).toMatchObject([
      { id: c.jue8, status: 'cancelada', cancelada: { origen: 'manana', por: gerencia.name } },
      { id: c.jue18, status: 'programada', cancelada: null },
    ]);
    expect(jue.huecos).toEqual(SIEMPRE.filter((t) => t !== '18:00'));
    expect(vie.clases).toMatchObject([{ id: c.vie, time: '10:00', ajustada: true, extra: false }]);
    expect(sab.clases).toMatchObject([{ id: c.sab, time: '18:00', extra: true, ajustada: false }]);
    // Ni nombres de alumnas ni nada suyo.
    expect(JSON.stringify(s)).not.toMatch(/Llena/);
  });

  it('una clase que ya terminó dice cuántas faltaron (marcadas o ya cerradas por el reloj); a una que no ha terminado, nada', async () => {
    const lun = await makeClass(db, studio, '2026-11-23', '08:00');
    const llena = await fillClass(db, lun, at('2026-11-22', '10:00'));
    // La 1 faltó y el reloj ya la cerró; la 2, marcada «Faltó» sin cerrar; la 3 llegó; las otras dos, sin marcar.
    await db.update(booking).set({ status: 'falta', attendance: 'falta' }).where(eq(booking.id, llena[0].bookingId));
    await db.update(booking).set({ attendance: 'falta' }).where(eq(booking.id, llena[1].bookingId));
    await db.update(booking).set({ status: 'tomada', attendance: 'llego' }).where(eq(booking.id, llena[2].bookingId));
    const mie18 = await makeClass(db, studio, '2026-11-25', '18:00');
    const dias = (await semanaParaEquipo(db, gerencia, LUNES, NOW, { storage })).dias;
    // Llegaron 3 de 5 (las reservas menos las faltas, decisión 10 de la spec): la pantalla resta.
    expect(dias[0].clases).toMatchObject([{ id: lun, terminada: true, ocupados: 5, faltaron: 2, sinMarcar: 0 }]);
    // Vista ese mismo día, ya terminada: las dos sin marcar se dicen.
    expect((await semanaParaEquipo(db, gerencia, LUNES, at('2026-11-23', '12:00'), { storage })).dias[0].clases).toMatchObject([{ id: lun, terminada: true, faltaron: 2, sinMarcar: 2 }]);
    expect(dias[2].clases).toMatchObject([{ id: mie18, terminada: false, faltaron: null }]);
    // Recepción también la ve: es de la clase, no de una alumna.
    expect((await semanaParaEquipo(db, await makeEquipo(db, 'recepcion'), LUNES, NOW, { storage })).dias[0].clases[0]).toMatchObject({ faltaron: 2 });
  });

  it('la semana que sigue: lo que ya ven, cuándo se abre lo demás y lo que se abrió antes', async () => {
    await abrirDiaEquipo(db, gerencia, { fecha: '2026-12-04', conIntermedios: false }, NOW);
    const s = await semanaParaEquipo(db, gerencia, '2026-11-30', NOW, { storage });
    expect(s.dias.map((d) => [d.fecha, d.pasado, d.abierto, d.abreEl, d.abiertoAntes])).toEqual([
      ['2026-11-30', false, true, null, false],
      ['2026-12-01', false, true, null, false],
      ['2026-12-02', false, true, null, false],
      ['2026-12-03', false, false, '2026-11-26', false],
      ['2026-12-04', false, true, null, true],
      ['2026-12-05', false, false, '2026-11-28', false],
    ]);
    expect(s.dias.every((d) => d.huecos?.length === SIEMPRE.length)).toBe(true);
  });

  it('más allá del último día armado no hay huecos', async () => {
    const s = await semanaParaEquipo(db, gerencia, '2026-12-07', NOW, { storage });
    expect(s.dias.map((d) => d.huecos?.length)).toEqual([5, 5, 5, 0, 0, 0]);
    expect(s.dias[3]).toMatchObject({ fecha: '2026-12-10', abierto: false, abreEl: '2026-12-03' });
  });

  it('el último día armado es lo que el reloj ya creó, no la cuenta de hoy + horizonteDias', async () => {
    // El reloj aún no da su vuelta del día: el 9 todavía no tiene sus clases y no enseña huecos.
    await writeState(db, 'reservas.clases_hasta', '2026-12-08');
    expect((await semanaParaEquipo(db, gerencia, '2026-12-07', NOW, { storage })).dias.map((d) => d.huecos?.length)).toEqual([5, 5, 0, 0, 0, 0]);
    // Se bajó `abreDias` y el reloj ya había creado más: esos días sí enseñan sus huecos.
    await writeState(db, 'reservas.clases_hasta', '2026-12-11');
    expect((await semanaParaEquipo(db, gerencia, '2026-12-07', NOW, { storage })).dias.map((d) => d.huecos?.length)).toEqual([5, 5, 5, 5, 5, 0]);
  });

  it('el cupo cuenta un reformer fuera de uso solo en la clase donde alguien lo tiene', async () => {
    const c = await armar();
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.number, 5));
    const [, , mie] = (await semanaParaEquipo(db, gerencia, LUNES, NOW, { storage })).dias;
    expect(mie.clases.map((x) => [x.id, x.ocupados, x.cupo])).toEqual([
      [c.mie8, 0, 4],
      [c.mie18, 5, 5],
    ]);
  });

  it('quién canceló: el sistema, una cancelada de antes (sin origen) y Soporte salen sin nombre; sola es «clase»', async () => {
    const porSistema = await makeClass(db, studio, '2026-11-27', '08:00');
    await cancelClass(db, SISTEMA, { classId: porSistema }, NOW);
    const deAntes = await makeClass(db, studio, '2026-11-27', '18:00');
    await db.update(classSession).set({ status: 'cancelada', cancelledAt: NOW }).where(eq(classSession.id, deAntes));
    const soporte = await makeMember(db, { support: true });
    const porSoporte = await makeClass(db, studio, '2026-11-27', '20:00');
    await cancelClass(db, { kind: 'equipo', id: soporte.id }, { classId: porSoporte }, NOW);
    const vie = (await semanaParaEquipo(db, gerencia, LUNES, NOW, { storage })).dias[4];
    expect(vie.clases.map((x) => [x.cancelada, x.faltaron])).toEqual([
      [{ origen: 'clase', por: null }, null],
      [{ origen: 'clase', por: null }, null],
      [{ origen: 'clase', por: null }, null],
    ]);
  });
});

describe('los huecos (las horas de siempre sin clase, lectura 3)', () => {
  it('de hoy, solo los que aún se pueden reservar: después de ahora más cierraMinutos (decisión del usuario, 2026-12-08)', async () => {
    const mie = async (now: Date) => (await semanaParaEquipo(db, gerencia, LUNES, now, { storage })).dias[2].huecos;
    expect(await mie(at('2026-11-25', '17:30'))).toEqual(['18:00', '19:00', '20:00']);
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, cierraMinutos: 60 } });
    expect(await mie(at('2026-11-25', '17:30'))).toEqual(['19:00', '20:00']);
    // Justo en el corte ya cierra (como `reservaCerrada`); un minuto antes, no.
    expect(await mie(at('2026-11-25', '17:00'))).toEqual(['19:00', '20:00']);
    expect(await mie(at('2026-11-25', '16:59'))).toEqual(['18:00', '19:00', '20:00']);
    // Los días que siguen no cambian.
    expect((await semanaParaEquipo(db, gerencia, LUNES, at('2026-11-25', '17:30'), { storage })).dias[3].huecos).toEqual(SIEMPRE);
  });

  it('«hoy» es el día de Cancún: a las 19:30 del miércoles (ya jueves en UTC) los huecos de hoy son los de después de ahora', async () => {
    const noche = at('2026-11-25', '19:30'); // 00:30 UTC del 26: en UTC ya sería jueves
    const dias = (await semanaParaEquipo(db, gerencia, LUNES, noche, { storage })).dias;
    expect(dias[2].huecos).toEqual(['20:00']); // con la fecha de UTC el miércoles sería «pasado» y saldría sin huecos
    expect(dias[3].huecos).toEqual(SIEMPRE); // el jueves aún no es hoy: sale completo
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, cierraMinutos: 60 } });
    const cierra = (await semanaParaEquipo(db, gerencia, LUNES, noche, { storage })).dias;
    expect(cierra[2].huecos).toEqual([]); // las 20:00 ya cierran (19:30 + 60 min)
    expect(cierra[3].huecos).toEqual(SIEMPRE);
  });

  it('una clase a las 19:30 tapa dos horas', async () => {
    // Quien abre clases ve todas (menor 7 de la revisión de la rama de la 2b): ya no hay huecos para quien solo ve las suyas.
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    await db.insert(classSession).values({ localDate: '2026-11-25', startsAt: at('2026-11-25', '19:30'), durationMinutes: 50, coachId: ross.id });
    expect((await semanaParaEquipo(db, gerencia, LUNES, NOW, { storage })).dias[2].huecos).toEqual(['18:00']);
  });

  it('el horario de atención ya no cuenta: un día en que el estudio no atiende enseña sus horas de siempre', async () => {
    await db.update(setting).set({ value: { renglones: rowsFromWeek([[], ...ATENCION.slice(1)] as Semana) } }).where(eq(setting.key, 'horario'));
    expect((await semanaParaEquipo(db, gerencia, '2026-11-30', NOW, { storage })).dias[0].huecos).toEqual(SIEMPRE);
  });
});

describe('el domingo', () => {
  it('sale si ese domingo tiene alguna clase; sin horas de siempre ese día, sus huecos son las de toda la semana', async () => {
    expect((await semanaParaEquipo(db, gerencia, LUNES, NOW, { storage })).dias).toHaveLength(6);
    await makeClass(db, studio, '2026-11-29', '10:00');
    const s = await semanaParaEquipo(db, gerencia, LUNES, NOW, { storage });
    expect(s.dias).toHaveLength(7);
    // El estudio no atiende el domingo, pero eso ya no limita (D-50); la clase de las 10:00 no tapa ninguna de siempre.
    expect(s.dias[6]).toMatchObject({ fecha: '2026-11-29', huecos: SIEMPRE });
    expect(s.dias[6].clases).toHaveLength(1);
  });

  it('a quien abre clases le sale si ese domingo el estudio atiende, aunque no tenga clases ni horario de siempre', async () => {
    await db.update(setting).set({ value: { renglones: rowsFromWeek([...ATENCION.slice(0, 6), [['09:00', '13:00']]] as Semana) } }).where(eq(setting.key, 'horario'));
    const s = await semanaParaEquipo(db, gerencia, LUNES, NOW, { storage });
    expect(s.dias).toHaveLength(7);
    expect(s.dias[6]).toMatchObject({ fecha: '2026-11-29', clases: [], huecos: SIEMPRE });
    // A los demás, como siempre: sin clases ni horario de siempre, no sale.
    expect((await semanaParaEquipo(db, await makeEquipo(db, 'recepcion'), LUNES, NOW, { storage })).dias).toHaveLength(6);
  });

  it('sale si el horario de siempre que le toca a ese domingo trae horas, y entonces sus huecos son las suyas', async () => {
    const [v] = await db.insert(scheduleVersion).values({ weekday: 6, turno: 'manana', desde: '2026-11-30' }).returning({ id: scheduleVersion.id });
    await db.insert(scheduleSlot).values({ versionId: v.id, weekday: 6, startTime: '09:00', coachId: studio.coachId, durationMinutes: 50 });
    const s = await semanaParaEquipo(db, gerencia, '2026-11-30', NOW, { storage });
    expect(s.dias.at(-1)).toMatchObject({ fecha: '2026-12-06', huecos: ['09:00'] });
    // La versión empieza después del domingo 29: esa semana no lo trae.
    expect((await semanaParaEquipo(db, gerencia, LUNES, NOW, { storage })).dias).toHaveLength(6);
  });
});

describe('quién ve qué', () => {
  it('Recepción ve todas las clases, pero sin la llave de los huecos', async () => {
    const c = await armar();
    const s = await semanaParaEquipo(db, await makeEquipo(db, 'recepcion'), LUNES, NOW, { storage });
    expect(s.dias.every((d) => !('huecos' in d))).toBe(true);
    expect(s.dias[2].clases.map((x) => x.id)).toEqual([c.mie8, c.mie18]);
  });

  it('con «Agregar clases y abrir días» pero sin «Ver todas las clases», tampoco huecos: no podría abrir ahí (menor 7)', async () => {
    await armar();
    const e = await makeEquipo(db, 'coach', { coachId: studio.coachId, permissions: ['clases.ver_propias', 'clases.abrir'] });
    const s = await semanaParaEquipo(db, e, LUNES, NOW, { storage });
    expect(s.dias.every((d) => !('huecos' in d))).toBe(true);
  });

  it('la coach con «Ver sus clases» solo recibe las suyas; sin ver clases, nada', async () => {
    const c = await armar();
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    const deRoss = (
      await db.insert(classSession).values({ localDate: '2026-11-25', startsAt: at('2026-11-25', '19:30'), durationMinutes: 50, coachId: ross.id }).returning({ id: classSession.id })
    )[0].id;
    expect((await semanaParaEquipo(db, gerencia, LUNES, NOW, { storage })).dias[2].clases.map((x) => x.id)).toEqual([c.mie8, c.mie18, deRoss]);
    const gaby = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const s = await semanaParaEquipo(db, gaby, LUNES, NOW, { storage });
    expect(s.dias[2].clases.map((x) => x.id)).toEqual([c.mie8, c.mie18]);
    expect(s.dias.every((d) => !('huecos' in d))).toBe(true);
    const sinVer = await makeEquipo(db, 'coach', { permissions: ['clases.nota'] });
    await expect(semanaParaEquipo(db, sinVer, LUNES, NOW, { storage })).rejects.toThrow(SIN_PERMISO);
  });

  it('a la coach con «Ver sus clases» le sale el domingo de otra coach, vacío (dice que hay clases, no cuáles)', async () => {
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    await db.insert(classSession).values({ localDate: '2026-11-29', startsAt: at('2026-11-29', '10:00'), durationMinutes: 50, coachId: ross.id });
    const gaby = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const s = await semanaParaEquipo(db, gaby, LUNES, NOW, { storage });
    expect(s.dias).toHaveLength(7);
    expect(s.dias[6]).toMatchObject({ fecha: '2026-11-29', clases: [] });
  });

  it('ni nombres ni ids de las alumnas ni de sus reservas', async () => {
    const mie18 = await makeClass(db, studio, '2026-11-25', '18:00');
    const llenas = await fillClass(db, mie18, NOW);
    const texto = JSON.stringify(await semanaParaEquipo(db, gerencia, LUNES, NOW, { storage }));
    for (const f of llenas) {
      expect(texto).not.toContain(f.studentId);
      expect(texto).not.toContain(f.bookingId);
    }
  });

  it('una semana que cruza el año: fechas, cuándo se abre cada día y el domingo del 3 de enero', async () => {
    await makeClass(db, studio, '2027-01-03', '10:00');
    const s = await semanaParaEquipo(db, gerencia, '2026-12-28', NOW, { storage });
    expect(s.dias.map((d) => [d.fecha, d.abreEl, d.huecos?.length])).toEqual([
      ['2026-12-28', '2026-12-21', 0],
      ['2026-12-29', '2026-12-22', 0],
      ['2026-12-30', '2026-12-23', 0],
      ['2026-12-31', '2026-12-24', 0],
      ['2027-01-01', '2026-12-25', 0],
      ['2027-01-02', '2026-12-26', 0],
      ['2027-01-03', '2026-12-27', 0],
    ]);
    expect(s.dias[6].clases).toHaveLength(1);
  });

  it('una semana que no empieza en lunes o una fecha que no existe', async () => {
    for (const lunes of ['2026-11-24', 'semana', '2026-02-30']) {
      await expect(semanaParaEquipo(db, gerencia, lunes, NOW, { storage })).rejects.toThrow('Revisa la semana.');
    }
  });
});

describe('los días cerrados de la semana, para los siete días del día (crítica 1, decisión 1)', () => {
  it('solo los cerrados enteros, sin ninguna en pie, de la semana del día que se ve; abiertos o sin abrir', async () => {
    for (const f of ['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-07']) for (const h of ['08:00', '18:00']) await makeClass(db, studio, f, h);
    const sola = await makeClass(db, studio, '2026-12-03', '08:00');
    await makeClass(db, studio, '2026-12-05', '08:00'); // el sábado sigue en pie
    await cerrarDia(db, gerencia, { date: '2026-12-01', parte: 'dia' }, NOW); // ya lo ven
    await cerrarDia(db, gerencia, { date: '2026-12-02', parte: 'manana' }, NOW); // solo la mañana
    await cancelClass(db, SISTEMA, { classId: sola }, NOW); // una cancelada sola no cierra el día
    await cerrarDia(db, gerencia, { date: '2026-12-04', parte: 'dia' }, NOW); // aún no lo ven
    await cerrarDia(db, gerencia, { date: '2026-12-07', parte: 'dia' }, NOW); // la semana que sigue
    expect(await semana.diasCerradosDeLaSemana(db, gerencia, '2026-12-03', NOW)).toEqual(['2026-12-01', '2026-12-04']);
    expect(await semana.diasCerradosDeLaSemana(db, await makeEquipo(db, 'recepcion'), '2026-11-30', NOW)).toEqual(['2026-12-01', '2026-12-04']);
  });

  it('quien ve solo las suyas cuenta solo las suyas; sin ver clases, nada', async () => {
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    await makeClass(db, studio, '2026-12-04', '08:00');
    await cerrarDia(db, gerencia, { date: '2026-12-04', parte: 'dia' }, NOW);
    // Después de cerrar, una de Ross en pie: para Gerencia el día ya no está cerrado; para Gaby, que no la ve, sí.
    await db.insert(classSession).values({ localDate: '2026-12-04', startsAt: at('2026-12-04', '19:30'), durationMinutes: 50, coachId: ross.id });
    expect(await semana.diasCerradosDeLaSemana(db, gerencia, '2026-12-04', NOW)).toEqual([]);
    expect(await semana.diasCerradosDeLaSemana(db, await makeEquipo(db, 'coach', { coachId: studio.coachId }), '2026-12-04', NOW)).toEqual(['2026-12-04']);
    await expect(semana.diasCerradosDeLaSemana(db, await makeEquipo(db, 'coach', { permissions: ['clases.nota'] }), '2026-12-04', NOW)).rejects.toThrow(SIN_PERMISO);
  });
});
