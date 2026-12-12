// tests/puestos-cuentas.test.ts
// Sin `vi.mock('server-only')` a propósito: el alta corre también en los scripts (crear-duena y e2e-prepare, con tsx,
// fuera de Next). Si algo de lo que importan `accounts/service.ts` o `permissions/puesto.ts` trae `server-only`, este
// archivo ni carga («This module cannot be imported from a Client Component module…»).
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, roleTemplate, teamMember, user } from '@/db/schema';
import { INVITACION_NO_SALIO, createMember, getMember, insertMember, listMembers, setMemberActive, updateMember, volverAInvitar } from '@/lib/accounts/service';
import { sortByCatalog, type PermissionKey } from '@/lib/permissions/catalog';
import { NO_TE_LO_QUITES, PUESTO_YA_NO_EXISTE_ELIGE, cambiarPuesto } from '@/lib/permissions/puesto';
import { volverSoporte } from '@/lib/permissions/reparto';
import { getRoleTemplate, permisosGuardados, setUserPermission, syncCatalog } from '@/lib/permissions/service';
import { UserFacingError } from '@/lib/errors';
import { createTestDb, makeMember, makePuesto } from './helpers/db';

const SIN_PERMISO = 'No tienes permiso para hacer esto. Pídele acceso a gerencia.';
const NO_ESTA = 'No encontramos a esa persona.';
const ULTIMA = 'Tiene que quedar al menos una persona que pueda manejar las cuentas.';
const NO_EXISTE = 'p_noexiste00';

let db: Db;
const sendInvite = vi.fn(async (email: string) => {
  void email;
});

beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  sendInvite.mockClear();
});

/** Lo guardado (sin la regla de «sin puesto»), en orden alfabético. */
const permisosDe = async (id: string) => [...(await permisosGuardados(db, id))].sort();
const rolDe = async (id: string) => (await db.select({ role: user.role }).from(user).where(eq(user.id, id)))[0]?.role;
const activaDe = async (id: string) => (await db.select({ active: user.active }).from(user).where(eq(user.id, id)))[0]?.active;
const rastro = (quitar: PermissionKey[], dar: PermissionKey[]) => [...sortByCatalog(quitar).map((k) => `quitó:${k}`), ...sortByCatalog(dar).map((k) => `dio:${k}`)];
/** Cambia la plantilla guardada de un puesto (lo que hace Gerencia en la página del puesto). */
async function plantilla(clave: string, keys: PermissionKey[]) {
  await db.delete(roleTemplate).where(eq(roleTemplate.role, clave));
  if (keys.length) await db.insert(roleTemplate).values(keys.map((permissionKey) => ({ role: clave, permissionKey })));
}
/** Gerencia a la que otra persona le acaba de quitar «Manejar las cuentas»: su sesión (el actor) todavía dice que puede. */
async function conSesionVieja() {
  const gerencia = await makeMember(db, { name: 'Ximena' });
  const otra = await makeMember(db, { name: 'Valeria' });
  await setUserPermission(db, otra, gerencia.id, 'cuentas.gestionar', false);
  return { gerencia, otra };
}
async function mensaje(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    return (e as Error).message;
  }
  return 'no falló';
}

