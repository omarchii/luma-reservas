// tests/pg/migracion-0026.pg.test.ts
import { readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, createDb, type Db } from '@/db';
import { pistaSiQuedanSinPuesto } from '@/lib/puestos/sin-puesto';
import { CARPETA_MIGRACIONES, carpetaAntesDe } from '../helpers/migraciones';
import { startRealPostgres } from './helpers';

/*
 * «Ninguna cuenta sin puesto y ningún puesto sin permisos» (el usuario, 2026-12-13): la 0026 pone en la base la regla
 * `user_con_puesto` (Soporte o con puesto), con Postgres real. Primero la regla con todas las migraciones; después el
 * camino de la 0026 sola: una base hasta la 0025 (las de antes de la 0026, con `carpetaAntesDe`) a la que luego se le
 * aplica la carpeta de verdad, que solo corre la 0026. Con una cuenta sin puesto, la migración falla y no deja nada a
 * medias (el despliegue se frena); sin ninguna, entra.
 *
 * Por último, el despliegue de verdad: producción (`main`) va en la 0015, y al unir el migrador de Drizzle corre de la
 * 0016 a la 0026 en una sola transacción (drizzle-orm 0.45.4, `pg-core/dialect.js`). Una cuenta con un puesto que no es de
 * los tres la deja en nulo la 0024 y la frena la 0026: se tienen que deshacer las once. Si el migrador corriera cada
 * migración aparte (o una versión nueva del paquete lo cambiara), quedarían la tabla `puesto`, la anotación de la 0024,
 * los puestos cambiados y diez migraciones más anotadas, y ese caso fallaría.
 */

/** Cuántas migraciones hay en la carpeta de verdad: migrar hasta el final corre también las que vinieron después de la 0026. */
const TODAS = (JSON.parse(readFileSync(path.join(CARPETA_MIGRACIONES, 'meta', '_journal.json'), 'utf-8')) as { entries: unknown[] }).entries.length;

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let hasta0025: string;
let hasta0015: string;
const abiertas: Db[] = [];

beforeAll(async () => {
  ctx = await startRealPostgres();
  hasta0025 = carpetaAntesDe('cuenta-con-puesto');
  hasta0015 = carpetaAntesDe('reservas-2a');
});
afterAll(async () => {
  await Promise.allSettled(abiertas.map((d) => closeDb(d)));
  await ctx?.stop();
  rmSync(hasta0025, { recursive: true, force: true });
  rmSync(hasta0015, { recursive: true, force: true });
});

/**
 * La violación de esta regla y no de otra: el error de Postgres con 23514 trae en `constraint` el nombre de la regla que
 * frenó (en el camino de la migración, el nombre también sale en el texto de la SQL, por eso no se busca en el mensaje).
 */
const violaLaRegla = (err: unknown) => {
  for (let e: unknown = err, i = 0; e && i < 5; i++, e = (e as { cause?: unknown }).cause) {
    if ((e as { code?: unknown }).code === '23514') return (e as { constraint?: unknown }).constraint === 'user_con_puesto';
  }
  return false;
};

async function cuenta(db: Db, c: { id: string; role: string | null; soporte?: boolean }) {
  await db.execute(sql`
    insert into "user" (id, name, email, role, active, email_verified, support)
    values (${c.id}, ${c.id}, ${`${c.id}@prueba.mx`}, ${c.role}, true, true, ${c.soporte ?? false})`);
}

const tieneLaRegla = async (db: Db) =>
  (await db.execute<{ n: number }>(sql`select count(*)::int as n from pg_constraint where conname = 'user_con_puesto' and conrelid = '"user"'::regclass`)).rows[0].n === 1;
const migracionesAplicadas = async (db: Db) =>
  (await db.execute<{ n: number }>(sql`select count(*)::int as n from drizzle.__drizzle_migrations`)).rows[0].n;
const existeLaTabla = async (db: Db, tabla: string) =>
  (await db.execute<{ t: string | null }>(sql`select to_regclass(${`public.${tabla}`})::text as t`)).rows[0].t !== null;
const filasDe0024 = async (db: Db) =>
  (await db.execute<{ n: number }>(sql`select count(*)::int as n from system_state where key = 'puestos.quedaron_sin_puesto'`)).rows[0].n;
