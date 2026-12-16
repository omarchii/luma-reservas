import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, classSession } from '@/db/schema';
import { abrirClaseSolaEquipo, cerrarClaseSolaEquipo } from '@/lib/equipo/abrir';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { createTestDb } from './helpers/db';
import { at, makeClass, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

/* «¿Abrir solo esta clase?» y «¿Cerrar esta clase?» desde el panel (crítica 1, F1; spec §12): `clases.ver_todas` y `clases.abrir`. */

const NOW = at('2026-11-23', '10:00');
let db: Db;
let studio: Studio;
let gerencia: Equipo;
let clase: string;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  gerencia = await makeEquipo(db, 'duena');
  clase = await makeClass(db, studio, '2026-12-03', '18:00');
});
const bitacora = () => db.select({ action: auditLog.action, summary: auditLog.summary, actorId: auditLog.actorId }).from(auditLog);

describe('abrir y cerrar una sola clase desde el panel', () => {
  it('Gerencia la abre: quién, cuándo y su renglón; un doble toque no deja otro', async () => {
    expect(await abrirClaseSolaEquipo(db, gerencia, { classId: clase }, NOW)).toEqual({ yaEstaba: false });
    expect((await db.select().from(classSession).where(eq(classSession.id, clase)))[0]).toMatchObject({ abiertaSolaAt: NOW, abiertaSolaPor: gerencia.id });
    expect(await abrirClaseSolaEquipo(db, gerencia, { classId: clase }, NOW)).toEqual({ yaEstaba: true });
    const renglones = await bitacora();
    expect(renglones).toHaveLength(1);
    expect(renglones[0]).toMatchObject({ action: 'clase.abrir_sola', actorId: gerencia.id });
    expect(renglones[0].summary).toMatch(/^Abrió antes la clase del .+ a las 6:00 PM$/);
  });

  it('la vuelve a cerrar, con su renglón', async () => {
    await abrirClaseSolaEquipo(db, gerencia, { classId: clase }, NOW);
    expect(await cerrarClaseSolaEquipo(db, gerencia, { classId: clase }, NOW)).toEqual({ yaEstaba: false });
    const renglones = await bitacora();
    expect(renglones.map((r) => r.action).sort()).toEqual(['clase.abrir_sola', 'clase.cerrar_sola']);
    expect(renglones.find((r) => r.action === 'clase.cerrar_sola')!.summary).toMatch(/^Cerró otra vez la clase del .+ a las 6:00 PM$/);
  });

  it('Recepción y la coach no la abren ni la cierran', async () => {
    for (const e of [await makeEquipo(db, 'recepcion'), await makeEquipo(db, 'coach', { coachId: studio.coachId })]) {
      await expect(abrirClaseSolaEquipo(db, e, { classId: clase }, NOW)).rejects.toThrow(SIN_PERMISO);
      await expect(cerrarClaseSolaEquipo(db, e, { classId: clase }, NOW)).rejects.toThrow(SIN_PERMISO);
    }
    expect(await bitacora()).toEqual([]);
  });
});