describe('«Su puesto» (cambiarPuesto)', () => {
  it('le cambia el puesto y la deja con la plantilla guardada de ese puesto, de una vez, con bitácora', async () => {
    const gerencia = await makeMember(db, { name: 'Ximena' });
    const vero = await makeMember(db, { name: 'Vero', role: 'recepcion', permissions: ['clases.ver_todas', 'web.publicar'] });
    const redes = await makePuesto(db, { nombre: 'Redes', permisos: ['estudio.ver', 'galeria.editar'] });

    const r = await cambiarPuesto(db, gerencia, { userId: vero.id, puesto: redes, visto: 'recepcion' });
    expect(r).toMatchObject({ nombre: 'Vero', puesto: 'Redes', cambios: 4 });
    expect(r.antes.permisos).toEqual(sortByCatalog(['clases.ver_todas', 'web.publicar']));
    expect(r.ahora.permisos).toEqual(sortByCatalog(['estudio.ver', 'galeria.editar']));
    expect(await rolDe(vero.id)).toBe(redes);
    expect(await permisosDe(vero.id)).toEqual(['estudio.ver', 'galeria.editar']);
    const bitacora = await db.select().from(auditLog).where(eq(auditLog.action, 'cuenta.puesto'));
    expect(bitacora).toHaveLength(1);
    expect(bitacora[0]).toMatchObject({ actorId: gerencia.id, entity: 'user', entityId: vero.id, summary: 'Pasó a Vero a Redes' });
    expect(bitacora[0].fields).toEqual(rastro(['clases.ver_todas', 'web.publicar'], ['estudio.ver', 'galeria.editar']));
  });

  it('a una cuenta sin puesto le da uno y le quita lo que traía guardado', async () => {
    const gerencia = await makeMember(db, { name: 'Ximena' });
    const paola = await makeMember(db, { name: 'Paola', role: 'recepcion', permissions: ['web.publicar'] });
    await db.update(user).set({ role: null }).where(eq(user.id, paola.id));
    await plantilla('recepcion', ['clases.ver_todas']);
    const r = await cambiarPuesto(db, gerencia, { userId: paola.id, puesto: 'recepcion', visto: null });
    expect(r).toMatchObject({ puesto: 'Recepción', antes: { permisos: ['web.publicar'] }, ahora: { permisos: ['clases.ver_todas'] } });
    expect(await rolDe(paola.id)).toBe('recepcion');
    expect(await permisosDe(paola.id)).toEqual(['clases.ver_todas']);
  });

  it('una cuenta sin puesto con «Manejar las cuentas» guardado no contaba: darle Coach no la frena, aunque nadie más las maneje', async () => {
    const soporte = await makeMember(db, { name: 'Soporte', support: true });
    const bety = await makeMember(db, { name: 'Bety', role: null, permissions: ['cuentas.gestionar', 'clases.ver_todas'] });
    const r = await cambiarPuesto(db, soporte, { userId: bety.id, puesto: 'coach', visto: null });
    expect(r).toMatchObject({ nombre: 'Bety', puesto: 'Coach' });
    expect(await rolDe(bety.id)).toBe('coach');
    expect(await permisosDe(bety.id)).toEqual([...(await getRoleTemplate(db, 'coach'))].sort());
    expect(await permisosDe(bety.id)).not.toContain('cuentas.gestionar');
  });

  it('una cuenta desactivada sin puesto: el puesto nuevo, con solo su plantilla, y al volver a activarla no trae nada de antes', async () => {
    const gerencia = await makeMember(db, { name: 'Ximena' });
    const bety = await makeMember(db, { name: 'Bety', role: null, active: false, permissions: ['cuentas.gestionar', 'web.publicar'] });
    await cambiarPuesto(db, gerencia, { userId: bety.id, puesto: 'coach', visto: null });
    expect(await activaDe(bety.id)).toBe(false);
    await setMemberActive(db, gerencia, bety.id, true);
    expect((await getMember(db, bety.id))?.permissions.slice().sort()).toEqual([...(await getRoleTemplate(db, 'coach'))].sort());
  });

  it('un puesto que ya no existe: «Ese puesto ya no existe. Elige otro.» y no cambia nada', async () => {
    const gerencia = await makeMember(db, { name: 'Ximena' });
    const vero = await makeMember(db, { name: 'Vero', role: 'recepcion', permissions: ['web.publicar'] });
    expect(await mensaje(cambiarPuesto(db, gerencia, { userId: vero.id, puesto: NO_EXISTE, visto: 'recepcion' }))).toBe(PUESTO_YA_NO_EXISTE_ELIGE);
    expect(await rolDe(vero.id)).toBe('recepcion');
    expect(await permisosDe(vero.id)).toEqual(['web.publicar']);
    expect(await db.select().from(auditLog)).toEqual([]);
  });

  it('si otra persona le cambió el puesto mientras lo veía: lo dice, con el de ahora, y no lo pisa', async () => {
    const gerencia = await makeMember(db, { name: 'Ximena' });
    const otra = await makeMember(db, { name: 'Valeria' });
    const vero = await makeMember(db, { name: 'Vero', role: 'recepcion', permissions: ['web.publicar'] });
    const redes = await makePuesto(db, { nombre: 'Redes', permisos: ['estudio.ver'] });
    await cambiarPuesto(db, otra, { userId: vero.id, puesto: redes, visto: 'recepcion' });
    // También si lo que se ve es «sin puesto», y aunque el que se pide sea el que ya tiene.
    for (const [puesto, visto] of [['coach', 'recepcion'], ['coach', null], [redes, 'recepcion']] as const) {
      await expect(cambiarPuesto(db, gerencia, { userId: vero.id, puesto, visto })).rejects.toMatchObject({ code: 'conflict', message: 'Alguien cambió esto mientras lo veías.', actual: { puesto: redes } });
    }
    expect(await rolDe(vero.id)).toBe(redes);
    expect(await permisosDe(vero.id)).toEqual(['estudio.ver']);
    expect(await db.select().from(auditLog).where(eq(auditLog.action, 'cuenta.puesto'))).toHaveLength(1);
    // Ya con lo de ahora a la vista, sí.
    await cambiarPuesto(db, gerencia, { userId: vero.id, puesto: 'coach', visto: redes });
    expect(await rolDe(vero.id)).toBe('coach');
  });

  it('a sí misma no se quita «Manejar las cuentas del equipo»: lo dice y no guarda nada (duda 4)', async () => {
    const gerencia = await makeMember(db, { name: 'Ximena' });
    await makeMember(db, { name: 'Valeria' }); // otra que maneja las cuentas: no es la regla de la última
    const suyos = await permisosDe(gerencia.id);
    expect(await mensaje(cambiarPuesto(db, gerencia, { userId: gerencia.id, puesto: 'coach', visto: 'duena' }))).toBe(NO_TE_LO_QUITES);
    expect(await rolDe(gerencia.id)).toBe('duena');
    expect(await permisosDe(gerencia.id)).toEqual(suyos);
    // El mismo texto que el interruptor de su cuenta.
    expect(await mensaje(setUserPermission(db, gerencia, gerencia.id, 'cuentas.gestionar', false))).toBe(NO_TE_LO_QUITES);
    // A un puesto que sí lo trae, se puede.
    const jefa = await makePuesto(db, { nombre: 'Jefa de piso', permisos: ['cuentas.gestionar', 'clases.ver_todas'] });
    await cambiarPuesto(db, gerencia, { userId: gerencia.id, puesto: jefa, visto: 'duena' });
    expect(await rolDe(gerencia.id)).toBe(jefa);
    expect(await permisosDe(gerencia.id)).toEqual(['clases.ver_todas', 'cuentas.gestionar']);
  });

  it('siempre queda alguien activo, que no sea Soporte, que maneje las cuentas', async () => {
    const soporte = await makeMember(db, { name: 'Soporte', support: true });
    const ana = await makeMember(db, { name: 'Ana' });
    const suyos = await permisosDe(ana.id);
    expect(await mensaje(cambiarPuesto(db, soporte, { userId: ana.id, puesto: 'coach', visto: 'duena' }))).toBe(ULTIMA);
    expect(await rolDe(ana.id)).toBe('duena');
    expect(await permisosDe(ana.id)).toEqual(suyos);
  });

  it('a Soporte no la toca, ni a quien no existe; pide «Manejar las cuentas», también si se lo quitaron', async () => {
    const gerencia = await makeMember(db, { name: 'Ximena' });
    const soporte = await makeMember(db, { name: 'Soporte', support: true });
    expect(await mensaje(cambiarPuesto(db, gerencia, { userId: soporte.id, puesto: 'coach', visto: 'duena' }))).toBe(NO_ESTA);
    expect(await mensaje(cambiarPuesto(db, gerencia, { userId: 'no-existe', puesto: 'coach', visto: 'duena' }))).toBe(NO_ESTA);
    expect(await rolDe(soporte.id)).toBe('duena');
    const mary = await makeMember(db, { name: 'Mary', role: 'recepcion' });
    expect(await mensaje(cambiarPuesto(db, mary, { userId: mary.id, puesto: 'duena', visto: 'recepcion' }))).toBe(SIN_PERMISO);
    const otra = await makeMember(db, { name: 'Valeria' });
    await setUserPermission(db, otra, gerencia.id, 'cuentas.gestionar', false);
    // Su sesión todavía dice que puede; la base, no.
    expect(await mensaje(cambiarPuesto(db, gerencia, { userId: mary.id, puesto: 'duena', visto: 'recepcion' }))).toBe(SIN_PERMISO);
    expect(await rolDe(mary.id)).toBe('recepcion');
  });

  it('al mismo puesto y sin nada distinto, no cambia nada ni deja bitácora', async () => {
    const gerencia = await makeMember(db, { name: 'Ximena' });
    const vero = await makeMember(db, { name: 'Vero', role: 'recepcion', permissions: await getRoleTemplate(db, 'recepcion') });
    const r = await cambiarPuesto(db, gerencia, { userId: vero.id, puesto: 'recepcion', visto: 'recepcion' });
    expect(r.cambios).toBe(0);
    expect(r.antes).toEqual(r.ahora);
    expect(await db.select().from(auditLog)).toEqual([]);
  });
});

