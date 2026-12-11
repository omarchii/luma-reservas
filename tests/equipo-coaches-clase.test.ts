import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { classSession, teamMember, user } from '@/db/schema';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { cambiarCoach, cancelarClase, moverClase } from '@/lib/equipo/clases';
import { coachesParaClase } from '@/lib/equipo/coaches-clase';
import { diaParaEquipo } from '@/lib/equipo/dia';
import { UserFacingError } from '@/lib/errors';
import { alCambiarCoach, alMover, loQuitaDeLaLista, pasaLaHora, seSigueMoviendo, tachaParaMover } from '@/lib/panel/clases/mover';
import { memoryStorage } from '@/lib/photos/storage';
import { at, fillClass, makeClass, makeSlots, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

const NOW = at('2026-12-01', '07:00');
const DIA = '2026-12-02'; // miércoles
const storage = memoryStorage();

let db: Db;
let studio: Studio;
let gerencia: Equipo;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  gerencia = await makeEquipo(db, 'duena');
});

const ficha = async (name: string, kind: 'instructora' | 'fundadora' = 'instructora', removedAt: Date | null = null, sortOrder = 2) =>
  (await db.insert(teamMember).values({ name, role: 'Instructora', kind, sortOrder, removedAt }).returning({ id: teamMember.id }))[0].id;
const leer = (classId: string, e = gerencia, now = NOW) => coachesParaClase(db, e, classId, now, { storage });
/** Lo que recibe la pantalla de una acción (`toActionError` deja pasar el texto de `UserFacingError`). */
const accion = async (p: Promise<{ notified: number }>) => {
  try {
    return { ok: true as const, data: await p };
  } catch (err) {
    if (err instanceof UserFacingError) return { ok: false as const, message: err.message };
    throw err;
  }
};

