import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { permission, roleTemplate } from '@/db/schema';
import { PERMISSION_CATALOG } from '@/lib/permissions/catalog';
import { getRoleTemplate, syncCatalog } from '@/lib/permissions/service';
import { createTestDb } from './helpers/db';

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
});

describe('syncCatalog', () => {
  it('carga todos los permisos del catálogo', async () => {
    await syncCatalog(db);
    const rows = await db.select().from(permission);
    expect(rows.map((r) => r.key).sort()).toEqual(PERMISSION_CATALOG.map((p) => p.key).sort());
  });

  it('carga las plantillas por defecto', async () => {
    await syncCatalog(db);
    expect(await getRoleTemplate(db, 'coach')).toEqual(['estudio.ver', 'perfil.proponer']);
    expect(await getRoleTemplate(db, 'recepcion')).toEqual(['estudio.ver']);
  });

  it('no pisa una plantilla que la dueña ya cambió', async () => {
    await syncCatalog(db);
    await db.delete(roleTemplate).where(eq(roleTemplate.role, 'coach'));
    await db.insert(roleTemplate).values({ role: 'coach', permissionKey: 'estudio.ver' });
    await syncCatalog(db);
    expect(await getRoleTemplate(db, 'coach')).toEqual(['estudio.ver']);
  });

  it('un permiso nuevo se agrega a las plantillas que lo traen por defecto', async () => {
    await syncCatalog(db);
    // Simula que 'web.publicar' es nuevo: no está en el catálogo guardado
    await db.delete(permission).where(eq(permission.key, 'web.publicar'));
    await syncCatalog(db);
    expect(await getRoleTemplate(db, 'duena')).toContain('web.publicar');
    expect(await getRoleTemplate(db, 'coach')).not.toContain('web.publicar');
  });
});
