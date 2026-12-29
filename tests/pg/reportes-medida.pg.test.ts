// tests/pg/reportes-medida.pg.test.ts
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { closeDb, createDb, type Db } from '@/db';
import { book } from '@/lib/booking/book';
import type { Equipo } from '@/lib/equipo/acceso';
import { listaAlumnas } from '@/lib/equipo/alumnas';
import { fichaAlumna } from '@/lib/equipo/ficha';
import { cuentasFiltros } from '@/lib/equipo/filtros-datos';
import { reporteAlumnas } from '@/lib/reportes/alumnas';
import { reporteClases } from '@/lib/reportes/clases';
import { armarExcel, type Archivo } from '@/lib/reportes/exportar';
import { reportePaquetes } from '@/lib/reportes/paquetes';
import { periodoDe, type Periodo } from '@/lib/reportes/periodo';
import { alumna, at, makeStudio } from '../helpers/booking';
import { makeEquipo } from '../helpers/equipo';
import { startRealPostgres } from './helpers';

vi.mock('server-only', () => ({}));

/*
 * Los reportes con 51,200 reservas (unos tres años y medio de un estudio lleno), en Postgres de verdad (plan de reportes,
 * T7): cada uno en menos de un segundo, y ninguno pide un candado. Lo que tarda y pide cada archivo de Excel, y lo que
 * tarda una reserva mientras corre un reporte, se imprime (con `--reporter=default`): depende de la máquina, así que aquí no
 * se le pone tope.
 */

const RESERVAS = 51_200;
/** Ocho clases al día desde el lunes 4 de enero de 2027: la última cae el 6 de julio de 2030. Hoy, unos días antes. */
const HOY = '2030-07-01';
const NOW = at(HOY, '12:30');
const MES = periodoDe({ tipo: 'mes', dia: '2030-06-01' }, HOY)!;
const ANIO = periodoDe({ tipo: 'fechas', desde: '2029-07-01', hasta: '2030-07-01' }, HOY)!;

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let db: Db;
let gerencia: Equipo;

/**
 * Ocho grupos de 100 alumnas, uno tras otro. Cada una toma 64 clases, una cada dos días y medio: su muestra y ocho paquetes
 * de 8. El primer grupo vino de Acuity; los demás, con su venta. `k` es la reserva: su clase es `k / 5` y su reformer, `k % 5`.
 */
