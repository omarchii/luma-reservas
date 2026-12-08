import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, notification, studentNotification, teamMember } from '@/db/schema';
import { cancelClass } from '@/lib/booking/class-cancel';
import { changeClassCoach, moveClass } from '@/lib/booking/class-move';
import { NO_ENCONTRADA } from '@/lib/equipo/acceso';
import { candadoAviso, enterada, leerNoSeEntero, yaSeEntero } from '@/lib/equipo/inicio/no-se-entero';
import { leerTeEsperan } from '@/lib/equipo/inicio/te-esperan';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, fillClass, makeClass, makeStudio, type Filled, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
let cls: string;
let llena: Filled[];
let avisoId: string;
const NOW = at('2026-12-09', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-12-09', '19:00');
  llena = await fillClass(db, cls, at('2026-12-08', '10:00'));
  await cancelClass(db, SISTEMA, { classId: cls }, at('2026-12-09', '09:00'));
  await db.update(studentNotification).set({ deliveredAt: NOW, emailResult: 'apagado', pushResult: 'apagado' }).where(eq(studentNotification.studentId, llena[0].studentId));
  // Solo el de «se canceló»: `book` también le dejó el de «reserva hecha».
  [{ id: avisoId }] = await db.select({ id: studentNotification.id }).from(studentNotification).where(and(eq(studentNotification.studentId, llena[0].studentId), eq(studentNotification.kind, 'clase_cancelada')));
});

describe('la hoja', () => {
  it('trae a la alumna, su teléfono y lo que pasó; no a quien no puede', async () => {
    const r = await leerNoSeEntero(db, await makeEquipo(db, 'recepcion'), { avisoId }, NOW);
    expect(r).toMatchObject({ avisoId, que: 'clase_cancelada', alumna: { id: llena[0].studentId }, clase: { id: cls, time: '19:00', movidaDe: null } });
    expect(r.alumna).toHaveProperty('phone');
    await expect(leerNoSeEntero(db, await makeEquipo(db, 'coach', { coachId: studio.coachId }), { avisoId }, NOW)).rejects.toThrow();
  });

  it('dice lo mismo que la tarjeta: si su último aviso de la clase sí le llegó, ya no hace falta avisarle', async () => {
    const otra = await makeClass(db, studio, '2026-12-10', '09:00');
    const [s] = await fillClass(db, otra, at('2026-12-08', '10:00'));
    await moveClass(db, SISTEMA, { classId: otra, time: '10:00' }, at('2026-12-08', '12:00'));
    await db.update(studentNotification).set({ deliveredAt: NOW, emailResult: 'apagado', pushResult: 'apagado' })
      .where(and(eq(studentNotification.studentId, s.studentId), eq(studentNotification.kind, 'clase_movida')));
    const [{ id: movida }] = await db.select({ id: studentNotification.id }).from(studentNotification)
      .where(and(eq(studentNotification.studentId, s.studentId), eq(studentNotification.kind, 'clase_movida')));
    const rec = await makeEquipo(db, 'recepcion');
    expect(await leerNoSeEntero(db, rec, { avisoId: movida }, NOW)).toMatchObject({ que: 'clase_movida', clase: { time: '10:00', movidaDe: '09:00' } });
    // Después le cambian la coach y ese aviso sí le llega: es el último, la tarjeta se va y la hoja tampoco sale.
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    await changeClassCoach(db, SISTEMA, { classId: otra, coachId: ross.id }, at('2026-12-09', '07:00'));
    await db.update(studentNotification).set({ deliveredAt: NOW, emailResult: 'enviado' })
      .where(and(eq(studentNotification.studentId, s.studentId), eq(studentNotification.kind, 'coach_cambiada')));
    const tarjetas = (await leerTeEsperan(db, rec, NOW)).filter((t) => t.tipo === 'no_se_entero' && t.avisoId === movida);
    expect(tarjetas).toHaveLength(0);
    await expect(leerNoSeEntero(db, rec, { avisoId: movida }, NOW)).rejects.toThrow('Ya no hace falta avisarle.');
    expect(await yaSeEntero(db, rec, { avisoId: movida }, NOW)).toEqual({ hecho: false });
  });

  it('un id que no es de un aviso de clase: ya no hace falta avisarle', async () => {
    const rec = await makeEquipo(db, 'recepcion');
    await expect(leerNoSeEntero(db, rec, { avisoId: 'no-es-uuid' }, NOW)).rejects.toThrow('Ya no hace falta avisarle.');
    const [{ id: reserva }] = await db.select({ id: studentNotification.id }).from(studentNotification)
      .where(and(eq(studentNotification.studentId, llena[0].studentId), eq(studentNotification.kind, 'reserva_hecha')));
    await expect(leerNoSeEntero(db, rec, { avisoId: reserva }, NOW)).rejects.toThrow('Ya no hace falta avisarle.');
  });
});

