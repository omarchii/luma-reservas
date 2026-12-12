import { eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, booking, classSession, notification, studentNotification, teamMember } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelClass, cancelClassInTx, closeDay } from '@/lib/booking/class-cancel';
import { candadoDelDia, changeCoachInTx, moveClass, moveClassInTx } from '@/lib/booking/class-move';
import { balanceOf, inBookingTx, lockClass } from '@/lib/booking/core';
import { reabrir } from '@/lib/booking/reabrir';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import * as clases from '@/lib/equipo/clases';
import { diaParaEquipo } from '@/lib/equipo/dia';
import { semanaParaEquipo } from '@/lib/equipo/semana';
import { cierreVigente, porReabrir } from '@/lib/panel/clases/dia';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';
import { invariantesReservas } from './helpers/invariantes-reservas';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

// Red general: todo mensaje que sale de cerrar y volver a abrir en este archivo se revisa (menos el del permiso).
const mensajes: string[] = [];
const red =
  <A extends unknown[], R>(fn: (...a: A) => Promise<R>) =>
  async (...a: A): Promise<R> => {
    try {
      return await fn(...a);
    } catch (err) {
      if (err instanceof Error && err.message !== SIN_PERMISO) mensajes.push(err.message);
      throw err;
    }
  };
const cerrarDia = red(clases.cerrarDia);
const reabrirDia = red(clases.reabrirDia);
const { cancelarClase, cambiarCoach, moverClase } = clases;
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => expect(revisados).toBeGreaterThan(3)); // la red sí atrapó mensajes

let db: Db;
let studio: Studio;
let ocho: string;
let diez: string;
let seis: string;
const NOW = at('2026-11-23', '10:00'); // lunes
const DIA = '2026-11-25'; // miércoles: dos clases en la mañana y una en la tarde
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  ocho = await makeClass(db, studio, DIA, '08:00');
  diez = await makeClass(db, studio, DIA, '10:00');
  seis = await makeClass(db, studio, DIA, '18:00');
});

const clase = async (id: string) => (await db.select().from(classSession).where(eq(classSession.id, id)))[0];
const reserva = async (id: string) => (await db.select().from(booking).where(eq(booking.id, id)))[0];
const bitacora = async (action: string) => (await db.select().from(auditLog)).filter((a) => a.action === action);
const otraCoach = async () =>
  (await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id }))[0].id;
/** Los avisos de la campana del panel de esa cuenta (los de la coach, `avisarCoach`). */
const campana = async (userId: string) =>
  db.select({ message: notification.message, href: notification.href }).from(notification).where(eq(notification.userId, userId));

