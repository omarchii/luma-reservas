import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { eq, inArray } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { classSession } from '@/db/schema';
import { loadCambio } from '@/lib/alumna/cambiar-clase';
import { loadCamino } from '@/lib/alumna/camino';
import { loadClase } from '@/lib/alumna/clase';
import { loadEspera, loadFilas } from '@/lib/alumna/espera';
import { loadHorario } from '@/lib/alumna/horario';
import { loadMisClases } from '@/lib/alumna/mis-clases';
import { loadMovimientos } from '@/lib/alumna/movimientos';
import { loadRail } from '@/lib/alumna/rail';
import { abrirBandeja, listInbox } from '@/lib/avisos/bandeja';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { guardarNota } from '@/lib/equipo/nota';
import { memoryStorage } from '@/lib/photos/storage';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
let cls: string;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '08:00');
});

const notaDe = async (id: string) => {
  const [c] = await db.select().from(classSession).where(eq(classSession.id, id));
  return c;
};

describe('nota de la clase', () => {
  it('la escriben Recepción y la coach de la clase; vacía la borra', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    expect(await guardarNota(db, recepcion, { classId: cls, text: '  Ana llega 10 min tarde  ' }, at('2026-11-24', '10:00'))).toEqual({ note: 'Ana llega 10 min tarde' });
    expect(await notaDe(cls)).toMatchObject({ staffNote: 'Ana llega 10 min tarde', staffNoteBy: recepcion.id, staffNoteAt: at('2026-11-24', '10:00') });
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await guardarNota(db, coach, { classId: cls, text: '' }, at('2026-11-24', '11:00'));
    expect(await notaDe(cls)).toMatchObject({ staffNote: null, staffNoteBy: null, staffNoteAt: null });
  });

  it('solo espacios también la borra (la CHECK de la base no lo atraparía)', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await guardarNota(db, gerencia, { classId: cls, text: 'Traer toallas' }, at('2026-11-24', '10:00'));
    expect(await guardarNota(db, gerencia, { classId: cls, text: '   \n\t ' }, at('2026-11-24', '10:05'))).toEqual({ note: null });
    expect(await notaDe(cls)).toMatchObject({ staffNote: null, staffNoteBy: null, staffNoteAt: null });
  });

  it('es una sola por clase: quien guarda al último la reemplaza', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await guardarNota(db, recepcion, { classId: cls, text: 'Primera' }, at('2026-11-24', '10:00'));
    await guardarNota(db, coach, { classId: cls, text: 'Segunda' }, at('2026-11-24', '10:30'));
    expect(await notaDe(cls)).toMatchObject({ staffNote: 'Segunda', staffNoteBy: coach.id, staffNoteAt: at('2026-11-24', '10:30') });
  });

  it('140 letras sí (después de quitar espacios); 141 no', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    expect(await guardarNota(db, recepcion, { classId: cls, text: ` ${'x'.repeat(140)} ` }, at('2026-11-24', '10:00'))).toEqual({ note: 'x'.repeat(140) });
  });

  it('más de 140 letras no; una coach que no la da, tampoco', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(guardarNota(db, recepcion, { classId: cls, text: 'x'.repeat(141) }, at('2026-11-24', '10:00'))).rejects.toThrow('Es muy larga. Usa hasta 140 letras.');
    const otra = await makeEquipo(db, 'coach');
    await expect(guardarNota(db, otra, { classId: cls, text: 'hola' }, at('2026-11-24', '10:00'))).rejects.toThrow('No encontramos esa clase.');
    expect((await notaDe(cls)).staffNote).toBeNull();
  });

  it('quien ve la clase sin «Escribir la nota» no puede; una clase que no existe, tampoco', async () => {
    const soloVe = await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas'] });
    await expect(guardarNota(db, soloVe, { classId: cls, text: 'hola' }, at('2026-11-24', '10:00'))).rejects.toThrow('No tienes permiso');
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(guardarNota(db, recepcion, { classId: 'no-es-uuid', text: 'hola' }, at('2026-11-24', '10:00'))).rejects.toThrow('No encontramos esa clase.');
    await expect(guardarNota(db, recepcion, { classId: '00000000-0000-4000-8000-000000000000', text: 'hola' }, at('2026-11-24', '10:00'))).rejects.toThrow('No encontramos esa clase.');
  });
});

/** Las notas del equipo nunca llegan a la cuenta de la alumna (carril del panel, 2026-12-01). */
describe('la nota no sale del panel', () => {
  const archivos = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? archivos(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
    });
  const raiz = join(__dirname, '..', 'src');
  const deLaAlumna = () => {
    const donde = ['app/alumna', 'lib/alumna', 'lib/avisos', 'lib/publish', 'app/api'].flatMap((d) => archivos(join(raiz, d)));
    donde.push(join(raiz, 'lib/booking/notices.ts'));
    return donde;
  };

  it('ningún archivo de la alumna, de los avisos ni de la web pública la lee', () => {
    const conNota = deLaAlumna().filter((p) => /staffNote|staff_note/.test(readFileSync(p, 'utf8')));
    expect(conNota).toEqual([]);
  });

  it('ni trae la fila entera de la clase (una columna nueva se colaría sola)', () => {
    const filaEntera = /select\(\)\s*\.from\(classSession\)|:\s*classSession\s*[,}]/;
    const conFila = deLaAlumna().filter((p) => filaEntera.test(readFileSync(p, 'utf8')));
    expect(conFila).toEqual([]);
  });

  it('con una nota guardada, nada de lo que lee la alumna la trae (Mis clases, la clase, la lista, el horario, la bandeja y más)', async () => {
    const SECRETA = 'NOTA-SECRETA-del-equipo';
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, at('2026-11-23', '10:00'));
    const reserva = await book(db, alumna(ana), { studentId: ana, classId: cls }, at('2026-11-23', '10:00'));
    const llena = await makeClass(db, studio, '2026-11-25', '09:00');
    await fillClass(db, llena, at('2026-11-23', '10:00'));
    const fila = await joinWaitlist(db, alumna(ana), { studentId: ana, classId: llena }, at('2026-11-23', '11:00'));
    await db.update(classSession).set({ staffNote: SECRETA }).where(inArray(classSession.id, [cls, llena]));
    const now = at('2026-11-24', '10:00');
    const storage = memoryStorage();
    const todo = JSON.stringify([
      reserva,
      fila,
      await loadMisClases(db, ana, now),
      await loadClase(db, cls, ana, now, { storage }),
      await loadEspera(db, llena, ana, now, { storage }),
      await loadFilas(db, ana, now),
      await loadHorario(db, ana, now, { storage }),
      await loadRail(db, ana, now, { storage }),
      await loadCamino(db, ana, now),
      await loadMovimientos(db, ana, now),
      await loadCambio(db, ana, reserva.bookingId, now),
      await listInbox(db, ana),
      await abrirBandeja(db, ana, now),
    ]);
    // Que de verdad se leyó algo de esas clases (si no, la prueba pasaría vacía).
    expect(todo).toContain(cls);
    expect(todo).toContain(llena);
    expect(todo).not.toContain(SECRETA);
  });
});
