import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, student, studentNote } from '@/db/schema';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import { claseParaEquipo, diaParaEquipo } from '@/lib/equipo/dia';
import { NOTA_ALUMNA_MAX, guardarNotaAlumna } from '@/lib/equipo/nota-alumna';
import { loadAlumna } from '@/lib/alumna/student';
import { createTestDb } from './helpers/db';
import { at, fillClass, makeClass, makeStudio, type Filled, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
let cls: string;
let llena: Filled[];
const NOW = at('2026-11-23', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '08:00');
  llena = await fillClass(db, cls, NOW);
});

describe('la nota de una alumna', () => {
  it('Recepción la escribe; la coach la ve en su clase; la bitácora no lleva el texto', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await guardarNotaAlumna(db, recepcion, { studentId: llena[0].studentId, text: '  Prefiere el reformer 3  ' }, NOW);
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const c = await claseParaEquipo(db, coach, cls, NOW);
    const r = c.lugares.find((l) => l.reserva?.alumna.id === llena[0].studentId)!.reserva!;
    expect(r.notaAlumna).toBe('Prefiere el reformer 3');
    expect(c.lugares.find((l) => l.reserva?.alumna.id === llena[1].studentId)!.reserva!.notaAlumna).toBeNull();
    const [d] = await diaParaEquipo(db, coach, '2026-11-25', NOW);
    expect(d.lugares.find((l) => l.reserva?.alumna.id === llena[0].studentId)!.reserva!.notaAlumna).toBe('Prefiere el reformer 3');
    const audits = await db.select().from(auditLog);
    expect(audits).toHaveLength(1);
    expect(audits[0].summary).not.toContain('reformer 3');
    expect(JSON.stringify(audits[0].fields ?? null)).not.toContain('reformer 3');
  });
  it('vacía la borra; muy larga no; la coach no la escribe', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await guardarNotaAlumna(db, recepcion, { studentId: llena[0].studentId, text: 'hola' }, NOW);
    await guardarNotaAlumna(db, recepcion, { studentId: llena[0].studentId, text: '   ' }, NOW);
    expect(await db.select().from(studentNote)).toEqual([]);
    await expect(guardarNotaAlumna(db, recepcion, { studentId: llena[0].studentId, text: 'x'.repeat(NOTA_ALUMNA_MAX + 1) }, NOW)).rejects.toThrow(`Usa hasta ${NOTA_ALUMNA_MAX} letras.`);
    await expect(guardarNotaAlumna(db, await makeEquipo(db, 'coach'), { studentId: llena[0].studentId, text: 'x' }, NOW)).rejects.toThrow(SIN_PERMISO);
  });
  it('borrar una nota que no había no deja nada en la bitácora ni falla', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(guardarNotaAlumna(db, recepcion, { studentId: llena[0].studentId, text: '   ' }, NOW)).resolves.toEqual({ text: null });
    expect(await db.select().from(auditLog)).toEqual([]);
    await guardarNotaAlumna(db, recepcion, { studentId: llena[0].studentId, text: 'hola' }, NOW);
    await guardarNotaAlumna(db, recepcion, { studentId: llena[0].studentId, text: '' }, NOW);
    await guardarNotaAlumna(db, recepcion, { studentId: llena[0].studentId, text: '' }, NOW);
    expect((await db.select().from(auditLog)).map((a) => a.summary.split(' ')[0])).toEqual(['Cambió', 'Borró']);
  });
  it('una nota de puros caracteres invisibles (ancho cero o de control) cuenta como vacía', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await guardarNotaAlumna(db, recepcion, { studentId: llena[0].studentId, text: 'hola' }, NOW);
    const invisible = ' \u200B\u200C\u200D\u2060\uFEFF\u0007\u001F\u007F\u0085 ';
    await expect(guardarNotaAlumna(db, recepcion, { studentId: llena[0].studentId, text: invisible }, NOW)).resolves.toEqual({ text: null });
    expect(await db.select().from(studentNote)).toEqual([]);
    await guardarNotaAlumna(db, recepcion, { studentId: llena[1].studentId, text: invisible }, NOW);
    expect(await db.select().from(studentNote)).toEqual([]);
    await guardarNotaAlumna(db, recepcion, { studentId: llena[1].studentId, text: '\u200BReformer 3' }, NOW);
    expect((await db.select().from(studentNote)).map((n) => n.studentId)).toEqual([llena[1].studentId]);
  });
  it('sin permiso no dice si la alumna existe; una alumna que no existe no se crea', async () => {
    const coach = await makeEquipo(db, 'coach');
    await expect(guardarNotaAlumna(db, coach, { studentId: 'no-es-id', text: 'x' }, NOW)).rejects.toThrow(SIN_PERMISO);
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(guardarNotaAlumna(db, recepcion, { studentId: 'no-es-id', text: 'x' }, NOW)).rejects.toThrow('No encontramos a esa alumna.');
  });
  it('a una con la cuenta sin activar (se borró con la ficha abierta) no se le escribe, y no queda en la bitácora', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await db.update(student).set({ active: false }).where(eq(student.id, llena[0].studentId));
    await expect(guardarNotaAlumna(db, recepcion, { studentId: llena[0].studentId, text: 'x' }, NOW)).rejects.toThrow('No encontramos a esa alumna.');
    expect(await db.select().from(studentNote)).toEqual([]);
    expect(await db.select().from(auditLog)).toEqual([]);
  });
  it('lo que lee la app de la alumna no la trae', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await guardarNotaAlumna(db, recepcion, { studentId: llena[0].studentId, text: 'NOTA-SECRETA' }, NOW);
    expect(JSON.stringify(await loadAlumna(db, llena[0].studentId))).not.toContain('NOTA-SECRETA');
  });
});