describe('el alta toma la plantilla del puesto en el servidor (duda 7)', () => {
  it('createMember le da la plantilla guardada de su puesto, también de uno agregado; los permisos que lleguen no cuentan', async () => {
    const gerencia = await makeMember(db, { name: 'Ximena' });
    const redes = await makePuesto(db, { nombre: 'Redes', permisos: ['estudio.ver', 'galeria.editar'] });
    const { id } = await createMember(db, gerencia, { name: 'Sofi', email: 'sofi@correo.mx', role: redes, permissions: ['cuentas.gestionar'] } as never, { sendInvite });
    expect(await rolDe(id)).toBe(redes);
    expect(await permisosDe(id)).toEqual(['estudio.ver', 'galeria.editar']);
    const [fila] = await db.select().from(auditLog).where(eq(auditLog.action, 'cuenta.crear'));
    expect(fila.summary).toBe('Agregó a Sofi (Redes)');
    expect(sendInvite).toHaveBeenCalledWith('sofi@correo.mx');
  });

  it('con un puesto que ya no existe no crea la cuenta ni manda nada; sin puesto, tampoco', async () => {
    const gerencia = await makeMember(db, { name: 'Ximena' });
    expect(await mensaje(createMember(db, gerencia, { name: 'Lu', email: 'lu@correo.mx', role: NO_EXISTE }, { sendInvite }))).toBe(PUESTO_YA_NO_EXISTE_ELIGE);
    await expect(createMember(db, gerencia, { name: 'Lu', email: 'lu@correo.mx', role: '  ' }, { sendInvite })).rejects.toMatchObject({ message: 'Elige su puesto.', field: 'role' });
    expect(await db.select().from(user).where(eq(user.email, 'lu@correo.mx'))).toEqual([]);
    expect(sendInvite).not.toHaveBeenCalled();
  });

  it('con una sesión de antes, a la que ya le quitaron «Manejar las cuentas», no crea a nadie ni manda nada', async () => {
    const { gerencia } = await conSesionVieja();
    expect(await mensaje(createMember(db, gerencia, { name: 'Lu', email: 'lu@correo.mx', role: 'duena' }, { sendInvite }))).toBe(SIN_PERMISO);
    expect(await db.select().from(user).where(eq(user.email, 'lu@correo.mx'))).toEqual([]);
    expect(await db.select().from(auditLog).where(eq(auditLog.action, 'cuenta.crear'))).toEqual([]);
    expect(sendInvite).not.toHaveBeenCalled();
  });

  it('si el correo no sale, el registro del servidor no trae el correo de nadie (un fallo de la base lo lleva en sus valores)', async () => {
    const gerencia = await makeMember(db, { name: 'Ximena' });
    const espia = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const falla = async (email: string) => {
        throw Object.assign(new Error(`Failed query: select … params: ${email}`), { params: [email] });
      };
      const { id, inviteSent } = await createMember(db, gerencia, { name: 'Lu', email: 'lu@correo.mx', role: 'coach' }, { sendInvite: falla });
      expect(inviteSent).toBe(false);
      await setMemberActive(db, gerencia, id, false);
      expect(await mensaje(volverAInvitar(db, gerencia, id, { sendInvite: falla }))).toBe(INVITACION_NO_SALIO);
      expect(espia.mock.calls).toEqual([
        ['No se pudo mandar la invitación', 'Error'],
        ['No se pudo mandar la invitación', 'Error'],
      ]);
    } finally {
      espia.mockRestore();
    }
  });

  it('insertMember (crear-duena y e2e-prepare) también lee la plantilla de la tabla y nunca crea sin puesto', async () => {
    await plantilla('duena', ['estudio.ver', 'cuentas.gestionar']);
    const id = await insertMember(db, { name: 'Ximena', email: 'ximena@correo.mx', role: 'duena' }, null);
    expect(await rolDe(id)).toBe('duena');
    expect(await permisosDe(id)).toEqual(['cuentas.gestionar', 'estudio.ver']);
    expect(await mensaje(insertMember(db, { name: 'Otra', email: 'otra@correo.mx', role: NO_EXISTE }, null))).toBe(PUESTO_YA_NO_EXISTE_ELIGE);
  });

  it('la ficha del equipo se liga con cualquier puesto: Recepción y uno agregado (decisión 12)', async () => {
    const gerencia = await makeMember(db, { name: 'Ximena' });
    const redes = await makePuesto(db, { nombre: 'Redes', permisos: ['estudio.ver'] });
    const ficha = async (name: string) => (await db.insert(teamMember).values({ name, role: 'Instructora', kind: 'instructora', sortOrder: 1 }).returning({ id: teamMember.id }))[0].id;
    const deMary = await ficha('Mary');
    const deSofi = await ficha('Sofi');
    const mary = await createMember(db, gerencia, { name: 'Mary', email: 'mary@correo.mx', role: 'recepcion', teamMemberId: deMary }, { sendInvite });
    const sofi = await createMember(db, gerencia, { name: 'Sofi', email: 'sofi@correo.mx', role: redes, teamMemberId: deSofi }, { sendInvite });
    expect((await getMember(db, mary.id))?.teamMember).toEqual({ id: deMary, name: 'Mary' });
    expect((await getMember(db, sofi.id))?.teamMember).toEqual({ id: deSofi, name: 'Sofi' });
  });
});

