import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { classSession } from '@/db/schema';
import { abrirClase } from '@/lib/booking/clase-extra';
import { changeClassCoach } from '@/lib/booking/class-move';
import { cerrarDia, reabrirDia } from '@/lib/equipo/clases';
import type { Equipo } from '@/lib/equipo/acceso';
import { guardarHorario, leerHorario } from '@/lib/equipo/horario';
import { memoryStorage } from '@/lib/photos/storage';
import { createTestDb } from './helpers/db';
import { SISTEMA, at } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';
import { LUNES, claseEn, de, semanaDePrueba, type Semana } from './helpers/horario';

/* A quién le tocaba cada clase (spec del pago a coaches, §3): la llena la base al crearla y solo la cambia un horario nuevo. */

/** Un lunes creado que las alumnas aún no ven: el horario nuevo sí lo toca. */
const L21 = '2026-12-21';

let db: Db;
let s: Semana;
let gerencia: Equipo;
beforeEach(async () => {
  db = await createTestDb();
  s = await semanaDePrueba(db);
  gerencia = await makeEquipo(db, 'duena');
});

const deQuien = async (fecha: string, hora: string) => {
  const c = await claseEn(db, fecha, hora);
  return { da: c.coachId, titular: c.coachTitularId };
};
const nuevoHorario = async (coachId: string, horas: string[]) => {
  const { turnos } = await leerHorario(db, gerencia, LUNES, { storage: memoryStorage() });
  const { marca } = turnos.find((t) => t.weekday === 0 && t.turno === 'tarde')!;
  return guardarHorario(db, gerencia, { weekday: 0, turno: 'tarde', desde: L21, horas: de(coachId, horas), marca }, LUNES);
};

describe('al crear la clase, la titular es quien la da', () => {
  it('las del reloj', async () => {
    const todas = await db.select().from(classSession);
    expect(todas.length).toBeGreaterThan(0);
    for (const c of todas) expect(c.coachTitularId).toBe(c.coachId);
  });

  it('una clase extra', async () => {
    await abrirClase(db, SISTEMA, { date: L21, time: '21:00', coachId: s.andy }, LUNES);
    expect(await deQuien(L21, '21:00')).toEqual({ da: s.andy, titular: s.andy });
  });

  it('un insert directo, con o sin titular', async () => {
    const [sin] = await db.insert(classSession).values({ localDate: '2026-12-25', startsAt: at('2026-12-25', '09:00'), durationMinutes: 50, coachId: s.ross }).returning();
    expect(sin.coachTitularId).toBe(s.ross);
    const [con] = await db
      .insert(classSession)
      .values({ localDate: '2026-12-25', startsAt: at('2026-12-25', '10:00'), durationMinutes: 50, coachId: s.ross, coachTitularId: s.jose })
      .returning();
    expect(con.coachTitularId).toBe(s.jose);
  });

  it('las que crea un horario nuevo, también en un día cerrado', async () => {
    await cerrarDia(db, gerencia, { date: L21 }, LUNES);
    await nuevoHorario(s.andy, ['17:00', '18:00', '19:00', '20:00']);
    const delDia = await db.select().from(classSession).where(eq(classSession.localDate, L21));
    expect(delDia.filter((c) => c.coachId === s.andy)).toHaveLength(4);
    for (const c of delDia) expect(c.coachTitularId).toBe(c.coachId);
  });
});

