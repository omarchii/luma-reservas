import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, booking, classSession, teamMember } from '@/db/schema';
import { cancelClass } from '@/lib/booking/class-cancel';
import { closeFinishedClasses } from '@/lib/booking/clock';
import { pasarLista } from '@/lib/equipo/lista';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, fillClass, makeClass, makeStudio, type Filled, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
let cls: string;
let llena: Filled[];
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '08:00');
  llena = await fillClass(db, cls, at('2026-11-23', '10:00'));
});

describe('pasar lista desde el panel', () => {
  it('la coach de la clase marca; no queda en la bitácora', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await pasarLista(db, coach, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '07:45'));
    expect((await db.select().from(booking).where(eq(booking.id, llena[0].bookingId)))[0].attendance).toBe('llego');
    expect(await db.select().from(auditLog)).toHaveLength(0);
  });

  it('muy temprano, le dice desde qué hora', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await expect(pasarLista(db, coach, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '07:00'))).rejects.toThrow('Podrás pasar lista desde las 7:30 AM.');
  });

  it('Recepción no marca; una coach que no da esa clase ni la ve', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(pasarLista(db, recepcion, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '08:00'))).rejects.toThrow('No tienes permiso');
    const otra = await makeEquipo(db, 'coach');
    await expect(pasarLista(db, otra, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '08:00'))).rejects.toThrow('No encontramos esa reserva.');
  });

  it('12: en su clase cancelada, a esa coach se le dice primero que el estudio la canceló (revisión de los arreglos)', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId, permissions: ['lista.pasar'] });
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, cls));
    await expect(pasarLista(db, coach, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '08:00'))).rejects.toThrow('El estudio canceló esta clase.');
  });

  it('la coach cambia una marca después del cierre, el mismo día: cambia el estado y queda en la bitácora (decisión 14)', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await pasarLista(db, coach, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '08:00'));
    await closeFinishedClasses(db, at('2026-11-25', '09:00'));
    expect(await db.select().from(auditLog)).toHaveLength(0);
    await pasarLista(db, coach, { bookingId: llena[0].bookingId, mark: 'falta' }, at('2026-11-25', '13:00'));
    expect((await db.select().from(booking).where(eq(booking.id, llena[0].bookingId)))[0].status).toBe('falta');
    const [a] = await db.select().from(auditLog);
    expect(a).toMatchObject({ action: 'lista.corregir', actorId: coach.id, summary: 'Corrigió la lista de la clase del 25 nov a las 8:00 AM' });
  });

  it('Gerencia corrige cuando terminó, y queda en la bitácora sin el nombre de la alumna', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await expect(pasarLista(db, gerencia, { bookingId: llena[0].bookingId, mark: 'falta' }, at('2026-11-25', '08:10'))).rejects.toThrow('Podrás corregirla cuando termine la clase.');
    await closeFinishedClasses(db, at('2026-11-25', '09:00'));
    await pasarLista(db, gerencia, { bookingId: llena[0].bookingId, mark: 'falta' }, at('2026-11-25', '12:00'));
    const [a] = await db.select().from(auditLog);
    expect(a).toMatchObject({ action: 'lista.corregir', entity: 'clase', entityId: cls, summary: 'Corrigió la lista de la clase del 25 nov a las 8:00 AM' });
  });

  it('con la clase cancelada, lo dice antes que cualquier otra cosa', async () => {
    await cancelClass(db, SISTEMA, { classId: cls }, at('2026-11-25', '06:00'));
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await expect(pasarLista(db, coach, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '07:00'))).rejects.toThrow('El estudio canceló esta clase.');
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(pasarLista(db, recepcion, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '08:00'))).rejects.toThrow('El estudio canceló esta clase.');
  });

  it('una reserva que no existe o un id que no es de reserva', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await expect(pasarLista(db, coach, { bookingId: randomUUID(), mark: 'llego' }, at('2026-11-25', '08:00'))).rejects.toThrow('No encontramos esa reserva.');
    await expect(pasarLista(db, coach, { bookingId: 'x', mark: 'llego' }, at('2026-11-25', '08:00'))).rejects.toThrow('No encontramos esa reserva.');
  });

  it('Gerencia corrige entre la hora de fin y el cierre del reloj: queda reservada, se anota y el reloj aplica la marca', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await pasarLista(db, gerencia, { bookingId: llena[0].bookingId, mark: 'falta' }, at('2026-11-25', '08:55'));
    expect((await db.select().from(booking).where(eq(booking.id, llena[0].bookingId)))[0]).toMatchObject({ status: 'reservada', attendance: 'falta' });
    expect(await db.select().from(auditLog)).toHaveLength(1);
    await closeFinishedClasses(db, at('2026-11-25', '09:00'));
    expect((await db.select().from(booking).where(eq(booking.id, llena[0].bookingId)))[0].status).toBe('falta');
  });

  it('la coach pone «sin marcar» después del cierre, el mismo día: pasa a tomada y se anota', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await pasarLista(db, coach, { bookingId: llena[0].bookingId, mark: 'falta' }, at('2026-11-25', '08:00'));
    await closeFinishedClasses(db, at('2026-11-25', '09:00'));
    await pasarLista(db, coach, { bookingId: llena[0].bookingId, mark: 'sin_marcar' }, at('2026-11-25', '13:00'));
    expect((await db.select().from(booking).where(eq(booking.id, llena[0].bookingId)))[0]).toMatchObject({ status: 'tomada', attendance: null });
    expect(await db.select().from(auditLog)).toHaveLength(1);
  });

  it('tras el cierre, la misma marca no se anota', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await pasarLista(db, coach, { bookingId: llena[0].bookingId, mark: 'falta' }, at('2026-11-25', '08:00'));
    await closeFinishedClasses(db, at('2026-11-25', '09:00'));
    expect(await pasarLista(db, coach, { bookingId: llena[0].bookingId, mark: 'falta' }, at('2026-11-25', '13:00'))).toEqual({ status: 'falta', attendance: 'falta' });
    const gerencia = await makeEquipo(db, 'duena');
    await pasarLista(db, gerencia, { bookingId: llena[0].bookingId, mark: 'falta' }, at('2026-11-26', '10:00'));
    expect(await db.select().from(auditLog)).toHaveLength(0);
  });

  it('al día siguiente la coach ya no marca', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await expect(pasarLista(db, coach, { bookingId: llena[0].bookingId, mark: 'falta' }, at('2026-11-26', '08:00'))).rejects.toThrow('Esta lista ya solo la corrige Gerencia.');
  });

  it('si le cambian la coach entre que lee y marca, la de antes ya no marca («Esta clase ya no es tuya.»); Gerencia corrige igual', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const [mary] = await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    // Entre la lectura de `pasarLista` y el candado de la clase, otra persona cambia la coach.
    const original = db.transaction.bind(db);
    const spy = vi.spyOn(db, 'transaction').mockImplementationOnce((async (fn: Parameters<Db['transaction']>[0]) => {
      await db.update(classSession).set({ coachId: mary.id }).where(eq(classSession.id, cls));
      return original(fn);
    }) as Db['transaction']);
    try {
      await expect(pasarLista(db, coach, { bookingId: llena[0].bookingId, mark: 'falta' }, at('2026-11-25', '07:45'))).rejects.toThrow('Esta clase ya no es tuya.');
    } finally {
      spy.mockRestore();
    }
    expect((await db.select().from(booking).where(eq(booking.id, llena[0].bookingId)))[0].attendance).toBeNull();
    // Gerencia corrige con la clase terminada, sin importar quién la da.
    await pasarLista(db, await makeEquipo(db, 'duena'), { bookingId: llena[0].bookingId, mark: 'falta' }, at('2026-11-25', '09:00'));
    expect((await db.select().from(booking).where(eq(booking.id, llena[0].bookingId)))[0].attendance).toBe('falta');
  });

  it('si la movieron más tarde entre que lee y marca, le dice desde qué hora (no «No tienes permiso»)', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const original = db.transaction.bind(db);
    const spy = vi.spyOn(db, 'transaction').mockImplementationOnce((async (fn: Parameters<Db['transaction']>[0]) => {
      await db.update(classSession).set({ startsAt: at('2026-11-25', '10:00') }).where(eq(classSession.id, cls));
      return original(fn);
    }) as Db['transaction']);
    try {
      await expect(pasarLista(db, coach, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '07:45'))).rejects.toThrow('Podrás pasar lista desde las 9:30 AM.');
    } finally {
      spy.mockRestore();
    }
    expect((await db.select().from(booking).where(eq(booking.id, llena[0].bookingId)))[0].attendance).toBeNull();
  });
});