async function sembrar() {
  await db.execute(sql`insert into package_type (key, name, price_cents, classes, validity_days, sort_order) values ('8', '8 clases', 160000, 8, 30, 9)`);
  await db.execute(sql`insert into team_member (name, role, kind, sort_order) select 'Coach ' || n, 'Instructora', 'instructora', n + 1 from generate_series(1, 3) n`);
  await db.execute(sql`
    insert into student (id, name, last_name, email, phone, birth_date, member_since, active, created_at)
    select 'medida-' || n, 'Alumna ' || n, 'De Prueba', 'medida-' || n || '@prueba.mx', '+52 998 000 0000', '1995-05-05', '2027-01-04', n % 10 <> 0 or n >= 700, '2027-01-04'
    from generate_series(0, 799) n`);
  await db.execute(sql`
    insert into class_session (id, local_date, starts_at, duration_minutes, coach_id, closed_at, cupo)
    select md5('clase' || i)::uuid, dia, empieza, 50, c.id, case when empieza < ${NOW.toISOString()}::timestamptz - interval '1 hour' then empieza + interval '50 minutes' end,
      case when empieza < ${NOW.toISOString()}::timestamptz - interval '1 hour' and i % 10 <> 0 then 5 end
    from (select i, date '2027-01-04' + i / 8 as dia, ((date '2027-01-04' + i / 8) + make_time((array[7, 8, 9, 10, 17, 18, 19, 20])[i % 8 + 1], 0, 0)) at time zone 'America/Cancun' as empieza
      from generate_series(0, ${RESERVAS / 5 - 1}) i) x
    join (select id, row_number() over (order by sort_order) - 1 as n from team_member where kind = 'instructora') c on c.n = i / 2 % 4`);
  // Una cancelada por el estudio cada semana.
  await db.execute(sql`
    insert into class_session (local_date, starts_at, duration_minutes, coach_id, status, cancelled_at, cancel_origen)
    select d, (d + time '12:00') at time zone 'America/Cancun', 50, (select id from team_member where kind = 'instructora' order by sort_order limit 1), 'cancelada', d, 'clase'
    from (select date '2027-01-04' + 7 * n as d from generate_series(0, 181) n) x`);
  // Cada reserva, con su alumna, su paquete (0 es la muestra) y su estado.
  await db.execute(sql`
    create table plan as
    select k, 'medida-' || (k / 6400 * 100 + k % 100) as alumna, k / 6400 as grupo, (k % 6400 / 100 + 7) / 8 as paquete, md5('clase' || k / 5)::uuid as clase, k % 5 as reformer,
      c.local_date as dia, c.starts_at as empieza,
      case when c.closed_at is null then 'reservada' else (array['falta', 'falta', 'cancelada_tarde', 'cancelada', 'cancelada', 'sin_marcar'])[abs(hashtext('reserva' || k)) % 25 + 1] end as estado
    from generate_series(0, ${RESERVAS - 1}) k join class_session c on c.id = md5('clase' || k / 5)::uuid`);
  await db.execute(sql`
    insert into student_package (id, student_id, type_id, name, classes, starts_on, expires_on, validity_days, origin, created_at)
    select md5(x.alumna || '/' || x.paquete)::uuid, x.alumna, t.id, t.name, t.classes, x.dia, x.dia + 13 + abs(hashtext(x.alumna)) % 15, 30, 'recepcion', x.empieza - interval '1 day'
    from (select alumna, paquete, min(dia) as dia, min(empieza) as empieza from plan group by alumna, paquete) x
    join package_type t on t.key = case when x.paquete = 0 then 'muestra' else '8' end`);
  await db.execute(sql`
    insert into booking (id, student_id, class_id, reformer_id, package_id, status, attendance, cancelled_at, created_at)
    select md5('reserva' || k)::uuid, alumna, clase, r.id, md5(alumna || '/' || paquete)::uuid,
      case when estado is null or estado = 'sin_marcar' then 'tomada' else estado end,
      case when estado is null then 'llego' when estado = 'falta' then 'falta' end,
      case when estado like 'cancelada%' then empieza - interval '2 hours' end, empieza - interval '1 day'
    from plan join (select id, row_number() over (order by number) - 1 as n from reformer) r on r.n = reformer`);
  await db.execute(sql`
    insert into credit_movement (package_id, student_id, delta, reason, booking_id, actor_kind, created_at)
    select id, student_id, classes, 'alta', null, 'sistema', created_at from student_package
    union all select package_id, student_id, -1, 'reserva', id, 'alumna', created_at from booking
    union all select package_id, student_id, 1, 'cancelacion', id, 'alumna', cancelled_at from booking where status = 'cancelada'`);
  await db.execute(sql`insert into acuity_import_run (plan_hash, corte, applied_at, conteos) values ('medida', '2027-01-04', '2027-01-04', '{}')`);
  await db.execute(sql`
    insert into acuity_import_package (run_id, package_id, code, product, remaining, bookings_from_cut, expected_balance)
    select (select id from acuity_import_run), id, id::text, name, classes, 0, classes from student_package where student_id in (select 'medida-' || n from generate_series(0, 99) n)`);
  await db.execute(sql`drop table plan`);
  // 100 que dejaron de venir: a la mitad todavía le sirve su paquete y a la otra mitad se le acabó hace 12 días.
  await db.execute(sql`insert into student (id, name, email, created_at) select 'quieta-' || n, 'Quieta ' || n, 'quieta-' || n || '@prueba.mx', '2030-05-20' from generate_series(0, 99) n`);
  await db.execute(sql`
    insert into student_package (id, student_id, type_id, name, classes, starts_on, expires_on, validity_days, origin, created_at)
    select md5('quieta-' || n)::uuid, 'quieta-' || n, t.id, t.name, 8, '2030-05-20', case when n < 50 then date '2030-07-18' else date '2030-06-19' end, 30, 'recepcion', '2030-05-20'
    from generate_series(0, 99) n join package_type t on t.key = '8'`);
  await db.execute(sql`insert into credit_movement (package_id, student_id, delta, reason, actor_kind, created_at) select id, student_id, 8, 'alta', 'sistema', created_at from student_package where student_id like 'quieta-%'`);
  // Uno de cada diez paquetes, con un ajuste a menos que se deshizo.
  await db.execute(sql`
    insert into credit_movement (package_id, student_id, delta, reason, actor_kind, created_at)
    select id, student_id, x.delta, 'ajuste', 'equipo', created_at + x.despues from student_package, (values (-1, interval '1 hour'), (1, interval '2 hours')) x (delta, despues) where abs(hashtext(id::text)) % 10 = 0`);
  await db.execute(sql`
    insert into package_adjustment (student_id, package_id, kind, reason, classes_delta, expires_before, expires_after, movimientos_despues, created_at, undone_at)
    select student_id, id, 'ajustar', 'correccion', -1, expires_on, expires_on, 2, created_at + interval '1 hour', created_at + interval '2 hours' from student_package where abs(hashtext(id::text)) % 10 = 0`);
  // Las ventas, sin sus pagos: ningún reporte los lee. Por eso van sin los disparadores que revisan que una venta cuadre.
  await db.transaction(async (tx) => {
    await tx.execute(sql`set local session_replication_role = replica`);
    await tx.execute(sql`
      insert into sale (id, student_id, channel, status, list_total_cents, discount_cents, total_cents, created_at, paid_at)
      select id, student_id, 'caja', 'pagada', 160000, 0, 160000, created_at, created_at from student_package where id not in (select package_id from acuity_import_package)`);
    await tx.execute(sql`
      insert into sale_line (sale_id, position, kind, package_type_id, name, classes, validity_days, is_trial, list_price_cents, discount_cents, total_cents, package_id)
      select p.id, 1, 'paquete', p.type_id, p.name, p.classes, 30, t.is_trial, 160000, 0, 160000, p.id
      from student_package p join package_type t on t.id = p.type_id where p.id not in (select package_id from acuity_import_package)`);
    // Una de cada veinte se rehízo: la primera, un día antes.
    await tx.execute(sql`
      insert into sale (id, student_id, channel, status, list_total_cents, discount_cents, total_cents, created_at, paid_at, voided_at, void_kind, replaced_by)
      select gen_random_uuid(), student_id, 'caja', 'anulada', 160000, 0, 160000, created_at - interval '1 day', created_at - interval '1 day', created_at, 'rehecha', id
      from sale where abs(hashtext(id::text)) % 20 = 0`);
  });
}