describe('quién puede dar una clase («¿Quién da la clase?»)', () => {
  it('las instructoras sin baja, sin la de la clase ni la que ya da otra a esa hora, en su orden; con lo que dan ese día', async () => {
    const vero = await ficha('Vero', 'instructora', null, 3);
    const mary = await ficha('Mary Tere', 'instructora', null, 2);
    const ocupada = await ficha('Andrea Silva Tappan');
    await ficha('Angelia', 'fundadora');
    await ficha('Paola', 'instructora', NOW);
    const clase = await makeClass(db, studio, DIA, '19:00');
    await makeClass(db, { ...studio, coachId: vero }, DIA, '08:00');
    await makeClass(db, { ...studio, coachId: mary }, '2026-12-03', '08:00'); // otro día: no cuenta
    await makeClass(db, { ...studio, coachId: ocupada }, DIA, '19:30');
    const r = await leer(clase);
    expect(r.actual.short).toBe('Gaby');
    expect(r.coaches.map((c) => c.id)).toEqual([mary, vero]);
    expect(r.coaches[1]).toMatchObject({ short: 'Vero', manana: true, tarde: false });
    expect(r.coaches[0]).toMatchObject({ manana: false, tarde: false });
    expect(r).toMatchObject({ time: '19:00', alumnas: 0 });
  });

  it('cada coach dice si tiene cuenta: sin cuenta activa no le llega «Te toca la clase» y la hoja dice «avísale tú» (bloque 8, punto 13)', async () => {
    const vero = await ficha('Vero', 'instructora', null, 3);
    const mary = await ficha('Mary Tere', 'instructora', null, 2);
    const conCuenta = await makeEquipo(db, 'coach', { coachId: vero });
    const clase = await makeClass(db, studio, DIA, '19:00');
    expect((await leer(clase)).coaches.map((c) => [c.id, c.sinCuenta])).toEqual([
      [mary, true],
      [vero, false],
    ]);
    // Una cuenta desactivada tampoco recibe avisos.
    await db.update(user).set({ active: false }).where(eq(user.id, conCuenta.id));
    expect((await leer(clase)).coaches.find((c) => c.id === vero)?.sinCuenta).toBe(true);
  });

  it('cómo está ahora: a qué hora quedó y cuántas tienen lugar, que son a las que avisa el servidor', async () => {
    const vero = await ficha('Vero');
    const clase = await makeClass(db, studio, DIA, '19:00');
    const llenas = await fillClass(db, clase, NOW);
    expect((await leer(clase)).alumnas).toBe(llenas.length);
    await moverClase(db, gerencia, { classId: clase, time: '17:00' }, NOW);
    const r = await leer(clase);
    expect(r).toMatchObject({ time: '17:00', alumnas: 5 });
    expect(await cambiarCoach(db, gerencia, { classId: clase, coachId: vero }, NOW)).toEqual({ notified: r.alumnas });
  });

  it('quién sigue después: la del horario de siempre la semana que sigue, aunque esta ya la dé otra; una extra, nadie', async () => {
    const vero = await ficha('Vero');
    await makeSlots(db, [{ weekday: 2, startTime: '19:00', coachId: studio.coachId }]);
    const clase = await makeClass(db, studio, DIA, '19:00');
    const extra = await makeClass(db, studio, DIA, '13:00');
    expect((await leer(clase)).deSiempre).toBe('Gaby');
    expect((await leer(extra)).deSiempre).toBeNull();
    await cambiarCoach(db, gerencia, { classId: clase, coachId: vero }, NOW);
    await moverClase(db, gerencia, { classId: clase, time: '17:00' }, NOW);
    // Movida y con otra coach: sigue contando su hora de siempre.
    expect(await leer(clase)).toMatchObject({ actual: { short: 'Vero' }, deSiempre: 'Gaby' });
  });

  it('si la movió un horario nuevo, sigue quien da su hora nueva: cuenta su renglón del horario, no la hora de antes', async () => {
    const [slot] = await makeSlots(db, [{ weekday: 2, startTime: '18:00', coachId: studio.coachId }]);
    const clase = await makeClass(db, studio, DIA, '18:00');
    await db.update(classSession).set({ slotId: slot, movedFrom: at(DIA, '19:00'), movedAt: NOW }).where(eq(classSession.id, clase));
    expect((await leer(clase)).deSiempre).toBe('Gaby');
  });

  it('cancelada o terminada, no hay nada que elegir; empezada, sí (la suplente)', async () => {
    await ficha('Vero');
    const clase = await makeClass(db, studio, DIA, '19:00');
    expect((await leer(clase, gerencia, at(DIA, '19:10'))).coaches).toHaveLength(1);
    await expect(leer(clase, gerencia, at(DIA, '19:50'))).rejects.toThrow('Esta clase ya terminó.');
    await cancelarClase(db, gerencia, { classId: clase }, NOW);
    await expect(leer(clase)).rejects.toThrow('Esta clase ya estaba cancelada.');
  });

  it('pide «Cambiar de coach»; una clase que no ve, o un id raro, no existe', async () => {
    const vero = await ficha('Vero');
    const clase = await makeClass(db, studio, DIA, '19:00');
    await expect(leer(clase, await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas', 'clases.mover'] }))).rejects.toThrow(SIN_PERMISO);
    const coach = await makeEquipo(db, 'coach', { coachId: vero, permissions: ['clases.ver_propias', 'clases.coach'] });
    await expect(leer(clase, coach)).rejects.toThrow('No encontramos esa clase.');
    await expect(leer('x')).rejects.toThrow('No encontramos esa clase.');
  });
});

describe('lo que la hoja entiende de lo que dice el servidor (con sus textos de verdad)', () => {
  it('repetir lo que ya se guardó: mover y cambiar de coach salen «Listo», y no se avisa dos veces', async () => {
    const vero = await ficha('Vero');
    const clase = await makeClass(db, studio, DIA, '19:00');
    await moverClase(db, gerencia, { classId: clase, time: '12:00' }, NOW);
    const m = await accion(moverClase(db, gerencia, { classId: clase, time: '12:00' }, NOW));
    expect(m.ok).toBe(false);
    expect(alMover(m, { de: '19:00', a: '12:00', perdida: true })).toEqual({ listo: 'Listo. La clase pasó a las 12:00 PM.' });
    await cambiarCoach(db, gerencia, { classId: clase, coachId: vero }, NOW);
    const c = await accion(cambiarCoach(db, gerencia, { classId: clase, coachId: vero }, NOW));
    expect(c.ok).toBe(false);
    expect(alCambiarCoach(c, { dia: DIA, hoy: '2026-12-01', time: '12:00', coach: 'Vero', perdida: true })).toEqual({ listo: 'Listo. El miércoles 2 a las 12:00 PM da la clase Vero.' });
  });

  it('la hora tomada se tacha, la que pasó se quita y la coach ocupada o que ya no está sale de la lista', async () => {
    const vero = await ficha('Vero');
    const clase = await makeClass(db, studio, DIA, '19:00');
    await makeClass(db, { ...studio, coachId: vero }, DIA, '19:30');
    expect(tachaParaMover(await accion(moverClase(db, gerencia, { classId: clase, time: '20:00' }, NOW)))).toBe(true);
    expect(pasaLaHora(await accion(moverClase(db, gerencia, { classId: clase, time: '08:00' }, at(DIA, '09:00'))))).toBe(true);
    expect(loQuitaDeLaLista(await accion(cambiarCoach(db, gerencia, { classId: clase, coachId: vero }, NOW)))).toBe(true);
    const paola = await ficha('Paola', 'instructora', NOW);
    expect(loQuitaDeLaLista(await accion(cambiarCoach(db, gerencia, { classId: clase, coachId: paola }, NOW)))).toBe(true);
  });

  it('si ya no se puede mover, la hoja dice lo mismo que el servidor', async () => {
    const clase = await makeClass(db, studio, DIA, '19:00');
    const enElDia = async (now: Date) => (await diaParaEquipo(db, gerencia, DIA, now, { storage })).find((c) => c.id === clase);
    const tarde = at(DIA, '19:05');
    const r = await accion(moverClase(db, gerencia, { classId: clase, time: '20:00' }, tarde));
    expect(r).toMatchObject({ message: seSigueMoviendo(await enElDia(tarde), tarde) });
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, clase));
    const q = await accion(moverClase(db, gerencia, { classId: clase, time: '20:00' }, NOW));
    expect(q).toMatchObject({ message: seSigueMoviendo(await enElDia(NOW), NOW) });
  });
});
