import { and, eq, inArray, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { auditLog, classSession, student, studentNotification, teamMember, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { NoCreditError, balanceOf } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { TODAVIA_HAY_LUGAR, joinWaitlist } from '@/lib/booking/waitlist';
import { NO_ENCONTRADA, SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { anotarEnListaPorAlumna } from '@/lib/equipo/reservas';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { makeEquipo } from '../helpers/equipo';
import { invariantesReservas } from '../helpers/invariantes-reservas';
import { startRealPostgres } from './helpers';
import { holdClass, holdStudent, overlapTools, reason } from './overlap';

/* Anotar a una alumna en la lista de espera desde el panel (3c, S9), con las reglas, los candados y el orden de cuando se anota ella. */
let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
let recepcion: Equipo;
let gerencia: Equipo;
const NOW = at('2026-11-23', '10:00');
const SIN_CLASES = 'Para anotarla necesita tener una clase disponible para ese día.';
const YA_ESTA = 'Ya está en la lista de esta clase.';
const { overlap } = overlapTools(() => ctx);

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
  recepcion = await makeEquipo(ctx.db, 'recepcion');
  gerencia = await makeEquipo(ctx.db, 'duena');
});
afterEach(async () => ctx?.closeExtras());
afterAll(async () => ctx?.stop());

let minuto = 0;
/** Una clase llena, a una hora que nadie más usa en este archivo. */
const llena = async (date = '2026-11-25') => {
  const classId = await makeClass(ctx.db, studio, date, `${12 + Math.floor(minuto / 60)}:${String(minuto++ % 60).padStart(2, '0')}`);
  return { classId, dentro: await fillClass(ctx.db, classId, NOW) };
};
const conPaquete = async (nombre: string, typeKey = '3') => {
  const studentId = await makeStudent(ctx.db, nombre);
  return { studentId, packageId: await grantPackage(ctx.db, SISTEMA, { studentId, typeKey }, NOW) };
};
const filas = (studentId: string, classId: string) => ctx.db.select().from(waitlistEntry).where(and(eq(waitlistEntry.studentId, studentId), eq(waitlistEntry.classId, classId)));
const avisos = (studentId: string) => ctx.db.select().from(studentNotification).where(and(eq(studentNotification.studentId, studentId), eq(studentNotification.kind, 'espera_anotada')));
const anotar = (studentId: string, classId: string, x: { e?: Equipo; now?: Date; db?: typeof ctx.db } = {}) => anotarEnListaPorAlumna(x.db ?? ctx.db, x.e ?? recepcion, { studentId, classId }, x.now ?? NOW);
/** No quedó nada: ni en la lista, ni aviso. */
const nada = async (studentId: string, classId: string) => {
  expect(await filas(studentId, classId)).toEqual([]);
  expect(await avisos(studentId)).toEqual([]);
};
const bien = async (...ids: string[]) => {
  for (const id of ids) expect(await invariantesReservas(ctx.db, id, NOW)).toEqual([]);
};

describe('anotar en la lista desde el panel', () => {
  it('la anota, dice en qué lugar quedó, le avisa y queda en la bitácora; no gasta su clase', async () => {
    const [ana, bea] = [await conPaquete('Ana Lista'), await conPaquete('Bea Lista')];
    const classId = await makeClass(ctx.db, studio, '2026-11-24', '08:00');
    await fillClass(ctx.db, classId, NOW);
    expect(await anotar(bea.studentId, classId)).toMatchObject({ lugar: 1 });
    const r = await anotar(ana.studentId, classId);
    expect(r.lugar).toBe(2);
    expect(await balanceOf(ctx.db, ana.packageId)).toBe(3);
    expect(await filas(ana.studentId, classId)).toEqual([expect.objectContaining({ id: r.entryId, status: 'esperando' })]);
    const n = await avisos(ana.studentId);
    expect(n).toHaveLength(1);
    expect(n[0]).toMatchObject({ title: 'Te anotamos en la lista de espera', body: 'Martes 24, 8:00 AM con Gaby · lugar 2', href: `/clase/${classId}`, dedupeKey: `anotada:${r.entryId}` });
    expect(await ctx.db.select().from(auditLog).where(eq(auditLog.entityId, r.entryId))).toMatchObject([
      { actorId: recepcion.id, action: 'reserva.lista', entity: 'reserva', summary: 'Anotó a Ana Lista en la lista de la clase del mar 24 nov · 8:00 AM' },
    ]);
    await expect(anotar(ana.studentId, classId)).rejects.toThrow(YA_ESTA);
    expect(await avisos(ana.studentId)).toHaveLength(1);
    await bien(ana.studentId, bea.studentId);
  });

  it('sin clases para ese día, con lugar todavía o sin permiso: no, y habla de ella, no de «tú»', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Sin');
    const { classId } = await llena();
    const err = await anotar(ana, classId).catch((e: Error) => e);
    expect(err).toBeInstanceOf(NoCreditError);
    expect((err as Error).message).toBe(SIN_CLASES);
    await grantPackage(ctx.db, SISTEMA, { studentId: ana, typeKey: '3' }, NOW);
    const libre = await makeClass(ctx.db, studio, '2026-11-25', '10:00');
    await expect(anotar(ana, libre)).rejects.toThrow(TODAVIA_HAY_LUGAR);
    await expect(anotar(ana, classId, { e: await makeEquipo(ctx.db, 'recepcion', { permissions: ['caja.hoy'] }) })).rejects.toThrow(SIN_PERMISO);
    await nada(ana, classId);
    await nada(ana, libre);
  });

  it('ya reservada, clase cancelada, ya empezada, o una alumna dada de baja: no', async () => {
    const { classId, dentro } = await llena();
    await expect(anotar(dentro[0].studentId, classId)).rejects.toThrow('Ya tiene lugar en esta clase.');
    const { studentId: ana } = await conPaquete('Ana No');
    await expect(anotar(ana, classId, { now: at('2026-11-25', '20:00') })).rejects.toThrow('Esta clase ya empezó.');
    await ctx.db.update(student).set({ active: false }).where(eq(student.id, ana));
    await expect(anotar(ana, classId)).rejects.toThrow('No encontramos a esa alumna.');
    await ctx.db.update(student).set({ active: true }).where(eq(student.id, ana));
    for (const raro of ['no-es-un-id', `${ana}'; --`]) await expect(anotar(raro, classId)).rejects.toThrow('No encontramos a esa alumna.');
    await ctx.db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, classId));
    await expect(anotar(ana, classId)).rejects.toThrow('El estudio canceló esta clase.');
    await expect(anotar(ana, 'no-es-un-id')).rejects.toThrow('Esa clase ya no está en el horario.');
    await nada(ana, classId);
  });

  it('una coach que solo ve sus clases no anota en la de otra, tampoco si se la quitan mientras espera', async () => {
    const [mary] = await ctx.db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    const coach = await makeEquipo(ctx.db, 'coach', { coachId: mary.id, permissions: ['clases.ver_propias', 'reservas.alumnas'] });
    const { studentId: ana } = await conPaquete('Ana De Mary');
    const { classId } = await llena();
    await expect(anotar(ana, classId, { e: coach })).rejects.toThrow(NO_ENCONTRADA);
    await ctx.db.update(classSession).set({ coachId: mary.id }).where(eq(classSession.id, classId));
    // Ya la vio suya, espera el candado y, antes de que le toque, la clase pasa a otra coach.
    const cambiar = (tx: Parameters<ReturnType<typeof holdClass>>[0]) => tx.update(classSession).set({ coachId: studio.coachId }).where(eq(classSession.id, classId));
    const [r] = await overlap(cambiar, [() => anotar(ana, classId, { e: coach, db: ctx.newDb() })]);
    expect((reason(r) as Error).message).toBe(NO_ENCONTRADA);
    await nada(ana, classId);
  });

  it('si no se puede escribir la bitácora, no se guarda nada', async () => {
    const { studentId: ana } = await conPaquete('Ana Sin Bitácora');
    const { classId } = await llena();
    await ctx.db.execute(sql`alter table audit_log add constraint sin_bitacora check (false) not valid`);
    try {
      await expect(anotar(ana, classId)).rejects.toThrow();
    } finally {
      await ctx.db.execute(sql`alter table audit_log drop constraint sin_bitacora`);
    }
    await nada(ana, classId);
  });
});

