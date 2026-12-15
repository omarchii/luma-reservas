// tests/pg/migracion-0028.pg.test.ts
import { rmSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, createDb, type Db } from '@/db';
import { CARPETA_MIGRACIONES, carpetaAntesDe } from '../helpers/migraciones';
import { startRealPostgres } from './helpers';

/*
 * La 0028 (primera crítica de la alumna, Decidido 1, 2 y 4; «Preguntas», 1: tabla aparte): el contacto de emergencia pasa de
 * `student_health` a `student` (se copia y se borran las columnas viejas); la tabla nueva `cortesia_vista`, solo de
 * agregar, con las cortesías que ya existen dadas por vistas (`package_sale` no cambia: ni columna nueva ni su disparador
 * `package_sale_no_change`); y fuera los avisos «Reserva confirmada» y «Cambiaste tu reserva». «El estudio cambió tu
 * reserva», del mismo tipo, se queda.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let hasta0027: string;
const abiertas: Db[] = [];

beforeAll(async () => {
  ctx = await startRealPostgres();
  hasta0027 = carpetaAntesDe('contacto-y-cortesia');
});
afterAll(async () => {
  await Promise.allSettled(abiertas.map((d) => closeDb(d)));
  await ctx?.stop();
  rmSync(hasta0027, { recursive: true, force: true });
});

const columnas = async (db: Db, tabla: string) =>
  (
    await db.execute<{ c: string }>(
      sql`select column_name as c from information_schema.columns where table_name = ${tabla} and column_name in ('emergency_name', 'emergency_phone', 'cortesia_vista_at') order by column_name`,
    )
  ).rows.map((r) => r.c);

const tablaVista = async (db: Db) =>
  (
    await db.execute<{ c: string; tipo: string; nula: string }>(
      sql`select column_name as c, data_type as tipo, is_nullable as nula from information_schema.columns where table_name = 'cortesia_vista' order by ordinal_position`,
    )
  ).rows;

/** Los disparadores de una tabla y la función que llama cada uno. */
const disparadores = async (db: Db, tabla: string) =>
  (
    await db.execute<{ t: string; f: string }>(
      sql`select tgname as t, tgfoid::regproc::text as f from pg_trigger where tgrelid = ${tabla}::regclass and not tgisinternal order by tgname`,
    )
  ).rows;

/** El texto del error de Postgres: con `db.execute` Drizzle lo envuelve («Failed query: …») y el de verdad va en `cause`. */
const error = (p: Promise<unknown>) =>
  p.then(
    () => 'pasó',
    (e: { cause?: { message?: string }; message?: string }) => e.cause?.message ?? e.message ?? String(e),
  );

const PT = '00000000-0000-4000-8000-000000000001';
const PK = (n: number) => `00000000-0000-4000-8000-00000000001${n}`;
const VENTA = (n: number) => `00000000-0000-4000-8000-00000000002${n}`;

