// tests/pg/migracion-0028.pg.test.ts
import { readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, createDb, type Db } from '@/db';
import { CARPETA_MIGRACIONES, carpetaAntesDe } from '../helpers/migraciones';
import { startRealPostgres } from './helpers';

/*
 * La 0028 (primera crítica de la alumna, Decidido 1, 2 y 4; «Preguntas», 1: tabla aparte): el contacto de emergencia pasa de
 * `student_health` a `student` (se copia y se vacía la copia vieja; sus columnas se quedan, vacías, hasta un DROP a mano);
 * la tabla nueva `cortesia_vista`, solo de agregar, con las cortesías que ya existen dadas por vistas (`package_sale` no
 * cambia: ni columna nueva ni su disparador `package_sale_no_change`); y fuera los avisos «Reserva confirmada» y
 * «Cambiaste tu reserva». «El estudio cambió tu reserva», del mismo tipo, se queda.
 *
 * La base con datos parte de la 0026, como producción hoy: la 0027 (contraseña de la alumna) y la 0028 entran juntas, en
 * una sola corrida del migrador, como al desplegar.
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

/** Las migraciones del journal, en orden: dónde está cada una y cuántas hay. */
const journal = (JSON.parse(readFileSync(path.join(CARPETA_MIGRACIONES, 'meta', '_journal.json'), 'utf-8')) as { entries: { tag: string }[] }).entries;
const aplicadas = async (db: Db) => (await db.execute<{ n: number }>(sql`select count(*)::int as n from drizzle.__drizzle_migrations`)).rows[0].n;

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
  it('con todas las migraciones: el contacto vive en student, las columnas viejas siguen en student_health, cortesia_vista existe y package_sale no ganó columnas', async () => {
    expect(await columnas(ctx.db, 'student')).toEqual(['emergency_name', 'emergency_phone']);
    // La 0028 no las borra: se quedan, vacías, hasta un DROP posterior a mano (el esquema ya no las nombra).
    expect(await columnas(ctx.db, 'student_health')).toEqual(['emergency_name', 'emergency_phone']);
    expect(await columnas(ctx.db, 'package_sale')).toEqual([]);
    expect(await tablaVista(ctx.db)).toEqual([
      { c: 'sale_id', tipo: 'uuid', nula: 'NO' },
      { c: 'student_id', tipo: 'text', nula: 'NO' },
      { c: 'seen_at', tipo: 'timestamp with time zone', nula: 'NO' },
    ]);
    // El candado de las ventas del 2: la función de la 0022, que desde el 3a también rechaza las altas (package_sale_no_insert).
    expect(await disparadores(ctx.db, 'package_sale')).toEqual([
      { t: 'package_sale_no_change', f: 'package_sale_no_change' },
      { t: 'package_sale_no_insert', f: 'package_sale_no_change' },
    ]);
    expect(await disparadores(ctx.db, 'cortesia_vista')).toEqual([
      { t: 'cortesia_vista_de_su_venta', f: 'cortesia_vista_de_su_venta' },
      { t: 'cortesia_vista_no_change', f: 'cortesia_vista_no_change' },
    ]);
  });

  it('sobre una base en la 0026 con datos, la 0027 y la 0028 juntas: copia el contacto, da por vistas las cortesías y borra solo los dos avisos', async () => {
    await ctx.db.execute(sql.raw('create database "datos0026"'));
    const db = createDb(ctx.url.replace(/\/luma$/, '/datos0026'));
    abiertas.push(db);
    await migrate(db, { migrationsFolder: hasta0026 });
    expect(await aplicadas(db)).toBe(journal.findIndex((e) => e.tag.endsWith('_contrasena-ofrecida')));
    expect(await columnas(db, 'student')).toEqual([]);
    expect(await tablaVista(db)).toEqual([]);

    await db.execute(sql`insert into student (id, name, email, email_verified) values ('a1', 'Sofía', 'sofia@prueba.mx', true), ('a2', 'Carla', 'carla@prueba.mx', true), ('a3', 'Elsa', 'elsa@prueba.mx', true), ('a4', 'Dana', 'dana@prueba.mx', true), ('a5', 'Inés', 'ines@prueba.mx', true)`);
    // a1 con contacto; a2 con salud y sin contacto; a3 sin fila de salud; a4 solo con el teléfono y a5 solo con el nombre
    // (los dos lados del OR de la copia: basta uno para copiar los dos).
    await db.execute(sql`insert into student_health (student_id, has_injury, injury, pregnant, emergency_name, emergency_phone) values ('a1', false, '', false, 'Laura Martínez', '+52 998 301 7722'), ('a2', true, 'Rodilla', false, '', ''), ('a4', false, '', false, '', '+52 998 444 0004'), ('a5', false, '', true, 'Rosa Pech', '')`);
    await db.execute(sql`insert into package_type (id, key, name, price_cents, classes, validity_days, sort_order) values (${PT}, 'p8', '8 clases', 210000, 8, 30, 1)`);
    await db.execute(sql`insert into student_package (id, student_id, type_id, name, classes, starts_on, expires_on, validity_days, origin) values (${PK(1)}, 'a1', ${PT}, '8 clases', 8, '2026-12-01', '2026-12-31', 30, 'recepcion'), (${PK(2)}, 'a2', ${PT}, '8 clases', 8, '2026-12-01', '2026-12-31', 30, 'recepcion')`);
    // Una cortesía y una venta cobrada.
    await db.execute(sql`insert into package_sale (id, package_id, student_id, total_cents, list_price_cents, cortesia, created_at) values (${VENTA(1)}, ${PK(1)}, 'a1', 0, 210000, true, now()), (${VENTA(2)}, ${PK(2)}, 'a2', 210000, 210000, false, now())`);
    // Su pago, como la deja la caja del 2: la migración del dinero (3a) frena una venta cuyos pagos no suman su total.
    await db.execute(sql`insert into package_sale_payment (sale_id, method, amount_cents, created_at) values (${VENTA(2)}, 'efectivo', 210000, now())`);
    await db.execute(sql`insert into student_notification (student_id, kind, title, href, dedupe_key) values
      ('a1', 'reserva_hecha', 'Reserva confirmada', '/mis-clases', 'reserva:1'),
      ('a2', 'reserva_hecha', 'Reserva confirmada', '/mis-clases', 'reserva:2'),
      ('a1', 'reserva_cambiada', 'Cambiaste tu reserva', '/mis-clases', 'cambio:1:1'),
      ('a1', 'reserva_cambiada', 'El estudio cambió tu reserva', '/mis-clases', 'cambio:1:2'),
      ('a2', 'recordatorio', 'Tu clase es mañana', '/mis-clases', 'recordatorio:1')`);

    // Una sola corrida, de la 0027 a la última (como al desplegar sobre producción en la 0026).
    await migrate(db, { migrationsFolder: CARPETA_MIGRACIONES });
    expect(await aplicadas(db)).toBe(journal.length);
    const ofrecida = await db.execute<{ v: Date | null }>(sql`select password_offered_at as v from student where id = 'a1'`);
    expect(ofrecida.rows).toEqual([{ v: null }]);

    const contactos = await db.execute<{ id: string; n: string; t: string }>(sql`select id, emergency_name as n, emergency_phone as t from student order by id`);
    expect(contactos.rows).toEqual([
      { id: 'a1', n: 'Laura Martínez', t: '+52 998 301 7722' },
      { id: 'a2', n: '', t: '' },
      { id: 'a3', n: '', t: '' },
      { id: 'a4', n: '', t: '+52 998 444 0004' },
      { id: 'a5', n: 'Rosa Pech', t: '' },
    ]);
    // La copia vieja en student_health queda vacía (sus columnas se borran a mano en una migración posterior), y lo demás
    // de su salud no se tocó.
    expect(await columnas(db, 'student_health')).toEqual(['emergency_name', 'emergency_phone']);
    const salud = await db.execute<{ id: string; i: string; n: string; t: string }>(
      sql`select student_id as id, injury as i, emergency_name as n, emergency_phone as t from student_health order by student_id`,
    );
    expect(salud.rows).toEqual([
      { id: 'a1', i: '', n: '', t: '' },
      { id: 'a2', i: 'Rodilla', n: '', t: '' },
      { id: 'a4', i: '', n: '', t: '' },
      { id: 'a5', i: '', n: '', t: '' },
    ]);

    // La cortesía que ya existía queda vista, con su alumna; la venta cobrada no entra. Las ventas siguen iguales.
    const vistas = await db.execute<{ venta: string; alumna: string; hora: boolean }>(sql`select sale_id::text as venta, student_id as alumna, seen_at is not null as hora from cortesia_vista`);
    expect(vistas.rows).toEqual([{ venta: VENTA(1), alumna: 'a1', hora: true }]);
    const ventas = await db.execute<{ id: string; total: number }>(sql`select id::text, total_cents as total from package_sale order by id`);
    expect(ventas.rows).toEqual([{ id: VENTA(1), total: 0 }, { id: VENTA(2), total: 210000 }]);

    const avisos = await db.execute<{ t: string }>(sql`select title as t from student_notification order by title`);
    expect(avisos.rows.map((r) => r.t)).toEqual(['El estudio cambió tu reserva', 'Tu clase es mañana']);
  });

  it('cortesia_vista: solo una cortesía y de su alumna, una vez; no se edita ni se borra; las ventas del 2 siguen congeladas', async () => {
    const db = createDb(ctx.url.replace(/\/luma$/, '/datos0026'));
    abiertas.push(db);
    await db.execute(sql`insert into student_package (id, student_id, type_id, name, classes, starts_on, expires_on, validity_days, origin) values (${PK(3)}, 'a3', ${PT}, '8 clases', 8, '2026-12-01', '2026-12-31', 30, 'recepcion')`);
    // Desde el 3a, package_sale ya no acepta altas: una cortesía nueva es una venta en sale con su renglón, en una transacción.
    expect(
      await error(db.execute(sql`insert into package_sale (id, package_id, student_id, total_cents, list_price_cents, cortesia, created_at) values (${VENTA(3)}, ${PK(3)}, 'a3', 0, 210000, true, now())`)),
    ).toMatch(/La caja cambió: vuelve a abrir «Vender paquete»\./);
    await db.transaction(async (tx) => {
      await tx.execute(sql`insert into sale (id, student_id, channel, status, list_total_cents, discount_cents, total_cents, cortesia, created_at, paid_at) values (${VENTA(3)}, 'a3', 'caja', 'pagada', 210000, 210000, 0, true, now(), now())`);
      await tx.execute(sql`insert into sale_line (sale_id, position, kind, package_type_id, name, classes, validity_days, is_trial, list_price_cents, discount_cents, total_cents, cortesia, package_id) values (${VENTA(3)}, 1, 'paquete', ${PT}, '8 clases', 8, 30, false, 210000, 210000, 0, true, ${PK(3)})`);
    });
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

    // Las ventas del 2, como siempre: ningún UPDATE ni DELETE, tampoco en una cortesía (VENTA(3) ya no está ahí: se usan las dos del 2).
    expect(await error(db.execute(sql`update package_sale set list_price_cents = 1 where id = ${VENTA(1)}`))).toMatch(/Las ventas y sus pagos no se editan ni se borran/);
    expect(await error(db.execute(sql`update package_sale set sold_by = 'x' where id = ${VENTA(2)}`))).toMatch(/Las ventas y sus pagos no se editan ni se borran/);
    expect(await error(db.execute(sql`delete from package_sale where id = ${VENTA(1)}`))).toMatch(/Las ventas y sus pagos no se editan ni se borran/);
  });
});