describe('casos de Fable del panel (12, 15 y 16)', () => {
  it('12: a quien tiene «Pasar lista» pero no da la clase se le dice la verdad', async () => {
    const recepcion = await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas', 'lista.pasar'] });
    await expect(pasarLista(db, recepcion, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '08:00'))).rejects.toThrow('Solo la coach de la clase pasa lista.');
    // Gerencia antes de que termine sigue oyendo cuándo puede corregir (tiene «Corregir una lista»).
    await expect(pasarLista(db, await makeEquipo(db, 'duena'), { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '08:00'))).rejects.toThrow('Podrás corregirla cuando termine la clase.');
  });

  it('12: la coach con «Pasar lista» pero sin «Ver sus clases»: le falta ese permiso (no «No encontramos esa reserva.»)', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId, permissions: ['lista.pasar'] });
    await expect(pasarLista(db, coach, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '08:00'))).rejects.toThrow(
      'Para pasar lista te falta el permiso «Ver sus clases». Pídele acceso a gerencia.',
    );
    // Si no es su clase, sigue sin existir para ella.
    const otra = await makeEquipo(db, 'coach', { permissions: ['lista.pasar'] });
    await expect(pasarLista(db, otra, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '08:00'))).rejects.toThrow('No encontramos esa reserva.');
  });

  it('15: la misma marca entre el fin de la clase y el cierre del reloj no se escribe ni se anota', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await pasarLista(db, gerencia, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '08:52'));
    const antes = (await db.select().from(booking).where(eq(booking.id, llena[0].bookingId)))[0];
    expect(await pasarLista(db, gerencia, { bookingId: llena[0].bookingId, mark: 'llego' }, at('2026-11-25', '08:55'))).toEqual({ status: 'reservada', attendance: 'llego' });
    const despues = (await db.select().from(booking).where(eq(booking.id, llena[0].bookingId)))[0];
    expect(despues.attendanceAt).toEqual(antes.attendanceAt);
    expect(despues.updatedAt).toEqual(antes.updatedAt);
    expect(await db.select().from(auditLog)).toHaveLength(1);
    // La coach, antes de que termine: tampoco reescribe la hora de la marca.
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await pasarLista(db, coach, { bookingId: llena[1].bookingId, mark: 'falta' }, at('2026-11-25', '08:00'));
    await pasarLista(db, coach, { bookingId: llena[1].bookingId, mark: 'falta' }, at('2026-11-25', '08:05'));
    expect((await db.select().from(booking).where(eq(booking.id, llena[1].bookingId)))[0].attendanceAt).toEqual(at('2026-11-25', '08:00'));
  });

  it('16: «Podrás pasar lista desde…» dice el día cuando no es hoy', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const marcar = (now: Date) => pasarLista(db, coach, { bookingId: llena[0].bookingId, mark: 'llego' }, now);
    await expect(marcar(at('2026-11-24', '09:00'))).rejects.toThrow('Podrás pasar lista desde mañana a las 7:30 AM.');
    await expect(marcar(at('2026-11-22', '09:00'))).rejects.toThrow('Podrás pasar lista desde el mié 25 nov a las 7:30 AM.');
    // Una clase a las 00:15 abre su lista a las 11:45 PM del día anterior: el día es el de la hora en que abre.
    const madrugada = await makeClass(db, studio, '2026-11-27', '00:15');
    const [r] = await fillClass(db, madrugada, at('2026-11-23', '10:00'));
    await expect(pasarLista(db, coach, { bookingId: r.bookingId, mark: 'llego' }, at('2026-11-26', '09:00'))).rejects.toThrow('Podrás pasar lista desde las 11:45 PM.');
  });
});
