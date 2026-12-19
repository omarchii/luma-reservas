import { eq, sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { classSession, studentNotification } from '@/db/schema';
import { createTestDb } from './helpers/db';
import { makeClass, makeStudent, makeStudio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

/* La 0029 (crítica 1, spec §3): dos columnas en `class_session` para la clase abierta sola (F1) y `datos` en el aviso (F8). */

describe('la 0029', () => {
  it('la clase guarda cuándo y quién la abrió sola; de entrada, nada', async () => {
    const db = await createTestDb();
    const studio = await makeStudio(db);
    const gerencia = await makeEquipo(db, 'duena');
    const id = await makeClass(db, studio, '2026-12-03', '18:00');
    expect((await db.select().from(classSession).where(eq(classSession.id, id)))[0]).toMatchObject({ abiertaSolaAt: null, abiertaSolaPor: null });
    const cuando = new Date('2026-11-23T16:00:00.000Z');
    await db.update(classSession).set({ abiertaSolaAt: cuando, abiertaSolaPor: gerencia.id }).where(eq(classSession.id, id));
    expect((await db.select().from(classSession).where(eq(classSession.id, id)))[0]).toMatchObject({ abiertaSolaAt: cuando, abiertaSolaPor: gerencia.id });
  });

  it('quién la abrió apunta a la cuenta y, si la cuenta se borra, queda en nulo (como `dia_abierto.por`)', async () => {
    const db = await createTestDb();
    const r = await db.execute(sql`select confdeltype from pg_constraint where conname = 'class_session_abierta_sola_por_user_id_fk'`);
    expect(r.rows).toEqual([{ confdeltype: 'n' }]);
  });

  it('el aviso guarda sus datos sueltos; los de antes quedan en nulo', async () => {
    const db = await createTestDb();
    const s = await makeStudent(db);
    const base = { studentId: s, kind: 'recordatorio', title: 'Mañana tienes clase', href: '/alumna/mis-clases' };
    const [sin] = await db.insert(studentNotification).values({ ...base, dedupeKey: 'prueba:1' }).returning();
    const [con] = await db.insert(studentNotification).values({ ...base, dedupeKey: 'prueba:2', datos: { v: 1, inicio: '2026-12-03T00:00:00.000Z' } }).returning();
    expect(sin.datos).toBeNull();
    expect(con.datos).toEqual({ v: 1, inicio: '2026-12-03T00:00:00.000Z' });
  });
});
