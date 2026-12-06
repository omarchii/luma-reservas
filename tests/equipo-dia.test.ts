import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { classSession, studentHealth } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { claseParaEquipo, diaParaEquipo } from '@/lib/equipo/dia';
import { memoryStorage } from '@/lib/photos/storage';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Filled, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
let ocho: string;
let nueve: string;
let llena: Filled[];
const NOW = at('2026-11-25', '07:00');
const storage = memoryStorage();
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  ocho = await makeClass(db, studio, '2026-11-25', '08:00');
  nueve = await makeClass(db, studio, '2026-11-25', '09:00');
  llena = await fillClass(db, ocho, at('2026-11-23', '10:00'));
});

describe('el día para el equipo', () => {
  it('Recepción ve las dos clases con sus lugares; sin salud', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const dia = await diaParaEquipo(db, recepcion, '2026-11-25', NOW, { storage });
    expect(dia.map((c) => [c.time, c.ocupados, c.lugares.length])).toEqual([['08:00', 5, 5], ['09:00', 0, 5]]);
    expect(dia[0].lugares[0].reserva?.salud).toBeNull();
    expect(dia[0].acceso).toMatchObject({ ver: true, reservar: true, cancelar: false, mover: false, cambiarCoach: false, salud: false });
  });

  it('una coach sin ficha ligada no ve nada; la de la clase ve las suyas', async () => {
    expect(await diaParaEquipo(db, await makeEquipo(db, 'coach'), '2026-11-25', NOW, { storage })).toEqual([]);
    const jose = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    expect(await diaParaEquipo(db, jose, '2026-11-25', NOW, { storage })).toHaveLength(2);
  });

  it('marca «sin clases» a quien no le queda ninguna después de esta, y «vence ese día»', async () => {
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, at('2026-10-26', '10:00')); // empieza el 26 oct + 30 días (`addDays`): vence el 25 nov
    await book(db, alumna(ana), { studentId: ana, classId: nueve }, at('2026-11-24', '10:00'));
    const gerencia = await makeEquipo(db, 'duena');
    const [, n] = await diaParaEquipo(db, gerencia, '2026-11-25', NOW, { storage });
    const suya = n.lugares.find((l) => l.reserva?.alumna.id === ana)!.reserva!;
    expect(suya.marcas).toEqual({ sinClases: true, venceEseDia: true });
    expect(llena.length).toBe(5);
    const [o] = await diaParaEquipo(db, gerencia, '2026-11-25', NOW, { storage });
    expect(o.lugares[0].reserva!.marcas).toEqual({ sinClases: false, venceEseDia: false });
  });
});

describe('una clase para el equipo', () => {
  it('lo de salud: la coach de la clase y Gerencia; lesión y embarazo con permiso; el contacto, aunque lo haya retirado', async () => {
    const [a, b, c3, d] = llena;
    await db.insert(studentHealth).values([
      { studentId: a.studentId, hasInjury: true, injury: 'Rodilla', pregnant: false, emergencyName: 'Luis', emergencyPhone: '998 000 0000', consentAt: NOW, consentVersion: '1' },
      // Retiró el permiso, sin contacto: nada.
      { studentId: b.studentId, hasInjury: true, injury: 'Hombro', pregnant: false, emergencyName: '', emergencyPhone: '', consentAt: NOW, consentVersion: '1', consentWithdrawnAt: NOW },
      // Retiró el permiso, con contacto: solo el contacto (decisión 7).
      { studentId: c3.studentId, hasInjury: true, injury: 'Espalda', pregnant: true, emergencyName: 'Rosa', emergencyPhone: '998 111 0000', consentAt: NOW, consentVersion: '1', consentWithdrawnAt: NOW },
      // Con permiso y todo en «No»: nada que enseñar.
      { studentId: d.studentId, hasInjury: false, injury: '', pregnant: false, emergencyName: '', emergencyPhone: '', consentAt: NOW, consentVersion: '1' },
    ]);
    const jose = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const c = await claseParaEquipo(db, jose, ocho, NOW, { storage });
    const de = (id: string) => c.lugares.find((l) => l.reserva?.alumna.id === id)!.reserva!.salud;
    expect(de(a.studentId)).toEqual({ lesion: 'Rodilla', embarazo: false, emergencia: { nombre: 'Luis', telefono: '998 000 0000' } });
    expect(de(b.studentId)).toBeNull();
    expect(de(c3.studentId)).toEqual({ lesion: null, embarazo: false, emergencia: { nombre: 'Rosa', telefono: '998 111 0000' } });
    expect(de(d.studentId)).toBeNull();
    expect(de(llena[4].studentId)).toBeNull(); // nunca la llenó
    const gerencia = await makeEquipo(db, 'duena');
    expect((await claseParaEquipo(db, gerencia, ocho, NOW, { storage })).lugares.find((l) => l.reserva?.alumna.id === a.studentId)!.reserva!.salud).not.toBeNull();
    const recepcion = await makeEquipo(db, 'recepcion');
    expect((await claseParaEquipo(db, recepcion, ocho, NOW, { storage })).lugares.every((l) => !l.reserva || l.reserva.salud === null)).toBe(true);
  });

  it('el día (la vista corta) nunca trae lo de salud, ni a Gerencia', async () => {
    await db.insert(studentHealth).values({ studentId: llena[0].studentId, hasInjury: true, injury: 'Rodilla', pregnant: false, emergencyName: 'Luis', emergencyPhone: '998 000 0000', consentAt: NOW, consentVersion: '1' });
    const [o] = await diaParaEquipo(db, await makeEquipo(db, 'duena'), '2026-11-25', NOW, { storage });
    expect(o.lugares.every((l) => !l.reserva || l.reserva.salud === null)).toBe(true);
  });

  it('trae la fila en su orden, la nota y la hora original si se movió', async () => {
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, at('2026-11-23', '10:00'));
    await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: ocho }, at('2026-11-24', '10:00'));
    await db.update(classSession).set({ staffNote: 'Ana viene lesionada', movedFrom: at('2026-11-25', '07:00'), movedAt: NOW }).where(eq(classSession.id, ocho));
    const c = await claseParaEquipo(db, await makeEquipo(db, 'recepcion'), ocho, NOW, { storage });
    expect(c.fila.map((f) => [f.alumna.name, f.status])).toEqual([['Sofía', 'esperando']]);
    expect(c).toMatchObject({ nota: 'Ana viene lesionada', movidaDe: '07:00' });
  });

  it('una clase que no puede ver no existe para ella', async () => {
    await expect(claseParaEquipo(db, await makeEquipo(db, 'coach'), ocho, NOW, { storage })).rejects.toThrow('No encontramos esa clase.');
  });
});

describe('lo de salud tiene una sola lectura', () => {
  const archivos = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? archivos(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
    });
  it('solo src/lib/alumna/health.ts y el esquema nombran studentHealth', () => {
    const raiz = join(__dirname, '..', 'src');
    const con = archivos(raiz).filter((p) => /studentHealth|student_health/.test(readFileSync(p, 'utf8'))).map((p) => relative(raiz, p).replaceAll('\\', '/'));
    expect(con.filter((p) => !p.startsWith('db/schema/') && p !== 'lib/alumna/health.ts')).toEqual([]);
  });
});
