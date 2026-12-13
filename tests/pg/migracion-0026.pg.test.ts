// tests/pg/migracion-0026.pg.test.ts
import { rmSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, createDb, type Db } from '@/db';
import { isPgCode } from '@/lib/errors';
import { CARPETA_MIGRACIONES, carpetaAntesDe } from '../helpers/migraciones';
import { startRealPostgres } from './helpers';

/*
 * «Ninguna cuenta sin puesto y ningún puesto sin permisos» (el usuario, 2026-12-13): la 0026 pone en la base la regla
 * `user_con_puesto` (Soporte o con puesto), con Postgres real. Primero la regla con todas las migraciones; después el
 * camino del despliegue: una base hasta la 0025 (las de antes de la 0026, con `carpetaAntesDe`) a la que luego se le
 * aplica la carpeta de verdad, que solo corre la 0026. Con una cuenta sin puesto, la migración falla y no deja nada a
 * medias (el despliegue se frena); sin ninguna, entra.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let hasta0025: string;
const abiertas: Db[] = [];

beforeAll(async () => {
  ctx = await startRealPostgres();
  hasta0025 = carpetaAntesDe('cuenta-con-puesto');
});
afterAll(async () => {
  await Promise.allSettled(abiertas.map((d) => closeDb(d)));
  await ctx?.stop();
  rmSync(hasta0025, { recursive: true, force: true });
});

/** La violación de esta regla y no de otra: 23514 y su nombre en el mensaje. */
const violaLaRegla = (err: unknown) => {
  if (!isPgCode(err, '23514')) return false;
  for (let e: unknown = err, i = 0; e && i < 4; i++, e = (e as { cause?: unknown }).cause) {
    if (String((e as { constraint?: unknown }).constraint ?? (e as { message?: unknown }).message ?? '').includes('user_con_puesto')) return true;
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

/** Una base nueva en el mismo servidor, migrada hasta la 0025. */
async function baseHasta0025(nombre: string): Promise<Db> {
  await ctx.db.execute(sql.raw(`create database "${nombre}"`));
  const db = createDb(ctx.url.replace(/\/luma$/, `/${nombre}`));
  abiertas.push(db);
  await migrate(db, { migrationsFolder: hasta0025 });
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
    // Tampoco quitándole Soporte a una que no tiene puesto.
    await expect(ctx.db.execute(sql`update "user" set support = false where id = 'soporte'`)).rejects.toSatisfy(violaLaRegla);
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
    await expect(migrate(db, { migrationsFolder: CARPETA_MIGRACIONES })).rejects.toSatisfy(violaLaRegla);
    expect(await tieneLaRegla(db)).toBe(false);
    expect(await migracionesAplicadas(db)).toBe(antes);
    // No se le inventa puesto a nadie.
    expect((await db.execute<{ role: string | null }>(sql`select role from "user" where id = 'zoe'`)).rows).toEqual([{ role: null }]);

    // Cuando alguien le da un puesto, la misma migración entra.
    await db.execute(sql`update "user" set role = 'coach' where id = 'zoe'`);
    await migrate(db, { migrationsFolder: CARPETA_MIGRACIONES });
    expect(await tieneLaRegla(db)).toBe(true);
    expect(await migracionesAplicadas(db)).toBe(antes + 1);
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
