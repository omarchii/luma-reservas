import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, classSession } from '@/db/schema';
import { notices } from '@/lib/booking/notices';
import { cancelarClase, cerrarDia, moverClase } from '@/lib/equipo/clases';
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
});
