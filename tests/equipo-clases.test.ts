import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, classSession } from '@/db/schema';
import { cancelarClase, cerrarDia } from '@/lib/equipo/clases';
import { createTestDb } from './helpers/db';
import { at, fillClass, makeClass, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
let cls: string;
const NOW = at('2026-11-23', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '08:00');
  await fillClass(db, cls, NOW);
});

describe('cancelar y cerrar desde el panel', () => {
  it('Gerencia cancela y queda en la bitácora; Recepción no puede', async () => {
    await expect(cancelarClase(db, await makeEquipo(db, 'recepcion'), { classId: cls }, NOW)).rejects.toThrow('No tienes permiso');
    const r = await cancelarClase(db, await makeEquipo(db, 'duena'), { classId: cls, reason: 'Se fue la luz' }, NOW);
    expect(r.returned).toBe(5);
    expect((await db.select().from(auditLog))[0]).toMatchObject({ action: 'clase.cancelar', entityId: cls, summary: 'Canceló la clase del 25 nov a las 8:00 AM' });
  });

  it('cerrar un día pide el permiso y anota cuántas clases cerró', async () => {
    await makeClass(db, studio, '2026-11-25', '09:00');
    await expect(cerrarDia(db, await makeEquipo(db, 'recepcion'), { date: '2026-11-25' }, NOW)).rejects.toThrow('No tienes permiso');
    const r = await cerrarDia(db, await makeEquipo(db, 'duena'), { date: '2026-11-25' }, NOW);
    expect(r.classes).toHaveLength(2);
    expect((await db.select().from(classSession)).every((c) => c.status === 'cancelada')).toBe(true);
    expect((await db.select().from(auditLog))[0]).toMatchObject({ action: 'dia.cerrar', summary: 'Cerró el día 25 nov (2 clases)' });
  });
});
