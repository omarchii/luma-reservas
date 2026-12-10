import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { puesto, user } from '@/db/schema';
import { loadMember } from '@/lib/member';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

describe('loadMember', () => {
  it('devuelve a una persona activa con sus permisos de la base y el nombre de su puesto', async () => {
    const m = await makeMember(db, { role: 'recepcion', permissions: ['cuentas.gestionar'] });
    const loaded = await loadMember(db, m.id);
    expect(loaded).toMatchObject({ id: m.id, name: m.name, role: 'recepcion', puestoNombre: 'Recepción' });
    expect([...(loaded?.permissions ?? [])]).toEqual(['cuentas.gestionar']);
  });

  it('el nombre de un puesto agregado sale de la tabla', async () => {
    await db.insert(puesto).values({ clave: 'p_redes00001', nombre: 'Redes', nombreComparar: 'redes' });
    const m = await makeMember(db, { role: 'p_redes00001', permissions: ['galeria.editar'] });
    expect(await loadMember(db, m.id)).toMatchObject({ role: 'p_redes00001', puestoNombre: 'Redes' });
  });

  it('Soporte se llama «Soporte», aunque su puesto sea el de Gerencia', async () => {
    const s = await makeMember(db, { name: 'Dev', role: 'duena', support: true, permissions: ['estudio.ver'] });
    expect(await loadMember(db, s.id)).toMatchObject({ role: 'duena', puestoNombre: 'Soporte' });
  });

  it('sin puesto: role y puestoNombre null, y ningún permiso aunque tenga guardados (decisión 13)', async () => {
    const m = await makeMember(db, { role: 'recepcion', permissions: ['cuentas.gestionar'] });
    await db.update(user).set({ role: null }).where(eq(user.id, m.id));
    const loaded = await loadMember(db, m.id);
    expect(loaded).toMatchObject({ role: null, puestoNombre: null });
    expect([...(loaded?.permissions ?? [])]).toEqual([]);
  });

  it('devuelve null si la cuenta está desactivada', async () => {
    const m = await makeMember(db, { active: false });
    expect(await loadMember(db, m.id)).toBeNull();
  });

  it('devuelve null si la persona no existe', async () => {
    expect(await loadMember(db, 'no-existe')).toBeNull();
  });
});
