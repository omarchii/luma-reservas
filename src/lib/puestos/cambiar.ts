import 'server-only';
import { randomInt } from 'node:crypto';
import { and, eq, inArray, ne } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { puesto, roleTemplate } from '@/db/schema';
import { CambioMientrasError } from '@/lib/ajustes/marca';
import { logAudit } from '@/lib/audit';
import { UserFacingError, frenaElBorrado, isUniqueViolation } from '@/lib/errors';
import { isPermissionKey, sortByCatalog, type PermissionKey } from '@/lib/permissions/catalog';
import { assertActorStillCan, assertCan, getRoleTemplate, lockAccountAdmin, type Actor } from '@/lib/permissions/service';
import { genteDePuestos, marcaDePuesto, puestoPorClave, type GenteDePuesto } from './leer';
import { NOMBRES_RESERVADOS, NOMBRE_MAX, limpiarNombre, normalizarNombre } from './nombres';

/*
 * Crear, guardar y quitar un puesto (spec del panel, parte 1, sección 9, «Los puestos son datos»). Las tres piden
 * «Manejar las cuentas del equipo» y van en una transacción con el candado de las cuentas (`lockAccountAdmin`) y
 * `assertActorStillCan`, con bitácora. Guardar y quitar bloquean además la fila del puesto (FOR UPDATE); invitar y
 * «Su puesto» la piden FOR KEY SHARE (`puestoParaDar`, `src/lib/permissions/puesto.ts`) y esperan.
 * Lo que impide quitar un puesto con gente es la llave `user.role → puesto.clave` (ON DELETE RESTRICT); el conteo es
 * para enseñar la hoja. Al quitarlo, su plantilla se va en cascada.
 * «Ese puesto ya no existe. Elige otro.» (invitar o «Su puesto») vive en `src/lib/permissions/puesto.ts`: este archivo
 * es server-only y el alta corre también en los scripts.
 */

/** En el campo del nombre. También para «Soporte», «Sin puesto», «Todas» y «Coaches», que son opciones del filtro (duda 1). */
export const PUESTO_REPETIDO = 'Ya hay un puesto que se llama así. Ponle otro nombre.';
/** Guardar o quitar la página de un puesto que otra persona quitó. */
export const PUESTO_YA_NO_EXISTE = 'Ese puesto ya no existe.';
export const PUESTO_SIN_NOMBRE = 'Ponle nombre primero.';
export const PUESTO_NOMBRE_LARGO = 'El nombre puede tener hasta 24 letras.';
export const PUESTO_SIN_PERMISOS = 'Prende algo primero.';
export const PUESTO_NOMBRE_FIJO = 'El nombre de este puesto no se cambia.';
/** Los tres de siempre: la pantalla nunca lo ofrece; el servidor lo cuida. */
const NO_SE_QUITA = 'Este puesto no se quita.';
const BAD = 'Revisa los datos.';
const NO_EXISTE_PERMISO = 'Ese permiso no existe.';

const LETRAS = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** 'p_' y 10 letras al azar (a-z y 0-9): no sale del nombre, no cambia al renombrar y nunca es la de uno de los tres. */
export function claveNueva(): string {
  let clave = 'p_';
  for (let i = 0; i < 10; i++) clave += LETRAS[randomInt(LETRAS.length)];
  return clave;
}

/** El nombre como se guarda (`limpiarNombre`): sin lo que no se ve, con los espacios juntos y sin orillas. */
function limpiar(raw: unknown): string {
  if (typeof raw !== 'string') throw new UserFacingError(BAD);
  return limpiarNombre(raw);
}

/** El nombre como se guarda y como se compara (sin mayúsculas, acentos ni espacios de más), con sus errores en el campo. */
function nombreDe(raw: unknown): { nombre: string; comparar: string } {
  const nombre = limpiar(raw);
  if (nombre === '') throw new UserFacingError(PUESTO_SIN_NOMBRE, 'nombre');
  if ([...nombre].length > NOMBRE_MAX) throw new UserFacingError(PUESTO_NOMBRE_LARGO, 'nombre');
  const comparar = normalizarNombre(nombre);
  // Ya son opciones del filtro: el mismo aviso que un nombre repetido (duda 1).
  if (NOMBRES_RESERVADOS.includes(comparar)) throw new UserFacingError(PUESTO_REPETIDO, 'nombre');
  return { nombre, comparar };
}

/** Con qué empieza: permisos que existen, sin repetir, en el orden del catálogo; al menos uno. */
function permisosDe(raw: unknown): PermissionKey[] {
  if (!Array.isArray(raw)) throw new UserFacingError(BAD);
  const ks = new Set<PermissionKey>();
  for (const k of raw) {
    if (typeof k !== 'string' || !isPermissionKey(k)) throw new UserFacingError(NO_EXISTE_PERMISO);
    ks.add(k);
  }
  if (ks.size === 0) throw new UserFacingError(PUESTO_SIN_PERMISOS);
  return sortByCatalog(ks);
}

