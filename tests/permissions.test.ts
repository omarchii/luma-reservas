import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, permission, roleTemplate } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { PERMISSION_CATALOG } from '@/lib/permissions/catalog';
import { getRoleTemplate, getUserPermissions, setUserPermission, syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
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

describe('setUserPermission', () => {
  it('da y quita un permiso, y lo anota en la bitácora', async () => {
    const duena = await makeMember(db, { name: 'Ximena' });
    const coach = await makeMember(db, { name: 'Gaby', role: 'coach' });

    await setUserPermission(db, duena, coach.id, 'galeria.editar', true);
    expect((await getUserPermissions(db, coach.id)).has('galeria.editar')).toBe(true);

    await setUserPermission(db, duena, coach.id, 'galeria.editar', false);
    expect((await getUserPermissions(db, coach.id)).has('galeria.editar')).toBe(false);

    // Sin columna de secuencia: si createdAt empata se conserva el orden de inserción.
    const log = await db.select().from(auditLog).orderBy(auditLog.createdAt);
    expect(log.map((l) => l.summary)).toEqual([
      'Le dio a Gaby el permiso "Cambiar las fotos de la galería"',
      'Le quitó a Gaby el permiso "Cambiar las fotos de la galería"',
    ]);
  });

  it('rechaza a quien no puede manejar cuentas', async () => {
    const recepcion = await makeMember(db, { role: 'recepcion' });
    const coach = await makeMember(db, { role: 'coach' });
    await expect(setUserPermission(db, recepcion, coach.id, 'galeria.editar', true)).rejects.toThrow(UserFacingError);
    expect((await getUserPermissions(db, coach.id)).has('galeria.editar')).toBe(false);
  });

  it('nadie puede quitarse a sí misma el permiso de manejar cuentas', async () => {
    const duena = await makeMember(db);
    await makeMember(db); // otra dueña, para que no sea la última
    await expect(setUserPermission(db, duena, duena.id, 'cuentas.gestionar', false)).rejects.toThrow(
      'No puedes quitarte este permiso. Pídeselo a otra persona que maneje las cuentas.',
    );
  });

  it('se puede quitar el permiso de cuentas si queda otra persona activa con él', async () => {
    const a = await makeMember(db, { name: 'Ximena' });
    const b = await makeMember(db, { name: 'Valeria' });
    await setUserPermission(db, a, b.id, 'cuentas.gestionar', false);
    expect((await getUserPermissions(db, b.id)).has('cuentas.gestionar')).toBe(false);
  });

  it('no deja sin ninguna persona activa que maneje cuentas (las inactivas no cuentan)', async () => {
    const unica = await makeMember(db, { name: 'Ximena' });
    // 'inactiva' tiene el permiso pero su cuenta está desactivada, así que 'unica' es la última activa.
    // Se usa como Actor directamente: el servicio confía en el Actor que recibe; la sesión (Task 9) ya filtra inactivas.
    const inactiva = await makeMember(db, { name: 'Valeria', active: false });
    await expect(setUserPermission(db, inactiva, unica.id, 'cuentas.gestionar', false)).rejects.toThrow(
      'Tiene que quedar al menos una persona que pueda manejar las cuentas.',
    );
  });
});
