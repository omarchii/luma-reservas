import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { classSession, notification, studentNotification, teamMember, user } from '@/db/schema';
import { cancelClass, closeDay } from '@/lib/booking/class-cancel';
import { changeClassCoach, moveClass } from '@/lib/booking/class-move';
import { runBookingTick } from '@/lib/booking/clock';
import { ESPERA_AVISO_EXTRA_MIN, avisarCoach, avisarExtras, avisosDe, coachesSinCuenta, cuentaDeCoach, type CambioDeClase } from '@/lib/equipo/avisos-coach';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, fillClass, makeClass, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
const NOW = at('2026-12-09', '07:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
});
const avisosDeLaCoach = async (userId: string) =>
  db.select({ message: notification.message, href: notification.href, refId: notification.refId }).from(notification).where(eq(notification.userId, userId));

describe('las frases', () => {
  const cls = { id: 'c1', localDate: '2026-12-10', startsAt: at('2026-12-10', '09:00'), coachId: 'x', extra: false, avisoCoachAt: null };
  it('cancelar, mover, cambiar la coach, abrir y volver a abrir', () => {
    expect(avisosDe({ tipo: 'cancelada', cls })).toEqual([{ para: 'actual', message: 'Se canceló tu clase de las 9:00 AM del jueves 10.', href: '/panel/clases?dia=2026-12-10&clase=c1' }]);
    expect(avisosDe({ tipo: 'movida', cls: { ...cls, startsAt: at('2026-12-10', '10:00') }, antes: cls.startsAt })[0].message).toBe('Tu clase de las 9:00 AM del jueves 10 pasó a las 10:00 AM.');
    expect(avisosDe({ tipo: 'coach', cls, coachAntes: 'y', nombreNueva: 'Ross' })).toEqual([
      { para: 'antes', message: 'Ya no das la clase de las 9:00 AM del jueves 10: la da Ross.', href: '/panel/clases?dia=2026-12-10' },
      { para: 'actual', message: 'Te toca la clase de las 9:00 AM del jueves 10.', href: '/panel/clases?dia=2026-12-10&clase=c1' },
    ]);
    expect(avisosDe({ tipo: 'abierta', cls })[0].message).toBe('Te toca una clase nueva: el jueves 10 a las 9:00 AM.');
    expect(avisosDe({ tipo: 'reabierta', cls })[0].message).toBe('Se volvió a abrir tu clase de las 9:00 AM del jueves 10.');
    // Decisión 16 del plan de la 2b: deshacer una clase extra ya avisada. Lleva al día: la clase ya no existe.
    expect(avisosDe({ tipo: 'quitada', cls })).toEqual([{ para: 'actual', message: 'Se quitó la clase extra del jueves 10 a las 9:00 AM.', href: '/panel/clases?dia=2026-12-10' }]);
  });
});

