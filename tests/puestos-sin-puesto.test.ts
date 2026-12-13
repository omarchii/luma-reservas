// tests/puestos-sin-puesto.test.ts
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, puesto, roleTemplate, user } from '@/db/schema';
import { insertMember } from '@/lib/accounts/service';
import { isPgCode } from '@/lib/errors';
import { loadMember } from '@/lib/member';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { volverSoporte } from '@/lib/permissions/reparto';
import { cuentaSinPuesto, getAllRoleTemplates, getRoleTemplate, getUserPermissions, syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

const REDES = 'p_redes00001';

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

const lista = async (s: Promise<Set<PermissionKey>>) => [...(await s)].sort();
/** Un puesto agregado, «Redes», con lo que empieza (como lo dejaría crearPuesto de A5). */
async function agregarRedes(permisos: PermissionKey[] = []) {
  await db.insert(puesto).values({ clave: REDES, nombre: 'Redes', nombreComparar: 'redes' });
  if (permisos.length) await db.insert(roleTemplate).values(permisos.map((permissionKey) => ({ role: REDES, permissionKey })));
}

describe('ninguna cuenta sin puesto, salvo Soporte (user_con_puesto, 2026-12-13)', () => {
  it('la base no deja una cuenta sin puesto: ni al darla de alta ni al quitárselo', async () => {
    await expect(db.insert(user).values({ id: 'bety', name: 'Bety', email: 'bety@prueba.mx', role: null })).rejects.toSatisfy((e) => isPgCode(e, '23514'));
    const vero = await makeMember(db, { name: 'Vero', role: 'recepcion', permissions: [] });
    await expect(db.update(user).set({ role: null }).where(eq(user.id, vero.id))).rejects.toSatisfy((e) => isPgCode(e, '23514'));
  });

  it('con puesto, sea de los tres o agregado, vale lo guardado', async () => {
    await agregarRedes();
    const lu = await makeMember(db, { name: 'Lu', role: REDES, permissions: ['galeria.editar'] });
    const vero = await makeMember(db, { name: 'Vero', role: 'recepcion', permissions: ['alumnas.ver'] });
    expect(await lista(getUserPermissions(db, lu.id))).toEqual(['galeria.editar']);
    expect(await lista(getUserPermissions(db, vero.id))).toEqual(['alumnas.ver']);
  });

  it('Soporte queda fuera de la regla: aun sin puesto conserva sus permisos', async () => {
    const dev = await makeMember(db, { name: 'Dev', role: null, support: true, permissions: ['estudio.ver'] });
    expect(await lista(getUserPermissions(db, dev.id))).toEqual(['estudio.ver']);
    expect(cuentaSinPuesto({ role: null, support: true })).toBe(false);
    expect(cuentaSinPuesto({ role: 'coach', support: false })).toBe(false);
  });

  it('el respaldo (`cuentaSinPuesto`): si aun así llegara una cuenta del equipo sin puesto, se le niega todo', () => {
    expect(cuentaSinPuesto({ role: null, support: false })).toBe(true);
  });

  it('quien no existe no tiene permisos', async () => {
    expect(await lista(getUserPermissions(db, 'no-existe'))).toEqual([]);
  });
});

describe('Soporte y el alta leen el puesto de la tabla', () => {
  it('volverSoporte le pone el puesto de Gerencia, también si no tenía: Soporte nunca queda sin puesto', async () => {
    const sin = await makeMember(db, { name: 'Dev', role: null, support: true, permissions: [] });
    const coach = await makeMember(db, { name: 'Dev Dos', role: 'coach', permissions: [] });
    await volverSoporte(db, sin.id);
    await volverSoporte(db, coach.id);
    const filas = await db.select({ role: user.role, support: user.support }).from(user);
    expect(filas.filter((f) => f.support).map((f) => f.role)).toEqual(['duena', 'duena']);
    expect(await loadMember(db, sin.id)).toMatchObject({ role: 'duena', puestoNombre: 'Soporte' });
  });

  it('la bitácora del alta dice el nombre del puesto que está en la tabla', async () => {
    await insertMember(db, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach' }, null);
    await insertMember(db, { name: 'Vero', email: 'vero@correo.mx', role: 'recepcion' }, null);
    await insertMember(db, { name: 'Ximena', email: 'ximena@correo.mx', role: 'duena' }, null);
    const frases = (await db.select({ s: auditLog.summary }).from(auditLog)).map((r) => r.s).sort();
    expect(frases).toEqual(['Agregó a Gaby (Coach)', 'Agregó a Vero (Recepción)', 'Agregó a Ximena (Gerencia)']);
  });
});

describe('las plantillas: los tres y los agregados', () => {
  it('getRoleTemplate y getAllRoleTemplates leen cualquier puesto de la tabla', async () => {
    await agregarRedes(['galeria.editar', 'estudio.ver']);
    expect(await getRoleTemplate(db, REDES)).toEqual(['estudio.ver', 'galeria.editar']);
    const todas = await getAllRoleTemplates(db);
    expect(Object.keys(todas).sort()).toEqual(['coach', 'duena', 'recepcion', REDES].sort());
    expect(todas[REDES]).toEqual(['estudio.ver', 'galeria.editar']);
    expect(todas.coach).toEqual(await getRoleTemplate(db, 'coach'));
  });

  it('syncCatalog solo llena y suma a los tres (spec, «Permisos de versiones futuras»): un agregado vacío se queda vacío', async () => {
    await agregarRedes();
    await syncCatalog(db);
    expect(await getRoleTemplate(db, REDES)).toEqual([]);
    expect((await getAllRoleTemplates(db))[REDES]).toEqual([]);
  });
});

describe('sale lo fijo (spec del panel, sección 9, «Sale lo fijo»)', () => {
  const archivos = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? archivos(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
    });

  it('ni el código ni los scripts usan la lista fija de puestos', () => {
    const raiz = join(__dirname, '..');
    const fijo = /\b(ROLE_KEYS|ROLE_LABELS|ROLE_ORDER|ROLES_WITH_CARD|toRoleKey|cardHint|RoleKey)\b/;
    const con = [...archivos(join(raiz, 'src')), ...archivos(join(raiz, 'scripts'))]
      .filter((p) => fijo.test(readFileSync(p, 'utf8')))
      .map((p) => relative(raiz, p));
    expect(con).toEqual([]);
  });
});