function claveDe(raw: unknown): string {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 40) throw new UserFacingError(BAD);
  return raw;
}

/** ¿Otro puesto ya se llama así (para comparar)? `salvo`: el que se renombra. */
async function nombreOcupado(tx: DbOrTx, comparar: string, salvo?: string): Promise<boolean> {
  const [otro] = await tx
    .select({ clave: puesto.clave })
    .from(puesto)
    .where(and(eq(puesto.nombreComparar, comparar), salvo ? ne(puesto.clave, salvo) : undefined))
    .limit(1);
  return !!otro;
}

/** La fila del puesto, bloqueada hasta el final de la transacción (FOR UPDATE). Si ya no está, PUESTO_YA_NO_EXISTE. */
async function bloquear(tx: DbOrTx, clave: string) {
  const [p] = await tx
    .select({ clave: puesto.clave, nombre: puesto.nombre, deSiempre: puesto.deSiempre })
    .from(puesto)
    .where(eq(puesto.clave, clave))
    .for('update');
  if (!p) throw new UserFacingError(PUESTO_YA_NO_EXISTE);
  return p;
}

/** El rastro de la bitácora, como el de `src/lib/permissions/puesto.ts`: `['quitó:web.publicar', 'dio:alumnas.ver']`. */
function rastro(quitar: PermissionKey[], dar: PermissionKey[]): string[] {
  return [...sortByCatalog(quitar).map((k) => `quitó:${k}`), ...sortByCatalog(dar).map((k) => `dio:${k}`)];
}

function fraseDeCambio(antes: string, ahora: string, conPermisos: boolean): string {
  if (antes === ahora) return `Cambió con qué empieza ${ahora}`;
  return conPermisos ? `Le cambió el nombre al puesto ${antes} (ahora ${ahora}) y con qué empieza` : `Le cambió el nombre al puesto ${antes}: ahora se llama ${ahora}`;
}

export type PuestoCreado = { clave: string; nombre: string };

/** «Crear el puesto». */
export async function crearPuesto(db: Db, actor: Actor, input: { nombre: string; permisos: string[] }): Promise<PuestoCreado> {
  assertCan(actor, 'cuentas.gestionar');
  const { nombre, comparar } = nombreDe(input.nombre);
  const permisos = permisosDe(input.permisos);
  const clave = claveNueva();
  try {
    await db.transaction(async (tx) => {
      await lockAccountAdmin(tx);
      await assertActorStillCan(tx, actor, 'cuentas.gestionar');
      if (await nombreOcupado(tx, comparar)) throw new UserFacingError(PUESTO_REPETIDO, 'nombre');
      await tx.insert(puesto).values({ clave, nombre, nombreComparar: comparar, creadoPor: actor.id });
      await tx.insert(roleTemplate).values(permisos.map((permissionKey) => ({ role: clave, permissionKey })));
      await logAudit(tx, { actorId: actor.id, action: 'puesto.crear', entity: 'puesto', entityId: clave, summary: `Creó el puesto ${nombre}`, fields: rastro([], permisos) });
    });
  } catch (err) {
    // Otra persona creó o renombró uno con el mismo nombre a la vez y la revisión de arriba no lo vio: lo frena el
    // índice único de `nombre_comparar`. (La clave al azar también es única; que se repita es de una en billones.)
    if (isUniqueViolation(err)) throw new UserFacingError(PUESTO_REPETIDO, 'nombre');
    throw err;
  }
  return { clave, nombre };
}

export type PuestoGuardado = { clave: string; nombre: string; cambioNombre: boolean; marca: string };

/**
 * «Guardar» en la página del puesto: con qué empieza y, en uno agregado, su nombre. Bloquea la fila (FOR UPDATE) y
 * compara `marcaDePuesto` con la que vio la pantalla; si no coincide, CambioMientrasError con `actual`
 * (`PuestoConPlantilla`). Quien ya tiene el puesto no cambia (decisión 14). Sin nada distinto, no deja bitácora.
 */
