import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { classSession, diaAbierto, waitlistEntry } from '@/db/schema';
import { abrirClaseSola, cerrarClaseSola } from '@/lib/booking/abrir-dias';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { ESPERA_ACTIVA, porQueNoSeAbre, porQueNoSeCierra } from '@/lib/booking/clase-sola';
import { grantPackage } from '@/lib/booking/packages';
import { ALGUIEN_RESERVO_NO_SE_CIERRA, YA_LO_VEN } from '@/lib/booking/textos-abrir';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';

/* Abrir y volver a cerrar una sola clase (crítica 1, F1; spec §4). El actor del equipo, con su permiso, lo prueba A2. */

const NOW = at('2026-11-23', '10:00'); // lunes: las alumnas ven hasta el 30 nov
const LEJOS = '2026-12-03';
const programada = { status: 'programada', startsAt: at(LEJOS, '18:00'), abiertaSolaAt: null };

describe('la regla, pura', () => {
  const sinVer = { now: NOW, diaVisible: false };
  it('abrir: en pie, sin empezar y con su día sin ver; ya abierta no es error', () => {
    expect(porQueNoSeAbre(programada, sinVer)).toBeNull();
    expect(porQueNoSeAbre({ ...programada, status: 'cancelada' }, sinVer)).toBe('cancelada');
    expect(porQueNoSeAbre({ ...programada, startsAt: at('2026-11-23', '08:00') }, sinVer)).toBe('empezo');
    expect(porQueNoSeAbre(programada, { now: NOW, diaVisible: true })).toBe('dia_abierto');
    expect(porQueNoSeAbre({ ...programada, abiertaSolaAt: NOW }, sinVer)).toBe('ya_abierta');
  });
  it('cerrar: abierta sola, sin reservas en pie ni espera activa', () => {
    const sola = { ...programada, abiertaSolaAt: NOW };
    expect(porQueNoSeCierra(sola, { ...sinVer, reservasEnPie: 0, enEspera: 0 })).toBeNull();
    expect(porQueNoSeCierra(sola, { ...sinVer, reservasEnPie: 1, enEspera: 0 })).toBe('con_alumnas');
    expect(porQueNoSeCierra(sola, { ...sinVer, reservasEnPie: 0, enEspera: 1 })).toBe('con_alumnas');
    expect(porQueNoSeCierra(programada, { ...sinVer, reservasEnPie: 0, enEspera: 0 })).toBe('ya_cerrada');
    expect(porQueNoSeCierra(sola, { now: NOW, diaVisible: true, reservasEnPie: 0, enEspera: 0 })).toBe('dia_abierto');
  });
  it('la espera que cuenta', () => expect(ESPERA_ACTIVA).toEqual(['esperando', 'ofrecida']));
});

let db: Db;
let studio: Studio;
let clase: string;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  clase = await makeClass(db, studio, LEJOS, '18:00');
});
const fila = async () => (await db.select().from(classSession).where(eq(classSession.id, clase)))[0];
async function conReserva() {
  const s = await makeStudent(db);
  await grantPackage(db, SISTEMA, { studentId: s, typeKey: '12' }, NOW);
  return { s, ...(await book(db, alumna(s), { studentId: s, classId: clase }, NOW)) };
}

describe('abrirClaseSola', () => {
  it('guarda cuándo y quién; un doble toque contesta que ya estaba, sin error', async () => {
    expect(await abrirClaseSola(db, SISTEMA, { classId: clase }, NOW)).toEqual({ yaEstaba: false });
    expect(await fila()).toMatchObject({ abiertaSolaAt: NOW, abiertaSolaPor: null });
    expect(await abrirClaseSola(db, SISTEMA, { classId: clase }, at('2026-11-23', '10:05'))).toEqual({ yaEstaba: true });
    expect((await fila()).abiertaSolaAt).toEqual(NOW);
  });
  it('no la abre si su día ya se ve, si se canceló o si no existe', async () => {
    const cerca = await makeClass(db, studio, '2026-11-26', '18:00');
    await expect(abrirClaseSola(db, SISTEMA, { classId: cerca }, NOW)).rejects.toThrow(YA_LO_VEN);
    await db.insert(diaAbierto).values({ localDate: LEJOS });
    await expect(abrirClaseSola(db, SISTEMA, { classId: clase }, NOW)).rejects.toThrow(YA_LO_VEN);
    await db.delete(diaAbierto);
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, clase));
    await expect(abrirClaseSola(db, SISTEMA, { classId: clase }, NOW)).rejects.toThrow('Esta clase ya estaba cancelada.');
    await expect(abrirClaseSola(db, SISTEMA, { classId: 'no-es-un-id' }, NOW)).rejects.toThrow('Esa clase ya no está en el horario.');
  });
  it('a una alumna, no', async () => {
    // `as never`: el tipo ya no deja pasar a una alumna; aquí se prueba que la función también la frena.
    await expect(abrirClaseSola(db, alumna('s1') as never, { classId: clase }, NOW)).rejects.toThrow('No encontramos esa clase.');
  });
});

describe('cerrarClaseSola', () => {
  beforeEach(async () => void (await abrirClaseSola(db, SISTEMA, { classId: clase }, NOW)));

  it('sin nadie: vuelve a «Sin abrir»; otra vez, ya estaba', async () => {
    expect(await cerrarClaseSola(db, SISTEMA, { classId: clase }, NOW)).toEqual({ yaEstaba: false });
    expect(await fila()).toMatchObject({ abiertaSolaAt: null, abiertaSolaPor: null });
    expect(await cerrarClaseSola(db, SISTEMA, { classId: clase }, NOW)).toEqual({ yaEstaba: true });
  });
  it('con una reserva en pie, no; cancelada a tiempo, ya no cuenta', async () => {
    const { s, bookingId } = await conReserva();
    await expect(cerrarClaseSola(db, SISTEMA, { classId: clase }, NOW)).rejects.toThrow(ALGUIEN_RESERVO_NO_SE_CIERRA);
    expect((await fila()).abiertaSolaAt).toEqual(NOW);
    await cancelBooking(db, alumna(s), { studentId: s, bookingId }, NOW);
    expect(await cerrarClaseSola(db, SISTEMA, { classId: clase }, NOW)).toEqual({ yaEstaba: false });
  });
  it('con alguien esperando, no; retirada, ya no cuenta', async () => {
    const s = await makeStudent(db);
    const [w] = await db.insert(waitlistEntry).values({ classId: clase, studentId: s, status: 'esperando' }).returning({ id: waitlistEntry.id });
    await expect(cerrarClaseSola(db, SISTEMA, { classId: clase }, NOW)).rejects.toThrow(ALGUIEN_RESERVO_NO_SE_CIERRA);
    await db.update(waitlistEntry).set({ status: 'retirada' }).where(eq(waitlistEntry.id, w.id));
    expect(await cerrarClaseSola(db, SISTEMA, { classId: clase }, NOW)).toEqual({ yaEstaba: false });
  });
  it('con su día ya abierto, no se cierra la clase sola', async () => {
    await db.insert(diaAbierto).values({ localDate: LEJOS });
    await expect(cerrarClaseSola(db, SISTEMA, { classId: clase }, NOW)).rejects.toThrow(YA_LO_VEN);
  });
});