describe('updateMember: solo el nombre', () => {
  it('cambia el nombre; el puesto no, aunque llegue', async () => {
    const gerencia = await makeMember(db, { name: 'Ximena' });
    const gaby = await makeMember(db, { name: 'Gaby', role: 'coach' });
    const suyos = await permisosDe(gaby.id);
    await updateMember(db, gerencia, gaby.id, { name: 'Gabriela', role: 'duena' } as never);
    expect(await getMember(db, gaby.id)).toMatchObject({ name: 'Gabriela', role: 'coach' });
    expect(await permisosDe(gaby.id)).toEqual(suyos);
  });

  it('con una sesión de antes, a la que ya le quitaron «Manejar las cuentas», no cambia nada', async () => {
    const { gerencia } = await conSesionVieja();
    const gaby = await makeMember(db, { name: 'Gaby', role: 'coach' });
    expect(await mensaje(updateMember(db, gerencia, gaby.id, { name: 'Gabriela' }))).toBe(SIN_PERMISO);
    expect((await getMember(db, gaby.id))?.name).toBe('Gaby');
    expect(await db.select().from(auditLog).where(eq(auditLog.action, 'cuenta.editar'))).toEqual([]);
  });

  it('a una cuenta sin puesto con permisos guardados no le da puesto ni le revive nada, aunque llegue', async () => {
    const gerencia = await makeMember(db, { name: 'Ximena' });
    const bety = await makeMember(db, { name: 'Bety', role: null, permissions: ['cuentas.gestionar'] });
    await updateMember(db, gerencia, bety.id, { name: 'Beatriz', role: 'coach' } as never);
    expect(await getMember(db, bety.id)).toMatchObject({ name: 'Beatriz', role: null, permissions: [] });
  });
});

