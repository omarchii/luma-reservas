import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { puesto, roleTemplate, user, userPermission } from '@/db/schema';
import { DEFAULT_ROLE_TEMPLATES, PERMISSION_CATALOG } from '@/lib/permissions/catalog';
import { LOTE_RESERVAS, permisosDeSoporte, repartirPermisosNuevos, volverSoporte } from '@/lib/permissions/reparto';
import { getUserPermissions, permisosGuardados, syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

describe('reparto de los permisos de reservas', () => {
  it('da a cada cuenta los nuevos de su plantilla, a Soporte todos menos salud, y una sola vez', async () => {
    const coach = await makeMember(db, { role: 'coach', permissions: ['perfil.proponer'] });
    const recepcion = await makeMember(db, { role: 'recepcion', permissions: [] });
    const gerencia = await makeMember(db, { role: 'duena', permissions: ['cuentas.gestionar'] });
    const soporte = await makeMember(db, { role: 'duena', permissions: [], support: true });
    await repartirPermisosNuevos(db, LOTE_RESERVAS);
    expect([...(await getUserPermissions(db, coach.id))].sort()).toEqual(['clases.nota', 'clases.ver_propias', 'lista.pasar', 'perfil.proponer', 'salud.ver_propias']);
    expect([...(await getUserPermissions(db, recepcion.id))].sort()).toEqual(['clases.nota', 'clases.ver_todas', 'pausas.contestar', 'reservas.alumnas']);
    const g = await getUserPermissions(db, gerencia.id);
    expect(['clases.cancelar', 'clases.mover', 'clases.coach', 'lista.pasar', 'salud.ver_todas'].every((k) => g.has(k as never))).toBe(true);
    expect(g.has('estudio.editar')).toBe(false); // solo los nuevos
    const s = await getUserPermissions(db, soporte.id);
    expect(LOTE_RESERVAS.keys.filter((k) => !s.has(k)).sort()).toEqual(['salud.ver_propias', 'salud.ver_todas']);
    // Una segunda vez no hace nada, aunque Gerencia le haya quitado uno.
    await db.delete(userPermission).where(eq(userPermission.userId, recepcion.id));
    expect(await repartirPermisosNuevos(db, LOTE_RESERVAS)).toBe(0);
    expect(await getUserPermissions(db, recepcion.id)).toEqual(new Set());
  });

  it('usa la plantilla guardada: si Gerencia quitó uno de la de Recepción antes del reparto, no se lo da', async () => {
    await db.delete(roleTemplate).where(eq(roleTemplate.permissionKey, 'clases.nota'));
    const recepcion = await makeMember(db, { role: 'recepcion', permissions: [] });
    await repartirPermisosNuevos(db, LOTE_RESERVAS);
    expect((await getUserPermissions(db, recepcion.id)).has('clases.nota')).toBe(false);
  });

  it('a un puesto agregado no le da nada, aunque su plantilla traiga uno del lote; a una cuenta sin puesto, tampoco', async () => {
    await db.insert(puesto).values({ clave: 'p_redes00001', nombre: 'Redes', nombreComparar: 'redes' });
    await db.insert(roleTemplate).values({ role: 'p_redes00001', permissionKey: 'clases.nota' });
    const redes = await makeMember(db, { role: 'p_redes00001', permissions: [] });
    const sinPuesto = await makeMember(db, { role: null, permissions: [] });
    expect(await repartirPermisosNuevos(db, LOTE_RESERVAS)).toBe(0);
    // Lo guardado, sin mirar el puesto: con `getUserPermissions` una cuenta sin puesto siempre sale vacía.
    expect(await permisosGuardados(db, redes.id)).toEqual(new Set());
    expect(await permisosGuardados(db, sinPuesto.id)).toEqual(new Set());
  });
});

describe('permisos de Soporte', () => {
  // La misma lista la usan el reparto y `pnpm crear-soporte` (decisión 11: Soporte nunca ve lo de salud).
  it('son todos los del catálogo menos los dos de salud', () => {
    const todos = PERMISSION_CATALOG.map((p) => p.key);
    expect(todos.filter((k) => !permisosDeSoporte().includes(k)).sort()).toEqual(['salud.ver_propias', 'salud.ver_todas']);
    expect(permisosDeSoporte().every((k) => todos.includes(k))).toBe(true);
  });

  it('volver Soporte a una cuenta con la plantilla de Gerencia le quita lo de salud y le deja lo demás', async () => {
    const cuenta = await makeMember(db, { role: 'duena' });
    expect(cuenta.permissions.has('salud.ver_todas')).toBe(true); // la plantilla de Gerencia lo trae
    expect(await volverSoporte(db, cuenta.id)).toEqual([]);
    const p = await getUserPermissions(db, cuenta.id);
    expect([...p].sort()).toEqual([...permisosDeSoporte()].sort());
    expect(DEFAULT_ROLE_TEMPLATES.duena.filter((k) => !p.has(k)).sort()).toEqual(['salud.ver_todas']);
    const [u] = await db.select({ support: user.support }).from(user).where(eq(user.id, cuenta.id));
    expect(u.support).toBe(true);
  });
});
