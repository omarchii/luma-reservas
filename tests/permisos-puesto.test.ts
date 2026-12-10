// tests/permisos-puesto.test.ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, notification, puesto, roleTemplate, user } from '@/db/schema';
import { CambioMientrasError, MIENTRAS_LO_VEIAS, marcaDe } from '@/lib/ajustes/marca';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { SIN_PUESTO, regresarAPuesto, restaurarPermisos } from '@/lib/permissions/puesto';
import { getUserPermissions, permisosGuardados, setUserPermission, syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

// Al equipo se le habla de las alumnas, nunca de «tú».
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;
const SIN_PERMISO = 'No tienes permiso para hacer esto. Pídele acceso a gerencia.';
const NO_ESTA = 'No encontramos a esa persona.';
const ULTIMA = 'Tiene que quedar al menos una persona que pueda manejar las cuentas.';

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

const permisosDe = async (id: string) => [...(await getUserPermissions(db, id))].sort();
/** Cambia la plantilla guardada de un puesto (lo que hace Gerencia en Permisos): manda sobre la de fábrica. */
async function plantilla(role: string, keys: PermissionKey[]) {
  await db.delete(roleTemplate).where(eq(roleTemplate.role, role));
  if (keys.length) await db.insert(roleTemplate).values(keys.map((permissionKey) => ({ role, permissionKey })));
}
async function mensaje(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    return (e as Error).message;
  }
  return 'no falló';
}