describe('a la vez', () => {
  it('dos personas del equipo, o ella y el equipo, la anotan a la vez: queda una sola vez y con un solo aviso', async () => {
    for (const [nombre, otra] of [['Ana Doble Lista', 'gerencia'], ['Ana Y El Equipo', 'ella']] as const) {
      const { studentId: ana } = await conPaquete(nombre);
      const { classId } = await llena('2026-11-26');
      const segunda = () => (otra === 'ella' ? joinWaitlist(ctx.newDb(), alumna(ana), { studentId: ana, classId }, NOW) : anotar(ana, classId, { e: gerencia, db: ctx.newDb() }));
      const r = await overlap<unknown>(holdClass(classId), [() => anotar(ana, classId, { db: ctx.newDb() }), segunda], { inOrder: true });
      expect(r.map((x) => x.status)).toEqual(['fulfilled', 'rejected']);
      expect((reason(r[1]) as Error).message).toBe(otra === 'ella' ? 'Ya estás en la lista de esta clase.' : YA_ESTA);
      expect(await filas(ana, classId)).toHaveLength(1);
      expect(await avisos(ana)).toHaveLength(1);
    }
  });

  it('dos alumnas a la vez en la misma lista: a cada una se le dice su lugar', async () => {
    const [ana, bea] = [await conPaquete('Ana Primera'), await conPaquete('Bea Segunda')];
    const { classId } = await llena('2026-11-26');
    const r = await overlap(holdClass(classId), [() => anotar(ana.studentId, classId, { db: ctx.newDb() }), () => anotar(bea.studentId, classId, { e: gerencia, db: ctx.newDb() })], { inOrder: true });
    expect(r.map((x) => (x.status === 'fulfilled' ? x.value.lugar : x.reason))).toEqual([1, 2]);
  });

  it('se libera un lugar justo mientras la anotan: si se liberó antes, que la reserven; si se liberó después, se le ofrece', async () => {
    for (const primero of ['cancela', 'anota'] as const) {
      const { studentId: ana } = await conPaquete(`Ana ${primero}`);
      const { classId, dentro } = await llena('2026-11-26');
      const [x] = dentro;
      const cancela = () => cancelBooking(ctx.newDb(), alumna(x.studentId), { studentId: x.studentId, bookingId: x.bookingId, expected: 'a_tiempo' }, NOW);
      const anota = () => anotar(ana, classId, { db: ctx.newDb() });
      const r = await overlap<unknown>(holdClass(classId), primero === 'cancela' ? [cancela, anota] : [anota, cancela], { inOrder: true });
      if (primero === 'cancela') {
        expect(r[0].status).toBe('fulfilled');
        expect((reason(r[1]) as Error).message).toBe(TODAVIA_HAY_LUGAR);
        await nada(ana, classId);
      } else {
        expect(r.map((y) => y.status)).toEqual(['fulfilled', 'fulfilled']);
        expect(await filas(ana, classId)).toEqual([expect.objectContaining({ status: 'ofrecida', reformerId: x.reformerId })]);
      }
      await bien(ana, x.studentId);
    }
  });

  it('gasta su última clase en otra reserva mientras la anotan: no se anota', async () => {
    const { studentId: ana } = await conPaquete('Ana Última', 'muestra');
    const { classId } = await llena('2026-11-26');
    const otra = await makeClass(ctx.db, studio, '2026-11-26', '20:00');
    const r = await overlap<unknown>(holdStudent(ana), [() => book(ctx.newDb(), alumna(ana), { studentId: ana, classId: otra }, NOW), () => anotar(ana, classId, { db: ctx.newDb() })], { inOrder: true });
    expect(r[0].status).toBe('fulfilled');
    expect((reason(r[1]) as Error).message).toBe(SIN_CLASES);
    await nada(ana, classId);
    await bien(ana);
  });

  it('el estudio cancela la clase mientras la anotan: no se anota', async () => {
    const { studentId: ana } = await conPaquete('Ana Cancelada');
    const { classId } = await llena('2026-11-26');
    const [r] = await overlap(
      (tx) => tx.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, classId)),
      [() => anotar(ana, classId, { db: ctx.newDb() })],
    );
    expect((reason(r) as Error).message).toBe('El estudio canceló esta clase.');
    await nada(ana, classId);
  });

  it('una oferta vencida no la estorba: se vence primero y ella queda detrás de quien sigue', async () => {
    const [ana, bea] = [await conPaquete('Ana Tras Oferta'), await conPaquete('Bea Con Oferta')];
    const { classId, dentro } = await llena('2026-11-26');
    await anotar(bea.studentId, classId);
    await cancelBooking(ctx.db, alumna(dentro[0].studentId), { studentId: dentro[0].studentId, bookingId: dentro[0].bookingId, expected: 'a_tiempo' }, NOW);
    expect((await filas(bea.studentId, classId))[0].status).toBe('ofrecida');
    // Con la oferta en pie el lugar está apartado: sí se anota, en segundo lugar.
    expect((await anotar(ana.studentId, classId)).lugar).toBe(2);
    // Ya vencida, el lugar es de Ana y una tercera se anota detrás: la vencida no cuenta.
    const caro = await conPaquete('Caro Al Final');
    const [{ offerExpiresAt }] = await filas(bea.studentId, classId);
    expect((await anotar(caro.studentId, classId, { now: new Date(offerExpiresAt!.getTime() + 60_000) })).lugar).toBe(2);
    expect((await filas(bea.studentId, classId))[0].status).toBe('vencida');
    expect((await filas(ana.studentId, classId))[0].status).toBe('ofrecida');
    const abiertas = await ctx.db.select().from(waitlistEntry).where(and(eq(waitlistEntry.classId, classId), inArray(waitlistEntry.status, ['esperando', 'ofrecida'])));
    expect(abiertas).toHaveLength(2);
  });
});
