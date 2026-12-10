// tests/permisos-nota-todas.test.ts
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { permission, puesto, roleTemplate, userPermission } from '@/db/schema';
import { REPARTO_NOTA_TODAS, repartirNotaTodas } from '@/lib/permissions/reparto';
import { getRoleTemplate, permisosGuardados, syncCatalog } from '@/lib/permissions/service';
import { readState } from '@/lib/system-state';
import { createTestDb, makeMember } from './helpers/db';

const REDES = 'p_redes00001';
let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

const tiene = async (id: string) => (await permisosGuardados(db, id)).has('clases.nota_todas');

describe('«Escribir la nota en todas las clases»: syncCatalog y su reparto (sección 12 de la spec del panel)', () => {
  it('syncCatalog la suma a las plantillas de Gerencia y Recepción; no a Coach ni a un puesto agregado', async () => {
    await db.insert(puesto).values({ clave: REDES, nombre: 'Redes', nombreComparar: 'redes' });
    await db.insert(roleTemplate).values({ role: REDES, permissionKey: 'clases.nota' });
    // Una base de antes: el permiso todavía no existía (borrarlo arrastra sus filas en plantillas y cuentas).
    await db.delete(permission).where(eq(permission.key, 'clases.nota_todas'));
    await syncCatalog(db);
    expect(await getRoleTemplate(db, 'duena')).toContain('clases.nota_todas');
    expect(await getRoleTemplate(db, 'recepcion')).toContain('clases.nota_todas');
    expect(await getRoleTemplate(db, 'coach')).not.toContain('clases.nota_todas');
    expect(await getRoleTemplate(db, REDES)).toEqual(['clases.nota']);
  });

  it('se la da a Gerencia y Recepción que ya tienen la nota de las que da, y a Soporte; una sola vez', async () => {
    const g = await makeMember(db, { name: 'Ximena', role: 'duena', permissions: ['clases.nota'] });
    const r = await makeMember(db, { name: 'Dani', role: 'recepcion', permissions: ['clases.ver_todas', 'clases.nota'] });
    // A quien se le quitó la nota no se le da.
    const rSin = await makeMember(db, { name: 'Vero', role: 'recepcion', permissions: ['clases.ver_todas'] });
    const c = await makeMember(db, { name: 'José', role: 'coach', permissions: ['clases.nota'] });
    const s = await makeMember(db, { name: 'Soporte', role: 'duena', support: true, permissions: [] });
    await db.insert(puesto).values({ clave: REDES, nombre: 'Redes', nombreComparar: 'redes' });
    const lu = await makeMember(db, { name: 'Lu', role: REDES, permissions: ['clases.nota'] });
    const bety = await makeMember(db, { name: 'Bety', role: null, permissions: ['clases.nota'] });

    expect(await repartirNotaTodas(db)).toBe(3);
    expect(await tiene(g.id)).toBe(true);
    expect(await tiene(r.id)).toBe(true);
    expect(await tiene(rSin.id)).toBe(false);
    expect(await tiene(c.id)).toBe(false);
    expect(await tiene(s.id)).toBe(true);
    expect(await tiene(lu.id)).toBe(false);
    expect(await tiene(bety.id)).toBe(false);
    expect(await readState(db, REPARTO_NOTA_TODAS)).toMatchObject({ dados: 3 });
    expect(await repartirNotaTodas(db)).toBe(0);
  });

  it('una vez repartido, a quien se le quita no se le regresa; a quien ya la tenía no se le cuenta', async () => {
    const g = await makeMember(db, { name: 'Ximena', role: 'duena', permissions: ['clases.nota', 'clases.nota_todas'] });
    const r = await makeMember(db, { name: 'Dani', role: 'recepcion', permissions: ['clases.nota'] });
    expect(await repartirNotaTodas(db)).toBe(1);
    // Solo «en todas»: conserva la de las que da, así que una segunda corrida sí se la regresaría.
    await db.delete(userPermission).where(and(eq(userPermission.userId, r.id), eq(userPermission.permissionKey, 'clases.nota_todas')));
    expect(await repartirNotaTodas(db)).toBe(0);
    expect(await permisosGuardados(db, r.id)).toEqual(new Set(['clases.nota']));
    expect(await tiene(g.id)).toBe(true);
  });

  it('release y seed la reparten después de syncCatalog y de los lotes', () => {
    for (const f of ['release.ts', 'seed.ts']) {
      const src = readFileSync(join(__dirname, '..', 'scripts', f), 'utf8');
      const sync = src.indexOf('syncCatalog(db)');
      const ajustes = src.indexOf('LOTE_AJUSTES)');
      const nota = src.indexOf('repartirNotaTodas(db)');
      expect(sync, f).toBeGreaterThan(-1);
      expect(ajustes, f).toBeGreaterThan(sync);
      expect(nota, f).toBeGreaterThan(ajustes);
    }
  });
});
