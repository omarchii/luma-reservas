import { describe, expect, it } from 'vitest';
import { teamMember } from '@/db/schema';
import { coachIdDe, comoEquipo } from '@/lib/equipo/acceso';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

const ficha = { role: 'Instructora', kind: 'instructora', sortOrder: 1 } as const;

/** Base con el catálogo de permisos (los de la cuenta lo necesitan). */
async function base() {
  const db = await createTestDb();
  await syncCatalog(db);
  return db;
}

describe('la ficha de coach ligada a la cuenta', () => {
  it('ficha ligada y activa: su id, y comoEquipo la trae con los permisos de la cuenta', async () => {
    const db = await base();
    const cuenta = await makeMember(db, { role: 'coach' });
    const [f] = await db.insert(teamMember).values({ ...ficha, name: 'José', userId: cuenta.id }).returning();
    expect(await coachIdDe(db, cuenta.id)).toBe(f.id);
    expect(await comoEquipo(db, { ...cuenta, role: 'coach' })).toEqual({ id: cuenta.id, name: cuenta.name, permissions: cuenta.permissions, coachId: f.id, role: 'coach' });
  });

  it('ficha quitada del equipo: null', async () => {
    const db = await base();
    const cuenta = await makeMember(db, { role: 'coach' });
    await db.insert(teamMember).values({ ...ficha, name: 'José', userId: cuenta.id, removedAt: new Date() });
    expect(await coachIdDe(db, cuenta.id)).toBeNull();
    expect((await comoEquipo(db, { ...cuenta, role: 'coach' })).coachId).toBeNull();
  });

  it('ficha ligada a otra cuenta: null', async () => {
    const db = await base();
    const cuenta = await makeMember(db, { role: 'coach' });
    const otra = await makeMember(db, { role: 'coach' });
    await db.insert(teamMember).values({ ...ficha, name: 'Mary', userId: otra.id });
    expect(await coachIdDe(db, cuenta.id)).toBeNull();
  });

  it('ficha oculta en la web (visible = false): sigue siendo suya', async () => {
    const db = await base();
    const cuenta = await makeMember(db, { role: 'coach' });
    const [f] = await db.insert(teamMember).values({ ...ficha, name: 'José', userId: cuenta.id, visible: false }).returning();
    expect(await coachIdDe(db, cuenta.id)).toBe(f.id);
  });
});
