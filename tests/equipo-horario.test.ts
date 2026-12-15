import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { count, eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, classSession, diaAbierto, scheduleVersion, studentNotification, waitlistEntry } from '@/db/schema';
import { marcaDe } from '@/lib/ajustes/marca';
import { generateSessionsIfDue } from '@/lib/booking/clock';
import { loQueVen } from '@/lib/booking/horario-cambio';
import { grantPackage } from '@/lib/booking/packages';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import * as horario from '@/lib/equipo/horario';
import { reservarPorAlumna } from '@/lib/equipo/reservas';
import { memoryStorage } from '@/lib/photos/storage';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, makeStudent } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';
import { LUNES, claseEn, de, semanaDePrueba, version, type Semana } from './helpers/horario';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

// Red: todo mensaje de error de `vistaPreviaHorario` y todo `choque` que devuelve se revisan («No tienes permiso…» queda
// fuera: sale del permiso).
const mensajes: string[] = [];
const vistaPreviaHorario = async (...a: Parameters<typeof horario.vistaPreviaHorario>) => {
  try {
    const r = await horario.vistaPreviaHorario(...a);
    if (r.choque) mensajes.push(r.choque);
    return r;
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
  expect(revisados).toBeGreaterThan(5); // la red sí atrapó mensajes
});

let db: Db;
let s: Semana;
let gerencia: Equipo;
const storage = memoryStorage();
beforeEach(async () => {
  db = await createTestDb();
  s = await semanaDePrueba(db);
  gerencia = await makeEquipo(db, 'duena');
});

const H = (time: string, coachId: string, durationMinutes = 50) => ({ time, coachId, durationMinutes });
const leer = () => horario.leerHorario(db, gerencia, LUNES, { storage });
const turno = async (weekday: number, t: 'manana' | 'tarde') => (await leer()).turnos.find((x) => x.weekday === weekday && x.turno === t)!;