const cuentas = async (db: Db) =>
  (await db.execute<{ id: string; role: string | null; support: boolean }>(sql`select id, role, support from "user" order by id`)).rows;

/** Una base nueva en el mismo servidor, migrada con la carpeta que se le da. */
async function baseCon(nombre: string, carpeta: string): Promise<Db> {
  await ctx.db.execute(sql.raw(`create database "${nombre}"`));
  const db = createDb(ctx.url.replace(/\/luma$/, `/${nombre}`));
  abiertas.push(db);
  await migrate(db, { migrationsFolder: carpeta });
  return db;
}
const baseHasta0025 = (nombre: string) => baseCon(nombre, hasta0025);
/** Como producción hoy: las 16 migraciones de la 0000 a la 0015. */
async function baseHasta0015(nombre: string): Promise<Db> {
  const db = await baseCon(nombre, hasta0015);
  expect(await migracionesAplicadas(db)).toBe(16);
  expect(await existeLaTabla(db, 'booking')).toBe(false); // la primera tabla de la 0016
  return db;
}

describe('la regla user_con_puesto, con todas las migraciones', () => {
  it('una cuenta del equipo sin puesto no entra', async () => {
    await expect(cuenta(ctx.db, { id: 'sin', role: null })).rejects.toSatisfy(violaLaRegla);
  });

  it('Soporte sin puesto sí entra', async () => {
    await cuenta(ctx.db, { id: 'soporte', role: null, soporte: true });
    const r = await ctx.db.execute<{ role: string | null }>(sql`select role from "user" where id = 'soporte'`);
    expect(r.rows).toEqual([{ role: null }]);
  });

  it('a una cuenta con puesto no se le puede quitar', async () => {
    await cuenta(ctx.db, { id: 'vero', role: 'recepcion' });
    await expect(ctx.db.execute(sql`update "user" set role = null where id = 'vero'`)).rejects.toSatisfy(violaLaRegla);
    // Tampoco quitándole Soporte a una que no tiene puesto (la crea este caso: no depende de los de arriba).
    await cuenta(ctx.db, { id: 'soporte-sin-puesto', role: null, soporte: true });
    await expect(ctx.db.execute(sql`update "user" set support = false where id = 'soporte-sin-puesto'`)).rejects.toSatisfy(violaLaRegla);
  });

  it('un 23514 de otra regla CHECK no da la pista de las cuentas sin puesto', async () => {
    // Una sola consulta (sin parámetros, varias sentencias): la tabla temporal vive en esa conexión.
    const err = await ctx.db
      .execute(sql.raw('create temp table otra_regla (n int constraint otra_regla_check check (n > 0)); insert into otra_regla values (0)'))
      .then(
        () => null,
        (e: unknown) => e,
      );
    // Drizzle puede envolver el error de Postgres: se busca en sus causas, como hace la pista.
    let pg: unknown = err;
    while (pg && (pg as { code?: unknown }).code !== '23514') pg = (pg as { cause?: unknown }).cause;
    expect(pg).toMatchObject({ code: '23514', constraint: 'otra_regla_check' });
    expect(pistaSiQuedanSinPuesto(err)).toBeNull();
  });

  it('una cuenta normal con puesto entra', async () => {
    await cuenta(ctx.db, { id: 'cami', role: 'coach' });
    const r = await ctx.db.execute<{ role: string | null }>(sql`select role from "user" where id = 'cami'`);
    expect(r.rows).toEqual([{ role: 'coach' }]);
  });
});