describe('a quién le llega', () => {
  it('a la coach con cuenta, en la campana, con la clase en refId', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const cls = await makeClass(db, studio, '2026-12-10', '09:00');
    await cancelClass(db, SISTEMA, { classId: cls }, NOW);
    expect(await avisosDeLaCoach(coach.id)).toEqual([{ message: 'Se canceló tu clase de las 9:00 AM del jueves 10.', href: `/panel/clases?dia=2026-12-10&clase=${cls}`, refId: cls }]);
  });

  it('cerrar un día: un aviso por clase', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await makeClass(db, studio, '2026-12-10', '09:00');
    await makeClass(db, studio, '2026-12-10', '18:00');
    await closeDay(db, SISTEMA, { date: '2026-12-10' }, NOW);
    expect(await avisosDeLaCoach(coach.id)).toHaveLength(2);
  });

  it('mover: le avisa; si la mueve ella misma, no', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const cls = await makeClass(db, studio, '2026-12-10', '09:00');
    await moveClass(db, SISTEMA, { classId: cls, time: '10:00' }, NOW);
    expect((await avisosDeLaCoach(coach.id)).map((x) => x.message)).toEqual(['Tu clase de las 9:00 AM del jueves 10 pasó a las 10:00 AM.']);
    await moveClass(db, { kind: 'equipo', id: coach.id }, { classId: cls, time: '11:00' }, NOW);
    expect(await avisosDeLaCoach(coach.id)).toHaveLength(1);
  });

  it('cambiar la coach: a la de antes y a la nueva', async () => {
    const antes = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    const nueva = await makeEquipo(db, 'coach', { coachId: ross.id });
    const cls = await makeClass(db, studio, '2026-12-10', '09:00');
    await changeClassCoach(db, SISTEMA, { classId: cls, coachId: ross.id }, NOW);
    expect((await avisosDeLaCoach(antes.id)).map((x) => x.message)).toEqual(['Ya no das la clase de las 9:00 AM del jueves 10: la da Ross.']);
    expect((await avisosDeLaCoach(nueva.id)).map((x) => x.message)).toEqual(['Te toca la clase de las 9:00 AM del jueves 10.']);
  });

  it('cambiar la coach con la clase ya empezada: a las dos coaches sí, a las alumnas no', async () => {
    const antes = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    const nueva = await makeEquipo(db, 'coach', { coachId: ross.id });
    const cls = await makeClass(db, studio, '2026-12-10', '09:00');
    await fillClass(db, cls, NOW);
    const r = await changeClassCoach(db, SISTEMA, { classId: cls, coachId: ross.id }, at('2026-12-10', '09:10'));
    expect(r).toEqual({ notified: 0 });
    expect((await db.select().from(studentNotification)).filter((n) => n.kind === 'coach_cambiada')).toHaveLength(0);
    expect((await avisosDeLaCoach(antes.id)).map((x) => x.message)).toEqual(['Ya no das la clase de las 9:00 AM del jueves 10: la da Ross.']);
    expect((await avisosDeLaCoach(nueva.id)).map((x) => x.message)).toEqual(['Te toca la clase de las 9:00 AM del jueves 10.']);
  });

  it('si la nueva cambia la coach ella misma, a la de antes le llega y a ella no', async () => {
    const antes = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    const nueva = await makeEquipo(db, 'coach', { coachId: ross.id });
    const cls = await makeClass(db, studio, '2026-12-10', '09:00');
    await changeClassCoach(db, { kind: 'equipo', id: nueva.id }, { classId: cls, coachId: ross.id }, NOW);
    expect((await avisosDeLaCoach(antes.id)).map((x) => x.message)).toEqual(['Ya no das la clase de las 9:00 AM del jueves 10: la da Ross.']);
    expect(await avisosDeLaCoach(nueva.id)).toHaveLength(0);
  });

  it('una cuenta desactivada no recibe avisos', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await db.update(user).set({ active: false }).where(eq(user.id, coach.id));
    await cancelClass(db, SISTEMA, { classId: await makeClass(db, studio, '2026-12-10', '09:00') }, NOW);
    expect(await avisosDeLaCoach(coach.id)).toHaveLength(0);
  });

  it('una coach sin cuenta, o quitada del equipo: nadie recibe nada', async () => {
    const cls = await makeClass(db, studio, '2026-12-10', '09:00');
    await cancelClass(db, SISTEMA, { classId: cls }, NOW);
    expect(await db.select().from(notification)).toHaveLength(0);
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await db.update(teamMember).set({ removedAt: NOW }).where(eq(teamMember.id, studio.coachId));
    await cancelClass(db, SISTEMA, { classId: await makeClass(db, studio, '2026-12-11', '09:00') }, NOW);
    expect(await db.select().from(notification).where(and(eq(notification.userId, coach.id)))).toHaveLength(0);
  });

  it('quiénes no tienen cuenta (a quién no le llega): sin cuenta, con la cuenta desactivada o quitada del equipo; la misma regla que `cuentaDeCoach`', async () => {
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    const [mary] = await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 3 }).returning({ id: teamMember.id });
    const cuentaRoss = await makeEquipo(db, 'coach', { coachId: ross.id });
    await makeEquipo(db, 'coach', { coachId: mary.id });
    expect(await coachesSinCuenta(db, [studio.coachId, ross.id, mary.id])).toEqual(new Set([studio.coachId]));
    await db.update(user).set({ active: false }).where(eq(user.id, cuentaRoss.id));
    await db.update(teamMember).set({ removedAt: NOW }).where(eq(teamMember.id, mary.id));
    expect(await coachesSinCuenta(db, [studio.coachId, ross.id, mary.id])).toEqual(new Set([studio.coachId, ross.id, mary.id]));
    for (const id of [studio.coachId, ross.id, mary.id]) expect(await cuentaDeCoach(db, id)).toBeNull();
    expect(await coachesSinCuenta(db, [])).toEqual(new Set());
  });

  it('si el cambio falla, el aviso no queda (va en la misma transacción)', async () => {
    // El aviso va en la misma transacción que el cambio: si `alGuardar` (que corre dentro de ella) lanza, no queda nada.
    // (Una hora inválida como '25:00' no sirve: `moveClass` la rechaza antes de abrir la transacción.)
    const falla = async () => { throw new Error('falla a propósito'); };
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    const otra = ross.id;
    const c1 = await makeClass(db, studio, '2026-12-10', '09:00');
    await expect(cancelClass(db, SISTEMA, { classId: c1 }, NOW, falla)).rejects.toThrow('falla a propósito');
    const c2 = await makeClass(db, studio, '2026-12-11', '09:00');
    await expect(moveClass(db, SISTEMA, { classId: c2, time: '10:00' }, NOW, falla)).rejects.toThrow('falla a propósito');
    const c3 = await makeClass(db, studio, '2026-12-12', '09:00');
    await expect(changeClassCoach(db, SISTEMA, { classId: c3, coachId: otra }, NOW, falla)).rejects.toThrow('falla a propósito');
    await makeClass(db, studio, '2026-12-13', '09:00');
    await makeClass(db, studio, '2026-12-13', '18:00');
    await expect(closeDay(db, SISTEMA, { date: '2026-12-13' }, NOW, falla)).rejects.toThrow('falla a propósito');
    expect(await avisosDeLaCoach(coach.id)).toHaveLength(0);
  });

  it('una clase extra cuyo «Te toca una clase nueva» aún no sale: cancelar, mover, cambiar la coach o volver a abrir no avisa (plan de la 2b, decisión 16)', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const id = await makeClass(db, studio, '2026-12-10', '09:00');
    const cls = { id, localDate: '2026-12-10', startsAt: at('2026-12-10', '09:00'), coachId: studio.coachId, extra: true, avisoCoachAt: null };
    const cambios: CambioDeClase[] = [
      { tipo: 'cancelada', cls },
      { tipo: 'movida', cls, antes: at('2026-12-10', '08:00') },
      { tipo: 'coach', cls, coachAntes: studio.coachId, nombreNueva: 'Gaby' },
      { tipo: 'reabierta', cls },
    ];
    for (const c of cambios) await avisarCoach(db, c, null);
    expect(await avisosDeLaCoach(coach.id)).toEqual([]);
    // Ya avisada (o abierta por ella misma), como cualquier clase.
    await avisarCoach(db, { tipo: 'cancelada', cls: { ...cls, avisoCoachAt: NOW } }, null);
    expect((await avisosDeLaCoach(coach.id)).map((x) => x.message)).toEqual(['Se canceló tu clase de las 9:00 AM del jueves 10.']);
  });
});