describe('volver a invitar (duda 3)', () => {
  /** Una invitada que nunca puso su contraseña y que después se desactivó («Cancelar la invitación»). */
  async function cancelada(gerencia: { id: string; name: string; permissions: ReadonlySet<PermissionKey> }) {
    const { id } = await createMember(db, gerencia, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach' }, { sendInvite });
    await setMemberActive(db, gerencia, id, false);
    sendInvite.mockClear();
    return id;
  }

  it('a una desactivada que nunca puso su contraseña: la activa y le manda la invitación, en un paso', async () => {
    const gerencia = await makeMember(db, { name: 'Ximena' });
    const id = await cancelada(gerencia);
    await volverAInvitar(db, gerencia, id, { sendInvite });
    expect(await getMember(db, id)).toMatchObject({ active: true, invitationPending: true });
    expect(sendInvite).toHaveBeenCalledExactlyOnceWith('gaby@correo.mx');
    const [fila] = await db.select().from(auditLog).where(eq(auditLog.action, 'cuenta.volver_a_invitar'));
    expect(fila).toMatchObject({ actorId: gerencia.id, entity: 'user', entityId: id, summary: 'Volvió a invitar a Gaby' });
  });

  it('dos veces seguidas: la segunda solo manda la invitación, sin otra fila en la bitácora', async () => {
    const gerencia = await makeMember(db, { name: 'Ximena' });
    const id = await cancelada(gerencia);
    await volverAInvitar(db, gerencia, id, { sendInvite });
    await volverAInvitar(db, gerencia, id, { sendInvite });
    expect(sendInvite).toHaveBeenCalledTimes(2);
    expect(await db.select().from(auditLog).where(eq(auditLog.action, 'cuenta.volver_a_invitar'))).toHaveLength(1);
  });

  it('si ya puso su contraseña, no: se queda desactivada y no se manda nada', async () => {
    const gerencia = await makeMember(db, { name: 'Ximena' });
    const id = await cancelada(gerencia);
    await db.update(user).set({ emailVerified: true }).where(eq(user.id, id));
    expect(await mensaje(volverAInvitar(db, gerencia, id, { sendInvite }))).toBe('Esta persona ya puso su contraseña.');
    expect(await activaDe(id)).toBe(false);
    expect(sendInvite).not.toHaveBeenCalled();
  });

  it('si la invitación no sale, queda activa y lo dice', async () => {
    const gerencia = await makeMember(db, { name: 'Ximena' });
    const id = await cancelada(gerencia);
    const espia = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const falla = vi.fn(async () => {
        throw new Error('sin red');
      });
      expect(await mensaje(volverAInvitar(db, gerencia, id, { sendInvite: falla }))).toBe(INVITACION_NO_SALIO);
    } finally {
      espia.mockRestore();
    }
    expect(await activaDe(id)).toBe(true);
  });

  it('si la invitación no sale por algo que se le puede decir, lo dice tal cual (no «Vuelve a mandarla»)', async () => {
    const gerencia = await makeMember(db, { name: 'Ximena' });
    const id = await cancelada(gerencia);
    const frase = 'Ya le mandamos varias. Espera un momento.';
    const espia = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const falla = async () => {
        throw new UserFacingError(frase);
      };
      expect(await mensaje(volverAInvitar(db, gerencia, id, { sendInvite: falla }))).toBe(frase);
      expect(espia).not.toHaveBeenCalled();
    } finally {
      espia.mockRestore();
    }
    expect(await activaDe(id)).toBe(true);
  });

  it('con una sesión de antes, a la que ya le quitaron «Manejar las cuentas», no la activa ni manda nada', async () => {
    const { gerencia, otra } = await conSesionVieja();
    const id = await cancelada(otra);
    expect(await mensaje(volverAInvitar(db, gerencia, id, { sendInvite }))).toBe(SIN_PERMISO);
    expect(await activaDe(id)).toBe(false);
    expect(sendInvite).not.toHaveBeenCalled();
  });

  it('pide «Manejar las cuentas del equipo»; a Soporte no la encuentra', async () => {
    const gerencia = await makeMember(db, { name: 'Ximena' });
    const id = await cancelada(gerencia);
    const mary = await makeMember(db, { name: 'Mary', role: 'recepcion' });
    expect(await mensaje(volverAInvitar(db, mary, id, { sendInvite }))).toBe(SIN_PERMISO);
    const soporte = await makeMember(db, { name: 'Soporte', support: true });
    expect(await mensaje(volverAInvitar(db, gerencia, soporte.id, { sendInvite }))).toBe(NO_ESTA);
    expect(await activaDe(id)).toBe(false);
    expect(sendInvite).not.toHaveBeenCalled();
  });
});