describe('aplicar la 0026 sobre una base hasta la 0025', () => {
  it('con una cuenta sin puesto falla, sin dejar la regla ni anotarla: el despliegue se frena', async () => {
    const db = await baseHasta0025('con_una_sin_puesto');
    expect(await tieneLaRegla(db)).toBe(false);
    const antes = await migracionesAplicadas(db);
    await cuenta(db, { id: 'gaby', role: 'duena' });
    await cuenta(db, { id: 'zoe', role: null });
    const err = await migrate(db, { migrationsFolder: CARPETA_MIGRACIONES }).then(
      () => null,
      (e: unknown) => e,
    );
    expect(err).toSatisfy(violaLaRegla);
    // Con el error de verdad del migrador, el despliegue (release.ts) escribe la pista de qué lectura correr.
    expect(pistaSiQuedanSinPuesto(err)).toContain('scripts/diag-puestos-prod-sin-puesto.ts');
    expect(await tieneLaRegla(db)).toBe(false);
    expect(await migracionesAplicadas(db)).toBe(antes);
    // No se le inventa puesto a nadie.
    expect((await db.execute<{ role: string | null }>(sql`select role from "user" where id = 'zoe'`)).rows).toEqual([{ role: null }]);

    // Cuando alguien le da un puesto, la misma migración entra.
    await db.execute(sql`update "user" set role = 'coach' where id = 'zoe'`);
    await migrate(db, { migrationsFolder: CARPETA_MIGRACIONES });
    expect(await tieneLaRegla(db)).toBe(true);
    expect(await migracionesAplicadas(db)).toBe(TODAS);
  });

  it('sin cuentas sin puesto entra (Soporte sin puesto no cuenta) y desde ahí la regla frena', async () => {
    const db = await baseHasta0025('todas_con_puesto');
    await cuenta(db, { id: 'gaby', role: 'duena' });
    await cuenta(db, { id: 'cami', role: 'coach', soporte: false });
    await cuenta(db, { id: 'dev', role: null, soporte: true });
    await migrate(db, { migrationsFolder: CARPETA_MIGRACIONES });
    expect(await tieneLaRegla(db)).toBe(true);
    await expect(db.execute(sql`update "user" set role = null where id = 'cami'`)).rejects.toSatisfy(violaLaRegla);
  });
});

describe('el despliegue de verdad: de la 0015 (producción) a la 0026 de un tirón', () => {
  it('una cuenta con un puesto que no es de los tres frena todo y se deshacen las once migraciones', async () => {
    const db = await baseHasta0015('prod_con_puesto_raro');
    // En la 0015, `role` es texto libre y no hay tabla de puestos.
    await cuenta(db, { id: 'ana', role: 'instructora' });
    await cuenta(db, { id: 'dev', role: 'jefa', soporte: true });
    await cuenta(db, { id: 'gaby', role: 'duena' });
    const antes = await cuentas(db);

    await expect(migrate(db, { migrationsFolder: CARPETA_MIGRACIONES })).rejects.toSatisfy(violaLaRegla);

    // Nada de la 0016 a la 0026 quedó: ni sus tablas, ni la anotación de la 0024, ni los puestos que cambia, ni su registro.
    expect(await existeLaTabla(db, 'puesto')).toBe(false);
    expect(await existeLaTabla(db, 'booking')).toBe(false);
    expect(await filasDe0024(db)).toBe(0);
    expect(await tieneLaRegla(db)).toBe(false);
    expect(await cuentas(db)).toEqual(antes);
    expect(antes).toEqual([
      { id: 'ana', role: 'instructora', support: false },
      { id: 'dev', role: 'jefa', support: true },
      { id: 'gaby', role: 'duena', support: false },
    ]);
    expect(await migracionesAplicadas(db)).toBe(16);
  });

  it('con los tres puestos de antes (y Soporte con cualquiera) entran todas y la regla queda puesta', async () => {
    const db = await baseHasta0015('prod_todas_con_puesto');
    await cuenta(db, { id: 'gaby', role: 'duena' });
    await cuenta(db, { id: 'cami', role: 'coach' });
    await cuenta(db, { id: 'rosa', role: 'recepcion' });
    await cuenta(db, { id: 'dev', role: 'jefa', soporte: true });

    await migrate(db, { migrationsFolder: CARPETA_MIGRACIONES });

    expect(await tieneLaRegla(db)).toBe(true);
    expect(await existeLaTabla(db, 'puesto')).toBe(true);
    expect(await migracionesAplicadas(db)).toBe(TODAS);
    // La 0024 pone duena a Soporte y no le quita el puesto a nadie más.
    expect(await cuentas(db)).toEqual([
      { id: 'cami', role: 'coach', support: false },
      { id: 'dev', role: 'duena', support: true },
      { id: 'gaby', role: 'duena', support: false },
      { id: 'rosa', role: 'recepcion', support: false },
    ]);
    await expect(db.execute(sql`update "user" set role = null where id = 'cami'`)).rejects.toSatisfy(violaLaRegla);
  });
});