/** 40 clases de mañana, vacías, y 200 alumnas con paquete: una reserva de verdad para cada una. */
async function sembrarLoQueSeReserva() {
  await db.execute(sql`
    insert into class_session (id, local_date, starts_at, duration_minutes, coach_id)
    select md5('libre' || n)::uuid, '2030-07-02', '2030-07-02 12:00-05'::timestamptz + n * interval '1 minute', 50, (select id from team_member where kind = 'instructora' order by sort_order limit 1)
    from generate_series(0, 39) n`);
  await db.execute(sql`insert into student (id, name, email) select 'reserva-' || n, 'Reserva ' || n, 'reserva-' || n || '@prueba.mx' from generate_series(0, 199) n`);
  await db.execute(sql`
    insert into student_package (id, student_id, type_id, name, classes, starts_on, expires_on, validity_days, origin)
    select md5('reserva-' || n)::uuid, 'reserva-' || n, t.id, t.name, 8, '2030-07-01', '2030-07-30', 30, 'recepcion' from generate_series(0, 199) n join package_type t on t.key = '8'`);
  await db.execute(sql`insert into credit_movement (package_id, student_id, delta, reason, actor_kind) select id, student_id, 8, 'alta', 'sistema' from student_package where student_id like 'reserva-%'`);
}

