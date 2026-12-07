// tests/permissions-alumnas.test.ts
import { describe, expect, it } from 'vitest';
import { eq, inArray } from 'drizzle-orm';
import { user, userPermission } from '@/db/schema';
import { DEFAULT_ROLE_TEMPLATES, PERMISSION_CATALOG, type PermissionKey } from '@/lib/permissions/catalog';
import { PERMISSION_GROUPS } from '@/lib/permissions/groups';
import { LOTE_ALUMNAS, repartirPermisosNuevos } from '@/lib/permissions/reparto';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

const NUEVOS: PermissionKey[] = [
  'alumnas.ver', 'alumnas.alta', 'alumnas.datos', 'alumnas.nota', 'paquetes.vender', 'paquetes.cortesia',
  'clases.devolver', 'clases.devolver_vencido', 'saldo.ajustar',
];
const RECEPCION: PermissionKey[] = ['alumnas.ver', 'alumnas.alta', 'alumnas.datos', 'alumnas.nota', 'paquetes.vender', 'clases.devolver'];

describe('permisos de Alumnas', () => {
  it('están en el catálogo, en el grupo «Alumnas» y en las plantillas de Gerencia y Recepción; la coach no trae ninguno', () => {
    const keys = PERMISSION_CATALOG.map((p) => p.key as string);
    for (const k of NUEVOS) expect(keys).toContain(k);
    expect(PERMISSION_GROUPS.find((g) => g.id === 'alumnas')!.items.map((i) => i.key)).toEqual(NUEVOS);
    expect(NUEVOS.filter((k) => DEFAULT_ROLE_TEMPLATES.duena.includes(k))).toEqual(NUEVOS);
    expect(NUEVOS.filter((k) => DEFAULT_ROLE_TEMPLATES.recepcion.includes(k))).toEqual(RECEPCION);
    expect(NUEVOS.filter((k) => DEFAULT_ROLE_TEMPLATES.coach.includes(k))).toEqual([]);
  });

  it('la descripción de «Ver lo de salud en todas las clases» dice que también es en la ficha', () => {
    expect(PERMISSION_CATALOG.find((p) => p.key === 'salud.ver_todas')!.description).toMatch(/ficha/);
  });

  it('el reparto da a cada cuenta lo de su plantilla, a Soporte los nueve, y una sola vez', async () => {
    const db = await createTestDb();
    await syncCatalog(db);
    const g = await makeMember(db, { role: 'duena', permissions: [] });
    const r = await makeMember(db, { role: 'recepcion', permissions: [] });
    const c = await makeMember(db, { role: 'coach', permissions: [] });
    const s = await makeMember(db, { role: 'duena', permissions: [], support: true });
    const de = async (id: string) =>
      (await db.select({ k: userPermission.permissionKey }).from(userPermission).where(eq(userPermission.userId, id))).map((x) => x.k).sort();
    expect(await repartirPermisosNuevos(db, LOTE_ALUMNAS)).toBe(9 + 6 + 9);
    expect(await de(g.id)).toEqual([...NUEVOS].sort());
    expect(await de(r.id)).toEqual([...RECEPCION].sort());
    expect(await de(c.id)).toEqual([]);
    expect(await de(s.id)).toEqual([...NUEVOS].sort());
    expect(await repartirPermisosNuevos(db, LOTE_ALUMNAS)).toBe(0);
    // Filtra por las cuatro cuentas creadas: no depende de que createTestDb no siembre ninguna.
    expect(await db.select({ id: user.id }).from(user).where(inArray(user.id, [g.id, r.id, c.id, s.id]))).toHaveLength(4);
  });
});
