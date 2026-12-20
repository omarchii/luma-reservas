// tests/pg/migracion-0027.pg.test.ts
import { rmSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, createDb, type Db } from '@/db';
import { CARPETA_MIGRACIONES, carpetaAntesDe } from '../helpers/migraciones';
import { startRealPostgres } from './helpers';

/*
 * La 0027 (contraseña de la alumna, Decidido 1) suma `student.password_offered_at`: cuándo se le ofreció «Crea tu
 * contraseña» tras entrar con código. Una columna vacía, sin tocar datos: las alumnas de antes quedan sin ofrecer.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let hasta0026: string;
const abiertas: Db[] = [];

beforeAll(async () => {
  ctx = await startRealPostgres();
  hasta0026 = carpetaAntesDe('contrasena-ofrecida');
});
afterAll(async () => {
  await Promise.allSettled(abiertas.map((d) => closeDb(d)));
  await ctx?.stop();
  rmSync(hasta0026, { recursive: true, force: true });
});

const columna = async (db: Db) =>
  (
    await db.execute<{ tipo: string; nula: string }>(
      sql`select data_type as tipo, is_nullable as nula from information_schema.columns where table_name = 'student' and column_name = 'password_offered_at'`,
    )
  ).rows;

describe('0027: student.password_offered_at', () => {
  it('con todas las migraciones, la columna existe, lleva zona horaria y admite vacío', async () => {
    expect(await columna(ctx.db)).toEqual([{ tipo: 'timestamp with time zone', nula: 'YES' }]);
  });

  it('sobre una base en la 0026 con alumnas, entra sola y las deja sin ofrecer', async () => {
    await ctx.db.execute(sql.raw('create database "hasta0026"'));
    const db = createDb(ctx.url.replace(/\/luma$/, '/hasta0026'));
    abiertas.push(db);
    await migrate(db, { migrationsFolder: hasta0026 });
    expect(await columna(db)).toEqual([]);
    await db.execute(sql`insert into student (id, name, email, email_verified) values ('a1', 'Sofía', 'sofia@prueba.mx', true)`);

    await migrate(db, { migrationsFolder: CARPETA_MIGRACIONES });

    expect(await columna(db)).toHaveLength(1);
    const r = await db.execute<{ v: Date | null }>(sql`select password_offered_at as v from student where id = 'a1'`);
    expect(r.rows).toEqual([{ v: null }]);
  });
});