const anotado: string[] = [];
const ms = (n: number) => `${Math.round(n)} ms`;
const mediana = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

beforeAll(async () => {
  ctx = await startRealPostgres();
  db = ctx.db;
  await makeStudio(db);
  gerencia = await makeEquipo(db, 'duena');
  await sembrar();
  await sembrarLoQueSeReserva();
  await db.execute(sql`vacuum analyze`);
});
afterAll(async () => {
  await ctx?.stop();
  console.log(['Reportes, medida con 51,200 reservas:', ...anotado].join('\n  '));
});

const REPORTES: [string, (d?: Db) => Promise<unknown>][] = [
  ['Clases, un mes', (d = db) => reporteClases(d, gerencia, MES, NOW)],
  ['Clases, 366 días', (d = db) => reporteClases(d, gerencia, ANIO, NOW)],
  ['Alumnas', (d = db) => reporteAlumnas(d, gerencia, NOW)],
  ['Paquetes, un mes', (d = db) => reportePaquetes(d, gerencia, MES, NOW)],
  ['Paquetes, 366 días', (d = db) => reportePaquetes(d, gerencia, ANIO, NOW)],
];
/** Las pantallas de siempre que evalúan los filtros: «No han vuelto» también se cuenta ahí. */
const PANTALLAS: [string, () => Promise<unknown>][] = [
  ['Inicio, la cuenta de cada filtro', () => cuentasFiltros(db, gerencia, NOW)],
  ['Alumnas, la lista', () => listaAlumnas(db, gerencia, { filtro: 'todas', q: '' }, NOW)],
  ['La ficha de una alumna', () => fichaAlumna(db, gerencia, 'medida-1', NOW)],
];
const ARCHIVOS: [Archivo, Periodo?][] = [['clases', ANIO], ['alumnas'], ['paquetes', ANIO], ['todo']];
const excel = ([archivo, periodo]: [Archivo, Periodo?], d = db) => armarExcel(d, gerencia, { archivo, periodo }, NOW);