describe('regresarAPuesto', () => {
  it('deja a la persona con la plantilla guardada de su puesto, de una vez, y devuelve lo que tenía', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const vero = await makeMember(db, { name: 'Vero', role: 'recepcion', permissions: ['clases.ver_todas', 'web.publicar', 'saldo.ajustar'] });
    await plantilla('recepcion', ['clases.ver_todas', 'alumnas.ver']);

    const r = await regresarAPuesto(db, gerencia, { userId: vero.id });
    expect(r).toMatchObject({ nombre: 'Vero', puesto: 'Recepción', cambios: 3 });
    // En el orden del catálogo.
    expect(r.antes.permisos).toEqual(['web.publicar', 'clases.ver_todas', 'saldo.ajustar']);
    expect(r.ahora.permisos).toEqual(['clases.ver_todas', 'alumnas.ver']);
    expect(r.ahora.marca).not.toBe(r.antes.marca);
    expect(await permisosDe(vero.id)).toEqual(['alumnas.ver', 'clases.ver_todas']);

    const bitacora = await db.select().from(auditLog);
    expect(bitacora).toHaveLength(1);
    expect(bitacora[0]).toMatchObject({ actorId: gerencia.id, action: 'permiso.puesto', entity: 'user', entityId: vero.id, summary: 'Regresó a Vero a lo de Recepción' });
    // El rastro de qué se quitó y qué se dio, con sus claves, en el orden del catálogo (no sale en la frase).
    expect(bitacora[0].fields).toEqual(['quitó:web.publicar', 'quitó:saldo.ajustar', 'dio:alumnas.ver']);
  });

  it('si ya está como su puesto no cambia nada ni deja bitácora; dos veces seguidas da lo mismo', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const vero = await makeMember(db, { name: 'Vero', role: 'recepcion', permissions: ['web.publicar'] });
    await plantilla('recepcion', ['clases.ver_todas']);
    await regresarAPuesto(db, gerencia, { userId: vero.id });
    const otra = await regresarAPuesto(db, gerencia, { userId: vero.id });
    expect(otra.cambios).toBe(0);
    expect(otra.antes).toEqual(otra.ahora);
    expect(await db.select().from(auditLog)).toHaveLength(1);
  });

  it('a sí misma no se quita «Manejar las cuentas del equipo»: se queda sin avisar', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    await plantilla('duena', ['estudio.ver']);
    const r = await regresarAPuesto(db, gerencia, { userId: gerencia.id });
    expect(r.ahora.permisos).toEqual(['estudio.ver', 'cuentas.gestionar']);
    expect(await permisosDe(gerencia.id)).toEqual(['cuentas.gestionar', 'estudio.ver']);
  });

  it('siempre queda alguien activo que maneja las cuentas (Soporte no cuenta)', async () => {
    const soporte = await makeMember(db, { name: 'Soporte', support: true });
    const ana = await makeMember(db, { name: 'Ana', role: 'duena' });
    const antes = await permisosDe(ana.id);
    await plantilla('duena', ['estudio.ver']);
    expect(await mensaje(regresarAPuesto(db, soporte, { userId: ana.id }))).toBe(ULTIMA);
    expect(await permisosDe(ana.id)).toEqual(antes);
    expect(await db.select().from(auditLog)).toHaveLength(0);
  });

  it('a la cuenta de Soporte no la toca (ni le llega lo de salud), ni a quien no existe', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const soporte = await makeMember(db, { name: 'Soporte', support: true, permissions: ['estudio.ver'] });
    expect(await mensaje(regresarAPuesto(db, gerencia, { userId: soporte.id }))).toBe(NO_ESTA);
    expect(await mensaje(regresarAPuesto(db, gerencia, { userId: 'no-existe' }))).toBe(NO_ESTA);
    expect(await permisosDe(soporte.id)).toEqual(['estudio.ver']);
  });

  it('sin puesto no hay a dónde regresar, ni «Deshacer»; lo guardado no se toca', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const sinPuesto = await makeMember(db, { role: 'recepcion', permissions: ['web.publicar'] });
    await db.update(user).set({ role: null }).where(eq(user.id, sinPuesto.id));
    expect(await mensaje(regresarAPuesto(db, gerencia, { userId: sinPuesto.id }))).toBe(SIN_PUESTO);
    expect(await mensaje(restaurarPermisos(db, gerencia, { userId: sinPuesto.id, permisos: ['estudio.ver'], marca: marcaDe([]) }))).toBe(SIN_PUESTO);
    // «Sin puesto, sin permisos»: no tiene ninguno, pero lo guardado sigue ahí.
    expect(await permisosDe(sinPuesto.id)).toEqual([]);
    expect([...(await permisosGuardados(db, sinPuesto.id))]).toEqual(['web.publicar']);
  });

  it('un puesto agregado: la deja con su plantilla guardada y la bitácora dice su nombre (lo lee de la tabla)', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    await db.insert(puesto).values({ clave: 'p_redes00001', nombre: 'Redes', nombreComparar: 'redes' });
    await plantilla('p_redes00001', ['galeria.editar', 'web.publicar']);
    const lu = await makeMember(db, { name: 'Lu', role: 'p_redes00001', permissions: ['estudio.ver'] });
    const r = await regresarAPuesto(db, gerencia, { userId: lu.id });
    expect(r).toMatchObject({ nombre: 'Lu', puesto: 'Redes', cambios: 3 });
    expect(r.ahora.permisos).toEqual(['galeria.editar', 'web.publicar']);
    expect((await db.select().from(auditLog))[0]).toMatchObject({ summary: 'Regresó a Lu a lo de Redes' });
  });

  it('pide «Manejar las cuentas del equipo», también si se lo quitaron después de entrar', async () => {
    const recepcion = await makeMember(db, { role: 'recepcion' });
    const vero = await makeMember(db, { role: 'recepcion', permissions: ['web.publicar'] });
    expect(await mensaje(regresarAPuesto(db, recepcion, { userId: vero.id }))).toBe(SIN_PERMISO);
    const gerencia = await makeMember(db, { role: 'duena' });
    const otra = await makeMember(db, { role: 'duena' });
    await setUserPermission(db, otra, gerencia.id, 'cuentas.gestionar', false);
    // Su sesión todavía dice que puede; la base, no.
    expect(await mensaje(regresarAPuesto(db, gerencia, { userId: vero.id }))).toBe(SIN_PERMISO);
    expect(await permisosDe(vero.id)).toEqual(['web.publicar']);
  });

  it('quitarle «Aprobar cambios de perfil» cierra sus avisos de solicitudes', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const mary = await makeMember(db, { name: 'Mary', role: 'recepcion', permissions: ['perfil.aprobar'] });
    await plantilla('recepcion', []);
    await db.insert(notification).values([
      { userId: mary.id, message: 'Gaby pidió cambiar la presentación', href: '/panel/equipo/solicitudes/abc' },
      { userId: mary.id, message: 'Otro aviso', href: '/panel/clases' },
    ]);
    await regresarAPuesto(db, gerencia, { userId: mary.id });
    const avisos = await db.select().from(notification).where(eq(notification.userId, mary.id));
    expect(avisos.find((n) => n.href === '/panel/equipo/solicitudes/abc')?.readAt).not.toBeNull();
    // Los que no son de solicitudes siguen sin leer.
    expect(avisos.find((n) => n.href === '/panel/clases')?.readAt).toBeNull();
  });
});