describe('quién canceló y cómo se cerró', () => {
  it('cancelar sola guarda «clase» y quién; si fue el sistema, a nadie', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await cancelarClase(db, gerencia, { classId: ocho }, NOW);
    expect(await clase(ocho)).toMatchObject({ status: 'cancelada', cancelOrigen: 'clase', cancelledBy: gerencia.id });
    await cancelClass(db, SISTEMA, { classId: diez }, NOW);
    expect(await clase(diez)).toMatchObject({ status: 'cancelada', cancelOrigen: 'clase', cancelledBy: null });
  });

  it('cerrar la mañana cancela solo las de antes de las 14:00 y guarda «manana»; la tarde, «tarde»; sin parte, todo el día con «dia»', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const m = await cerrarDia(db, gerencia, { date: DIA, parte: 'manana' }, NOW);
    expect(m.classes).toEqual([ocho, diez]);
    expect(await clase(ocho)).toMatchObject({ status: 'cancelada', cancelOrigen: 'manana', cancelledBy: gerencia.id });
    expect(await clase(diez)).toMatchObject({ status: 'cancelada', cancelOrigen: 'manana' });
    expect((await clase(seis)).status).toBe('programada');
    await expect(cerrarDia(db, gerencia, { date: DIA, parte: 'manana' }, NOW)).rejects.toThrow('La mañana de ese día ya no tiene clases por cancelar.');
    const t = await cerrarDia(db, gerencia, { date: DIA, parte: 'tarde' }, NOW);
    expect(t.classes).toEqual([seis]);
    expect(await clase(seis)).toMatchObject({ cancelOrigen: 'tarde', cancelledBy: gerencia.id });
    expect((await bitacora('dia.cerrar')).map((a) => a.summary).sort()).toEqual(['Cerró la mañana del 25 nov (2 clases)', 'Cerró la tarde del 25 nov (1 clase)']);
    // Sin parte, como hasta hoy: todo el día, con «dia».
    const jueves = [await makeClass(db, studio, '2026-11-26', '08:00'), await makeClass(db, studio, '2026-11-26', '18:00')];
    await cerrarDia(db, gerencia, { date: '2026-11-26' }, NOW);
    for (const id of jueves) expect(await clase(id)).toMatchObject({ status: 'cancelada', cancelOrigen: 'dia' });
    expect((await bitacora('dia.cerrar')).map((a) => a.summary)).toContain('Cerró el día 26 nov (2 clases)');
  });

  it('con clases elegidas, todas tienen que ser de esa parte', async () => {
    await expect(closeDay(db, SISTEMA, { date: DIA, parte: 'manana', classIds: [ocho, seis] }, NOW)).rejects.toThrow('Alguna de esas clases ya empezó, ya no está o no es de esa parte del día. Carga otra vez el día.');
    expect((await clase(ocho)).status).toBe('programada');
    expect((await closeDay(db, SISTEMA, { date: DIA, parte: 'manana', classIds: [diez] }, NOW)).classes).toEqual([diez]);
    expect(await clase(diez)).toMatchObject({ cancelOrigen: 'manana', cancelledBy: null });
  });

  it('con «todas», las elegidas son todas las de esa parte: si alguien agregó otra mientras se veía, no se cierra nada', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const doce = await makeClass(db, studio, DIA, '12:00');
    await expect(cerrarDia(db, gerencia, { date: DIA, classIds: [ocho, diez, seis], todas: true }, NOW)).rejects.toThrow('Ese día ya tiene otra clase por cancelar. Carga otra vez el día.');
    await expect(cerrarDia(db, gerencia, { date: DIA, parte: 'manana', classIds: [ocho, diez], todas: true }, NOW)).rejects.toThrow('Ese día ya tiene otra clase por cancelar.');
    for (const id of [ocho, diez, doce, seis]) expect((await clase(id)).status).toBe('programada');
    expect(await bitacora('dia.cerrar')).toHaveLength(0);
    // La otra es de la mañana: la tarde sí se cierra. Una que ya empezó no cuenta: se queda.
    expect((await cerrarDia(db, gerencia, { date: DIA, parte: 'tarde', classIds: [seis], todas: true }, NOW)).classes).toEqual([seis]);
    expect((await cerrarDia(db, gerencia, { date: DIA, classIds: [diez, doce], todas: true }, at(DIA, '08:10'))).classes).toEqual([diez, doce]);
    expect((await clase(ocho)).status).toBe('programada');
  });

  it('el corte de las 14:00 va por la hora de inicio: una de 13:30 de 60 minutos es de la mañana y una de 14:00, de la tarde', async () => {
    const VIERNES = '2026-11-27';
    const unaYMedia = await makeClass(db, studio, VIERNES, '13:30');
    await db.update(classSession).set({ durationMinutes: 60 }).where(eq(classSession.id, unaYMedia));
    const dos = await makeClass(db, studio, VIERNES, '14:00');
    expect((await closeDay(db, SISTEMA, { date: VIERNES, parte: 'manana' }, NOW)).classes).toEqual([unaYMedia]);
    expect((await clase(dos)).status).toBe('programada');
    expect((await closeDay(db, SISTEMA, { date: VIERNES, parte: 'tarde' }, NOW)).classes).toEqual([dos]);
    expect(await clase(unaYMedia)).toMatchObject({ status: 'cancelada', cancelOrigen: 'manana' });
    expect(await clase(dos)).toMatchObject({ status: 'cancelada', cancelOrigen: 'tarde' });
  });

  it('una clase movida de la mañana a la tarde cuenta donde quedó: la cierra «la tarde» y la vuelve a abrir «la tarde»', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await moverClase(db, gerencia, { classId: diez, time: '16:00' }, NOW);
    expect((await cerrarDia(db, gerencia, { date: DIA, parte: 'manana' }, NOW)).classes).toEqual([ocho]);
    expect((await cerrarDia(db, gerencia, { date: DIA, parte: 'tarde' }, NOW)).classes).toEqual([diez, seis]);
    expect(await clase(diez)).toMatchObject({ status: 'cancelada', cancelOrigen: 'tarde', startsAt: at(DIA, '16:00') });
    expect(await reabrirDia(db, gerencia, { date: DIA, parte: 'tarde' }, NOW)).toEqual({ reabiertas: 2, ocupadas: 0, sinCoach: 0 });
    expect([(await clase(ocho)).status, (await clase(diez)).status, (await clase(seis)).status]).toEqual(['cancelada', 'programada', 'programada']);
  });

  it('mover y cambiar la coach desde Clases la marcan ajustada; desde adentro sin `manual` (el horario), no', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const mary = await otraCoach();
    await moverClase(db, gerencia, { classId: ocho, time: '09:00' }, NOW);
    expect((await clase(ocho)).ajustadaAt).toEqual(NOW);
    await cambiarCoach(db, gerencia, { classId: diez, coachId: mary }, NOW);
    expect((await clase(diez)).ajustadaAt).toEqual(NOW);
    // `moveClass` (el núcleo de «Mover una clase») también es a mano.
    const otra = await makeClass(db, studio, '2026-11-26', '08:00');
    await moveClass(db, SISTEMA, { classId: otra, time: '09:00' }, NOW);
    expect((await clase(otra)).ajustadaAt).toEqual(NOW);
    // Como lo hará el horario de siempre: se mueve y cambia de coach en la misma transacción, sin marcarla.
    const r = await inBookingTx(db, async (tx) => {
      await candadoDelDia(tx, DIA);
      const movida = await moveClassInTx(tx, SISTEMA, await lockClass(tx, seis), '19:00', NOW, { manual: false });
      expect(movida.cls.startsAt).toEqual(at(DIA, '19:00'));
      return changeCoachInTx(tx, SISTEMA, movida.cls, mary, NOW, { manual: false });
    });
    expect(r.cls.coachId).toBe(mary);
    expect(await clase(seis)).toMatchObject({ startsAt: at(DIA, '19:00'), coachId: mary, movedAt: NOW, ajustadaAt: null });
  });
});

