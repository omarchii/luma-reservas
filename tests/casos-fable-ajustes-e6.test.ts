// tests/casos-fable-ajustes-e6.test.ts
/*
 * Casos de Fable del plan de Ajustes («Lo que deben romper los casos de Fable», xhigh), sobre la unión del lote 6
 * (Paquetes, Políticas, Textos legales, /textos, la 0026). Solo lo que no estaba ya probado: cada caso junta varios caminos
 * hacia la misma regla. Los que rompían algo (ya arreglados) viven en `casos-fable-ajustes-e6-arreglos.test.ts`; los de dos personas a la vez
 * y los de la migración, en `tests/pg/casos-fable-ajustes-e6.pg.test.ts`.
 */
import { randomUUID } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, booking, classSession, packageSale, student, studentPackage, teamMember, user, userPermission } from '@/db/schema';
import { requestEmailChange } from '@/lib/accounts/email-change';
import { createMember, insertMember, linkTeamMember, listMembers, listSearchAccounts, resendInvite, setMemberActive, updateMember, volverAInvitar } from '@/lib/accounts/service';
import { marcaDe } from '@/lib/ajustes/marca';
import { TERMS_VERSION } from '@/lib/alumna/legal';
import { safeReturn } from '@/lib/alumna/safe-return';
import { loadAlumna } from '@/lib/alumna/student';
import { MIENTRAS_LO_LEIAS, aceptarTextos, textosPendientes } from '@/lib/alumna/textos-pendientes';
import { destinoTrasTextos, entrarDesdeTextos, rutaATextos } from '@/lib/alumna/textos-ruta';
import type { Equipo } from '@/lib/equipo/acceso';
import { datosSchema } from '@/lib/equipo/alumna-datos';
import { recibirAlumna } from '@/lib/equipo/llegada';
import { guardarNota } from '@/lib/equipo/nota';
import { cambiarPaquete, leerPaquetes, ponerALaVenta, type LecturaPaquetes, type PaqueteAjuste } from '@/lib/equipo/paquetes';
import { guardarTexto, leerTextos, type TextoAjuste } from '@/lib/equipo/textos';
import { PAQUETE_CAMBIO, darDeAltaConPaquete, venderPaquete, type PaqueteAVender } from '@/lib/equipo/ventas';
import { UserFacingError } from '@/lib/errors';
import { ligaDeEnTextos, saleHojaDeTerminos } from '@/lib/panel/ajustes/liga-textos';
import { deshacerPaquete, type AccionesDeshacer } from '@/lib/panel/ajustes/paquetes';
import { aTexto, contenidoCon, elegidaDe, sinContacto } from '@/lib/panel/textos-ajuste';
import { sortByCatalog, type PermissionKey } from '@/lib/permissions/catalog';
import { NO_TE_LO_QUITES, PUESTO_YA_NO_EXISTE_ELIGE, cambiarPuesto, regresarAPuesto, restaurarPermisos } from '@/lib/permissions/puesto';
import { LOTE_AJUSTES, LOTE_ALUMNAS, LOTE_RESERVAS, repartirNotaTodas, repartirPermisosNuevos } from '@/lib/permissions/reparto';
import { QUEDA_AL_MENOS_UNA, countActiveHolders, getAllRoleTemplates, permisosGuardados, setUserPermission, syncCatalog, type Actor } from '@/lib/permissions/service';
import { guardarPuesto, quitarPuesto } from '@/lib/puestos/cambiar';
import { FILTRO_SOPORTE } from '@/lib/puestos/direccion';
import { genteDePuestos, listarPuestos, puestoPorClave } from '@/lib/puestos/leer';
import { armarFilas } from '@/app/panel/usuarios/filas';
import { opcionesDelFiltro, type PuestoEnPermisos } from '@/app/panel/usuarios/personas';
import { tarjetasDePuestos } from '@/app/panel/usuarios/tarjetas';
import { at, makeClass, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb, makeMember, makePuesto } from './helpers/db';
import { makeEquipo } from './helpers/equipo';
import { vioDe } from './helpers/vio';

// `cambiar.ts` y `leer.ts` (los puestos) son server-only.
vi.mock('server-only', () => ({}));

const NO_ESTA = 'No encontramos a esa persona.';
const ELIGE = 'Elige su puesto.';
const REVISA = 'Revisa los datos.';
const HOY = '2026-12-08';
const NOW = at(HOY, '08:10');

let db: Db;
const sendInvite = vi.fn(async (email: string) => {
  void email;
});
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  sendInvite.mockClear();
});

/** El error con que falló; si no falló, la prueba truena aquí. */
async function falla(p: Promise<unknown>): Promise<Error> {
  try {
    await p;
  } catch (e) {
    return e as Error;
  }
  throw new Error('no falló');
}
/** Un texto para la persona, nunca un error de la base. */
async function dice(p: Promise<unknown>): Promise<string> {
  const e = await falla(p);
  expect(e, e.message).toBeInstanceOf(UserFacingError);
  return e.message;
}
const cuenta = async (id: string) => (await db.select({ role: user.role, active: user.active, support: user.support }).from(user).where(eq(user.id, id)))[0];
const guardados = async (id: string) => sortByCatalog([...(await permisosGuardados(db, id))]);
const sinPuesto = () => db.select({ id: user.id }).from(user).where(and(isNull(user.role), eq(user.support, false)));
const total = async () => (await db.select({ id: user.id }).from(user)).length;