describe('leer el horario', () => {
  it('por día y turno: lo vigente hoy, sin cambios guardados, con su marca', async () => {
    const h = await leer();
    expect(h.turnos).toHaveLength(14);
    expect(await turno(0, 'tarde')).toEqual({ weekday: 0, turno: 'tarde', hoy: [H('18:00', s.jose), H('19:00', s.jose), H('20:00', s.jose)], cambios: [], marca: expect.stringMatching(/^[0-9a-f]{64}$/) });
    expect((await turno(0, 'manana')).hoy).toEqual([H('08:00', s.ross), H('09:00', s.ross)]);
    expect(await turno(1, 'tarde')).toEqual({ weekday: 1, turno: 'tarde', hoy: [], cambios: [], marca: marcaDe([]) });
  });

  it('un cambio guardado para después sale aparte y cambia la marca solo de su turno', async () => {
    const antes = await leer();
    await version(db, { weekday: 0, turno: 'tarde', desde: '2026-12-21', horas: ['19:00', '20:00'], coachId: s.andy });
    const despues = await leer();
    const lunes = despues.turnos.find((x) => x.weekday === 0 && x.turno === 'tarde')!;
    expect(lunes.hoy).toEqual([H('18:00', s.jose), H('19:00', s.jose), H('20:00', s.jose)]);
    expect(lunes.cambios).toEqual([{ desde: '2026-12-21', horas: [H('19:00', s.andy), H('20:00', s.andy)] }]);
    expect(lunes.marca).not.toBe(antes.turnos.find((x) => x.weekday === 0 && x.turno === 'tarde')!.marca);
    expect(despues.turnos.find((x) => x.weekday === 2 && x.turno === 'tarde')!.marca).toBe(antes.turnos.find((x) => x.weekday === 2 && x.turno === 'tarde')!.marca);
  });

  it('una versión igual a la anterior no se enseña como cambio', async () => {
    await version(db, { weekday: 0, turno: 'tarde', desde: '2026-12-21', horas: ['18:00', '19:00', '20:00'], coachId: s.jose });
    expect((await turno(0, 'tarde')).cambios).toEqual([]);
  });

  it('el día en que ya vale un cambio, es lo de hoy', async () => {
    await version(db, { weekday: 0, turno: 'tarde', desde: '2026-12-07', horas: ['19:00'], coachId: s.andy });
    expect(await turno(0, 'tarde')).toMatchObject({ hoy: [H('19:00', s.andy)], cambios: [] });
  });

  it('las fechas para «desde el…»: las tres primeras de ese día que las alumnas aún no ven (regla del 2026-12-08)', async () => {
    // Lunes 7: las alumnas ven hasta el lunes 14.
    const h = await leer();
    expect(h.fechas.find((f) => f.weekday === 0)!.opciones).toEqual(['2026-12-21', '2026-12-28', '2027-01-04']);
    expect(h.fechas.find((f) => f.weekday === 2)!.opciones).toEqual(['2026-12-16', '2026-12-23', '2026-12-30']);
    expect(h.fechas.find((f) => f.weekday === 6)!.opciones).toEqual(['2026-12-20', '2026-12-27', '2027-01-03']);
    // Un día abierto antes ya lo ven: se salta.
    await db.insert(diaAbierto).values({ localDate: '2026-12-21', lote: null, por: null, createdAt: LUNES });
    expect((await leer()).fechas.find((f) => f.weekday === 0)!.opciones).toEqual(['2026-12-28', '2027-01-04', '2027-01-11']);
  });

  it('un turno cuya primera versión empieza después: hoy vacío y el cambio enseñado', async () => {
    await version(db, { weekday: 1, turno: 'tarde', desde: '2026-12-22', horas: ['18:00'], coachId: s.andy });
    expect(await turno(1, 'tarde')).toMatchObject({ hoy: [], cambios: [{ desde: '2026-12-22', horas: [H('18:00', s.andy)] }] });
  });

  it('las coaches para elegir son las instructoras del equipo, en su orden; abreDias con su marca', async () => {
    const h = await leer();
    expect(h.coaches.map((c) => c.name)).toEqual(['Gaby', 'José', 'Andy', 'Ross']);
    expect(h.abreDias).toEqual({ valor: 7, hasta: '2026-12-14', marca: marcaDe(7) });
  });

  it('pide «Cambiar el horario y los reformers»', async () => {
    await expect(horario.leerHorario(db, await makeEquipo(db, 'recepcion'), LUNES, { storage })).rejects.toThrow(SIN_PERMISO);
    await expect(horario.leerHorario(db, await makeEquipo(db, 'coach'), LUNES, { storage })).rejects.toThrow(SIN_PERMISO);
  });
});

