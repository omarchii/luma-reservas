import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, studentNotification } from '@/db/schema';
import { markAttendance } from '@/lib/booking/attendance';
import { closeFinishedClasses } from '@/lib/booking/clock';
import { createTestDb, makeMember } from './helpers/db';
import { at, fillClass, makeClass, makeStudio, type Filled } from './helpers/booking';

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

  it('no marca una reserva cancelada', async () => {
    await db.update(booking).set({ status: 'cancelada' }).where(eq(booking.id, llena[0].bookingId));
    await expect(markAttendance(db, equipo, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '07:50'))).rejects.toThrow('Esta reserva ya está cancelada.');
  });
});