describe('Soporte solo se ve a sí misma (duda 2)', () => {
  it('listMembers: sin quién mira no sale; con su propio id sale ella, marcada; con el de otra persona, no', async () => {
    const ana = await makeMember(db, { name: 'Ana' });
    const soporte = await makeMember(db, { name: 'Soporte', support: true });
    await makeMember(db, { name: 'Soporte 2', support: true });
    expect((await listMembers(db)).map((m) => m.name)).toEqual(['Ana']);
    const suya = await listMembers(db, { soporteQueMira: soporte.id });
    expect(suya.map((m) => [m.name, m.soporte, m.role])).toEqual([
      ['Ana', false, 'duena'],
      ['Soporte', true, 'duena'],
    ]);
    expect((await listMembers(db, { soporteQueMira: ana.id })).map((m) => m.name)).toEqual(['Ana']);
    expect((await listMembers(db, { soporteQueMira: null })).map((m) => m.name)).toEqual(['Ana']);
  });

  it('getMember: Soporte abre solo su propia cuenta; nadie más la abre', async () => {
    const ana = await makeMember(db, { name: 'Ana' });
    const soporte = await makeMember(db, { name: 'Soporte', support: true, permissions: ['estudio.ver'] });
    expect(await getMember(db, soporte.id)).toBeNull();
    expect(await getMember(db, soporte.id, { soporteQueMira: ana.id })).toBeNull();
    expect(await getMember(db, soporte.id, { soporteQueMira: soporte.id })).toMatchObject({ id: soporte.id, soporte: true, role: 'duena', permissions: ['estudio.ver'] });
    expect(await getMember(db, ana.id, { soporteQueMira: soporte.id })).toMatchObject({ id: ana.id, soporte: false });
  });

  it('sin puesto no tiene permisos, ni en la lista ni en su cuenta (decisión 13); lo guardado se queda', async () => {
    const paola = await makeMember(db, { name: 'Paola', role: 'recepcion', permissions: ['web.publicar'] });
    await db.update(user).set({ role: null }).where(eq(user.id, paola.id));
    expect((await listMembers(db)).find((m) => m.id === paola.id)).toMatchObject({ role: null, permissions: [] });
    expect(await getMember(db, paola.id)).toMatchObject({ role: null, permissions: [] });
    expect(await permisosDe(paola.id)).toEqual(['web.publicar']);
  });
});

describe('scripts y datos de prueba, siempre con puesto', () => {
  it('makeMember da un puesto de la tabla, también uno agregado, con su plantilla', async () => {
    const redes = await makePuesto(db, { nombre: 'Redes', permisos: ['estudio.ver'] });
    const sofi = await makeMember(db, { name: 'Sofi', role: redes });
    expect(await rolDe(sofi.id)).toBe(redes);
    expect([...sofi.permissions]).toEqual(['estudio.ver']);
    expect(await rolDe((await makeMember(db)).id)).toBe('duena');
  });

  it('la cuenta de Soporte queda en Gerencia venga como venga (crear-soporte usa volverSoporte)', async () => {
    const omar = await makeMember(db, { name: 'Omar' });
    await db.update(user).set({ role: null }).where(eq(user.id, omar.id));
    await volverSoporte(db, omar.id);
    expect(await rolDe(omar.id)).toBe('duena');
    const redes = await makePuesto(db, { nombre: 'Redes', permisos: ['estudio.ver'] });
    const otra = await makeMember(db, { name: 'Otra', role: redes });
    await volverSoporte(db, otra.id);
    expect(await rolDe(otra.id)).toBe('duena');
  });
});