export async function guardarPuesto(db: Db, actor: Actor, input: { clave: string; nombre?: string; permisos: string[]; marca: string }): Promise<PuestoGuardado> {
  assertCan(actor, 'cuentas.gestionar');
  const clave = claveDe(input.clave);
  const permisos = permisosDe(input.permisos);
  if (typeof input.marca !== 'string' || input.marca.length === 0) throw new UserFacingError(BAD);
  try {
    return await db.transaction(async (tx) => {
      await lockAccountAdmin(tx);
      await assertActorStillCan(tx, actor, 'cuentas.gestionar');
      await bloquear(tx, clave);
      const actual = (await puestoPorClave(tx, clave))!; // bloqueado: existe
      if (actual.marca !== input.marca) throw new CambioMientrasError(actual);

      let nombre = actual.nombre;
      let cambioNombre = false;
      if (input.nombre !== undefined && limpiar(input.nombre) !== actual.nombre) {
        // Los tres de siempre no se renombran (la pantalla trae su nombre con candado).
        if (actual.deSiempre) throw new UserFacingError(PUESTO_NOMBRE_FIJO);
        const n = nombreDe(input.nombre);
        if (await nombreOcupado(tx, n.comparar, clave)) throw new UserFacingError(PUESTO_REPETIDO, 'nombre');
        await tx.update(puesto).set({ nombre: n.nombre, nombreComparar: n.comparar }).where(eq(puesto.clave, clave));
        nombre = n.nombre;
        cambioNombre = true;
      }

      const quiere = new Set(permisos);
      const tenia = new Set(actual.permisos);
      const quitar = actual.permisos.filter((k) => !quiere.has(k));
      const dar = permisos.filter((k) => !tenia.has(k));
      if (quitar.length > 0) await tx.delete(roleTemplate).where(and(eq(roleTemplate.role, clave), inArray(roleTemplate.permissionKey, quitar)));
      if (dar.length > 0) await tx.insert(roleTemplate).values(dar.map((permissionKey) => ({ role: clave, permissionKey }))).onConflictDoNothing();
      if (cambioNombre || quitar.length > 0 || dar.length > 0) {
        await logAudit(tx, {
          actorId: actor.id,
          action: 'puesto.cambiar',
          entity: 'puesto',
          entityId: clave,
          summary: fraseDeCambio(actual.nombre, nombre, quitar.length + dar.length > 0),
          fields: [...(cambioNombre ? ['nombre'] : []), ...rastro(quitar, dar)],
        });
      }
      return { clave, nombre, cambioNombre, marca: marcaDePuesto({ nombre, permisos }) };
    });
  } catch (err) {
    // Renombrar a la vez que otra persona crea o renombra con el mismo nombre: lo frena el índice único.
    if (isUniqueViolation(err)) throw new UserFacingError(PUESTO_REPETIDO, 'nombre');
    throw err;
  }
}

export type Quitado =
  | { tipo: 'quitado'; nombre: string }
  | { tipo: 'tieneGente'; nombre: string; total: number; personas: { id: string; nombre: string }[] };

function conGente(nombre: string, g: GenteDePuesto): Quitado {
  return { tipo: 'tieneGente', nombre, total: g.total, personas: g.personas.map((p) => ({ id: p.id, nombre: p.nombre })) };
}

/**
 * «Sí, quitarlo». Bloquea la fila (FOR UPDATE) y cuenta su gente (`genteDePuestos`: activas, con invitación enviada y
 * desactivadas, nunca Soporte). Con gente, 'tieneGente' y no toca nada. Sin gente, lo borra; su plantilla se va en
 * cascada. Si aun así la llave frena el borrado (`frenaElBorrado`), se vuelve a contar fuera de la transacción y es 'tieneGente'.
 */
export async function quitarPuesto(db: Db, actor: Actor, input: { clave: string }): Promise<Quitado> {
  assertCan(actor, 'cuentas.gestionar');
  const clave = claveDe(input.clave);
  const leido: { nombre?: string } = {};
  try {
    return await db.transaction(async (tx): Promise<Quitado> => {
      await lockAccountAdmin(tx);
      await assertActorStillCan(tx, actor, 'cuentas.gestionar');
      const p = await bloquear(tx, clave);
      leido.nombre = p.nombre;
      if (p.deSiempre) throw new UserFacingError(NO_SE_QUITA);
      const gente = (await genteDePuestos(tx)).get(clave);
      if (gente && gente.total > 0) return conGente(p.nombre, gente);
      // Con qué empezaba va en la bitácora (no hay «Deshacer»): se lee antes, la cascada se lo lleva.
      const tenia = await getRoleTemplate(tx, clave);
      await tx.delete(puesto).where(eq(puesto.clave, clave));
      await logAudit(tx, { actorId: actor.id, action: 'puesto.quitar', entity: 'puesto', entityId: clave, summary: `Quitó el puesto ${p.nombre}`, fields: rastro(tenia, []) });
      return { tipo: 'quitado', nombre: p.nombre };
    });
  } catch (err) {
    if (leido.nombre === undefined || !frenaElBorrado(err)) throw err;
    const gente = (await genteDePuestos(db)).get(clave);
    // Sin nadie a la vista y la llave frenó: algo que no debería pasar (Soporte con un puesto agregado). Que se anote.
    if (!gente || gente.total === 0) throw err;
    return conGente(leido.nombre, gente);
  }
}