describe('cambiar quién la da', () => {
  it('desde Clases cambia solo quien la da; de vuelta con su coach, las dos quedan iguales', async () => {
    const { id } = await claseEn(db, L21, '18:00');
    await changeClassCoach(db, SISTEMA, { classId: id, coachId: s.ross }, LUNES);
    expect(await deQuien(L21, '18:00')).toEqual({ da: s.ross, titular: s.jose });
    await changeClassCoach(db, SISTEMA, { classId: id, coachId: s.andy }, LUNES);
    expect(await deQuien(L21, '18:00')).toEqual({ da: s.andy, titular: s.jose });
    await changeClassCoach(db, SISTEMA, { classId: id, coachId: s.jose }, LUNES);
    expect(await deQuien(L21, '18:00')).toEqual({ da: s.jose, titular: s.jose });
  });

  it('un horario nuevo cambia las dos: la que se queda a su hora, la que se mueve y la que crea', async () => {
    const seis = (await claseEn(db, L21, '18:00')).id;
    const r = await nuevoHorario(s.andy, ['17:00', '19:00', '20:00', '21:00']);
    expect(r.cambios).toEqual({ mover: 1, coach: 3, cancelar: 0, crear: 1 });
    expect((await claseEn(db, L21, '17:00')).id).toBe(seis);
    for (const hora of ['17:00', '19:00', '20:00', '21:00']) expect(await deQuien(L21, hora)).toEqual({ da: s.andy, titular: s.andy });
    // La del 14 es de antes del horario nuevo: sigue con José.
    expect(await deQuien('2026-12-14', '18:00')).toEqual({ da: s.jose, titular: s.jose });
  });

  it('un horario nuevo no toca una suplencia ya puesta a mano', async () => {
    const { id } = await claseEn(db, L21, '18:00');
    await changeClassCoach(db, SISTEMA, { classId: id, coachId: s.ross }, LUNES);
    await nuevoHorario(s.andy, ['19:00', '20:00']);
    expect(await deQuien(L21, '18:00')).toEqual({ da: s.ross, titular: s.jose });
    expect(await deQuien(L21, '19:00')).toEqual({ da: s.andy, titular: s.andy });
  });

  it('tampoco si el horario nuevo trae a la suplente a esa misma hora, ni con el día cerrado', async () => {
    const { id } = await claseEn(db, L21, '18:00');
    await changeClassCoach(db, SISTEMA, { classId: id, coachId: s.ross }, LUNES);
    await nuevoHorario(s.ross, ['18:00', '19:00', '20:00']);
    expect(await deQuien(L21, '18:00')).toEqual({ da: s.ross, titular: s.jose });
    expect(await deQuien(L21, '19:00')).toEqual({ da: s.ross, titular: s.ross });
    await cerrarDia(db, gerencia, { date: L21 }, LUNES);
    await nuevoHorario(s.ross, ['18:00', '19:00']);
    expect(await deQuien(L21, '18:00')).toEqual({ da: s.ross, titular: s.jose });
  });

  it('cerrar el día y volver a abrirlo conserva a la suplente y a la titular', async () => {
    const { id } = await claseEn(db, L21, '18:00');
    await changeClassCoach(db, SISTEMA, { classId: id, coachId: s.ross }, LUNES);
    await cerrarDia(db, gerencia, { date: L21 }, LUNES);
    expect((await claseEn(db, L21, '18:00')).status).toBe('cancelada');
    await reabrirDia(db, gerencia, { date: L21, parte: 'dia' }, LUNES);
    expect(await claseEn(db, L21, '18:00')).toMatchObject({ id, status: 'programada', coachId: s.ross, coachTitularId: s.jose });
    expect(await deQuien(L21, '19:00')).toEqual({ da: s.jose, titular: s.jose });
  });
});

describe('una titular vieja que dejó la versión anterior de la app', () => {
  // Con la base ya migrada (durante el despliegue o al regresar de versión), la versión anterior guarda un horario y
  // escribe solo `coach_id`: la titular se queda en la de antes sin que nadie haya puesto suplente (sin `ajustada_at`).
  beforeEach(async () => {
    await nuevoHorario(s.andy, ['18:00', '19:00', '20:00']);
    await db.update(classSession).set({ coachTitularId: s.jose }).where(eq(classSession.localDate, L21));
    expect(await claseEn(db, L21, '18:00')).toMatchObject({ coachId: s.andy, coachTitularId: s.jose, ajustadaAt: null });
  });

  it('el siguiente horario la corrige: en la que se queda igual y en la que se mueve', async () => {
    const r = await nuevoHorario(s.andy, ['17:00', '19:00', '20:00', '21:00']);
    expect(r.cambios).toEqual({ mover: 1, coach: 0, cancelar: 0, crear: 1 });
    for (const hora of ['17:00', '19:00', '20:00', '21:00']) expect(await deQuien(L21, hora)).toEqual({ da: s.andy, titular: s.andy });
  });

  it('también en una hora cerrada sola que se queda con su renglón nuevo', async () => {
    const { id } = await claseEn(db, L21, '18:00');
    await cerrarDia(db, gerencia, { date: L21, classIds: [id] }, LUNES);
    await nuevoHorario(s.andy, ['18:00', '19:00']);
    expect(await claseEn(db, L21, '18:00')).toMatchObject({ id, status: 'cancelada', cancelOrigen: 'dia', coachId: s.andy, coachTitularId: s.andy });
  });

  it('y con el turno cerrado entero', async () => {
    const { id } = await claseEn(db, L21, '18:00');
    await cerrarDia(db, gerencia, { date: L21 }, LUNES);
    await nuevoHorario(s.andy, ['18:00', '19:00']);
    expect(await claseEn(db, L21, '18:00')).toMatchObject({ id, status: 'cancelada', cancelOrigen: 'dia', coachId: s.andy, coachTitularId: s.andy });
  });
});