describe('el día y la semana dicen si la coach de una cerrada ya no da clases', () => {
  it.each([
    ['la quitaron del equipo', { removedAt: NOW }],
    ['ya no es instructora', { kind: 'fundadora' as const }],
  ])('%s: esa no vuelve a abrir y la pantalla lo sabe', async (_, cambio) => {
    const gerencia = await makeEquipo(db, 'duena');
    const mary = await otraCoach();
    await db.update(classSession).set({ coachId: mary }).where(eq(classSession.id, diez));
    await cerrarDia(db, gerencia, { date: DIA }, NOW);
    await db.update(teamMember).set(cambio).where(eq(teamMember.id, mary));
    const storage = { url: (k: string) => k };
    const delDia = await diaParaEquipo(db, gerencia, DIA, NOW, { storage });
    const deLaSemana = (await semanaParaEquipo(db, gerencia, '2026-11-23', NOW, { storage })).dias.find((d) => d.fecha === DIA)!.clases;
    for (const clases of [delDia, deLaSemana]) expect(clases.map((c) => [c.time, !!c.cancelada?.sinCoach])).toEqual([['08:00', false], ['10:00', true], ['18:00', false]]);
    // Lo que la pantalla ofrece abrir es lo que el servidor abre, y al abrirlo nada sigue cerrado.
    expect(porReabrir(delDia, 'dia', NOW).map((c) => c.time)).toEqual(['08:00', '18:00']);
    expect(await reabrirDia(db, gerencia, { date: DIA, parte: 'dia' }, NOW)).toEqual({ reabiertas: 2, ocupadas: 0, sinCoach: 1 });
    expect(cierreVigente(await diaParaEquipo(db, gerencia, DIA, NOW, { storage }), NOW)).toBeNull();
  });
});

