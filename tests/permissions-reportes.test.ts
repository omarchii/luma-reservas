import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { and, eq, inArray } from 'drizzle-orm';
import { ChartNoAxesColumn } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { ICONO_DE_GRUPO } from '@/components/panel/puestos/grupo-permisos';
import { permission, roleTemplate, systemState, userPermission } from '@/db/schema';
import { DEFAULT_ROLE_TEMPLATES, PERMISSION_CATALOG, type PermissionKey } from '@/lib/permissions/catalog';
import { describePermissions, permissionPhrase, shortPermissions } from '@/lib/permissions/describe';
import { GRUPO_IDS, PERMISSION_GROUPS } from '@/lib/permissions/groups';
import { LOTE_REPORTES, repartirPermisosNuevos } from '@/lib/permissions/reparto';
import { getRoleTemplate, permisosGuardados, syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember, makePuesto } from './helpers/db';

const NUEVOS: PermissionKey[] = ['reportes.ver', 'reportes.exportar'];

// Los textos de la spec 4b §8. El grupo de Permisos lleva los mismos, como el dibujo aprobado.
const TEXTOS: Record<string, { label: string; description: string }> = {
  'reportes.ver': { label: 'Ver los reportes', description: 'Cómo va el estudio: ocupación, faltas, alumnas y paquetes. De cada cosa ve solo lo que ya puede ver en el panel.' },
  'reportes.exportar': { label: 'Exportar a Excel', description: 'Baja a su aparato los reportes y los datos de las alumnas, con su teléfono y su correo.' },
};

const de = async (db: Awaited<ReturnType<typeof createTestDb>>, id: string) => [...(await permisosGuardados(db, id))].sort();

describe('permisos de Reportes (spec 4b §8)', () => {
  it('están al final del catálogo, después de los de Caja, con su nombre y su descripción', () => {
    expect(PERMISSION_CATALOG.slice(-NUEVOS.length)).toEqual(NUEVOS.map((key) => ({ key, ...TEXTOS[key] })));
  });

  it('el grupo «Reportes», entre Caja y Ajustes, con los dos y los mismos textos', () => {
    const i = GRUPO_IDS.indexOf('reportes');
    expect(GRUPO_IDS.slice(i - 1, i + 2)).toEqual(['caja', 'reportes', 'ajustes']);
    expect(PERMISSION_GROUPS.map((g) => g.id)).toEqual([...GRUPO_IDS]);
    expect(PERMISSION_GROUPS[i]).toEqual({ id: 'reportes', title: 'Reportes', items: NUEVOS.map((key) => ({ key, ...TEXTOS[key] })) });
  });

  it('su ícono, el del dibujo; ningún grupo se queda sin el suyo', () => {
    expect(ICONO_DE_GRUPO.reportes).toBe(ChartNoAxesColumn);
    for (const id of GRUPO_IDS) expect(ICONO_DE_GRUPO[id], id).toBeDefined();
  });

  it('Gerencia trae los dos; Recepción y la coach, ninguno', () => {
    expect(NUEVOS.filter((k) => DEFAULT_ROLE_TEMPLATES.duena.includes(k))).toEqual(NUEVOS);
    expect(NUEVOS.filter((k) => DEFAULT_ROLE_TEMPLATES.recepcion.includes(k))).toEqual([]);
    expect(NUEVOS.filter((k) => DEFAULT_ROLE_TEMPLATES.coach.includes(k))).toEqual([]);
  });

  it('en palabras: cada uno con su frase; Gerencia sigue pudiendo «todo»', () => {
    expect(NUEVOS.map(permissionPhrase)).toEqual(['ver los reportes', 'exportar a Excel']);
    expect(describePermissions('Dani', NUEVOS)).toBe('Dani puede ver los reportes y exportar a Excel. Nada más.');
    expect(shortPermissions(NUEVOS)).toBe('Los reportes y exportar a Excel');
    expect(shortPermissions(DEFAULT_ROLE_TEMPLATES.duena)).toBe('Todo');
  });

  it('como en producción: a la base que ya existía, syncCatalog le suma los dos a la plantilla de Gerencia y el lote los reparte a sus cuentas, una sola vez', async () => {
    const db = await createTestDb();
    await syncCatalog(db);
    // La base de antes: los dos no existen, ni en el catálogo ni en las plantillas, y el lote no se ha corrido.
    await db.delete(roleTemplate).where(inArray(roleTemplate.permissionKey, NUEVOS));
    await db.delete(permission).where(inArray(permission.key, NUEVOS));
    await db.delete(systemState).where(eq(systemState.key, LOTE_REPORTES.key));
    const g1 = await makeMember(db, { role: 'duena', permissions: [] });
    const g2 = await makeMember(db, { role: 'duena', permissions: ['caja.ingresos'] });
    const r = await makeMember(db, { role: 'recepcion', permissions: ['alumnas.ver'] });
    const c = await makeMember(db, { role: 'coach', permissions: [] });
    await syncCatalog(db);
    expect((await getRoleTemplate(db, 'duena')).filter((k) => NUEVOS.includes(k))).toEqual(NUEVOS);
    for (const p of ['recepcion', 'coach'] as const) expect((await getRoleTemplate(db, p)).filter((k) => NUEVOS.includes(k)), p).toEqual([]);
    expect(await repartirPermisosNuevos(db, LOTE_REPORTES)).toBe(2 + 2);
    expect(await de(db, g1.id)).toEqual([...NUEVOS].sort());
    expect(await de(db, g2.id)).toEqual(['caja.ingresos', ...NUEVOS].sort());
    expect(await de(db, r.id)).toEqual(['alumnas.ver']);
    expect(await de(db, c.id)).toEqual([]);
    // Ya repartido: si a alguien se le quita uno, volver a correrlo no se lo regresa.
    await db.delete(userPermission).where(and(eq(userPermission.userId, g1.id), eq(userPermission.permissionKey, 'reportes.exportar')));
    expect(await repartirPermisosNuevos(db, LOTE_REPORTES)).toBe(0);
    expect(await de(db, g1.id)).toEqual(['reportes.ver']);
  });

  it('a un puesto agregado no le llegan, aunque su plantilla los traiga', async () => {
    const db = await createTestDb();
    await syncCatalog(db);
    const clave = await makePuesto(db, { nombre: 'Redes', permisos: NUEVOS });
    const redes = await makeMember(db, { role: clave, permissions: [] });
    expect(await repartirPermisosNuevos(db, LOTE_REPORTES)).toBe(0);
    expect(await de(db, redes.id)).toEqual([]);
  });

  it('el lote trae los dos en el orden del catálogo, con su clave de estado', () => {
    expect([...LOTE_REPORTES.keys]).toEqual(NUEVOS);
    expect(LOTE_REPORTES.key).toBe('permisos.reparto.reportes');
  });

  it('release y seed reparten Reportes después de Caja y antes de la nota en todas', () => {
    for (const f of ['release-pasos.ts', 'seed.ts']) {
      const src = readFileSync(join(__dirname, '..', 'scripts', f), 'utf8');
      const caja = src.indexOf('LOTE_CAJA)');
      const reportes = src.indexOf('LOTE_REPORTES)');
      expect(caja, f).toBeGreaterThan(-1);
      expect(reportes, f).toBeGreaterThan(caja);
      expect(src.indexOf('repartirNotaTodas(db)'), f).toBeGreaterThan(reportes);
    }
  });
});