describe('con 51,200 reservas', () => {
  it('lo sembrado se parece a un estudio: hay de todo en cada reporte', async () => {
    const cuantas = await db.execute(sql`select (select count(*)::int from booking) as reservas, (select count(*)::int from student_package) as paquetes, (select count(*)::int from credit_movement) as movimientos`);
    expect(cuantas.rows[0]).toMatchObject({ reservas: RESERVAS, paquetes: 800 * 9 + 100 + 200 });
    const [clases, alumnas, paquetes] = [await reporteClases(db, gerencia, ANIO, NOW), await reporteAlumnas(db, gerencia, NOW), await reportePaquetes(db, gerencia, ANIO, NOW)];
    for (const n of Object.values(clases.total)) expect(n).toBeGreaterThan(0);
    const grupos = { repiten: clases.quienRepite, sinVenir: alumnas.sinVenir, aTiempo: paquetes.aTiempoHoy, noHanVuelto: alumnas.noHanVuelto, vencen: alumnas.vencenPronto, renglones: paquetes.renglones, muestras: paquetes.renglonesMuestra };
    for (const [grupo, filas] of Object.entries(grupos)) expect(filas.length, grupo).toBeGreaterThan(10);
    expect([clases.anterior === null, clases.aproximadas > 0]).toEqual([false, true]);
    anotado.push(`${JSON.stringify(cuantas.rows[0])}; en 366 días, ${JSON.stringify(clases.total)}`);
  });

  it.each([...REPORTES, ...PANTALLAS])('%s: menos de un segundo', async (nombre, leer) => {
    const tardo: number[] = [];
    for (let i = 0; i < 5; i++) {
      const t = performance.now();
      await leer();
      tardo.push(performance.now() - t);
    }
    anotado.push(`${nombre}: ${ms(mediana(tardo))} (de ${ms(Math.min(...tardo))} a ${ms(Math.max(...tardo))})`);
    expect(mediana(tardo)).toBeLessThan(1000);
  });

  it('ningún reporte ni archivo pide un candado ni escribe: por una conexión de solo lectura salen todos', async () => {
    // Así Postgres rechaza al momento cualquier `for update` o `for share`, en la tabla que sea, y cualquier escritura.
    const lectura = createDb(`${ctx.url}?options=${encodeURIComponent('-c default_transaction_read_only=on')}`);
    try {
      await expect(lectura.execute(sql`select 1 from team_member for share`)).rejects.toThrow();
      for (const [, leer] of REPORTES) await leer(lectura);
      for (const a of ARCHIVOS) await excel(a, lectura);
    } finally {
      await closeDb(lectura);
    }
  });

  it.each(ARCHIVOS)('el Excel de «%s»: cuánto tarda, cuánto detiene el servidor y cuánta memoria pide', async (...a) => {
    const antes = process.memoryUsage().rss;
    let tope = antes;
    // Mientras se arma no corre nada más, tampoco este reloj: la memoria se mira en cada respiro y con el tope del proceso.
    const mirar = setInterval(() => (tope = Math.max(tope, process.memoryUsage().rss)), 5);
    const topeAntes = process.resourceUsage().maxRSS * 1024;
    const freno = monitorEventLoopDelay({ resolution: 5 });
    freno.enable();
    const t = performance.now();
    const { contenido } = await excel(a);
    const tardo = performance.now() - t;
    await new Promise((r) => setTimeout(r, 20));
    freno.disable();
    clearInterval(mirar);
    const topeDespues = process.resourceUsage().maxRSS * 1024;
    if (topeDespues > topeAntes) tope = Math.max(tope, topeDespues);
    const mb = (n: number) => `${Math.round(n / 1024 / 1024)} MB`;
    anotado.push(`Excel ${a[0]}: ${ms(tardo)}, detiene el servidor hasta ${ms(freno.max / 1e6)}, memoria de ${mb(antes)} a ${mb(tope)}, pesa ${mb(contenido.length)}`);
    expect(contenido.length).toBeGreaterThan(0);
  });

  it('una reserva entra mientras corre un reporte, tres a la vez o «Bajar todo»', async () => {
    let n = 0;
    const reservar = async () => {
      const i = n++;
      const [{ clase }] = (await db.execute(sql`select md5(${`libre${i % 40}`}::text)::uuid as clase`)).rows as { clase: string }[];
      const t = performance.now();
      await book(db, alumna(`reserva-${i}`), { studentId: `reserva-${i}`, classId: clase }, NOW);
      return performance.now() - t;
    };
    const medir = async (nombre: string, fondo?: () => Promise<unknown>) => {
      let sigue = true;
      let vueltas = 0;
      const detras = (async () => {
        while (sigue && fondo) {
          await fondo();
          vueltas++;
        }
      })();
      const tardo: number[] = [];
      for (let i = 0; i < 40; i++) tardo.push(await reservar());
      sigue = false;
      await detras;
      anotado.push(`Reservar ${nombre}: ${ms(mediana(tardo))}, la que más ${ms(Math.max(...tardo))}${fondo ? ` (${vueltas} vueltas de lo otro)` : ''}`);
    };
    await medir('sin nada más');
    await medir('con un reporte', () => reporteClases(db, gerencia, ANIO, NOW));
    await medir('con los tres reportes a la vez', () => Promise.all([reporteClases(db, gerencia, ANIO, NOW), reporteAlumnas(db, gerencia, NOW), reportePaquetes(db, gerencia, ANIO, NOW)]));
    await medir('con «Bajar todo»', () => excel(['todo']));
    const { rows } = await db.execute(sql`select count(*)::int as n from booking where student_id like 'reserva-%' and status = 'reservada'`);
    expect(rows).toEqual([{ n: 160 }]);
  });
});