describe('el reloj: el aviso de una clase extra, a los 5 minutos (plan de la 2b, decisión 16)', () => {
  /** Una clase extra abierta a las 7:00 del 9 (`NOW`), el jueves 10 a las 9:00, con su aviso pendiente. */
  const extra = async (o: Partial<typeof classSession.$inferInsert> = {}) =>
    (
      await db
        .insert(classSession)
        .values({ localDate: '2026-12-10', startsAt: at('2026-12-10', '09:00'), durationMinutes: 50, coachId: studio.coachId, extra: true, createdAt: NOW, ...o })
        .returning()
    )[0];
  const despues = (m: number) => new Date(NOW.getTime() + m * 60_000);
  const marca = async (id: string) => (await db.select({ a: classSession.avisoCoachAt }).from(classSession).where(eq(classSession.id, id)))[0].a;

  it('a los 4 minutos, nada; a los 5, «Te toca una clase nueva…» a su coach y la marca; la vuelta siguiente no repite', async () => {
    expect(ESPERA_AVISO_EXTRA_MIN).toBe(5);
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const cls = await extra();
    expect(await avisarExtras(db, despues(4))).toBe(0);
    expect(await avisosDeLaCoach(coach.id)).toEqual([]);
    expect(await marca(cls.id)).toBeNull();
    expect(await avisarExtras(db, despues(5))).toBe(1);
    expect(await avisosDeLaCoach(coach.id)).toEqual([
      { message: 'Te toca una clase nueva: el jueves 10 a las 9:00 AM.', href: `/panel/clases?dia=2026-12-10&clase=${cls.id}`, refId: cls.id },
    ]);
    expect(await marca(cls.id)).toEqual(despues(5));
    expect(await avisarExtras(db, despues(6))).toBe(0);
    expect(await avisosDeLaCoach(coach.id)).toHaveLength(1);
  });

  it('una cancelada o una del horario de siempre, nada; una que ya empezó, solo la marca', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const cancelada = await extra({ status: 'cancelada', cancelledAt: NOW });
    await db.insert(classSession).values({ localDate: '2026-12-10', startsAt: at('2026-12-10', '18:00'), durationMinutes: 50, coachId: studio.coachId, createdAt: NOW });
    const empezada = await extra({ localDate: '2026-12-09', startsAt: at('2026-12-09', '07:03') });
    expect(await avisarExtras(db, despues(5))).toBe(1);
    expect(await avisosDeLaCoach(coach.id)).toEqual([]);
    expect(await marca(empezada.id)).toEqual(despues(5));
    expect(await marca(cancelada.id)).toBeNull();
  });

  it('una coach sin cuenta: solo la marca, y no se vuelve a intentar', async () => {
    const cls = await extra();
    expect(await avisarExtras(db, despues(5))).toBe(1);
    expect(await db.select().from(notification)).toHaveLength(0);
    expect(await marca(cls.id)).toEqual(despues(5));
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    expect(await avisarExtras(db, despues(10))).toBe(0);
    expect(await avisosDeLaCoach(coach.id)).toEqual([]);
  });

  it('va en el paso del reloj de cada minuto, con la llave `extras`', async () => {
    await extra();
    expect((await runBookingTick(db, despues(5))).extras).toBe(1);
    expect((await runBookingTick(db, despues(6))).extras).toBe(0);
  });
});