describe('2. ningún camino deja una cuenta sin puesto, y lo dice con palabras (0026)', () => {
  it('el alta y «Su puesto» con un puesto vacío, raro, reservado o ya quitado: un texto legible, sin crear ni cambiar nada', async () => {
    const gaby = await makeMember(db, { name: 'Gaby' });
    const vero = await makeMember(db, { name: 'Vero', role: 'recepcion' });
    const redes = await makePuesto(db, { nombre: 'Redes', permisos: ['estudio.ver'] });
    expect(await quitarPuesto(db, gaby, { clave: redes })).toEqual({ tipo: 'quitado', nombre: 'Redes' });
    const antes = { cuentas: await total(), vero: await cuenta(vero.id), permisos: await guardados(vero.id) };

    // Lo que puede mandar una pantalla vieja o alguien a mano: el `sin-puesto` y el `soporte` del filtro, un puesto ya quitado…
    const raros: unknown[] = ['', '   ', 'sin-puesto', 'Sin puesto', FILTRO_SOPORTE, 'todas', redes, 'p_noexiste00', 'DUENA', 'x'.repeat(41), null, undefined, 7, {}, ['duena']];
    for (const [i, role] of raros.entries()) {
      const m = await dice(createMember(db, gaby, { name: 'Nueva', email: `nueva${i}@prueba.mx`, role } as never, { sendInvite }));
      expect([ELIGE, PUESTO_YA_NO_EXISTE_ELIGE], `alta con ${JSON.stringify(role)}`).toContain(m);
    }
    // El alta de los scripts (crear-duena, e2e-prepare) no pasa por el esquema: tampoco crea sin puesto.
    for (const role of ['', 'sin-puesto', redes]) {
      expect(await dice(insertMember(db, { name: 'Nueva', email: 'script@prueba.mx', role }, null))).toBe(PUESTO_YA_NO_EXISTE_ELIGE);
    }
    for (const puesto of ['', null, 7, 'sin-puesto', FILTRO_SOPORTE, redes, 'DUENA']) {
      const m = await dice(cambiarPuesto(db, gaby, { userId: vero.id, puesto: puesto as never, visto: 'recepcion' }));
      expect([REVISA, PUESTO_YA_NO_EXISTE_ELIGE], `«Su puesto» con ${JSON.stringify(puesto)}`).toContain(m);
    }
    // «Sin puesto» como lo que tenía a la vista (la hoja de antes mandaba null): choca con el de ahora, no lo quita.
    expect(await dice(cambiarPuesto(db, gaby, { userId: vero.id, puesto: 'coach', visto: null }))).toBe('Alguien cambió esto mientras lo veías.');

    expect(sendInvite).not.toHaveBeenCalled();
    expect({ cuentas: await total(), vero: await cuenta(vero.id), permisos: await guardados(vero.id) }).toEqual(antes);
    expect(await sinPuesto()).toEqual([]);
  });

  it('desactivar, volver a activar, volver a invitar y querer quitar su puesto: cada quien sigue con el suyo', async () => {
    const gaby = await makeMember(db, { name: 'Gaby' });
    const redes = await makePuesto(db, { nombre: 'Redes', permisos: ['estudio.ver', 'galeria.editar'] });
    const sofi = await makeMember(db, { name: 'Sofi', role: redes });
    const rosa = await makeMember(db, { name: 'Rosa', role: redes, active: false });
    const ines = await makeMember(db, { name: 'Inés', role: redes, active: false });
    await db.update(user).set({ emailVerified: false }).where(eq(user.id, ines.id)); // nunca puso su contraseña

    await setMemberActive(db, gaby, sofi.id, false);
    await setMemberActive(db, gaby, rosa.id, true);
    await volverAInvitar(db, gaby, ines.id, { sendInvite });
    // Con las tres (activa, desactivada e invitada) el puesto no se quita, y la hoja las nombra.
    expect(await quitarPuesto(db, gaby, { clave: redes })).toEqual({
      tipo: 'tieneGente',
      nombre: 'Redes',
      total: 3,
      personas: [{ id: ines.id, nombre: 'Inés' }, { id: rosa.id, nombre: 'Rosa' }, { id: sofi.id, nombre: 'Sofi' }],
    });
    for (const p of [sofi, rosa, ines]) expect((await cuenta(p.id)).role).toBe(redes);

    // Hay que pasarlas a otro puesto, una por una; a la última, con lo que ese puesto trae y no con lo viejo más lo nuevo.
    for (const p of [sofi, rosa, ines]) await cambiarPuesto(db, gaby, { userId: p.id, puesto: 'coach', visto: redes });
    expect(await guardados(ines.id)).toEqual(sortByCatalog((await getAllRoleTemplates(db)).coach));
    expect(await guardados(ines.id)).not.toContain('galeria.editar');
    expect(await quitarPuesto(db, gaby, { clave: redes })).toEqual({ tipo: 'quitado', nombre: 'Redes' });
    expect(await sinPuesto()).toEqual([]);
  });
});

