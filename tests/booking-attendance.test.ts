import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, studentNotification } from '@/db/schema';
import { loadClase } from '@/lib/alumna/clase';
import { loadMisClases } from '@/lib/alumna/mis-clases';
import { markAttendance } from '@/lib/booking/attendance';
import { YA_LLEGASTE, cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { balanceOf } from '@/lib/booking/core';
import { closeFinishedClasses } from '@/lib/booking/clock';
import { createTestDb, makeMember } from './helpers/db';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudio, type Filled } from './helpers/booking';

let db: Db;
let cls: string;
let llena: Filled[];
let equipo: { kind: 'equipo'; id: string };
beforeEach(async () => {
  db = await createTestDb();
  const studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '08:00');
  llena = await fillClass(db, cls, at('2026-11-23', '10:00'));
  equipo = { kind: 'equipo', id: (await makeMember(db, { role: 'coach', permissions: [] })).id }; // sin permisos: no hace falta syncCatalog
});
const estado = async (id: string) => (await db.select().from(booking).where(eq(booking.id, id)))[0];

describe('pasar lista', () => {
  it('antes del cierre solo anota; al cerrar, la falta queda falta y lo demás tomada', async () => {
    await markAttendance(db, equipo, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '07:50'));
    await markAttendance(db, equipo, { bookingId: llena[1].bookingId, mark: 'falta' }, at('2026-11-25', '08:05'));
    expect(await estado(llena[0].bookingId)).toMatchObject({ status: 'reservada', attendance: 'llego', attendanceBy: equipo.id });
    expect(await estado(llena[1].bookingId)).toMatchObject({ status: 'reservada', attendance: 'falta' });
    await closeFinishedClasses(db, at('2026-11-25', '09:00'));
    expect((await estado(llena[0].bookingId)).status).toBe('tomada');
    expect((await estado(llena[1].bookingId)).status).toBe('falta');
    expect((await estado(llena[2].bookingId)).status).toBe('tomada'); // sin marcar
    const metas = (await db.select().from(studentNotification)).filter((n) => n.kind === 'meta');
    expect(metas.map((m) => m.studentId).sort()).toEqual([llena[0], llena[2], llena[3], llena[4]].map((l) => l.studentId).sort());
  });

  it('después del cierre, corregir cambia el estado; de falta a llegó revisa las metas', async () => {
    await markAttendance(db, equipo, { bookingId: llena[1].bookingId, mark: 'falta' }, at('2026-11-25', '08:05'));
    await closeFinishedClasses(db, at('2026-11-25', '09:00'));
    await markAttendance(db, equipo, { bookingId: llena[1].bookingId, mark: 'llego' }, at('2026-11-25', '10:00'));
    expect(await estado(llena[1].bookingId)).toMatchObject({ status: 'tomada', attendance: 'llego' });
    const meta = (await db.select().from(studentNotification)).filter((n) => n.kind === 'meta' && n.studentId === llena[1].studentId);
    expect(meta).toHaveLength(1);
    await markAttendance(db, equipo, { bookingId: llena[2].bookingId, mark: 'falta' }, at('2026-11-25', '10:00'));
    expect((await estado(llena[2].bookingId)).status).toBe('falta');
    await markAttendance(db, equipo, { bookingId: llena[2].bookingId, mark: 'sin_marcar' }, at('2026-11-25', '10:01'));
    expect(await estado(llena[2].bookingId)).toMatchObject({ status: 'tomada', attendance: null, attendanceAt: null, attendanceBy: null });
  });

  it('dice si la clase ya estaba cerrada (para la bitácora)', async () => {
    expect((await markAttendance(db, equipo, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '07:50'))).cerrada).toBe(false);
    await closeFinishedClasses(db, at('2026-11-25', '09:00'));
    expect((await markAttendance(db, equipo, { bookingId: llena[0].bookingId, mark: 'falta' }, at('2026-11-25', '10:00'))).cerrada).toBe(true);
  });

  it('de tomada a falta tras el cierre: el saldo no cambia, el aviso de meta sigue y al volver a llegó sigue habiendo uno', async () => {
    await closeFinishedClasses(db, at('2026-11-25', '09:00'));
    const pkg = (await estado(llena[0].bookingId)).packageId;
    const saldo = await balanceOf(db, pkg);
    const metas = async () => (await db.select().from(studentNotification)).filter((n) => n.kind === 'meta' && n.studentId === llena[0].studentId);
    expect(await metas()).toHaveLength(1);
    await markAttendance(db, equipo, { bookingId: llena[0].bookingId, mark: 'falta' }, at('2026-11-25', '10:00'));
    expect((await estado(llena[0].bookingId)).status).toBe('falta');
    expect(await balanceOf(db, pkg)).toBe(saldo);
    expect(await metas()).toHaveLength(1);
    await markAttendance(db, equipo, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '10:05'));
    expect((await estado(llena[0].bookingId)).status).toBe('tomada');
    expect(await balanceOf(db, pkg)).toBe(saldo);
    expect(await metas()).toHaveLength(1);
  });

  it('tras el cierre, la misma marca no escribe nada', async () => {
    await markAttendance(db, equipo, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '07:50'));
    await closeFinishedClasses(db, at('2026-11-25', '09:00'));
    const antes = await estado(llena[0].bookingId);
    const r = await markAttendance(db, equipo, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '10:00'));
    expect(r).toMatchObject({ status: 'tomada', attendance: 'llego', cerrada: true, cambio: false });
    expect(await estado(llena[0].bookingId)).toEqual(antes);
  });

  it('lo que ve la alumna no cambia al marcar falta antes del cierre (decisión 2)', async () => {
    const now = at('2026-11-25', '08:10');
    const storage = { url: (k: string) => k };
    const antes = [await loadMisClases(db, llena[1].studentId, now), await loadClase(db, cls, llena[1].studentId, now, { storage })];
    await markAttendance(db, equipo, { bookingId: llena[1].bookingId, mark: 'falta' }, at('2026-11-25', '08:05'));
    expect([await loadMisClases(db, llena[1].studentId, now), await loadClase(db, cls, llena[1].studentId, now, { storage })]).toEqual(antes);
  });

  it('una reserva que no existe o un id que no es de reserva', async () => {
    await expect(markAttendance(db, equipo, { bookingId: randomUUID(), mark: 'llego' }, at('2026-11-25', '07:50'))).rejects.toThrow('No encontramos esa reserva.');
    await expect(markAttendance(db, equipo, { bookingId: 'x', mark: 'llego' }, at('2026-11-25', '07:50'))).rejects.toThrow('No encontramos esa reserva.');
  });

  it('al cancelar una reserva marcada se quita la marca con su hora y quién la puso', async () => {
    await markAttendance(db, equipo, { bookingId: llena[0].bookingId, mark: 'falta' }, at('2026-11-25', '07:40'));
    await cancelBooking(db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId, expected: 'tarde' }, at('2026-11-25', '07:45'));
    expect(await estado(llena[0].bookingId)).toMatchObject({ status: 'cancelada_tarde', attendance: null, attendanceAt: null, attendanceBy: null });
  });

  it('marcada como que llegó, ella tampoco la cancela desde su app (decisión del 2026-12-08); desmarcada, sí', async () => {
    const { studentId, bookingId } = llena[0];
    await markAttendance(db, equipo, { bookingId, mark: 'llego' }, at('2026-11-25', '07:40'));
    await expect(cancelBooking(db, alumna(studentId), { studentId, bookingId, expected: 'tarde' }, at('2026-11-25', '07:45'))).rejects.toThrow(YA_LLEGASTE);
    expect(await estado(bookingId)).toMatchObject({ status: 'reservada', attendance: 'llego' });
    await markAttendance(db, equipo, { bookingId, mark: 'sin_marcar' }, at('2026-11-25', '07:46'));
    expect(await cancelBooking(db, alumna(studentId), { studentId, bookingId, expected: 'tarde' }, at('2026-11-25', '07:47'))).toEqual({ kind: 'tarde' });
  });

  it('al cancelar la clase se quitan las marcas', async () => {
    await markAttendance(db, equipo, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '07:40'));
    await cancelClass(db, SISTEMA, { classId: cls }, at('2026-11-25', '07:45'));
    expect(await estado(llena[0].bookingId)).toMatchObject({ status: 'cancelada', attendance: null, attendanceAt: null, attendanceBy: null });
  });

  it('no marca una reserva cancelada', async () => {
    await db.update(booking).set({ status: 'cancelada' }).where(eq(booking.id, llena[0].bookingId));
    await expect(markAttendance(db, equipo, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '07:50'))).rejects.toThrow('Esta reserva ya está cancelada.');
  });
});
