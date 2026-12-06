import { eq, sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, booking, classSession, studentNotification, teamMember } from '@/db/schema';
import { closeFinishedClasses } from '@/lib/booking/clock';
import { pasarLista } from '@/lib/equipo/lista';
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

/** Hace fallar cualquier renglón nuevo de la bitácora (la base de prueba es de cada caso). */
const sinBitacora = () => db.execute(sql`alter table audit_log add constraint sin_bitacora check (false)`);

/** Entre la lectura del servicio y el candado de la clase, otra persona cambia la clase (como en `equipo-lista`). */
function antesDelCandado(cambio: () => Promise<unknown>) {
  const original = db.transaction.bind(db);
  return vi.spyOn(db, 'transaction').mockImplementationOnce((async (fn: Parameters<Db['transaction']>[0]) => {
    await cambio();
    return original(fn);
  }) as Db['transaction']);
}

describe('la bitácora va en la misma transacción (revisión final, importante 1)', () => {
  const clase = async () => (await db.select().from(classSession).where(eq(classSession.id, cls)))[0];
  const enPie = async () => (await db.select().from(booking).where(eq(booking.classId, cls))).filter((b) => b.status === 'reservada').length;

  it('si no se puede escribir la bitácora, cancelar no cancela nada ni avisa', async () => {
    await sinBitacora();
    await expect(cancelarClase(db, await makeEquipo(db, 'duena'), { classId: cls }, NOW)).rejects.toThrow();
    expect((await clase()).status).toBe('programada');
    expect(await enPie()).toBe(5);
    expect((await db.select().from(studentNotification)).filter((n) => n.kind === 'clase_cancelada')).toHaveLength(0);
  });

  it('si no se puede escribir la bitácora, cerrar el día no cierra nada', async () => {
    const duena = await makeEquipo(db, 'duena');
    await sinBitacora();
    await expect(cerrarDia(db, duena, { date: '2026-11-25' }, NOW)).rejects.toThrow();
    expect((await clase()).status).toBe('programada');
    expect(await enPie()).toBe(5);
  });

  it('si no se puede escribir la bitácora, mover no mueve ni avisa', async () => {
    const duena = await makeEquipo(db, 'duena');
    await sinBitacora();
    await expect(moverClase(db, duena, { classId: cls, time: '09:00' }, NOW)).rejects.toThrow();
    expect(await clase()).toMatchObject({ startsAt: at('2026-11-25', '08:00'), movedAt: null });
    expect((await db.select().from(studentNotification)).filter((n) => n.kind === 'clase_movida')).toHaveLength(0);
  });

  it('si no se puede escribir la bitácora, la coach no cambia ni se avisa', async () => {
    const [mary] = await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    const duena = await makeEquipo(db, 'duena');
    await sinBitacora();
    await expect(cambiarCoach(db, duena, { classId: cls, coachId: mary.id }, NOW)).rejects.toThrow();
    expect((await clase()).coachId).toBe(studio.coachId);
    expect((await db.select().from(studentNotification)).filter((n) => n.kind === 'coach_cambiada')).toHaveLength(0);
  });

  it('si no se puede escribir la bitácora, la corrección de la lista no se guarda', async () => {
    const duena = await makeEquipo(db, 'duena');
    const [b] = await db.select().from(booking).where(eq(booking.classId, cls));
    await closeFinishedClasses(db, at('2026-11-25', '09:00'));
    await sinBitacora();
    await expect(pasarLista(db, duena, { bookingId: b.id, mark: 'falta' }, at('2026-11-25', '12:00'))).rejects.toThrow();
    expect((await db.select().from(booking).where(eq(booking.id, b.id)))[0]).toMatchObject({ status: 'tomada', attendance: null });
  });

  it('«de antes» sale de la clase bloqueada: si otra persona la movió entre la lectura y el candado, dice su hora de entonces', async () => {
    const duena = await makeEquipo(db, 'duena');
    const spy = antesDelCandado(() => db.update(classSession).set({ startsAt: at('2026-11-25', '08:30') }).where(eq(classSession.id, cls)));
    try {
      await moverClase(db, duena, { classId: cls, time: '09:00' }, NOW);
    } finally {
      spy.mockRestore();
    }
    expect((await db.select().from(auditLog))[0]).toMatchObject({ summary: 'Movió la clase del 25 nov a las 8:30 AM a las 9:00 AM' });
  });

  it('«de X a Y» de la coach sale de la clase bloqueada: si otra persona la cambió entre la lectura y el candado, nombra a esa', async () => {
    const [mary] = await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 3 }).returning();
    const duena = await makeEquipo(db, 'duena');
    const spy = antesDelCandado(() => db.update(classSession).set({ coachId: mary.id }).where(eq(classSession.id, cls)));
    try {
      await cambiarCoach(db, duena, { classId: cls, coachId: ross.id }, NOW);
    } finally {
      spy.mockRestore();
    }
    expect((await db.select().from(auditLog))[0]).toMatchObject({ summary: 'Cambió la coach de la clase del 25 nov a las 8:00 AM (de Mary Tere a Ross)' });
  });
});