describe('3. siempre queda quien maneje las cuentas', () => {
  it('con Gerencia ya sin «Manejar las cuentas» de fábrica: ni Soporte ni ella misma dejan al estudio sin nadie, por ningún camino', async () => {
    const gaby = await makeMember(db, { name: 'Gaby' });
    const dev = await makeMember(db, { name: 'Dev', support: true });
    const g = (await puestoPorClave(db, 'duena'))!;
    await guardarPuesto(db, gaby, { clave: 'duena', permisos: g.permisos.filter((k) => k !== 'cuentas.gestionar'), marca: g.marca });
    // Cambiar con qué empieza no le quita nada a quien ya lo tiene (decisión 14).
    expect(await guardados(gaby.id)).toContain('cuentas.gestionar');
    expect(await countActiveHolders(db, 'cuentas.gestionar')).toBe(1);

    const marca = marcaDe(await guardados(gaby.id));
    // Soporte, que sí puede manejar las cuentas pero no cuenta, sobre la última del estudio.
    const deSoporte: [string, () => Promise<unknown>][] = [
      ['regresar a lo de su puesto', () => regresarAPuesto(db, dev, { userId: gaby.id })],
      ['su puesto: Coach', () => cambiarPuesto(db, dev, { userId: gaby.id, puesto: 'coach', visto: 'duena' })],
      ['su puesto: la misma Gerencia', () => cambiarPuesto(db, dev, { userId: gaby.id, puesto: 'duena', visto: 'duena' })],
      ['quitarle el permiso', () => setUserPermission(db, dev, gaby.id, 'cuentas.gestionar', false)],
      ['desactivarla', () => setMemberActive(db, dev, gaby.id, false)],
      ['deshacer con una lista vacía', () => restaurarPermisos(db, dev, { userId: gaby.id, permisos: [], marca })],
    ];
    for (const [que, hacer] of deSoporte) expect(await dice(hacer()), que).toBe(QUEDA_AL_MENOS_UNA);

    // Ella misma: lo que se lo quitaría no guarda; «Regresar a lo de su puesto» y «Deshacer» se lo dejan.
    expect(await dice(cambiarPuesto(db, gaby, { userId: gaby.id, puesto: 'recepcion', visto: 'duena' }))).toBe(NO_TE_LO_QUITES);
    expect(await dice(cambiarPuesto(db, gaby, { userId: gaby.id, puesto: 'duena', visto: 'duena' }))).toBe(NO_TE_LO_QUITES);
    expect(await dice(setUserPermission(db, gaby, gaby.id, 'cuentas.gestionar', false))).toBe(NO_TE_LO_QUITES);
    expect(await dice(setMemberActive(db, gaby, gaby.id, false))).toBe('No puedes desactivar tu propia cuenta.');
    await regresarAPuesto(db, gaby, { userId: gaby.id });
    await restaurarPermisos(db, gaby, { userId: gaby.id, permisos: [], marca: marcaDe(await guardados(gaby.id)) });
    expect(await guardados(gaby.id)).toEqual(['cuentas.gestionar']);

    // Una Gerencia nueva ya no lo trae: la única sigue siendo ella, activa y en su puesto.
    const { id: nueva } = await createMember(db, gaby, { name: 'Ximena', email: 'ximena@prueba.mx', role: 'duena' }, { sendInvite });
    expect(await guardados(nueva)).not.toContain('cuentas.gestionar');
    expect(await countActiveHolders(db, 'cuentas.gestionar')).toBe(1);
    expect(await cuenta(gaby.id)).toEqual({ role: 'duena', active: true, support: false });
  });
});

describe('7. Soporte fuera de todo', () => {
  it('no recibe puesto, permisos, ficha ni correo por ningún camino, ni de Gerencia ni de ella misma', async () => {
    const gaby = await makeMember(db, { name: 'Gaby' });
    const dev = await makeMember(db, { name: 'Dev', support: true });
    const redes = await makePuesto(db, { nombre: 'Redes', permisos: ['estudio.ver'] });
    const [ficha] = await db.insert(teamMember).values({ name: 'Cami', role: 'Instructora', kind: 'instructora', sortOrder: 1 }).returning({ id: teamMember.id });
    const antes = { cuenta: await cuenta(dev.id), permisos: await guardados(dev.id) };
    const marca = marcaDe(antes.permisos);

    for (const quien of [gaby, dev]) {
      const caminos: [string, () => Promise<unknown>][] = [
        ['su puesto, a uno agregado', () => cambiarPuesto(db, quien, { userId: dev.id, puesto: redes, visto: 'duena' })],
        ['su puesto, a Coach', () => cambiarPuesto(db, quien, { userId: dev.id, puesto: 'coach', visto: 'duena' })],
        ['regresar a lo de su puesto', () => regresarAPuesto(db, quien, { userId: dev.id })],
        ['deshacer', () => restaurarPermisos(db, quien, { userId: dev.id, permisos: ['salud.ver_todas'], marca })],
        ['darle lo de salud', () => setUserPermission(db, quien, dev.id, 'salud.ver_todas', true)],
        ['su nombre', () => updateMember(db, quien, dev.id, { name: 'Otra' })],
        ['su ficha', () => linkTeamMember(db, quien, dev.id, ficha.id)],
        ['volver a invitarla', () => volverAInvitar(db, quien, dev.id, { sendInvite })],
        ['reenviar su invitación', () => resendInvite(db, quien, dev.id, { sendInvite })],
        ['su correo', () => requestEmailChange(db, quien, dev.id, { email: 'otra@prueba.mx' }, {} as never)],
      ];
      for (const [que, hacer] of caminos) expect(await dice(hacer()), `${quien.name}: ${que}`).toBe(NO_ESTA);
    }
    expect(await dice(setMemberActive(db, gaby, dev.id, false))).toBe(NO_ESTA);
    expect(sendInvite).not.toHaveBeenCalled();
    expect({ cuenta: await cuenta(dev.id), permisos: await guardados(dev.id) }).toEqual(antes);
    // El puesto agregado sigue sin nadie: se puede quitar, y la hoja no la nombra.
    expect(await quitarPuesto(db, gaby, { clave: redes })).toEqual({ tipo: 'quitado', nombre: 'Redes' });
  });

  it('nunca cuenta en una tarjeta ni en el filtro de quien no es Soporte; ella solo se ve a sí misma, como «Soporte»', async () => {
    const gaby = await makeMember(db, { name: 'Gaby' });
    const dev = await makeMember(db, { name: 'Dev', support: true });
    // Como la que pudo hallar la 0024 antes de darle `duena`: Soporte sin puesto (la regla de la base la deja pasar).
    const otra = await makeMember(db, { name: 'Dev sin puesto', role: null, support: true });
    const plantillas = await getAllRoleTemplates(db);
    const puestos: PuestoEnPermisos[] = (await listarPuestos(db)).map((p) => ({ ...p, permisos: plantillas[p.clave] ?? [] }));
    const ve = async (yo: Actor) => {
      const filas = armarFilas(await listMembers(db, { soporteQueMira: yo.id }), puestos, { yo: yo.id, ahora: NOW, foto: (k) => k });
      return { filas, filtro: opcionesDelFiltro(puestos, filas), gerencia: tarjetasDePuestos(puestos, filas).find((t) => t.clave === 'duena')! };
    };

    const deGaby = await ve(gaby);
    expect(deGaby.filas.map((f) => f.nombre)).toEqual(['Gaby']);
    expect(deGaby.filtro.map((o) => [o.valor, o.cuantas])).toEqual([['todas', 1], ['duena', 1], ['recepcion', 0], ['coach', 0]]);
    expect(deGaby.gerencia).toMatchObject({ gente: '1 persona', mas: 0 });
    expect(deGaby.gerencia.fotos.map((f) => f.nombre)).toEqual(['Gaby']);

    // Soporte se ve a sí misma (duda 2), bajo «Soporte» y no en la tarjeta de Gerencia aunque guarde `duena`; a otra de Soporte, no.
    for (const yo of [dev, otra]) {
      const suya = await ve(yo);
      expect(suya.filas.map((f) => [f.nombre, f.puesto, f.puestoNombre])).toEqual([[yo.name, FILTRO_SOPORTE, 'Soporte'], ['Gaby', 'duena', 'Gerencia']]);
      expect(suya.filtro.map((o) => [o.valor, o.cuantas])).toEqual([['todas', 2], ['duena', 1], ['recepcion', 0], ['coach', 0], [FILTRO_SOPORTE, 1]]);
      expect(suya.gerencia).toMatchObject({ gente: '1 persona', mas: 0 });
    }

    expect((await genteDePuestos(db)).get('duena')).toMatchObject({ total: 1, personas: [{ id: gaby.id, nombre: 'Gaby' }] });
    expect((await listSearchAccounts(db)).map((c) => c.name)).toEqual(['Gaby']);
    expect(await countActiveHolders(db, 'cuentas.gestionar')).toBe(1);
  });
});

