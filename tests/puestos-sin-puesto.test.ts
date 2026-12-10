// tests/puestos-sin-puesto.test.ts
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, puesto, roleTemplate, user } from '@/db/schema';
import { getMember, insertMember, listMembers } from '@/lib/accounts/service';
import { loadMember } from '@/lib/member';
import { approverIds } from '@/lib/notifications/service';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { volverSoporte } from '@/lib/permissions/reparto';
import {
  DALE_UN_PUESTO,
  assertActorStillCan,
  countActiveHolders,
  cuentaSinPuesto,
  getAllRoleTemplates,
  getRoleTemplate,
  getUserPermissions,
  permisosGuardados,
  setUserPermission,
  syncCatalog,
} from '@/lib/permissions/service';
import { resolveViewAs } from '@/lib/view-as';
import { createTestDb, makeMember } from './helpers/db';

const SIN_PERMISO = 'No tienes permiso para hacer esto. Pídele acceso a gerencia.';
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

describe('«sin puesto, sin permisos» (decisión 13): la regla vive en getUserPermissions', () => {
  it('una cuenta sin puesto no tiene permisos aunque tenga guardados; los guardados no se borran', async () => {
    const bety = await makeMember(db, { name: 'Bety', role: null, permissions: ['clases.ver_todas', 'cuentas.gestionar'] });
    expect(await lista(getUserPermissions(db, bety.id))).toEqual([]);
    expect(await lista(permisosGuardados(db, bety.id))).toEqual(['clases.ver_todas', 'cuentas.gestionar']);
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
    expect(cuentaSinPuesto({ role: null, support: false })).toBe(true);
    expect(cuentaSinPuesto({ role: 'coach', support: false })).toBe(false);
  });

  it('quien no existe no tiene permisos', async () => {
    expect(await lista(getUserPermissions(db, 'no-existe'))).toEqual([]);
  });

  it('la sesión y «Ver el panel como…» la toman de ahí: entra sin nada más (su Inicio, en blanco)', async () => {
    const gerencia = (await loadMember(db, (await makeMember(db, { name: 'Ximena' })).id))!;
    const bety = await makeMember(db, { name: 'Bety', role: null, permissions: ['clases.ver_todas'] });
    const suya = await loadMember(db, bety.id);
    expect(suya).toMatchObject({ role: null, puestoNombre: null });
    expect([...suya!.permissions]).toEqual([]);
    const vista = await resolveViewAs(db, gerencia, bety.id);
    expect(vista).toMatchObject({ id: bety.id, puestoNombre: null });
    expect([...vista!.permissions]).toEqual([]);
  });

  it('quien actúa sin puesto ya no puede, aunque su sesión diga que sí (assertActorStillCan)', async () => {
    const bety = await makeMember(db, { name: 'Bety', role: null, permissions: ['cuentas.gestionar'] });
    const vero = await makeMember(db, { name: 'Vero', role: 'recepcion', permissions: [] });
    await expect(db.transaction((tx) => assertActorStillCan(tx, bety, 'cuentas.gestionar'))).rejects.toThrow(SIN_PERMISO);
    await expect(setUserPermission(db, bety, vero.id, 'galeria.editar', true)).rejects.toThrow(SIN_PERMISO);
    expect(await lista(getUserPermissions(db, vero.id))).toEqual([]);
  });

  it('no cuenta como quien maneja las cuentas ni como quien aprueba perfiles', async () => {
    const gerencia = await makeMember(db, { name: 'Ximena' });
    await makeMember(db, { name: 'Bety', role: null, permissions: ['cuentas.gestionar', 'perfil.aprobar'] });
    expect(await countActiveHolders(db, 'cuentas.gestionar')).toBe(1);
    expect(await approverIds(db)).toEqual([gerencia.id]);
  });

  it('a una cuenta sin puesto no se le prende ni se le apaga nada: «Dale un puesto primero.»', async () => {
    const gerencia = await makeMember(db, { name: 'Ximena' });
    const bety = await makeMember(db, { name: 'Bety', role: null, permissions: ['clases.ver_todas'] });
    expect(DALE_UN_PUESTO).toBe('Dale un puesto primero.');
    await expect(setUserPermission(db, gerencia, bety.id, 'galeria.editar', true)).rejects.toThrow(DALE_UN_PUESTO);
    await expect(setUserPermission(db, gerencia, bety.id, 'clases.ver_todas', false)).rejects.toThrow(DALE_UN_PUESTO);
    expect(await lista(permisosGuardados(db, bety.id))).toEqual(['clases.ver_todas']);
    expect(await db.select().from(auditLog)).toHaveLength(0);
  });

  it('Permisos la enseña sin permisos (listMembers y getMember)', async () => {
    const bety = await makeMember(db, { name: 'Bety', role: null, permissions: ['clases.ver_todas'] });
    expect((await listMembers(db)).find((m) => m.id === bety.id)).toMatchObject({ role: null, permissions: [] });
    expect(await getMember(db, bety.id)).toMatchObject({ role: null, permissions: [] });
  });
});

describe('Soporte y el alta leen el puesto de la tabla', () => {
  it('volverSoporte le pone el puesto de Gerencia, también si no tenía: Soporte nunca queda sin puesto', async () => {
    const sin = await makeMember(db, { name: 'Dev', role: null, permissions: [] });
    const coach = await makeMember(db, { name: 'Dev Dos', role: 'coach', permissions: [] });
    await volverSoporte(db, sin.id);
    await volverSoporte(db, coach.id);
    const filas = await db.select({ role: user.role, support: user.support }).from(user);
    expect(filas.filter((f) => f.support).map((f) => f.role)).toEqual(['duena', 'duena']);
    expect(await loadMember(db, sin.id)).toMatchObject({ role: 'duena', puestoNombre: 'Soporte' });
  });

  it('la bitácora del alta dice el nombre del puesto que está en la tabla', async () => {
    await insertMember(db, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach', permissions: [] }, null);
    await insertMember(db, { name: 'Vero', email: 'vero@correo.mx', role: 'recepcion', permissions: [] }, null);
    await insertMember(db, { name: 'Ximena', email: 'ximena@correo.mx', role: 'duena', permissions: [] }, null);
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