describe('volver a abrir el día, la mañana o la tarde', () => {
  it('abre lo cerrado que aún no empieza: vacío, sin avisos, y las reservas siguen canceladas', async () => {
    const llena = await fillClass(db, diez, NOW);
    const gerencia = await makeEquipo(db, 'duena');
    await cerrarDia(db, gerencia, { date: DIA, reason: 'Se fue la luz' }, NOW);
    const avisos = (await db.select().from(studentNotification)).length;
    expect(await reabrirDia(db, gerencia, { date: DIA, parte: 'dia' }, NOW)).toEqual({ reabiertas: 3, ocupadas: 0, sinCoach: 0 });
    for (const id of [ocho, diez, seis]) {
      expect(await clase(id)).toMatchObject({ status: 'programada', cancelledAt: null, cancelReason: null, cancelledBy: null, cancelOrigen: null });
    }
    const reservas = await db.select().from(booking).where(eq(booking.classId, diez));
    expect(reservas.every((b) => b.status === 'cancelada')).toBe(true);
    for (const b of reservas) expect(await balanceOf(db, b.packageId)).toBe(12);
    expect(await db.select().from(studentNotification)).toHaveLength(avisos);
    expect((await bitacora('dia.reabrir'))[0]).toMatchObject({ entity: 'dia', entityId: DIA, actorId: gerencia.id, summary: 'Volvió a abrir el día 25 nov (3 clases)' });
    for (const l of llena) expect(await invariantesReservas(db, l.studentId, NOW)).toEqual([]);
  });

  it('cerrar, volver a abrir y volver a cerrar con reservas: a nadie se le regresa la clase dos veces (saldo en 12)', async () => {
    const llena = await fillClass(db, diez, NOW);
    const gerencia = await makeEquipo(db, 'duena');
    await cerrarDia(db, gerencia, { date: DIA }, NOW);
    for (const l of llena) expect(await balanceOf(db, (await reserva(l.bookingId)).packageId)).toBe(12);
    await reabrirDia(db, gerencia, { date: DIA, parte: 'dia' }, NOW);
    expect((await cerrarDia(db, gerencia, { date: DIA }, NOW)).returned).toBe(0);
    for (const l of llena) {
      expect(await reserva(l.bookingId)).toMatchObject({ status: 'cancelada' });
      expect(await balanceOf(db, (await reserva(l.bookingId)).packageId)).toBe(12);
      expect(await invariantesReservas(db, l.studentId, NOW)).toEqual([]);
    }
  });

  it('la alumna puede volver a reservar la clase que se volvió a abrir; si se cierra otra vez, se le regresa esa', async () => {
    const llena = await fillClass(db, diez, NOW);
    const gerencia = await makeEquipo(db, 'duena');
    await cerrarDia(db, gerencia, { date: DIA, parte: 'manana' }, NOW);
    await reabrirDia(db, gerencia, { date: DIA, parte: 'manana' }, NOW);
    const ella = llena[0];
    const otra = await book(db, alumna(ella.studentId), { studentId: ella.studentId, classId: diez }, NOW);
    expect(otra.bookingId).not.toBe(ella.bookingId);
    expect(await reserva(otra.bookingId)).toMatchObject({ status: 'reservada', classId: diez });
    const paquete = (await reserva(otra.bookingId)).packageId;
    expect(await balanceOf(db, paquete)).toBe(11);
    expect((await cerrarDia(db, gerencia, { date: DIA, parte: 'manana' }, NOW)).returned).toBe(1);
    expect(await balanceOf(db, paquete)).toBe(12);
    for (const l of llena) expect(await invariantesReservas(db, l.studentId, NOW)).toEqual([]);
  });

  it('por parte: la mañana abre lo de la mañana de un cierre del día o de la mañana; la tarde, igual', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await cerrarDia(db, gerencia, { date: DIA }, NOW);
    expect(await reabrirDia(db, gerencia, { date: DIA, parte: 'tarde' }, NOW)).toEqual({ reabiertas: 1, ocupadas: 0, sinCoach: 0 });
    expect([(await clase(ocho)).status, (await clase(diez)).status, (await clase(seis)).status]).toEqual(['cancelada', 'cancelada', 'programada']);
    await expect(reabrirDia(db, gerencia, { date: DIA, parte: 'tarde' }, NOW)).rejects.toThrow('La tarde de ese día no tiene clases cerradas que volver a abrir.');
    expect(await reabrirDia(db, gerencia, { date: DIA, parte: 'manana' }, NOW)).toEqual({ reabiertas: 2, ocupadas: 0, sinCoach: 0 });
    // Un cierre de la mañana no lo abre «la tarde»; «el día» sí.
    await cerrarDia(db, gerencia, { date: DIA, parte: 'manana' }, NOW);
    await expect(reabrirDia(db, gerencia, { date: DIA, parte: 'tarde' }, NOW)).rejects.toThrow('La tarde de ese día no tiene clases cerradas que volver a abrir.');
    expect(await reabrirDia(db, gerencia, { date: DIA, parte: 'dia' }, NOW)).toEqual({ reabiertas: 2, ocupadas: 0, sinCoach: 0 });
    expect((await bitacora('dia.reabrir')).map((a) => a.summary).sort()).toEqual([
      'Volvió a abrir el día 25 nov (2 clases)',
      'Volvió a abrir la mañana del 25 nov (2 clases)',
      'Volvió a abrir la tarde del 25 nov (1 clase)',
    ]);
  });

  it('no abre las canceladas solas, las de un horario nuevo ni las que ya empezaron', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await cancelarClase(db, gerencia, { classId: ocho }, NOW);
    await inBookingTx(db, async (tx) => cancelClassInTx(tx, SISTEMA, await lockClass(tx, diez), undefined, NOW, 'horario'));
    await cerrarDia(db, gerencia, { date: DIA }, NOW); // solo quedaba la de las 18:00
    expect(await reabrirDia(db, gerencia, { date: DIA, parte: 'dia' }, NOW)).toEqual({ reabiertas: 1, ocupadas: 0, sinCoach: 0 });
    expect(await clase(ocho)).toMatchObject({ status: 'cancelada', cancelOrigen: 'clase' });
    expect(await clase(diez)).toMatchObject({ status: 'cancelada', cancelOrigen: 'horario' });
    expect((await clase(seis)).status).toBe('programada');
    // Cerrado el lunes para el martes; el martes a las 9:00 la de las 8:00 ya empezó: solo se abre la de la tarde.
    const martes = [await makeClass(db, studio, '2026-11-24', '08:00'), await makeClass(db, studio, '2026-11-24', '18:00')];
    await cerrarDia(db, gerencia, { date: '2026-11-24' }, NOW);
    const nueve = at('2026-11-24', '09:00');
    expect(await reabrirDia(db, gerencia, { date: '2026-11-24', parte: 'dia' }, nueve)).toEqual({ reabiertas: 1, ocupadas: 0, sinCoach: 0 });
    expect((await clase(martes[0])).status).toBe('cancelada');
    expect((await clase(martes[1])).status).toBe('programada');
    await expect(reabrirDia(db, gerencia, { date: '2026-11-24', parte: 'dia' }, nueve)).rejects.toThrow('Ese día no tiene clases cerradas que volver a abrir.');
  });

  it('si a esa hora ya hay otra clase en pie, esa no se abre y se cuenta aparte', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await cerrarDia(db, gerencia, { date: DIA }, NOW);
    await makeClass(db, studio, DIA, '18:30'); // se encima con la de las 18:00
    expect(await reabrirDia(db, gerencia, { date: DIA, parte: 'dia' }, NOW)).toEqual({ reabiertas: 2, ocupadas: 1, sinCoach: 0 });
    expect(await clase(seis)).toMatchObject({ status: 'cancelada', cancelOrigen: 'dia' });
    expect((await bitacora('dia.reabrir'))[0].summary).toBe('Volvió a abrir el día 25 nov (2 clases) · 1 no se abrió: a esa hora ya hay otra clase');
  });

  it('si ninguna se pudo abrir, no queda renglón en la bitácora', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await cerrarDia(db, gerencia, { date: DIA, parte: 'tarde' }, NOW);
    await makeClass(db, studio, DIA, '18:00'); // otra a la misma hora (la cerrada ya no está en pie)
    expect(await reabrirDia(db, gerencia, { date: DIA, parte: 'tarde' }, NOW)).toEqual({ reabiertas: 0, ocupadas: 1, sinCoach: 0 });
    expect(await bitacora('dia.reabrir')).toEqual([]);
  });

  it('si no se puede escribir la bitácora, no se abre nada', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await cerrarDia(db, gerencia, { date: DIA }, NOW);
    // `cerrarDia` ya escribió su renglón `dia.cerrar`: sin `not valid`, Postgres revisaría ese renglón y el `alter` mismo
    // fallaría (revisión del plan, P1-I1; como en `tests/equipo-reservas.test.ts`).
    await db.execute(sql`alter table audit_log add constraint sin_bitacora check (false) not valid`);
    await expect(clases.reabrirDia(db, gerencia, { date: DIA, parte: 'dia' }, NOW)).rejects.toThrow();
    expect((await clase(ocho)).status).toBe('cancelada');
  });

  it('a la coach de cada clase que vuelve le llega «Se volvió a abrir tu clase…», al momento (decisión 16)', async () => {
    const gaby = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const gerencia = await makeEquipo(db, 'duena');
    await cerrarDia(db, gerencia, { date: DIA, parte: 'tarde' }, NOW);
    await reabrirDia(db, gerencia, { date: DIA, parte: 'tarde' }, NOW);
    expect(await campana(gaby.id)).toEqual([
      { message: 'Se canceló tu clase de las 6:00 PM del miércoles 25.', href: `/panel/clases?dia=${DIA}&clase=${seis}` },
      { message: 'Se volvió a abrir tu clase de las 6:00 PM del miércoles 25.', href: `/panel/clases?dia=${DIA}&clase=${seis}` },
    ]);
  });

  it('si la vuelve a abrir la misma coach (una de Gerencia que también da clases), a ella no le llega nada', async () => {
    const ella = await makeEquipo(db, 'duena', { coachId: studio.coachId });
    await cerrarDia(db, ella, { date: DIA }, NOW);
    expect(await reabrirDia(db, ella, { date: DIA, parte: 'dia' }, NOW)).toEqual({ reabiertas: 3, ocupadas: 0, sinCoach: 0 });
    expect(await campana(ella.id)).toEqual([]);
  });

  it('sin permiso, Recepción y la coach no; y las fechas que no sirven', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await cerrarDia(db, gerencia, { date: DIA }, NOW);
    await expect(reabrirDia(db, await makeEquipo(db, 'recepcion'), { date: DIA, parte: 'dia' }, NOW)).rejects.toThrow(SIN_PERMISO);
    await expect(reabrirDia(db, await makeEquipo(db, 'coach', { coachId: studio.coachId }), { date: DIA, parte: 'dia' }, NOW)).rejects.toThrow(SIN_PERMISO);
    // Como «Cerrar este día»: toca las clases de todo el estudio, así que pide también «Ver todas las clases» (menor 7).
    const sinVerTodas = await makeEquipo(db, 'coach', { coachId: studio.coachId, permissions: ['clases.ver_propias', 'clases.abrir'] });
    await expect(reabrirDia(db, sinVerTodas, { date: DIA, parte: 'dia' }, NOW)).rejects.toThrow(SIN_PERMISO);
    await expect(reabrirDia(db, gerencia, { date: '2026-02-30', parte: 'dia' }, NOW)).rejects.toThrow('Revisa la fecha.');
    await expect(reabrirDia(db, gerencia, { date: '2026-11-22', parte: 'dia' }, NOW)).rejects.toThrow('Ese día ya pasó.');
    await expect(reabrir(db, SISTEMA, { date: DIA, parte: 'noche' as 'dia' }, NOW)).rejects.toThrow('Revisa qué parte del día.');
    expect((await clase(ocho)).status).toBe('cancelada');
  });
});