describe('«Ya se enteró»', () => {
  it('escribe en la bitácora una sola vez y nunca toca el leído de la alumna', async () => {
    const rec = await makeEquipo(db, 'recepcion');
    expect(await yaSeEntero(db, rec, { avisoId }, NOW)).toEqual({ hecho: true });
    expect(await yaSeEntero(db, rec, { avisoId }, NOW)).toEqual({ hecho: false }); // ya estaba quitada: no pasa nada
    const renglones = await db.select().from(auditLog).where(and(eq(auditLog.action, 'aviso.enterada'), eq(auditLog.entityId, avisoId)));
    expect(renglones).toHaveLength(1);
    expect(renglones[0]).toMatchObject({ entity: 'student_notification', actorId: rec.id });
    const [n] = await db.select({ readAt: studentNotification.readAt }).from(studentNotification).where(eq(studentNotification.id, avisoId));
    expect(n.readAt).toBeNull();
    // La tarjeta se va para todo el equipo.
    expect((await leerTeEsperan(db, await makeEquipo(db, 'duena'), NOW)).some((t) => t.tipo === 'no_se_entero')).toBe(false);
  });
  it('sin permiso, error; con la clase ya empezada, no hace nada', async () => {
    await expect(yaSeEntero(db, await makeEquipo(db, 'coach', { coachId: studio.coachId }), { avisoId }, NOW)).rejects.toThrow();
    expect(await yaSeEntero(db, await makeEquipo(db, 'recepcion'), { avisoId }, at('2026-12-09', '19:00'))).toEqual({ hecho: false });
    expect(await db.select().from(auditLog).where(eq(auditLog.action, 'aviso.enterada'))).toHaveLength(0);
  });
});

describe('quien tiene el permiso pero no ve la clase (de otra coach)', () => {
  it('la hoja dice el error, «Ya se enteró» no deja renglón y la tarjeta no sale', async () => {
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    const otra = await makeEquipo(db, 'coach', { coachId: ross.id, permissions: ['clases.ver_propias', 'reservas.alumnas'] });
    await expect(leerNoSeEntero(db, otra, { avisoId }, NOW)).rejects.toThrow(NO_ENCONTRADA);
    await expect(yaSeEntero(db, otra, { avisoId }, NOW)).rejects.toThrow(NO_ENCONTRADA);
    expect(await db.select().from(auditLog).where(eq(auditLog.action, 'aviso.enterada'))).toHaveLength(0);
    expect((await leerTeEsperan(db, otra, NOW)).some((t) => t.tipo === 'no_se_entero')).toBe(false);
  });
});

describe('el id del aviso en mayúsculas', () => {
  it('es el mismo aviso: la hoja sale, el renglón lleva el id en minúsculas y el candado es el mismo', async () => {
    const rec = await makeEquipo(db, 'recepcion');
    const grande = avisoId.toUpperCase();
    expect(candadoAviso(grande)).toBe(candadoAviso(avisoId));
    expect(await leerNoSeEntero(db, rec, { avisoId: grande }, NOW)).toMatchObject({ avisoId });
    expect(await yaSeEntero(db, rec, { avisoId: grande }, NOW)).toEqual({ hecho: true });
    expect(await yaSeEntero(db, rec, { avisoId }, NOW)).toEqual({ hecho: false });
    const renglones = await db.select().from(auditLog).where(eq(auditLog.action, 'aviso.enterada'));
    expect(renglones.map((r) => r.entityId)).toEqual([avisoId]);
  });
});

describe('«Ya lo vi»', () => {
  it('marca leídos todos los avisos propios de esa clase y solo los suyos', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const otra = await makeClass(db, studio, '2026-12-10', '09:00');
    await moveClass(db, SISTEMA, { classId: otra, time: '10:00' }, NOW);
    await moveClass(db, SISTEMA, { classId: otra, time: '11:00' }, NOW);
    const suyos = await db.select({ id: notification.id }).from(notification).where(eq(notification.userId, coach.id));
    expect(suyos.length).toBeGreaterThan(1);
    const otraPersona = await makeEquipo(db, 'duena');
    await expect(enterada(db, otraPersona, { avisoId: suyos[0].id }, NOW)).resolves.toEqual({ hecho: false });
    expect((await db.select().from(notification).where(eq(notification.userId, coach.id))).every((n) => n.readAt === null)).toBe(true);
    expect(await enterada(db, coach, { avisoId: suyos[0].id }, NOW)).toEqual({ hecho: true });
    expect((await db.select().from(notification).where(eq(notification.userId, coach.id))).every((n) => n.readAt !== null)).toBe(true);
  });
});
