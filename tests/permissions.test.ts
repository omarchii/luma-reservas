import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, permission, roleTemplate, systemState, user } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { PERMISSION_CATALOG } from '@/lib/permissions/catalog';
import {
  countActiveHolders,
  getRoleTemplate,
  getUserPermissions,
  setUserPermission,
  syncCatalog,
} from '@/lib/permissions/service';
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
    expect(await getRoleTemplate(db, 'coach')).toEqual(['perfil.proponer', 'clases.ver_propias', 'lista.pasar', 'salud.ver_propias', 'clases.nota']);
    // +6 de Alumnas, 2026-12-07; +1 de Ajustes (ver paquetes y políticas), 2b; +1 la nota en todas las clases (plan de Ajustes);
    // +3 de Caja (corregir formas, el corte y dar códigos de muestra; spec del dinero §14 y spec 3b §10); +1 ver las ventas de hoy (3c)
    expect(await getRoleTemplate(db, 'recepcion')).toEqual([
      'clases.ver_todas', 'clases.nota', 'clases.nota_todas', 'reservas.alumnas', 'pausas.contestar',
      'alumnas.ver', 'alumnas.alta', 'alumnas.datos', 'alumnas.nota', 'paquetes.vender', 'clases.devolver',
      'ajustes.ver',
      'caja.hoy', 'caja.corregir', 'caja.corte', 'codigos.dar',
    ]);
  });

  it('no pisa una plantilla que la dueña ya cambió', async () => {
    await syncCatalog(db);
    await db.delete(roleTemplate).where(eq(roleTemplate.role, 'coach'));
    await db.insert(roleTemplate).values({ role: 'coach', permissionKey: 'estudio.ver' });
    await syncCatalog(db);
    expect(await getRoleTemplate(db, 'coach')).toEqual(['estudio.ver']);
  });

  it('una plantilla que la dueña vació no se vuelve a llenar al desplegar', async () => {
    await syncCatalog(db);
    await db.delete(roleTemplate).where(eq(roleTemplate.role, 'coach'));
    await syncCatalog(db);
    expect(await getRoleTemplate(db, 'coach')).toEqual([]);
  });

  it('una base sembrada antes de la clave de roles iniciados no rellena una plantilla vaciada', async () => {
    await syncCatalog(db);
    await db.delete(systemState).where(eq(systemState.key, 'permisos.roles_iniciados'));
    await db.delete(roleTemplate).where(eq(roleTemplate.role, 'coach'));
    await syncCatalog(db);
    expect(await getRoleTemplate(db, 'coach')).toEqual([]);
  });

  it('un permiso nuevo del catálogo sí se agrega a la plantilla de la dueña aunque esté iniciada', async () => {
    await syncCatalog(db);
    await db.delete(roleTemplate).where(and(eq(roleTemplate.role, 'duena'), eq(roleTemplate.permissionKey, 'web.publicar')));
    await db.delete(permission).where(eq(permission.key, 'web.publicar'));
    await syncCatalog(db);
    expect(await getRoleTemplate(db, 'duena')).toContain('web.publicar');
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
    const afterGrant = await db.select().from(auditLog);
    expect(afterGrant).toHaveLength(1);
    expect(afterGrant[0].action).toBe('permiso.dar');
    expect(afterGrant[0].summary).toBe('Le dio a Gaby el permiso "Cambiar las fotos de la galería"');

    await setUserPermission(db, duena, coach.id, 'galeria.editar', false);
    expect((await getUserPermissions(db, coach.id)).has('galeria.editar')).toBe(false);
    const afterRemove = await db.select().from(auditLog);
    expect(afterRemove).toHaveLength(2);
    expect(afterRemove.find((l) => l.action === 'permiso.quitar')?.summary).toBe(
      'Le quitó a Gaby el permiso "Cambiar las fotos de la galería"',
    );
  });

  it('no anota nada si el cambio no cambia nada', async () => {
    const duena = await makeMember(db);
    const coach = await makeMember(db, { role: 'coach', permissions: ['galeria.editar'] });
    await setUserPermission(db, duena, coach.id, 'galeria.editar', true);
    await setUserPermission(db, duena, coach.id, 'web.publicar', false);
    expect(await db.select().from(auditLog)).toHaveLength(0);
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

  it('las personas inactivas no cuentan como quien maneja las cuentas', async () => {
    const a = await makeMember(db, { name: 'Ximena' });
    const c = await makeMember(db, { name: 'Valeria' });
    await makeMember(db, { name: 'Inactiva', active: false });
    expect(await countActiveHolders(db, 'cuentas.gestionar')).toBe(2);

    await setUserPermission(db, a, c.id, 'cuentas.gestionar', false);
    expect(await countActiveHolders(db, 'cuentas.gestionar')).toBe(1);

    // C ya no lo tiene en la base, aunque su Actor en memoria sí.
    await expect(setUserPermission(db, c, a.id, 'cuentas.gestionar', false)).rejects.toThrow(UserFacingError);
    expect(await countActiveHolders(db, 'cuentas.gestionar')).toBe(1);
  });

  it('rechaza a quien fue desactivada en la base aunque su Actor aún tenga el permiso', async () => {
    const a = await makeMember(db, { name: 'Ximena' });
    const b = await makeMember(db, { name: 'Valeria' });
    await db.update(user).set({ active: false }).where(eq(user.id, a.id));
    await expect(setUserPermission(db, a, b.id, 'galeria.editar', false)).rejects.toThrow(
      'No tienes permiso para hacer esto. Pídele acceso a gerencia.',
    );
  });

  // OJO: PGlite corre las transacciones una tras otra, así que esta prueba NO ejercita lockAccountAdmin
  // (el candado que serializa los cambios en Postgres real). Eso se verifica contra Postgres real en 1C.
  it('dos personas que se quitan el permiso a la vez no dejan la cuenta sin nadie', async () => {
    const a = await makeMember(db, { name: 'Ximena' });
    const b = await makeMember(db, { name: 'Valeria' });
    const results = await Promise.allSettled([
      setUserPermission(db, a, b.id, 'cuentas.gestionar', false),
      setUserPermission(db, b, a.id, 'cuentas.gestionar', false),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await countActiveHolders(db, 'cuentas.gestionar')).toBe(1);
  });
});
