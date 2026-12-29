// tests/pg/casos-fable-ajustes-e6.pg.test.ts
/*
 * Casos de Fable del plan de Ajustes («Lo que deben romper los casos de Fable», xhigh), con Postgres real, sobre la unión
 * del lote 6. Solo lo que no estaba: el despliegue entero sobre una base como producción con historia (la lectura de
 * antes, las once migraciones y lo que corre después, dos veces), dos Gerencias que hacen cosas distintas a la vez y
 * dejarían al estudio sin quien maneje las cuentas, quitar un puesto contra todo lo que lo usa, y la llegada de una
 * alumna nueva contra un cambio de vigencia. Una base para todo el archivo: cada caso arma a su gente.
 */
import { randomUUID } from 'node:crypto';
import { readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { and, eq, isNull, notInArray, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { closeDb, createDb, type Db, type Tx } from '@/db';
import { booking, roleTemplate, sale, student, studentPackage, user, userPermission } from '@/db/schema';
import { createMember, setMemberActive } from '@/lib/accounts/service';
import { marcaDe } from '@/lib/ajustes/marca';
import type { Equipo } from '@/lib/equipo/acceso';
import { datosSchema } from '@/lib/equipo/alumna-datos';
import { recibirAlumna } from '@/lib/equipo/llegada';
import { cambiarPaquete, leerPaquetes } from '@/lib/equipo/paquetes';
import { PAQUETE_CAMBIO } from '@/lib/equipo/ventas';
import { UserFacingError } from '@/lib/errors';
import { isPermissionKey, sortByCatalog } from '@/lib/permissions/catalog';
import { PUESTO_YA_NO_EXISTE_ELIGE, cambiarPuesto, regresarAPuesto, restaurarPermisos } from '@/lib/permissions/puesto';
import { LOTE_AJUSTES, LOTE_ALUMNAS, LOTE_CAJA, LOTE_REPORTES, LOTE_RESERVAS, repartirNotaTodas, repartirPermisosNuevos } from '@/lib/permissions/reparto';
import { countActiveHolders, permisosGuardados, setUserPermission, syncCatalog, type Actor } from '@/lib/permissions/service';
import { PUESTO_REPETIDO, PUESTO_YA_NO_EXISTE, crearPuesto, guardarPuesto, quitarPuesto } from '@/lib/puestos/cambiar';
import { puestoPorClave } from '@/lib/puestos/leer';
import { comprobarPuestosDeSiempre, pistaSiQuedanSinPuesto } from '@/lib/puestos/sin-puesto';
import { leerSinPuesto } from '../../scripts/diag-puestos-prod-sin-puesto';
import { at, makeClass, makeStudio, type Studio } from '../helpers/booking';
import { makeMember } from '../helpers/db';
import { makeEquipo } from '../helpers/equipo';
import { CARPETA_MIGRACIONES, carpetaAntesDe } from '../helpers/migraciones';
import { startRealPostgres } from './helpers';
import { overlapTools, reason } from './overlap';

// `cambiar.ts` y `leer.ts` (los puestos) son server-only.
vi.mock('server-only', () => ({}));

const SIN_PERMISO = 'No tienes permiso para hacer esto. Pídele acceso a gerencia.';

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let hasta0015: string;
const abiertas: Db[] = [];

beforeAll(async () => {
  ctx = await startRealPostgres();
  await syncCatalog(ctx.db);
  hasta0015 = carpetaAntesDe('reservas-2a');
});
afterEach(async () => ctx?.closeExtras());
afterAll(async () => {
  await Promise.allSettled(abiertas.map((d) => closeDb(d)));
  await ctx?.stop();
  rmSync(hasta0015, { recursive: true, force: true });
});

const { overlap } = overlapTools(() => ctx);
/** Todo lo que toca cuentas y puestos toma primero este candado (`lockAccountAdmin`). */
const holdCuentas = (tx: Tx) => tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:cuentas.gestionar'))`);
/** El error de una operación que falló, y que sea un texto para la persona (nunca uno de la base). */
function legible(r: PromiseSettledResult<unknown>): string {
  const e = reason(r) as Error | null;
  expect(e, `no falló: ${JSON.stringify(r)}`).not.toBeNull();
  expect(e, e!.message).toBeInstanceOf(UserFacingError);
  return e!.message;
}
const sinPuesto = async (db: Db = ctx.db) => (await db.select({ id: user.id }).from(user).where(and(isNull(user.role), eq(user.support, false)))).map((u) => u.id);

describe('1. el despliegue entero sobre una base como producción (0015) con historia', () => {
  const filas = async <T extends Record<string, unknown>>(db: Db, q: ReturnType<typeof sql>) => (await db.execute<T>(q)).rows;
  const violaLaRegla = (err: unknown) => {
    for (let e: unknown = err, i = 0; e && i < 5; i++, e = (e as { cause?: unknown }).cause) {
      if ((e as { code?: unknown }).code === '23514') return (e as { constraint?: unknown }).constraint === 'user_con_puesto';
    }
    return false;
  };
  async function cuenta(db: Db, c: { id: string; role: string | null; activa?: boolean; soporte?: boolean; permisos?: string[] }) {
    await db.execute(sql`
      insert into "user" (id, name, email, role, active, email_verified, support)
      values (${c.id}, ${c.id}, ${`${c.id}@prueba.mx`}, ${c.role}, ${c.activa ?? true}, true, ${c.soporte ?? false})`);
    for (const k of c.permisos ?? []) await db.execute(sql`insert into user_permission (user_id, permission_key) values (${c.id}, ${k})`);
  }
  /** Lo que corre `scripts/release.ts` después de migrar (sin el contenido de arranque), en su orden. */
  async function release(db: Db) {
    await comprobarPuestosDeSiempre(db);
    await syncCatalog(db);
    const dados: number[] = [];
    for (const lote of [LOTE_RESERVAS, LOTE_ALUMNAS, LOTE_AJUSTES, LOTE_CAJA, LOTE_REPORTES]) dados.push(await repartirPermisosNuevos(db, lote));
    return [...dados, await repartirNotaTodas(db)];
  }
  const foto = async (db: Db) => ({
    cuentas: await filas(db, sql`select id, role, active, support from "user" order by id`),
    permisos: await filas(db, sql`select user_id, permission_key from user_permission order by 1, 2`),
    plantillas: await filas(db, sql`select role, permission_key from role_template order by 1, 2`),
    puestos: await filas(db, sql`select clave, nombre from puesto order by clave`),
  });
  const conLaLlave = async (db: Db) => (await filas<{ id: string }>(db, sql`select user_id as id from user_permission where permission_key = 'cuentas.gestionar' order by 1`)).map((r) => r.id);

  it('la lectura de antes corre en esa base y lo que anuncia es lo que queda; nadie recibe «Manejar las cuentas» y repetir el despliegue no mueve nada', async () => {
    await ctx.db.execute(sql.raw('create database "fable_prod"'));
    const db = createDb(ctx.url.replace(/\/luma$/, '/fable_prod'));
    abiertas.push(db);
    await migrate(db, { migrationsFolder: hasta0015 });
    // El catálogo y las plantillas de entonces (lo escribió el despliegue de esa versión): unos cuantos permisos de la web.
    for (const k of ['cuentas.gestionar', 'estudio.ver', 'web.publicar']) await db.execute(sql`insert into permission (key, label, description) values (${k}, ${k}, ${k})`);
    for (const [role, key] of [['duena', 'cuentas.gestionar'], ['duena', 'estudio.ver'], ['duena', 'web.publicar'], ['recepcion', 'estudio.ver'], ['instructora', 'estudio.ver']]) {
      await db.execute(sql`insert into role_template (role, permission_key) values (${role}, ${key})`);
    }
    await cuenta(db, { id: 'gaby', role: 'duena', permisos: ['cuentas.gestionar', 'estudio.ver', 'web.publicar'] });
    await cuenta(db, { id: 'ximena', role: 'duena', activa: false, permisos: ['cuentas.gestionar'] });
    await cuenta(db, { id: 'rosa', role: 'recepcion', permisos: ['estudio.ver'] });
    await cuenta(db, { id: 'cami', role: 'coach' });
    // La que frena: su puesto no es de los tres, y además maneja las cuentas.
    await cuenta(db, { id: 'ana', role: 'instructora', permisos: ['cuentas.gestionar', 'estudio.ver'] });
    await cuenta(db, { id: 'dev', role: 'jefa', soporte: true, permisos: ['cuentas.gestionar'] });

    // 1. La lectura de producción (A1) corre en la base de hoy y dice a quién frenaría.
    const antes = await leerSinPuesto(db);
    expect(antes.cuentas.map((c) => [c.id, c.puesto, c.permisos])).toEqual([['ana', 'instructora', 2]]);
    expect(antes.soporte.map((s) => s.id)).toEqual(['dev']);
    expect(antes.plantillas).toEqual([{ puesto: 'instructora', permisos: 1 }]);
    expect(antes).toMatchObject({ delEquipo: 5, gestionanDespues: 1 });

    // 2. Tal cual, el despliegue se frena, con la pista, y la base sigue en la 0015.
    const err = await migrate(db, { migrationsFolder: CARPETA_MIGRACIONES }).then(() => null, (e: unknown) => e);
    expect(violaLaRegla(err)).toBe(true);
    expect(pistaSiQuedanSinPuesto(err)).toContain('scripts/diag-puestos-prod-sin-puesto.ts');
    expect((await filas<{ n: number }>(db, sql`select count(*)::int as n from drizzle.__drizzle_migrations`))[0].n).toBe(16);

    // 3. Se le da uno de los tres (a mano, en la versión de antes) y la lectura ya no la nombra.
    await db.execute(sql`update "user" set role = 'coach' where id = 'ana'`);
    const lectura = await leerSinPuesto(db);
    expect(lectura.cuentas).toEqual([]);
    expect(lectura.gestionanDespues).toBe(2);
    const laTenian = await conLaLlave(db);

    // 4. Ahora entran todas (de la 0016 a la última), y lo que corre después, dos veces: la segunda no reparte ni mueve nada.
    await migrate(db, { migrationsFolder: CARPETA_MIGRACIONES });
    const todas = (JSON.parse(readFileSync(path.join(CARPETA_MIGRACIONES, 'meta', '_journal.json'), 'utf-8')) as { entries: unknown[] }).entries.length;
    expect((await filas<{ n: number }>(db, sql`select count(*)::int as n from drizzle.__drizzle_migrations`))[0].n).toBe(todas);
    const primera = await release(db);
    const queda = await foto(db);
    expect(await release(db)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(await foto(db)).toEqual(queda);
    // Los cinco lotes dieron algo la primera vez.
    for (const n of primera.slice(0, 5)) expect(n).toBeGreaterThan(0);

    // 5. Lo que quedó: todas con puesto, Soporte en Gerencia, y «Manejar las cuentas» solo en quien ya lo tenía.
    expect(queda.cuentas).toEqual([
      { id: 'ana', role: 'coach', active: true, support: false },
      { id: 'cami', role: 'coach', active: true, support: false },
      { id: 'dev', role: 'duena', active: true, support: true },
      { id: 'gaby', role: 'duena', active: true, support: false },
      { id: 'rosa', role: 'recepcion', active: true, support: false },
      { id: 'ximena', role: 'duena', active: false, support: false },
    ]);
    expect(await sinPuesto(db)).toEqual([]);
    expect(await conLaLlave(db)).toEqual(laTenian);
    expect(await countActiveHolders(db, 'cuentas.gestionar')).toBe(lectura.gestionanDespues);
    // Ningún permiso guardado ni de plantilla quedó fuera del catálogo, ni plantilla de un puesto que no existe.
    expect(queda.permisos.filter((p) => !isPermissionKey(p.permission_key as string))).toEqual([]);
    expect(queda.plantillas.filter((p) => !isPermissionKey(p.permission_key as string) || !['duena', 'recepcion', 'coach'].includes(p.role as string))).toEqual([]);
    // La coach recibe lo de su puesto y nada de más: ni la nota de todas, ni las cuentas, ni Caja, ni Reportes.
    const deCami = await permisosGuardados(db, 'cami');
    expect(deCami.has('clases.ver_propias')).toBe(true);
    expect([...deCami].filter((k) => ['clases.nota_todas', 'cuentas.gestionar', 'salud.ver_todas', 'paquetes.editar', 'caja.ingresos', 'reportes.ver', 'reportes.exportar'].includes(k))).toEqual([]);
    // Y desde ahí la base ya no deja a nadie sin puesto.
    await expect(db.execute(sql`update "user" set role = null where id = 'cami'`)).rejects.toSatisfy(violaLaRegla);
  });
});

describe('3. dos Gerencias, las únicas que manejan las cuentas, hacen a la vez cosas distintas que dejarían al estudio sin nadie', () => {
  type Forma = (db: Db, yo: Actor, ella: Actor) => Promise<unknown>;
  const DE_SIEMPRE: Record<string, Forma> = {
    'la pasa a Coach': (db, yo, ella) => cambiarPuesto(db, yo, { userId: ella.id, puesto: 'coach', visto: 'duena' }),
    'le apaga el permiso': (db, yo, ella) => setUserPermission(db, yo, ella.id, 'cuentas.gestionar', false),
    'la desactiva': (db, yo, ella) => setMemberActive(db, yo, ella.id, false),
  };
  /** Con Gerencia ya sin «Manejar las cuentas» de fábrica, estas dos también se lo quitan. */
  const CON_LA_PLANTILLA: Record<string, Forma> = {
    'la regresa a lo de su puesto': (db, yo, ella) => regresarAPuesto(db, yo, { userId: ella.id }),
    'la pasa a la misma Gerencia': (db, yo, ella) => cambiarPuesto(db, yo, { userId: ella.id, puesto: 'duena', visto: 'duena' }),
    'deshace con una lista vacía': async (db, yo, ella) =>
      restaurarPermisos(db, yo, { userId: ella.id, permisos: [], marca: marcaDe(sortByCatalog([...(await permisosGuardados(ctx.db, ella.id))])) }),
  };
  const cuentaDe = async (id: string) => {
    const [u] = await ctx.db.select({ role: user.role, active: user.active }).from(user).where(eq(user.id, id));
    return { ...u, maneja: (await permisosGuardados(ctx.db, id)).has('cuentas.gestionar') };
  };
  /** Las dos son las únicas: a las de los otros casos se les quita el permiso a mano. */
  async function lasUnicas(nombre: string): Promise<[Actor, Actor]> {
    const a = await makeMember(ctx.db, { name: `${nombre} A` });
    const b = await makeMember(ctx.db, { name: `${nombre} B` });
    await ctx.db.delete(userPermission).where(and(eq(userPermission.permissionKey, 'cuentas.gestionar'), notInArray(userPermission.userId, [a.id, b.id])));
    expect(await countActiveHolders(ctx.db, 'cuentas.gestionar')).toBe(2);
    return [a, b];
  }
  /** A le hace `deA` a B mientras B le hace `deB` a A; A llegó primero. */
  async function cruce(nombre: string, deA: Forma, deB: Forma) {
    const [a, b] = await lasUnicas(nombre);
    const r = await overlap<unknown>(holdCuentas, [() => deA(ctx.db, a, b), () => deB(ctx.newDb(), b, a)], { inOrder: true });
    expect(r[0].status, nombre).toBe('fulfilled');
    expect(legible(r[1]), nombre).toBe(SIN_PERMISO);
    // Queda una, la que llegó primero, intacta; a la otra sí le pasó lo que le hicieron.
    expect(await countActiveHolders(ctx.db, 'cuentas.gestionar'), nombre).toBe(1);
    expect(await cuentaDe(a.id), nombre).toEqual({ role: 'duena', active: true, maneja: true });
    const deB_ = await cuentaDe(b.id);
    expect(deB_.active && deB_.maneja, nombre).toBe(false);
    expect(await sinPuesto()).toEqual([]);
  }

  it('pasarla a Coach, apagarle el permiso y desactivarla, cruzadas de las nueve maneras: la primera guarda, la segunda ya no puede y queda una', async () => {
    for (const [nA, deA] of Object.entries(DE_SIEMPRE)) {
      for (const [nB, deB] of Object.entries(DE_SIEMPRE)) await cruce(`${nA} / ${nB}`, deA, deB);
    }
  });

  it('con la plantilla de Gerencia sin ese permiso: «Regresar a lo de su puesto», «Su puesto» a la misma Gerencia y «Deshacer», cruzadas entre sí y con las de siempre', async () => {
    const [g] = await lasUnicas('plantilla');
    const antes = (await puestoPorClave(ctx.db, 'duena'))!;
    await guardarPuesto(ctx.db, g, { clave: 'duena', permisos: antes.permisos.filter((k) => k !== 'cuentas.gestionar'), marca: antes.marca });
    try {
      for (const [nA, deA] of Object.entries(CON_LA_PLANTILLA)) {
        for (const [nB, deB] of Object.entries({ ...CON_LA_PLANTILLA, 'la desactiva': DE_SIEMPRE['la desactiva'] })) await cruce(`${nA} / ${nB}`, deA, deB);
      }
      await cruce('la pasa a Coach / la regresa a lo de su puesto', DE_SIEMPRE['la pasa a Coach'], CON_LA_PLANTILLA['la regresa a lo de su puesto']);
    } finally {
      // La plantilla de Gerencia vuelve a como estaba, para los casos que siguen.
      const [h] = await lasUnicas('plantilla de regreso');
      const ahora = (await puestoPorClave(ctx.db, 'duena'))!;
      await guardarPuesto(ctx.db, h, { clave: 'duena', permisos: antes.permisos, marca: ahora.marca });
    }
  });
});

describe('4 y 5. quitar un puesto contra todo lo que lo usa, a la vez', () => {
  const plantillaDe = async (clave: string) => (await ctx.db.select({ k: roleTemplate.permissionKey }).from(roleTemplate).where(eq(roleTemplate.role, clave))).map((r) => r.k);
  const rolDe = async (id: string) => (await ctx.db.select({ role: user.role }).from(user).where(eq(user.id, id)))[0]?.role;

  it('«Sí, quitarlo» contra «Guardar» del mismo puesto, en los dos órdenes, dos «Sí, quitarlo» y quitar contra crear otro con su nombre: siempre un texto, nunca media plantilla', async () => {
    const g = await makeMember(ctx.db, { name: 'Ximena' });
    const otra = await makeMember(ctx.db, { name: 'Valeria' });

    // Guardar primero: guarda, y el puesto se quita después con lo recién guardado.
    const uno = await crearPuesto(ctx.db, g, { nombre: 'Fable Uno', permisos: ['estudio.ver'] });
    let visto = (await puestoPorClave(ctx.db, uno.clave))!;
    let r = await overlap<unknown>(
      holdCuentas,
      [() => guardarPuesto(ctx.db, g, { clave: uno.clave, permisos: ['estudio.ver', 'web.publicar'], marca: visto.marca }), () => quitarPuesto(ctx.newDb(), otra, { clave: uno.clave })],
      { inOrder: true },
    );
    expect(r[0].status).toBe('fulfilled');
    expect(r[1]).toMatchObject({ status: 'fulfilled', value: { tipo: 'quitado', nombre: 'Fable Uno' } });
    expect(await puestoPorClave(ctx.db, uno.clave)).toBeNull();
    expect(await plantillaDe(uno.clave)).toEqual([]);

    // Quitar primero: quien guardaba se entera, y no queda plantilla de un puesto que ya no está.
    const dos = await crearPuesto(ctx.db, g, { nombre: 'Fable Dos', permisos: ['estudio.ver'] });
    visto = (await puestoPorClave(ctx.db, dos.clave))!;
    r = await overlap<unknown>(
      holdCuentas,
      [() => quitarPuesto(ctx.db, otra, { clave: dos.clave }), () => guardarPuesto(ctx.newDb(), g, { clave: dos.clave, nombre: 'Fable Dos B', permisos: ['web.publicar'], marca: visto.marca })],
      { inOrder: true },
    );
    expect(r[0]).toMatchObject({ status: 'fulfilled', value: { tipo: 'quitado' } });
    expect(legible(r[1])).toBe(PUESTO_YA_NO_EXISTE);
    expect(await plantillaDe(dos.clave)).toEqual([]);

    // Dos «Sí, quitarlo» a la vez.
    const tres = await crearPuesto(ctx.db, g, { nombre: 'Fable Tres', permisos: ['estudio.ver'] });
    r = await overlap<unknown>(holdCuentas, [() => quitarPuesto(ctx.db, g, { clave: tres.clave }), () => quitarPuesto(ctx.newDb(), otra, { clave: tres.clave })], { inOrder: true });
    expect(r[0]).toMatchObject({ status: 'fulfilled', value: { tipo: 'quitado' } });
    expect(legible(r[1])).toBe(PUESTO_YA_NO_EXISTE);

    // Crear otro con el mismo nombre mientras se quita: si el nuevo llega primero, el nombre sigue ocupado; si llega después, ya está libre.
    const cuatro = await crearPuesto(ctx.db, g, { nombre: 'Fable Cuatro', permisos: ['estudio.ver'] });
    r = await overlap<unknown>(
      holdCuentas,
      [() => crearPuesto(ctx.db, otra, { nombre: 'fable cuatro', permisos: ['web.publicar'] }), () => quitarPuesto(ctx.newDb(), g, { clave: cuatro.clave }), () => crearPuesto(ctx.newDb(), otra, { nombre: 'FABLE CUATRO', permisos: ['web.publicar'] })],
      { inOrder: true },
    );
    expect(legible(r[0])).toBe(PUESTO_REPETIDO);
    expect(r[1]).toMatchObject({ status: 'fulfilled', value: { tipo: 'quitado' } });
    expect(r[2].status).toBe('fulfilled');
    const nuevo = (r[2] as PromiseFulfilledResult<{ clave: string }>).value.clave;
    expect(nuevo).not.toBe(cuatro.clave);
    expect(await plantillaDe(nuevo)).toEqual(['web.publicar']);
  });

  it('«Sí, quitarlo» contra el alta y contra «Su puesto», de verdad y en los dos órdenes: nunca un error de la base ni una cuenta sin puesto', async () => {
    const g = await makeMember(ctx.db, { name: 'Ximena' });
    const otra = await makeMember(ctx.db, { name: 'Valeria' });
    const sendInvite = vi.fn(async () => {});
    const alta = (clave: string, correo: string) => () => createMember(ctx.newDb(), otra, { name: 'Nueva', email: correo, role: clave }, { sendInvite });
    const existe = async (correo: string) => (await ctx.db.select({ role: user.role }).from(user).where(eq(user.email, correo)))[0]?.role ?? null;

    for (const primero of ['quitar', 'dar'] as const) {
      // El alta.
      const a = await crearPuesto(ctx.db, g, { nombre: `Fable alta ${primero}`, permisos: ['estudio.ver'] });
      const correo = `fable-alta-${primero}@prueba.mx`;
      const quitarA = () => quitarPuesto(ctx.db, g, { clave: a.clave });
      const rA = await overlap<unknown>(holdCuentas, primero === 'quitar' ? [quitarA, alta(a.clave, correo)] : [alta(a.clave, correo), quitarA], { inOrder: true });
      const [qA, dA] = primero === 'quitar' ? rA : [rA[1], rA[0]];
      if (primero === 'quitar') {
        expect(qA).toMatchObject({ status: 'fulfilled', value: { tipo: 'quitado' } });
        expect(legible(dA)).toBe(PUESTO_YA_NO_EXISTE_ELIGE);
        expect(await existe(correo)).toBeNull();
      } else {
        expect(dA.status).toBe('fulfilled');
        expect(qA).toMatchObject({ status: 'fulfilled', value: { tipo: 'tieneGente', total: 1, personas: [{ nombre: 'Nueva' }] } });
        expect(await existe(correo)).toBe(a.clave);
      }

      // «Su puesto».
      const s = await crearPuesto(ctx.db, g, { nombre: `Fable puesto ${primero}`, permisos: ['estudio.ver'] });
      const vero = await makeMember(ctx.db, { name: 'Vero', role: 'recepcion' });
      const antes = sortByCatalog([...(await permisosGuardados(ctx.db, vero.id))]);
      const quitarS = () => quitarPuesto(ctx.db, g, { clave: s.clave });
      const dar = () => cambiarPuesto(ctx.newDb(), otra, { userId: vero.id, puesto: s.clave, visto: 'recepcion' });
      const rS = await overlap<unknown>(holdCuentas, primero === 'quitar' ? [quitarS, dar] : [dar, quitarS], { inOrder: true });
      const [qS, dS] = primero === 'quitar' ? rS : [rS[1], rS[0]];
      if (primero === 'quitar') {
        expect(qS).toMatchObject({ status: 'fulfilled', value: { tipo: 'quitado' } });
        expect(legible(dS)).toBe(PUESTO_YA_NO_EXISTE_ELIGE);
        // Se queda como estaba: en Recepción y con sus permisos, no a medio cambiar.
        expect(await rolDe(vero.id)).toBe('recepcion');
        expect(sortByCatalog([...(await permisosGuardados(ctx.db, vero.id))])).toEqual(antes);
      } else {
        expect(dS.status).toBe('fulfilled');
        expect(qS).toMatchObject({ status: 'fulfilled', value: { tipo: 'tieneGente', total: 1, personas: [{ id: vero.id, nombre: 'Vero' }] } });
        expect(await rolDe(vero.id)).toBe(s.clave);
        expect(sortByCatalog([...(await permisosGuardados(ctx.db, vero.id))])).toEqual(['estudio.ver']);
      }
      expect(await sinPuesto()).toEqual([]);
    }
  });
});

describe('9. la llegada de una alumna nueva contra un cambio de vigencia, en carrera libre', () => {
  let studio: Studio;
  let gerencia: Equipo;
  let recepcion: Equipo;
  beforeAll(async () => {
    studio = await makeStudio(ctx.db);
    gerencia = await makeEquipo(ctx.db, 'duena');
    recepcion = await makeEquipo(ctx.db, 'recepcion');
  });

  it('en cualquier orden: o queda la alumna con su paquete de la vigencia que enseñó la hoja y su lugar, o no queda nada (ni la alumna)', async () => {
    for (let i = 0; i < 6; i++) {
      const dia = `2026-12-${String(14 + i).padStart(2, '0')}`;
      const cls = await makeClass(ctx.db, studio, dia, '08:00');
      const p = (await leerPaquetes(ctx.db, gerencia, at(dia, '08:10'))).paquetes.find((x) => x.nombre === '3 clases')!;
      const nueva = p.vigenciaDias + 5;
      // La mitad de las hojas enseña lo de antes del cambio; la otra mitad, lo de después.
      const enPantalla = i < 3 ? p.vigenciaDias : nueva;
      const correo = `fable-llega-${i}@correo.mx`;
      const ventaId = randomUUID();
      const datos = datosSchema.parse({ name: 'Lucía', lastName: `Llega ${i}`, phone: `99811155${String(30 + i)}`, email: correo });
      const llegar = () =>
        recibirAlumna(
          ctx.newDb(),
          recepcion,
          { classId: cls, alumna: { nueva: datos }, llegada: true, paquete: { ventaId, typeKey: '3', vio: { clases: p.clases, vigenciaDias: enPantalla }, pago: { cortesia: false, precioVisto: p.precioCents, pagos: [{ method: 'efectivo', amountCents: p.precioCents }] } } },
          at(dia, '08:10'),
        );
      const cambiar = () =>
        cambiarPaquete(ctx.newDb(), gerencia, { id: p.id, marca: p.marca, nombre: p.nombre, subtitulo: p.subtitulo, precioCents: p.precioCents, clases: p.clases, recomendado: p.recomendado, vigenciaDias: nueva }, at(dia, '08:10'));
      const ops: (() => Promise<unknown>)[] = i % 2 === 0 ? [llegar, cambiar] : [cambiar, llegar];
      const r = await Promise.allSettled(ops.map((op) => op()));
      const llegada = r[ops.indexOf(llegar)];
      expect(r[ops.indexOf(cambiar)].status).toBe('fulfilled');

      const alumnas = await ctx.db.select({ id: student.id }).from(student).where(eq(student.email, correo));
      const ventas = await ctx.db.select().from(sale).where(eq(sale.id, ventaId));
      const lugares = await ctx.db.select().from(booking).where(eq(booking.classId, cls));
      if (llegada.status === 'fulfilled') {
        expect(alumnas).toHaveLength(1);
        const suyos = await ctx.db.select().from(studentPackage).where(eq(studentPackage.studentId, alumnas[0].id));
        expect(suyos.map((s) => [s.classes, s.validityDays])).toEqual([[p.clases, enPantalla]]);
        expect(ventas).toHaveLength(1);
        expect(lugares.map((l) => l.studentId)).toEqual([alumnas[0].id]);
      } else {
        expect(legible(llegada)).toBe(PAQUETE_CAMBIO);
        expect(alumnas).toEqual([]);
        expect(ventas).toEqual([]);
        expect(lugares).toEqual([]);
      }
      await ctx.closeExtras();
    }
  });
});