/**
 * La conexión que, justo antes de abrir la transacción (después de lo que se lee afuera), deja que «otra persona» cambie el
 * día: así se fija, sin carrera, que cerrar y volver a abrir leen las clases del día dentro, ya con el candado del día
 * (tarea 16 del plan del panel, casos 24b y 25b con Postgres real).
 */
const conAlgoAntes = (antes: () => Promise<unknown>) => {
  const envuelta = Object.create(db) as Db;
  let hecho = false;
  envuelta.transaction = (async (...args: Parameters<Db['transaction']>) => {
    if (!hecho) {
      hecho = true;
      await antes();
    }
    return db.transaction(...args);
  }) as Db['transaction'];
  return envuelta;
};

describe('cerrar y volver a abrir leen las clases del día dentro de la transacción', () => {
  it('cerrar la mañana también cierra una clase que se creó ese día después de la lectura de afuera', async () => {
    let nueva = '';
    const r = await closeDay(
      conAlgoAntes(async () => (nueva = await makeClass(db, studio, DIA, '12:00'))),
      SISTEMA,
      { date: DIA, parte: 'manana' },
      NOW,
    );
    expect(r.classes).toEqual([ocho, diez, nueva]);
    expect(await clase(nueva)).toMatchObject({ status: 'cancelada', cancelOrigen: 'manana' });
    expect((await clase(seis)).status).toBe('programada');
  });

  it('cerrar todo el día dice «Carga otra vez el día» si una de las que leyó ya no se puede cerrar, y no cierra nada', async () => {
    const otra = conAlgoAntes(() => cancelClass(db, SISTEMA, { classId: diez }, NOW));
    await expect(closeDay(otra, SISTEMA, { date: DIA }, NOW)).rejects.toThrow('Alguna de esas clases ya empezó, ya no está o no es de esa parte del día. Carga otra vez el día.');
    expect([(await clase(ocho)).status, (await clase(seis)).status]).toEqual(['programada', 'programada']);
  });

  it('volver a abrir la mañana también abre una que se cerró con ella después de la lectura de afuera', async () => {
    await closeDay(db, SISTEMA, { date: DIA, parte: 'manana' }, NOW);
    let nueva = '';
    const otra = conAlgoAntes(async () => {
      nueva = await makeClass(db, studio, DIA, '12:00');
      await db.update(classSession).set({ status: 'cancelada', cancelledAt: NOW, cancelOrigen: 'manana' }).where(eq(classSession.id, nueva));
    });
    expect(await reabrir(otra, SISTEMA, { date: DIA, parte: 'manana' }, NOW)).toEqual({ reabiertas: 3, ocupadas: 0, sinCoach: 0 });
    expect([(await clase(ocho)).status, (await clase(diez)).status, (await clase(nueva)).status]).toEqual(['programada', 'programada', 'programada']);
  });
});