describe('restaurarPermisos («Deshacer»)', () => {
  it('la regresa a lo que tenía, con la marca de lo que quedó', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const vero = await makeMember(db, { name: 'Vero', role: 'recepcion', permissions: ['clases.ver_todas', 'web.publicar'] });
    await plantilla('recepcion', ['clases.ver_todas', 'alumnas.ver']);
    const r = await regresarAPuesto(db, gerencia, { userId: vero.id });

    const ahora = await restaurarPermisos(db, gerencia, { userId: vero.id, permisos: r.antes.permisos, marca: r.ahora.marca });
    expect(ahora).toEqual(r.antes);
    expect(await permisosDe(vero.id)).toEqual(['clases.ver_todas', 'web.publicar']);
    const [, deshacer] = await db.select().from(auditLog).orderBy(auditLog.createdAt);
    expect(deshacer).toMatchObject({ action: 'permiso.puesto_deshacer', entityId: vero.id, summary: 'Deshizo el regreso de Vero a lo de su puesto' });
    expect(deshacer.fields).toEqual(['quitó:alumnas.ver', 'dio:web.publicar']);
  });

  it('lo que da «Deshacer», como «Ver lo de salud en todas las clases», queda en el rastro', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const vero = await makeMember(db, { name: 'Vero', role: 'recepcion', permissions: ['clases.ver_todas', 'salud.ver_todas'] });
    await plantilla('recepcion', ['clases.ver_todas']);
    const r = await regresarAPuesto(db, gerencia, { userId: vero.id });
    // «Deshacer» acepta cualquier lista: lo que dé tiene que quedar dicho.
    await restaurarPermisos(db, gerencia, { userId: vero.id, permisos: ['clases.ver_todas', 'salud.ver_todas', 'saldo.ajustar'], marca: r.ahora.marca });
    const [regreso, deshacer] = await db.select().from(auditLog).orderBy(auditLog.createdAt);
    expect(regreso.fields).toEqual(['quitó:salud.ver_todas']);
    expect(deshacer).toMatchObject({ action: 'permiso.puesto_deshacer', fields: ['dio:salud.ver_todas', 'dio:saldo.ajustar'] });
  });

  it('un «Deshacer» sin cambios no deja bitácora', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const vero = await makeMember(db, { role: 'recepcion', permissions: ['web.publicar'] });
    await plantilla('recepcion', ['clases.ver_todas']);
    await regresarAPuesto(db, gerencia, { userId: vero.id });
    const otra = await regresarAPuesto(db, gerencia, { userId: vero.id });
    expect(otra.antes).toEqual(otra.ahora);
    const ahora = await restaurarPermisos(db, gerencia, { userId: vero.id, permisos: otra.antes.permisos, marca: otra.ahora.marca });
    expect(ahora).toEqual(otra.ahora);
    expect(await db.select().from(auditLog)).toHaveLength(1);
  });

  it('a la cuenta de Soporte no le da lo de salud, ni con la marca buena', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const soporte = await makeMember(db, { name: 'Soporte', support: true, permissions: ['estudio.ver'] });
    const suMarca = marcaDe(['estudio.ver']);
    expect(await mensaje(restaurarPermisos(db, gerencia, { userId: soporte.id, permisos: ['estudio.ver', 'salud.ver_todas'], marca: suMarca }))).toBe(NO_ESTA);
    expect(await permisosDe(soporte.id)).toEqual(['estudio.ver']);
    expect(await db.select().from(auditLog)).toHaveLength(0);
  });

  it('si alguien le movió un permiso entre tanto: «Alguien cambió esto mientras lo veías.» con lo de ahora', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const vero = await makeMember(db, { role: 'recepcion', permissions: ['web.publicar'] });
    await plantilla('recepcion', ['clases.ver_todas']);
    const r = await regresarAPuesto(db, gerencia, { userId: vero.id });
    await setUserPermission(db, gerencia, vero.id, 'alumnas.ver', true);

    const err = await restaurarPermisos(db, gerencia, { userId: vero.id, permisos: r.antes.permisos, marca: r.ahora.marca }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(CambioMientrasError);
    expect(err).toMatchObject({ code: 'conflict', message: MIENTRAS_LO_VEIAS });
    expect((err as CambioMientrasError).actual).toMatchObject({ permisos: ['clases.ver_todas', 'alumnas.ver'] });
    expect(await permisosDe(vero.id)).toEqual(['alumnas.ver', 'clases.ver_todas']);
  });

  it('cuida las mismas reglas: su propio permiso de cuentas, el último que maneja cuentas, Soporte y permisos que no existen', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    // No depende de la plantilla de fábrica de Gerencia.
    await plantilla('duena', ['estudio.ver', 'cuentas.gestionar']);
    const marcaDeGerencia = (await regresarAPuesto(db, gerencia, { userId: gerencia.id })).ahora.marca;
    // A sí misma: «Manejar las cuentas» se queda.
    const propia = await restaurarPermisos(db, gerencia, { userId: gerencia.id, permisos: ['estudio.ver'], marca: marcaDeGerencia });
    expect(propia.permisos).toEqual(['estudio.ver', 'cuentas.gestionar']);

    const soporte = await makeMember(db, { name: 'Soporte', support: true });
    expect(await mensaje(restaurarPermisos(db, gerencia, { userId: soporte.id, permisos: [], marca: 'x' }))).toBe(NO_ESTA);
    expect(await mensaje(restaurarPermisos(db, gerencia, { userId: gerencia.id, permisos: ['no.existe'], marca: propia.marca }))).toBe('Ese permiso no existe.');

    // Soporte quitándole las cuentas a la única persona que las maneja.
    await db.update(user).set({ active: false }).where(eq(user.id, gerencia.id));
    const ana = await makeMember(db, { name: 'Ana', role: 'duena' });
    const deAna = (await regresarAPuesto(db, soporte, { userId: ana.id })).ahora.marca;
    expect(await mensaje(restaurarPermisos(db, soporte, { userId: ana.id, permisos: ['estudio.ver'], marca: deAna }))).toBe(ULTIMA);
  });

  it('pide «Manejar las cuentas del equipo»', async () => {
    const recepcion = await makeMember(db, { role: 'recepcion' });
    expect(await mensaje(restaurarPermisos(db, recepcion, { userId: recepcion.id, permisos: [], marca: 'x' }))).toBe(SIN_PERMISO);
  });
});

it('sus mensajes hablan de la persona, no a ella', () => {
  for (const m of [SIN_PUESTO, NO_ESTA, ULTIMA, 'Ese permiso no existe.']) expect(m).not.toMatch(A_LA_ALUMNA);
});