describe('8. «Escribir la nota en todas las clases» (clases.nota_todas)', () => {
  /** Lo que corre `scripts/release.ts` después de migrar. */
  async function release() {
    await syncCatalog(db);
    const lotes = [await repartirPermisosNuevos(db, LOTE_RESERVAS), await repartirPermisosNuevos(db, LOTE_ALUMNAS), await repartirPermisosNuevos(db, LOTE_AJUSTES)];
    return { lotes, nota: await repartirNotaTodas(db) };
  }
  const conNotaTodas = async () =>
    (await db.select({ id: userPermission.userId }).from(userPermission).where(eq(userPermission.permissionKey, 'clases.nota_todas'))).map((r) => r.id).sort();

  it('el reparto, con cada tipo de cuenta, y el despliegue corrido tres veces: no repite ni se lo regresa a quien se le quitó', async () => {
    // Los lotes de antes ya se repartieron (una base con historia): lo que sigue es lo que cada quien tiene hoy.
    for (const l of [LOTE_RESERVAS, LOTE_ALUMNAS, LOTE_AJUSTES]) await repartirPermisosNuevos(db, l);
    const nota: PermissionKey[] = ['clases.ver_todas', 'clases.nota'];
    const redes = await makePuesto(db, { nombre: 'Redes', permisos: nota });
    const gerencia = await makeMember(db, { name: 'Gerencia con la nota', role: 'duena', permissions: nota });
    const recepcion = await makeMember(db, { name: 'Recepción con la nota', role: 'recepcion', permissions: nota });
    const apagada = await makeMember(db, { name: 'Recepción desactivada', role: 'recepcion', permissions: nota, active: false });
    const yaLaTenia = await makeMember(db, { name: 'Ya la tenía', role: 'duena', permissions: [...nota, 'clases.nota_todas'] });
    const soporte = await makeMember(db, { name: 'Dev', support: true, permissions: ['cuentas.gestionar'] });
    // A ellas no: se les quitó la nota, son coaches (aunque vean todas) o su puesto es agregado.
    const gerenciaSin = await makeMember(db, { name: 'Gerencia sin la nota', role: 'duena', permissions: ['clases.ver_todas', 'cuentas.gestionar'] });
    const recepcionSin = await makeMember(db, { name: 'Recepción sin la nota', role: 'recepcion', permissions: ['clases.ver_todas'] });
    await makeMember(db, { name: 'Coach', role: 'coach', permissions: ['clases.ver_propias', 'clases.nota'] });
    await makeMember(db, { name: 'Coach que ve todas', role: 'coach', permissions: nota });
    await makeMember(db, { name: 'De Redes', role: redes });
    const esperadas = [gerencia.id, recepcion.id, apagada.id, yaLaTenia.id, soporte.id].sort();

    expect(await release()).toEqual({ lotes: [0, 0, 0], nota: 4 });
    expect(await conNotaTodas()).toEqual(esperadas);
    expect(await release()).toEqual({ lotes: [0, 0, 0], nota: 0 });
    expect(await conNotaTodas()).toEqual(esperadas);

    // Entre un despliegue y otro, Gerencia se la quita a una y le prende la nota de sus clases a otras dos: el siguiente no toca a nadie.
    await setUserPermission(db, gerenciaSin, recepcion.id, 'clases.nota_todas', false);
    await setUserPermission(db, gerenciaSin, recepcionSin.id, 'clases.nota', true);
    await setUserPermission(db, gerenciaSin, gerenciaSin.id, 'clases.nota', true);
    expect(await release()).toEqual({ lotes: [0, 0, 0], nota: 0 });
    expect(await conNotaTodas()).toEqual(esperadas.filter((id) => id !== recepcion.id));
  });

  it('después del reparto, la coach con solo la nota de sus clases sigue escribiendo solo en las que da', async () => {
    const studio = await makeStudio(db);
    const [cami] = await db.insert(teamMember).values({ name: 'Cami', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    const suya = await makeClass(db, studio, HOY, '18:00');
    const ajena = await makeClass(db, studio, HOY, '19:00');
    await db.update(classSession).set({ coachId: cami.id }).where(eq(classSession.id, ajena));
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const coachQueVeTodas = await makeEquipo(db, 'coach', { coachId: cami.id, permissions: ['clases.ver_todas', 'clases.ver_propias', 'clases.nota'] });
    const recepcion = await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas', 'clases.nota'] });
    await repartirNotaTodas(db);
    const hoy = async (e: Equipo): Promise<Equipo> => ({ ...e, permissions: await permisosGuardados(db, e.id) });
    const [c, cv, r] = [await hoy(coach), await hoy(coachQueVeTodas), await hoy(recepcion)];
    expect([c, cv, r].map((e) => e.permissions.has('clases.nota_todas'))).toEqual([false, false, true]);

    expect(await guardarNota(db, c, { classId: suya, text: 'Trae rodilla lastimada' }, NOW)).toEqual({ note: 'Trae rodilla lastimada' });
    expect(await dice(guardarNota(db, c, { classId: ajena, text: 'x' }, NOW))).toBe('No encontramos esa clase.');
    expect(await dice(guardarNota(db, cv, { classId: suya, text: 'x' }, NOW))).toBe('Esta clase no es tuya.');
    expect(await guardarNota(db, cv, { classId: ajena, text: 'La de Cami' }, NOW)).toEqual({ note: 'La de Cami' });
    // Recepción, que ya la escribía en todas «por no ser coach», lo sigue haciendo.
    expect(await guardarNota(db, r, { classId: suya, text: 'De recepción' }, NOW)).toEqual({ note: 'De recepción' });
    const notas = await db.select({ id: classSession.id, nota: classSession.staffNote }).from(classSession);
    expect(Object.fromEntries(notas.map((n) => [n.id, n.nota]))).toEqual({ [suya]: 'De recepción', [ajena]: 'La de Cami' });
  });
});

/** Lo que manda la hoja de un paquete al guardar: todo lo que enseña, con la marca que leyó. */
const hoja = (p: PaqueteAjuste) => ({
  id: p.id, marca: p.marca, nombre: p.nombre, subtitulo: p.subtitulo, precioCents: p.precioCents, clases: p.clases, vigenciaDias: p.vigenciaDias, recomendado: p.recomendado,
});
const de = (l: LecturaPaquetes, nombre: string) => l.paquetes.find((p) => p.nombre === nombre)!;
const EFECTIVO = { cortesia: false as const, precioVisto: 210000, pagos: [{ method: 'efectivo' as const, amountCents: 210000 }] };
/** «Deshacer» de Paquetes, con los servicios de verdad en lugar de las acciones. */
function accionesDe(e: Equipo): AccionesDeshacer {
  const como = async <T,>(p: Promise<T>) =>
    p.then(
      (data) => ({ ok: true as const, data }),
      (err: unknown) => ({ ok: false as const, message: (err as Error).message }),
    );
  return {
    leer: () => como(leerPaquetes(db, e, NOW)),
    cambiar: (d) => como(cambiarPaquete(db, e, d, NOW)),
    vender: (d) => como(ponerALaVenta(db, e, d, NOW)),
  };
}

describe('9. `vio` obligatorio: una hoja de venta abierta antes del cambio no vende con lo viejo', () => {
  it('alta con paquete, «Llegó sin reserva» (nueva y ya alumna) y la cortesía, con lo de antes: nada se vende y nada queda a medias', async () => {
    const studio = await makeStudio(db);
    const cls = await makeClass(db, studio, HOY, '08:00');
    const g = await makeEquipo(db, 'duena');
    const r = await makeEquipo(db, 'recepcion');
    const ana = await makeStudent(db, 'Ana');
    const LUCIA = datosSchema.parse({ name: 'Lucía', lastName: 'Gómez', phone: '9981115530', email: 'lucia@correo.mx' });
    const loQueVio = await vioDe(db, '12'); // «12 clases · 30 días»: la hoja ya está abierta
    // Gerencia solo le cambia la vigencia: mismo nombre y mismo precio, así que ni el precio visto lo frena.
    await cambiarPaquete(db, g, { ...hoja(de(await leerPaquetes(db, g, NOW), '12 clases')), vigenciaDias: 15 }, NOW);
    const viejo = (pago: PaqueteAVender['pago'] = EFECTIVO): PaqueteAVender => ({ ventaId: randomUUID(), typeKey: '12', vio: loQueVio, pago });

    const intentos: [string, () => Promise<unknown>][] = [
      ['alta con paquete', () => darDeAltaConPaquete(db, r, { datos: LUCIA, paquete: viejo() }, NOW)],
      ['llegó sin reserva, nueva', () => recibirAlumna(db, r, { classId: cls, alumna: { nueva: LUCIA }, paquete: viejo(), llegada: true }, NOW)],
      ['llegó sin reserva, ya es alumna', () => recibirAlumna(db, r, { classId: cls, alumna: { studentId: ana }, paquete: viejo(), llegada: true }, NOW)],
      ['reservarle con paquete', () => recibirAlumna(db, r, { classId: cls, alumna: { studentId: ana }, paquete: viejo(), llegada: false }, at(HOY, '06:00'))],
      ['cortesía en el alta', () => darDeAltaConPaquete(db, g, { datos: LUCIA, paquete: viejo({ cortesia: true }) }, NOW)],
      ['cortesía a la que ya es alumna', () => venderPaquete(db, g, { studentId: ana, ...viejo({ cortesia: true }) }, NOW)],
    ];
    for (const [que, hacer] of intentos) expect(await dice(hacer()), que).toBe(PAQUETE_CAMBIO);

    // Ni la alumna nueva, ni el paquete, ni la venta, ni el lugar, ni un renglón en «Lo que ha pasado».
    expect(await db.select().from(student).where(eq(student.email, 'lucia@correo.mx'))).toEqual([]);
    expect(await db.select().from(studentPackage)).toEqual([]);
    expect(await db.select().from(packageSale)).toEqual([]);
    expect(await db.select().from(booking)).toEqual([]);
    expect((await db.select({ a: auditLog.action }).from(auditLog)).map((x) => x.a)).toEqual(['paquete.cambiar']);

    // Con lo que el paquete es hoy, sí: 12 clases que vencen a los 15 días, no a los 30.
    const hecha = await recibirAlumna(db, r, { classId: cls, alumna: { nueva: LUCIA }, paquete: { ...viejo(), vio: await vioDe(db, '12') }, llegada: true }, NOW);
    const [suyo] = await db.select().from(studentPackage).where(eq(studentPackage.id, hecha.packageId));
    expect(suyo).toMatchObject({ classes: 12, validityDays: 15 });
    expect(suyo.expiresOn < '2026-12-25').toBe(true);
  });

  it('el mismo envío que llega otra vez cuando el paquete ya cambió: devuelve la venta hecha, sin vender otra ni decir que cambió', async () => {
    const studio = await makeStudio(db);
    const cls = await makeClass(db, studio, HOY, '08:00');
    const g = await makeEquipo(db, 'duena');
    const r = await makeEquipo(db, 'recepcion');
    const ana = await makeStudent(db, 'Ana');
    const vio = await vioDe(db, '12');
    const paquete = (): PaqueteAVender => ({ ventaId: randomUUID(), typeKey: '12', vio, pago: EFECTIVO });
    const venta = { studentId: ana, ...paquete() };
    const alta = { datos: datosSchema.parse({ name: 'Lucía', lastName: 'Gómez', phone: '9981115530', email: 'lucia@correo.mx' }), paquete: paquete() };
    const llegada = { classId: cls, alumna: { nueva: datosSchema.parse({ name: 'María', lastName: 'Pech', phone: '9981115531', email: 'maria@correo.mx' }) }, paquete: paquete(), llegada: true };
    const enviar = async () => [(await venderPaquete(db, r, venta, NOW)).packageId, (await darDeAltaConPaquete(db, r, alta, NOW)).packageId, (await recibirAlumna(db, r, llegada, NOW)).packageId];
    const primera = await enviar();
    // La respuesta no llegó (sin señal) y, mientras, Gerencia le cambia al paquete el precio, las clases y la vigencia.
    await cambiarPaquete(db, g, { ...hoja(de(await leerPaquetes(db, g, NOW), '12 clases')), precioCents: 230000, clases: 10, vigenciaDias: 15 }, NOW);
    // El celular reenvía lo mismo: ya está cobrado y guardado, así que se le contesta con eso.
    expect(await enviar()).toEqual(primera);
    const dados = await db.select().from(studentPackage);
    expect(dados.map((d) => [d.classes, d.validityDays])).toEqual([[12, 30], [12, 30], [12, 30]]);
    expect((await db.select().from(packageSale)).map((v) => v.totalCents)).toEqual([210000, 210000, 210000]);
    expect(await db.select().from(booking)).toHaveLength(1);
    expect(await db.select({ id: student.id }).from(student)).toHaveLength(3);
  });

  it('una hoja abierta justo después del cambio, cuando Gerencia lo deshace: tampoco vende lo que ya no es', async () => {
    await makeStudio(db);
    const g = await makeEquipo(db, 'duena');
    const r = await makeEquipo(db, 'recepcion');
    const ana = await makeStudent(db, 'Ana');
    const antes = de(await leerPaquetes(db, g, NOW), '12 clases');
    const guardado = de(await cambiarPaquete(db, g, { ...hoja(antes), clases: 10 }, NOW), '12 clases');
    const loQueVio = await vioDe(db, '12'); // 10 clases
    expect((await deshacerPaquete(accionesDe(g), { antes, marca: guardado.marca, recomendadoId: antes.id, cambio: true, quitado: false })).ok).toBe(true);
    expect(await dice(venderPaquete(db, r, { studentId: ana, ventaId: randomUUID(), typeKey: '12', vio: loQueVio, pago: EFECTIVO }, NOW))).toBe(PAQUETE_CAMBIO);
    expect(await db.select().from(studentPackage)).toEqual([]);
    expect(await venderPaquete(db, r, { studentId: ana, ventaId: randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: EFECTIVO }, NOW)).toMatchObject({ classes: 12, totalCents: 210000 });
  });
});

describe('10. /textos: sin bucle, sin salir de la app y de regreso a lo que estaba reservando', () => {
  const APP = 'https://reservas.lumapilates.mx';
  /** Lo que el navegador hace con una dirección antes de pedirla: quita tabuladores y saltos, y lee «\» como «/». */
  const comoElNavegador = (d: string) => new URL(d, APP);
  /** `?volver=` como le llega a la página: Next ya lo decodificó una vez. */
  const volverDe = (ruta: string) => new URL(ruta, APP).searchParams.get('volver') ?? undefined;
  /** Lo que la pantalla lee de una ruta: «12%20clases» y «12+clases» son el mismo dato. */
  const loQueLee = (ruta: string) => {
    const u = comoElNavegador(ruta);
    return { ruta: u.pathname, datos: [...u.searchParams.entries()], ancla: u.hash };
  };

  it('`?volver=` no la saca a otro sitio ni la regresa a /textos, venga como venga', () => {
    const malos: unknown[] = [
      '//otro.mx', '///otro.mx', '/\\otro.mx', '\\\\otro.mx', '/\\/otro.mx', '/\t/otro.mx', '/\n/otro.mx', '/\r\n/otro.mx', '\t//otro.mx', ' //otro.mx',
      'https://otro.mx', 'https:otro.mx', 'HTTPS://otro.mx', 'javascript:alert(1)', 'data:text/html,x', '/..//otro.mx', '/.//otro.mx', '/x/..//otro.mx',
      '/%2e%2e//otro.mx', '/x/%2E%2E//otro.mx', '/\u0000/otro.mx', '/mis-clases\u0000', '/clase/abc?ir=https://otro.mx', '/clase/abc#https://otro.mx',
      'mis-clases', '?volver=/x', '#x', '', ' ', '/ /otro.mx', '@otro.mx', '/@otro.mx/..//otro.mx', ['/a', '/b'], null, undefined, 7, { toString: () => '//otro.mx' },
      // De regreso a /textos, a Entrar o a lo que no es pantalla de la app: al horario.
      '/textos', '/textos/', '/textos?volver=%2Ftextos', '/textos#x', '/./textos', '/x/../textos', '/x/%2e%2e/textos', '/textos/..//otro.mx',
      '/entrar', '/entrar?volver=/textos', '/panel', '/panel/usuarios', '/api/alumna', '/alumna/textos', '/_next/x', '/sw.js', '/sin-conexion',
    ];
    for (const v of malos) {
      const d = destinoTrasTextos(v);
      expect(d, JSON.stringify(v)).toBe('/');
      expect(rutaATextos(v as never)).toBe('/textos');
      expect(entrarDesdeTextos(v)).toBe('/entrar');
    }
    // Y cualquier otra cosa que pase (con letras escondidas en %xx) sigue dentro de la app y no es /textos tal cual.
    for (const v of ['/%2F%2Fotro.mx', '/%5Cotro.mx', '/%09/otro.mx', '/clase/abc%0d%0aLocation:%20https://otro.mx', '/%2e/%2e/x', '/x;@otro.mx', '/x?volver=//otro.mx']) {
      const d = destinoTrasTextos(v);
      expect(d.startsWith('/') && !d.startsWith('//') && !d.includes('\\'), v).toBe(true);
      expect(comoElNavegador(d).origin, v).toBe(APP);
      expect(comoElNavegador(d).pathname, v).not.toMatch(/^\/textos(\/|$)/);
      expect(safeReturn(d), v).toBe(d);
    }
  });

  it('a media reserva: regresa a la misma clase, el mismo día y el mismo lugar, pasando por /textos y por Entrar', () => {
    const enCurso = ['/clase/9b2d6c1e?dia=2026-12-10&lugar=3', '/?clase=9b2d6c1e&dia=2026-12-10', '/mis-clases?cambiar=9b2d6c1e#lugar', '/espera/9b2d6c1e?tomar=1', '/cuenta/paquetes?comprar=12%20clases'];
    for (const pedida of enCurso) {
      // El armazón la desvía; la página de /textos lee `?volver=`; al aceptar, va ahí.
      const desvio = rutaATextos(pedida);
      expect(desvio.startsWith('/textos?volver='), pedida).toBe(true);
      expect(loQueLee(destinoTrasTextos(volverDe(desvio))), pedida).toEqual(loQueLee(pedida));
      // Si su sesión venció mientras leía: a Entrar con el mismo regreso, y de Entrar otra vez por /textos.
      const entrar = entrarDesdeTextos(volverDe(desvio));
      expect(loQueLee(safeReturn(volverDe(entrar))), pedida).toEqual(loQueLee(pedida));
      expect(loQueLee(destinoTrasTextos(volverDe(rutaATextos(safeReturn(volverDe(entrar)))))), pedida).toEqual(loQueLee(pedida));
      // `router.refresh()` tras «Primero acepta los textos que cambiaron.» pide la misma ruta con `_rsc`: no se arrastra.
      const conRsc = `${pedida.split('#')[0]}${pedida.includes('?') ? '&' : '?'}_rsc=1a2b3`;
      expect(loQueLee(destinoTrasTextos(volverDe(rutaATextos(conRsc)))), pedida).toEqual(loQueLee(pedida.split('#')[0]));
    }
    // Encadenar /textos dentro de /textos no hace vueltas: la primera ya cae en el horario.
    expect(rutaATextos(rutaATextos(rutaATextos('/mis-clases')))).toBe('/textos');
  });
});

describe('Paquetes, Textos legales y /textos, juntos (C4, C5, C6 y D2)', () => {
  type Terminos = Extract<TextoAjuste, { documento: 'terminos' | 'privacidad' }>;
  const terminos = async (e: Equipo) => (await leerTextos(db, e)).documentos.find((d) => d.documento === 'terminos') as Terminos;
  /** La sección que abre el botón de la hoja: la página lee `?parte=` de la dirección (C6). */
  const abre = (href: string, t: Terminos) => {
    const u = new URL(href, 'http://x');
    expect(u.pathname).toBe('/panel/ajustes/textos/terminos');
    return elegidaDe({ parte: u.searchParams.get('parte') ?? undefined, seccion: u.searchParams.get('seccion') ?? undefined }, t);
  };
  async function alumna(nombre: string) {
    const id = await makeStudent(db, nombre);
    const antes = at('2026-12-01', '10:00');
    await db.update(student).set({ lastName: 'Prueba', phone: '+529981234567', birthDate: '1995-04-02', termsAcceptedAt: antes, termsVersion: TERMS_VERSION, healthAskedAt: antes }).where(eq(student.id, id));
    return id;
  }

  it('«Los Términos dicen otra cosa»: sale con su pedazo y abre esa sección cuando dicen la vigencia de antes; si no la dicen, no sale', async () => {
    await makeStudio(db); // todos los paquetes, de 30 días; los Términos de arranque dicen «de 30 días» y «de 45 días»
    const g = await makeEquipo(db, 'duena');
    const vigencia = async (nombre: string, dias: number) => {
      const r = await cambiarPaquete(db, g, { ...hoja(de(await leerPaquetes(db, g, NOW), nombre)), vigenciaDias: dias }, NOW);
      return r.enTextos;
    };

    // 1. El valor viejo está en los textos: avisa, y el botón abre la sección que lo dice.
    const dice30 = await vigencia('12 clases', 60);
    expect(dice30).toEqual([{ documento: 'terminos', seccion: 'Paquetes', dice: 'de 30 días' }]);
    const liga = ligaDeEnTextos(dice30)!;
    expect(liga.texto).toBe('Abrir los Términos');
    let t = await terminos(g);
    const e = abre(liga.href, t);
    expect(typeof e === 'number' && t.secciones[e].titulo).toBe('Paquetes');
    const cuerpo = sinContacto(aTexto(t.secciones[e as number].bloques));
    expect(cuerpo).toContain('de 30 días');
    // Solo a quien puede abrir Textos legales: sin ese permiso, la hoja no sale (el botón daría «No tienes acceso»).
    expect(saleHojaDeTerminos(new Set(['paquetes.editar', 'ajustes.ver']), { existe: true, forzada: false })).toBe(false);
    expect(saleHojaDeTerminos(new Set(['paquetes.editar', 'textos.editar']), { existe: true, forzada: false })).toBe(true);

    // 2. Gerencia lo corrige ahí (C6), y de paso le cambia el nombre a la sección, con signos que la dirección tiene que llevar.
    const TITULO = 'Paquetes & vigencia: ¿cuánto duran? (50% + IVA)';
    await guardarTexto(db, g, { documento: 'terminos', contenido: contenidoCon(t, e, TITULO, cuerpo.replace('de 30 días', 'de 60 días')) as never, tipo: 'correccion', marca: t.marca }, NOW);

    // 3. El valor viejo ya no está en los textos: otro paquete de 30 días cambia sin aviso.
    expect(await vigencia('3 clases', 20)).toEqual([]);
    expect(ligaDeEnTextos([])).toBeNull();
    // 4. Vuelve a cambiar el primero: ahora los Términos dicen 60, en la sección con el nombre nuevo, y el botón la encuentra.
    const dice60 = await vigencia('12 clases', 90);
    expect(dice60).toEqual([{ documento: 'terminos', seccion: TITULO, dice: 'de 60 días' }]);
    t = await terminos(g);
    const e2 = abre(ligaDeEnTextos(dice60)!.href, t);
    expect(typeof e2 === 'number' && t.secciones[e2].titulo).toBe(TITULO);
    // 5. Al deshacer ese cambio (90 → 60), los Términos ya dicen lo que vale: nada que avisar.
    expect(await vigencia('12 clases', 60)).toEqual([]);
  });

  it('/textos con lo que cambió Textos legales: la alumna lee y acepta la parte que Gerencia cambió, una sola vez', async () => {
    const g = await makeEquipo(db, 'duena');
    const ana = await alumna('Ana');
    let t = await terminos(g);
    // La sección que trae el contacto del estudio: la caja no lo enseña y al guardar se conserva.
    const e = t.secciones.findIndex((s) => s.bloques.some((b) => b.tipo === 'contacto'));
    expect(e).toBeGreaterThanOrEqual(0);
    const titulo = t.secciones[e].titulo;
    const enLaCaja = sinContacto(aTexto(t.secciones[e].bloques));
    expect(enLaCaja).not.toContain('[Contacto del estudio]');
    const nuevo = contenidoCon(t, e, titulo, `${enLaCaja}\n\nTambién contestamos por WhatsApp de 8 a 8.`);
    const guardado = await guardarTexto(db, g, { documento: 'terminos', contenido: nuevo as never, tipo: 'fondo', marca: t.marca }, NOW);
    expect(guardado.cambio).toBe(true);

    // La app la manda a /textos, con esa parte y el texto de hoy (el contacto sigue en su sección).
    expect((await loadAlumna(db, ana))!.textosPendientes).toBe(true);
    const p = await textosPendientes(db, ana);
    expect(p.pendientes.map((x) => [x.documento, x.desde, x.partes])).toEqual([['terminos', HOY, [titulo]]]);
    expect(p.pendientes[0].texto.secciones[e].bloques.filter((b) => b.tipo === 'contacto')).toHaveLength(1);
    expect(JSON.stringify(p.pendientes[0].texto.secciones[e].bloques)).toContain('WhatsApp de 8 a 8');

    // Mientras lo leía, Gerencia cambió otra sección de fondo: lo que leyó ya no se acepta; lee lo nuevo y acepta.
    t = await terminos(g);
    const otra = e === 0 ? 1 : 0;
    const masFondo = contenidoCon(t, otra, t.secciones[otra].titulo, `${sinContacto(aTexto(t.secciones[otra].bloques))}\n\nUn párrafo más.`);
    await guardarTexto(db, g, { documento: 'terminos', contenido: masFondo as never, tipo: 'fondo', marca: t.marca }, NOW);
    expect(await dice(aceptarTextos(db, ana, { version: p.version, documentos: ['terminos'] }, NOW))).toBe(MIENTRAS_LO_LEIAS);
    expect((await loadAlumna(db, ana))!.textosPendientes).toBe(true);
    const p2 = await textosPendientes(db, ana);
    expect(p2.version).toBe(`${HOY}.2`);
    expect(new Set(p2.pendientes[0].partes)).toEqual(new Set([titulo, t.secciones[otra].titulo]));
    expect(await aceptarTextos(db, ana, { version: p2.version, documentos: ['terminos'] }, NOW)).toEqual({ aceptados: ['terminos'] });

    // Ya aceptó: no vuelve a /textos (ni con un segundo toque, ni por una corrección de después).
    expect((await loadAlumna(db, ana))!.textosPendientes).toBe(false);
    expect(await aceptarTextos(db, ana, { version: p2.version, documentos: ['terminos'] }, NOW)).toEqual({ aceptados: [] });
    t = await terminos(g);
    const corregido = contenidoCon(t, e, titulo, sinContacto(aTexto(t.secciones[e].bloques)).replace('de 8 a 8', 'de 8 AM a 8 PM'));
    expect((await guardarTexto(db, g, { documento: 'terminos', contenido: corregido as never, tipo: 'correccion', marca: t.marca }, NOW)).cambio).toBe(true);
    expect((await loadAlumna(db, ana))!.textosPendientes).toBe(false);
    expect((await textosPendientes(db, ana)).pendientes).toEqual([]);
  });
});