describe('vista previa del horario', () => {
  /** El equipo le reserva a una alumna en un día que ella aún no ve (decisión 5). */
  async function reservaDelEquipo(nombre: string, fecha: string, hora: string) {
    const id = await makeStudent(db, nombre);
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, LUNES);
    await reservarPorAlumna(db, gerencia, { studentId: id, classId: (await claseEn(db, fecha, hora)).id }, LUNES);
    return id;
  }
  const ejemplo = (desde: string) => ({ weekday: 0, turno: 'tarde' as const, desde, horas: de(s.andy, ['19:00', '20:00']) });
  const cuantas = async () => ({
    clases: (await db.select({ n: count() }).from(classSession))[0].n,
    versiones: (await db.select({ n: count() }).from(scheduleVersion))[0].n,
    avisos: (await db.select({ n: count() }).from(studentNotification))[0].n,
  });

  it('el ejemplo del usuario desde el 21 (el primer lunes que las alumnas aún no ven): lo que haría, sin escribir nada', async () => {
    const antes = await cuantas();
    expect(await vistaPreviaHorario(db, gerencia, ejemplo('2026-12-21'), LUNES)).toEqual({
      mover: 0, coach: 2, cancelar: 1, crear: 0, desde: '2026-12-21', seQuedan: [], choque: null, soloSeGuarda: false, cerrados: [], diasQueSeQuedan: [],
    });
    expect(await cuantas()).toEqual(antes);
    expect((await claseEn(db, '2026-12-21', '18:00')).status).toBe('programada');
  });

  it('una clase con alumnas (reserva o lista de espera) se queda como está: la vista previa dice cuál', async () => {
    await reservaDelEquipo('Ana', '2026-12-21', '18:00');
    const bea = await makeStudent(db, 'Bea');
    const ochoPM = await claseEn(db, '2026-12-21', '20:00');
    await db.insert(waitlistEntry).values({ classId: ochoPM.id, studentId: bea });
    // La de las 6 se queda sin hora nueva; la de las 8, con José (su hora nueva es con Andy). Solo la de las 7 cambia.
    expect(await vistaPreviaHorario(db, gerencia, ejemplo('2026-12-21'), LUNES)).toEqual({
      mover: 0, coach: 1, cancelar: 0, crear: 0, desde: '2026-12-21', choque: null, soloSeGuarda: false, cerrados: [], diasQueSeQuedan: [],
      seQuedan: [
        { classId: (await claseEn(db, '2026-12-21', '18:00')).id, fecha: '2026-12-21', time: '18:00' },
        { classId: ochoPM.id, fecha: '2026-12-21', time: '20:00' },
      ],
    });
  });

  it('desde el 28: no hay fechas creadas que aún no vean, solo se guarda', async () => {
    expect(await vistaPreviaHorario(db, gerencia, ejemplo('2026-12-28'), LUNES)).toEqual({
      mover: 0, coach: 0, cancelar: 0, crear: 0, desde: '2026-12-28', seQuedan: [], choque: null, soloSeGuarda: true, cerrados: [], diasQueSeQuedan: [],
    });
  });

  it('un día ya creado que abrieron antes no se cuenta', async () => {
    // El reloj del lunes 14 deja creado hasta el 28; el 28 se abrió antes: desde el 21 solo cuenta el 21.
    await generateSessionsIfDue(db, at('2026-12-14', '00:10'));
    expect(await vistaPreviaHorario(db, gerencia, ejemplo('2026-12-21'), LUNES)).toMatchObject({ coach: 4, cancelar: 2 });
    await db.insert(diaAbierto).values({ localDate: '2026-12-28', lote: null, por: null, createdAt: LUNES });
    // Pero lo nombra: se queda como está (caso 1 de Fable de la 2b, decisión del usuario del 2026-12-08).
    expect(await vistaPreviaHorario(db, gerencia, ejemplo('2026-12-21'), LUNES)).toMatchObject({ coach: 2, cancelar: 1, diasQueSeQuedan: ['2026-12-28'] });
  });

  it('si abrieron antes ese mismo día, dice el siguiente que aún no ven', async () => {
    await db.insert(diaAbierto).values({ localDate: '2026-12-21', lote: null, por: null, createdAt: LUNES });
    await expect(vistaPreviaHorario(db, gerencia, ejemplo('2026-12-21'), LUNES)).rejects.toMatchObject({
      message: 'Las alumnas ya ven ese día; el horario nuevo puede empezar desde el lun 28 dic.',
      field: 'desde',
    });
  });

  it('mover y crear: la de las 6 PM pasa a las 5 PM y se suma una a las 9 PM', async () => {
    expect(await vistaPreviaHorario(db, gerencia, { ...ejemplo('2026-12-21'), horas: de(s.andy, ['17:00', '19:00', '20:00', '21:00']) }, LUNES)).toMatchObject({
      mover: 1, coach: 3, cancelar: 0, crear: 1,
    });
  });

  it('cambiar solo la duración no cuenta en el resumen', async () => {
    expect(await vistaPreviaHorario(db, gerencia, { ...ejemplo('2026-12-21'), horas: de(s.jose, ['18:00', '19:00', '20:00']), durationMinutes: 60 }, LUNES)).toEqual({
      mover: 0, coach: 0, cancelar: 0, crear: 0, desde: '2026-12-21', seQuedan: [], choque: null, soloSeGuarda: false, cerrados: [], diasQueSeQuedan: [],
    });
  });

  it('si el día quedaría encimado, lo dice en `choque`, sin error y sin escribir nada', async () => {
    // Una extra el lunes 21 a las 4:30 PM: la de las 6 movida a las 5 se le encimaría.
    await db.insert(classSession).values({ localDate: '2026-12-21', startsAt: at('2026-12-21', '16:30'), durationMinutes: 50, coachId: s.studio.coachId, extra: true });
    expect(await vistaPreviaHorario(db, gerencia, { ...ejemplo('2026-12-21'), horas: de(s.andy, ['17:00', '19:00', '20:00']) }, LUNES)).toMatchObject({
      mover: 1,
      choque: 'El lun 21 dic quedarían encimadas la clase de las 4:30 PM y la de las 5:00 PM. Mueve o cancela una antes de guardar.',
    });
  });

  it('una hora nueva que se encima con una clase con alumnas: el choque dice cuál es', async () => {
    // El equipo le reservó a Ana el lunes 21 a las 6 PM. Con 6:30 y 7:30, la de las 7 pasaría a las 6:30.
    await reservaDelEquipo('Ana', '2026-12-21', '18:00');
    expect(await vistaPreviaHorario(db, gerencia, { ...ejemplo('2026-12-21'), horas: de(s.andy, ['18:30', '19:30']) }, LUNES)).toMatchObject({
      choque:
        'El lun 21 dic la clase de las 6:00 PM ya tiene alumnas y quedaría encimada con la de las 6:30 PM del horario nuevo. Para guardar, primero hay que moverla o cancelarla desde Clases.',
    });
  });

  it('revisa lo que llega, con su campo', async () => {
    const yaLaVen = 'Las alumnas ya ven ese día; el horario nuevo puede empezar desde el lun 21 dic.';
    const casos: [Partial<horario.EntradaHorario>, string, string | undefined][] = [
      [{ weekday: 9 }, 'Revisa el día.', undefined],
      [{ turno: 'noche' as unknown as 'tarde' }, 'Revisa el turno.', undefined],
      [{ desde: '2026-02-30' }, 'Revisa la fecha.', 'desde'],
      [{ desde: '2026-12-15' }, 'Esa fecha no cae en lunes.', 'desde'],
      [{ desde: '2026-11-30' }, 'Esa fecha ya pasó.', 'desde'],
      [{ desde: '2027-12-13' }, 'Elige una fecha de aquí a un año.', 'desde'],
      // Regla del 2026-12-08: hoy y el 14 ya los ven.
      [{ desde: '2026-12-07' }, yaLaVen, 'desde'],
      [{ desde: '2026-12-14' }, yaLaVen, 'desde'],
      [{ horas: de(s.andy, ['7pm']) }, 'Revisa las horas.', 'horas'],
      [{ horas: de(s.andy, ['19:00', '19:00']) }, 'Hay una hora repetida.', 'horas'],
      [{ horas: de(s.andy, ['10:00']) }, 'Las clases de la tarde empiezan a las 2:00 PM o después.', 'horas'],
      [{ turno: 'manana', horas: de(s.andy, ['15:00']) }, 'Las clases de la mañana empiezan antes de las 2:00 PM.', 'horas'],
      [{ durationMinutes: 200 }, 'La clase dura de 30 a 120 minutos.', 'durationMinutes'],
      [{ horas: [{ hora: '19:00', coachId: '' }] }, 'Revisa las horas.', 'horas'],
      [{ horas: de(s.ximena, ['19:00']) }, 'No encontramos a esa coach.', 'horas'],
      [{ horas: de(s.ida, ['19:00']) }, 'No encontramos a esa coach.', 'horas'],
      // Varias coaches en el turno: basta una que ya no sea instructora para que no se guarde.
      [{ horas: [...de(s.andy, ['19:00']), ...de(s.ximena, ['20:00'])] }, 'No encontramos a esa coach.', 'horas'],
      [{ horas: de(s.andy, ['23:30']) }, 'A las 11:30 PM la clase terminaría al día siguiente.', 'horas'],
      [{ horas: de(s.andy, ['19:00', '19:30']) }, 'Las clases de las 7:00 PM y de las 7:30 PM se enciman.', 'horas'],
    ];
    for (const [cambio, mensaje, field] of casos) {
      await expect(vistaPreviaHorario(db, gerencia, { ...ejemplo('2026-12-21'), ...cambio }, LUNES)).rejects.toMatchObject({ message: mensaje, field });
    }
  });

  it('sin horas se quita el turno y la coach no importa', async () => {
    expect(await vistaPreviaHorario(db, gerencia, { ...ejemplo('2026-12-21'), horas: [] }, LUNES)).toEqual({
      mover: 0, coach: 0, cancelar: 3, crear: 0, desde: '2026-12-21', seQuedan: [], choque: null, soloSeGuarda: false, cerrados: [], diasQueSeQuedan: [],
    });
  });

  it('una reserva cancelada a tiempo o una lista de espera vencida o retirada no cuentan como alumnas', async () => {
    const ana = await reservaDelEquipo('Ana', '2026-12-21', '18:00');
    await db.update(booking).set({ status: 'cancelada' }).where(eq(booking.studentId, ana));
    const ochoPM = (await claseEn(db, '2026-12-21', '20:00')).id;
    await db.insert(waitlistEntry).values([
      { classId: ochoPM, studentId: await makeStudent(db, 'Bea'), status: 'vencida' },
      { classId: ochoPM, studentId: await makeStudent(db, 'Caro'), status: 'retirada' },
    ]);
    expect(await vistaPreviaHorario(db, gerencia, ejemplo('2026-12-21'), LUNES)).toEqual({
      mover: 0, coach: 2, cancelar: 1, crear: 0, desde: '2026-12-21', seQuedan: [], choque: null, soloSeGuarda: false, cerrados: [], diasQueSeQuedan: [],
    });
  });

  describe('una clase de la mañana que Gerencia movió a la tarde sigue siendo de la mañana (revisión, I1)', () => {
    beforeEach(async () => {
      // El lunes 21, la de las 9 AM pasó a las 3 PM.
      const nueve = await claseEn(db, '2026-12-21', '09:00');
      await db
        .update(classSession)
        .set({ startsAt: at('2026-12-21', '15:00'), movedFrom: nueve.startsAt, movedAt: LUNES, ajustadaAt: LUNES })
        .where(eq(classSession.id, nueve.id));
    });

    it('cambiar la tarde no se queda con ella: la hora nueva de las 5 PM sí se crea', async () => {
      expect(await vistaPreviaHorario(db, gerencia, { ...ejemplo('2026-12-21'), horas: de(s.jose, ['17:00', '18:00', '19:00', '20:00']) }, LUNES)).toEqual({
        mover: 0, coach: 0, cancelar: 0, crear: 1, desde: '2026-12-21', seQuedan: [], choque: null, soloSeGuarda: false, cerrados: [], diasQueSeQuedan: [],
      });
    });

    it('cambiar la mañana sin cambios no la crea otra vez a las 9 AM', async () => {
      expect(await vistaPreviaHorario(db, gerencia, { weekday: 0, turno: 'manana', desde: '2026-12-21', horas: de(s.ross, ['08:00', '09:00']) }, LUNES)).toEqual({
        mover: 0, coach: 0, cancelar: 0, crear: 0, desde: '2026-12-21', seQuedan: [], choque: null, soloSeGuarda: false, cerrados: [], diasQueSeQuedan: [],
      });
    });
  });

  describe('las horas nuevas no se enciman con las del otro turno (revisión, I2)', () => {
    const tarde = (desde: string, horas: string[]) => ({ ...ejemplo(desde), horas: de(s.andy, horas) });

    it('con la versión que vale en esa fecha, también cuando solo se guarda', async () => {
      await version(db, { weekday: 0, turno: 'manana', desde: '2026-12-21', horas: ['08:00', '13:30'], coachId: s.ross });
      await expect(vistaPreviaHorario(db, gerencia, tarde('2026-12-28', ['14:00', '19:00']), LUNES)).rejects.toMatchObject({
        message: 'La clase de las 2:00 PM se encimaría con la de la 1:30 PM del turno de la mañana.',
        field: 'horas',
      });
    });

    it('con un cambio del otro turno guardado para después, dice desde cuándo', async () => {
      await version(db, { weekday: 0, turno: 'manana', desde: '2027-01-04', horas: ['08:00', '13:30'], coachId: s.ross });
      await expect(vistaPreviaHorario(db, gerencia, tarde('2026-12-28', ['14:00', '19:00']), LUNES)).rejects.toMatchObject({
        message: 'La clase de las 2:00 PM se encimaría con la de la 1:30 PM del turno de la mañana desde el lun 4 ene.',
        field: 'horas',
      });
    });

    it('al cambiar la mañana, revisa la tarde; si una termina cuando empieza la otra, no se enciman', async () => {
      await expect(
        vistaPreviaHorario(db, gerencia, { weekday: 0, turno: 'manana', desde: '2026-12-28', horas: de(s.ross, ['13:30']), durationMinutes: 60 }, LUNES),
      ).resolves.toMatchObject({ soloSeGuarda: true, choque: null });
      await version(db, { weekday: 0, turno: 'tarde', desde: '2026-12-28', horas: ['14:20', '18:00'], coachId: s.jose });
      await expect(vistaPreviaHorario(db, gerencia, { weekday: 0, turno: 'manana', desde: '2026-12-28', horas: de(s.ross, ['13:30']) }, LUNES)).resolves.toMatchObject({
        soloSeGuarda: true,
      });
      await expect(
        vistaPreviaHorario(db, gerencia, { weekday: 0, turno: 'manana', desde: '2026-12-28', horas: de(s.ross, ['13:30']), durationMinutes: 60 }, LUNES),
      ).rejects.toMatchObject({ message: 'La clase de la 1:30 PM se encimaría con la de las 2:20 PM del turno de la tarde.', field: 'horas' });
    });

    it('en una fecha ya creada, una clase de la mañana con alumnas que no es del horario: el choque la nombra', async () => {
      await db.insert(classSession).values({ localDate: '2026-12-21', startsAt: at('2026-12-21', '13:30'), durationMinutes: 50, coachId: s.studio.coachId, extra: true });
      await reservaDelEquipo('Ana', '2026-12-21', '13:30');
      // La de las 6 PM pasaría a las 2 PM, encima de la extra de la 1:30 PM.
      expect(await vistaPreviaHorario(db, gerencia, tarde('2026-12-21', ['14:00', '19:00', '20:00']), LUNES)).toMatchObject({
        choque:
          'El lun 21 dic la clase de la 1:30 PM ya tiene alumnas y quedaría encimada con la de las 2:00 PM del horario nuevo. Para guardar, primero hay que moverla o cancelarla desde Clases.',
      });
    });
  });

  it('sin duración, la del propio turno; si el turno no tenía horas, la más común del estudio', async () => {
    await version(db, { weekday: 4, turno: 'tarde', desde: '2000-01-01', horas: ['18:00'], coachId: s.jose, durationMinutes: 60 });
    const ven = await loQueVen(db, LUNES);
    const viernes = { weekday: 4, turno: 'tarde' as const, desde: '2026-12-18', horas: de(s.jose, ['18:00', '19:30']) };
    expect((await horario.revisarEntrada(db, viernes, LUNES, ven)).durationMinutes).toBe(60);
    expect((await horario.revisarEntrada(db, { ...viernes, turno: 'manana', horas: de(s.jose, ['09:00']) }, LUNES, ven)).durationMinutes).toBe(50);
    expect(await horario.revisarEntrada(db, { ...viernes, horas: [], durationMinutes: 500 }, LUNES, ven)).toEqual({
      weekday: 4, turno: 'tarde', desde: '2026-12-18', horas: [], durationMinutes: null,
    });
  });

  it('pide «Cambiar el horario y los reformers»', async () => {
    await expect(vistaPreviaHorario(db, await makeEquipo(db, 'recepcion'), ejemplo('2026-12-21'), LUNES)).rejects.toThrow(SIN_PERMISO);
  });
});
