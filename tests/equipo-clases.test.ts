import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, classSession, teamMember } from '@/db/schema';
import { DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { acceso } from '@/lib/equipo/acceso';
import { notices } from '@/lib/booking/notices';
import { cambiarCoach, cancelarClase, cerrarDia, moverClase } from '@/lib/equipo/clases';
import { createTestDb } from './helpers/db';
import { at, fillClass, makeClass, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
let cls: string;
const NOW = at('2026-11-23', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '08:00');
  await fillClass(db, cls, NOW);
});

describe('cancelar y cerrar desde el panel', () => {
  it('Gerencia cancela y queda en la bitácora; Recepción no puede', async () => {
    await expect(cancelarClase(db, await makeEquipo(db, 'recepcion'), { classId: cls }, NOW)).rejects.toThrow('No tienes permiso');
    const r = await cancelarClase(db, await makeEquipo(db, 'duena'), { classId: cls, reason: 'Se fue la luz' }, NOW);
    expect(r.returned).toBe(5);
    expect((await db.select().from(auditLog))[0]).toMatchObject({ action: 'clase.cancelar', entityId: cls, summary: 'Canceló la clase del 25 nov a las 8:00 AM' });
  });

  it('cerrar un día pide el permiso y anota cuántas clases cerró', async () => {
    await makeClass(db, studio, '2026-11-25', '09:00');
    await expect(cerrarDia(db, await makeEquipo(db, 'recepcion'), { date: '2026-11-25' }, NOW)).rejects.toThrow('No tienes permiso');
    const r = await cerrarDia(db, await makeEquipo(db, 'duena'), { date: '2026-11-25' }, NOW);
    expect(r.classes).toHaveLength(2);
    expect((await db.select().from(classSession)).every((c) => c.status === 'cancelada')).toBe(true);
    expect((await db.select().from(auditLog))[0]).toMatchObject({ action: 'dia.cerrar', summary: 'Cerró el día 25 nov (2 clases)' });
  });

  it('cerrar el día es para todo el estudio: una coach con «Cancelar…» pero solo «Ver sus clases» no puede', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId, permissions: ['clases.ver_propias', 'clases.cancelar'] });
    await expect(cerrarDia(db, coach, { date: '2026-11-25' }, NOW)).rejects.toThrow('No tienes permiso');
    expect((await db.select().from(classSession)).every((c) => c.status === 'programada')).toBe(true);
    // La misma coach sí cancela su clase: «Cancelar una clase» le alcanza para las que ve.
    expect((await cancelarClase(db, coach, { classId: cls }, NOW)).returned).toBe(5);
  });

  it('un cierre que falla no deja renglón en la bitácora', async () => {
    const duena = await makeEquipo(db, 'duena');
    await expect(cerrarDia(db, duena, { date: '2026-11-24' }, NOW)).rejects.toThrow('Ese día no tiene clases.');
    await expect(cerrarDia(db, duena, { date: '2026-11-25', classIds: [cls] }, at('2026-11-25', '08:10'))).rejects.toThrow('Alguna de esas clases ya empezó');
    await expect(cerrarDia(db, duena, { date: '2026-02-30' }, NOW)).rejects.toThrow('Revisa la fecha.');
    // También si falla a media transacción: no se cancela nada ni se anota.
    const spy = vi.spyOn(notices, 'claseCancelada').mockImplementation(() => {
      throw new Error('falla a media cancelación');
    });
    try {
      await expect(cerrarDia(db, duena, { date: '2026-11-25' }, NOW)).rejects.toThrow('falla a media cancelación');
    } finally {
      spy.mockRestore();
    }
    expect((await db.select().from(classSession))[0].status).toBe('programada');
    expect(await db.select().from(auditLog)).toHaveLength(0);
  });

  it('mover pide «Mover una clase»: Gerencia mueve y queda en la bitácora; Recepción y quien solo cancela, no', async () => {
    await expect(moverClase(db, await makeEquipo(db, 'recepcion'), { classId: cls, time: '09:00' }, NOW)).rejects.toThrow('No tienes permiso');
    const soloCancela = await makeEquipo(db, 'duena', { permissions: ['clases.ver_todas', 'clases.cancelar'] });
    await expect(moverClase(db, soloCancela, { classId: cls, time: '09:00' }, NOW)).rejects.toThrow('No tienes permiso');
    expect((await moverClase(db, await makeEquipo(db, 'duena'), { classId: cls, time: '09:00' }, NOW)).notified).toBe(5);
    expect((await db.select().from(auditLog))[0]).toMatchObject({ action: 'clase.mover', summary: 'Movió la clase del 25 nov a las 8:00 AM a las 9:00 AM' });
  });

  it('cambiar la coach pide «Cambiar la coach de un día»: con solo ese permiso cambia la coach y no cancela; Recepción no', async () => {
    const [mary] = await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    await expect(cambiarCoach(db, await makeEquipo(db, 'recepcion'), { classId: cls, coachId: mary.id }, NOW)).rejects.toThrow('No tienes permiso');
    const soloCoach = await makeEquipo(db, 'duena', { permissions: ['clases.ver_todas', 'clases.coach'] });
    await expect(cancelarClase(db, soloCoach, { classId: cls }, NOW)).rejects.toThrow('No tienes permiso');
    expect((await cambiarCoach(db, soloCoach, { classId: cls, coachId: mary.id }, NOW)).notified).toBe(5);
    expect((await db.select().from(auditLog))[0]).toMatchObject({ action: 'clase.coach', entityId: cls, summary: 'Cambió la coach de la clase del 25 nov a las 8:00 AM (de Gaby a Mary Tere)' });
  });

  it('al cambiar la coach, la de antes deja de ver la clase (y su salud y lista) y la nueva la gana', async () => {
    const [mary] = await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    const gaby = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const nueva = await makeEquipo(db, 'coach', { coachId: mary.id });
    await cambiarCoach(db, await makeEquipo(db, 'duena'), { classId: cls, coachId: mary.id }, NOW);
    const [c] = await db.select().from(classSession).where(eq(classSession.id, cls));
    const enLista = at('2026-11-25', '07:45');
    expect(acceso(gaby, c, enLista, DEFAULT_BOOKING_RULES)).toMatchObject({ ver: false, salud: false, pasarLista: false });
    expect(acceso(nueva, c, enLista, DEFAULT_BOOKING_RULES)).toMatchObject({ ver: true, esSuya: true, salud: true, pasarLista: true });
  });

  it('un cambio de coach que falla no deja renglón en la bitácora', async () => {
    await expect(cambiarCoach(db, await makeEquipo(db, 'duena'), { classId: cls, coachId: studio.coachId }, NOW)).rejects.toThrow('Ya es su coach.');
    expect(await db.select().from(auditLog)).toHaveLength(0);
  });
});