describe('0028: el contacto a student, la cortesía vista y los avisos viejos', () => {
  it('con todas las migraciones: el contacto vive en student, cortesia_vista existe y package_sale no cambió', async () => {
    expect(await columnas(ctx.db, 'student')).toEqual(['emergency_name', 'emergency_phone']);
    expect(await columnas(ctx.db, 'student_health')).toEqual([]);
    expect(await columnas(ctx.db, 'package_sale')).toEqual([]);
    expect(await tablaVista(ctx.db)).toEqual([
      { c: 'sale_id', tipo: 'uuid', nula: 'NO' },
      { c: 'student_id', tipo: 'text', nula: 'NO' },
      { c: 'seen_at', tipo: 'timestamp with time zone', nula: 'NO' },
    ]);
    // El candado de las ventas sigue con la función de la 0022, sin tocar.
    expect(await disparadores(ctx.db, 'package_sale')).toEqual([{ t: 'package_sale_no_change', f: 'package_sale_no_change' }]);
    expect(await disparadores(ctx.db, 'cortesia_vista')).toEqual([
      { t: 'cortesia_vista_de_su_venta', f: 'cortesia_vista_de_su_venta' },
      { t: 'cortesia_vista_no_change', f: 'cortesia_vista_no_change' },
    ]);
  });

  it('sobre una base en la 0027 con datos: copia el contacto, da por vistas las cortesías y borra solo los dos avisos', async () => {
    await ctx.db.execute(sql.raw('create database "hasta0027"'));
    const db = createDb(ctx.url.replace(/\/luma$/, '/hasta0027'));
    abiertas.push(db);
    await migrate(db, { migrationsFolder: hasta0027 });
    expect(await columnas(db, 'student')).toEqual([]);
    expect(await tablaVista(db)).toEqual([]);

    await db.execute(sql`insert into student (id, name, email, email_verified) values ('a1', 'Sofía', 'sofia@prueba.mx', true), ('a2', 'Carla', 'carla@prueba.mx', true), ('a3', 'Elsa', 'elsa@prueba.mx', true)`);
    // a1 con contacto; a2 con salud y sin contacto; a3 sin fila de salud.
    await db.execute(sql`insert into student_health (student_id, has_injury, injury, pregnant, emergency_name, emergency_phone) values ('a1', false, '', false, 'Laura Martínez', '+52 998 301 7722'), ('a2', true, 'Rodilla', false, '', '')`);
    await db.execute(sql`insert into package_type (id, key, name, price_cents, classes, validity_days, sort_order) values (${PT}, 'p8', '8 clases', 210000, 8, 30, 1)`);
    await db.execute(sql`insert into student_package (id, student_id, type_id, name, classes, starts_on, expires_on, validity_days, origin) values (${PK(1)}, 'a1', ${PT}, '8 clases', 8, '2026-12-01', '2026-12-31', 30, 'recepcion'), (${PK(2)}, 'a2', ${PT}, '8 clases', 8, '2026-12-01', '2026-12-31', 30, 'recepcion')`);
    // Una cortesía y una venta cobrada.
    await db.execute(sql`insert into package_sale (id, package_id, student_id, total_cents, list_price_cents, cortesia, created_at) values (${VENTA(1)}, ${PK(1)}, 'a1', 0, 210000, true, now()), (${VENTA(2)}, ${PK(2)}, 'a2', 210000, 210000, false, now())`);
    await db.execute(sql`insert into student_notification (student_id, kind, title, href, dedupe_key) values
      ('a1', 'reserva_hecha', 'Reserva confirmada', '/mis-clases', 'reserva:1'),
      ('a2', 'reserva_hecha', 'Reserva confirmada', '/mis-clases', 'reserva:2'),
      ('a1', 'reserva_cambiada', 'Cambiaste tu reserva', '/mis-clases', 'cambio:1:1'),
      ('a1', 'reserva_cambiada', 'El estudio cambió tu reserva', '/mis-clases', 'cambio:1:2'),
      ('a2', 'recordatorio', 'Tu clase es mañana', '/mis-clases', 'recordatorio:1')`);

    await migrate(db, { migrationsFolder: CARPETA_MIGRACIONES });

    const contactos = await db.execute<{ id: string; n: string; t: string }>(sql`select id, emergency_name as n, emergency_phone as t from student order by id`);
    expect(contactos.rows).toEqual([
      { id: 'a1', n: 'Laura Martínez', t: '+52 998 301 7722' },
      { id: 'a2', n: '', t: '' },
      { id: 'a3', n: '', t: '' },
    ]);
    expect(await columnas(db, 'student_health')).toEqual([]);
    // Lo demás de su salud no se tocó.
    const salud = await db.execute<{ id: string; i: string }>(sql`select student_id as id, injury as i from student_health order by student_id`);
    expect(salud.rows).toEqual([{ id: 'a1', i: '' }, { id: 'a2', i: 'Rodilla' }]);

    // La cortesía que ya existía queda vista, con su alumna; la venta cobrada no entra. Las ventas siguen iguales.
    const vistas = await db.execute<{ venta: string; alumna: string; hora: boolean }>(sql`select sale_id::text as venta, student_id as alumna, seen_at is not null as hora from cortesia_vista`);
    expect(vistas.rows).toEqual([{ venta: VENTA(1), alumna: 'a1', hora: true }]);
    const ventas = await db.execute<{ id: string; total: number }>(sql`select id::text, total_cents as total from package_sale order by id`);
    expect(ventas.rows).toEqual([{ id: VENTA(1), total: 0 }, { id: VENTA(2), total: 210000 }]);

    const avisos = await db.execute<{ t: string }>(sql`select title as t from student_notification order by title`);
    expect(avisos.rows.map((r) => r.t)).toEqual(['El estudio cambió tu reserva', 'Tu clase es mañana']);
  });

  it('cortesia_vista: solo una cortesía y de su alumna, una vez; no se edita ni se borra; las ventas siguen sin cambiar', async () => {
    const db = createDb(ctx.url.replace(/\/luma$/, '/hasta0027'));
    abiertas.push(db);
    await db.execute(sql`insert into student_package (id, student_id, type_id, name, classes, starts_on, expires_on, validity_days, origin) values (${PK(3)}, 'a3', ${PT}, '8 clases', 8, '2026-12-01', '2026-12-31', 30, 'recepcion')`);
    await db.execute(sql`insert into package_sale (id, package_id, student_id, total_cents, list_price_cents, cortesia, created_at) values (${VENTA(3)}, ${PK(3)}, 'a3', 0, 210000, true, now())`);
    // Una cortesía dada después de la 0028 sale sin ver.
    expect((await db.execute(sql`select 1 from cortesia_vista where sale_id = ${VENTA(3)}`)).rows).toHaveLength(0);

    // Una venta cobrada no se marca, ni la cortesía de otra alumna, ni una venta que no existe.
    expect(await error(db.execute(sql`insert into cortesia_vista (sale_id, student_id, seen_at) values (${VENTA(2)}, 'a2', now())`))).toMatch(/Solo se marca vista una cortesía/);
    expect(await error(db.execute(sql`insert into cortesia_vista (sale_id, student_id, seen_at) values (${VENTA(3)}, 'a1', now())`))).toMatch(/Solo se marca vista una cortesía/);
    expect(await error(db.execute(sql`insert into cortesia_vista (sale_id, student_id, seen_at) values ('00000000-0000-4000-8000-000000000099', 'a3', now())`))).toMatch(/Solo se marca vista una cortesía/);
    // Sin hora, no.
    expect(await error(db.execute(sql`insert into cortesia_vista (sale_id, student_id, seen_at) values (${VENTA(3)}, 'a3', null)`))).toMatch(/seen_at/);

    // La suya, una vez; la segunda choca con la llave (quien marca usa «on conflict do nothing»).
    await db.execute(sql`insert into cortesia_vista (sale_id, student_id, seen_at) values (${VENTA(3)}, 'a3', now())`);
    expect(await error(db.execute(sql`insert into cortesia_vista (sale_id, student_id, seen_at) values (${VENTA(3)}, 'a3', now() + interval '1 day')`))).toMatch(/cortesia_vista_pkey/);
    const otraVez = await db.execute(sql`insert into cortesia_vista (sale_id, student_id, seen_at) values (${VENTA(3)}, 'a3', now()) on conflict do nothing returning sale_id`);
    expect(otraVez.rows).toHaveLength(0);

    // Ni editarla ni borrarla.
    expect(await error(db.execute(sql`update cortesia_vista set seen_at = now() + interval '1 day' where sale_id = ${VENTA(3)}`))).toMatch(/Las cortesías vistas no se editan ni se borran/);
    expect(await error(db.execute(sql`delete from cortesia_vista where sale_id = ${VENTA(3)}`))).toMatch(/Las cortesías vistas no se editan ni se borran/);
    expect((await db.execute(sql`select 1 from cortesia_vista`)).rows).toHaveLength(2);

    // Las ventas, como siempre: ningún UPDATE ni DELETE, tampoco en una cortesía.
    expect(await error(db.execute(sql`update package_sale set list_price_cents = 1 where id = ${VENTA(3)}`))).toMatch(/Las ventas y sus pagos no se editan ni se borran/);
    expect(await error(db.execute(sql`update package_sale set sold_by = 'x' where id = ${VENTA(2)}`))).toMatch(/Las ventas y sus pagos no se editan ni se borran/);
    expect(await error(db.execute(sql`delete from package_sale where id = ${VENTA(3)}`))).toMatch(/Las ventas y sus pagos no se editan ni se borran/);
  });
});
