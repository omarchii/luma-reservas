import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { studioDate } from '@/lib/booking/time';
import type { Equipo } from '@/lib/equipo/acceso';
import { cerrarPeriodo } from '@/lib/nomina/cerrar';
import { decidir, diferencias } from '@/lib/nomina/diferencias';
import { cuentaDePeriodo, leerBase, periodosAbiertos } from '@/lib/nomina/leer';
import { claveDe, periodosHasta } from '@/lib/nomina/periodos';
import type { PeriodoN } from '@/lib/nomina/tipos';
import { at, makeStudio } from '../helpers/booking';
import { EMPIEZA, empezado, quienCobra, regla, sueldo, tarifa } from '../helpers/nomina';
import { startRealPostgres } from './helpers';

vi.mock('server-only', () => ({}));

/*
 * El pago a coaches con dos años de quincenas cerradas (48), 8 coaches y 52,390 reservas, en Postgres de verdad (plan de N1,
 * T16): ver lo abierto, buscar lo que cambió después de cerrar y cerrar, cada uno en menos de un segundo. Hay además cinco
 * quincenas sin cerrar, para medir cinco cierres con toda esa historia atrás. Lo que tarda cada uno se imprime (con
 * `--reporter=default`).
 */

/** 13 clases al día, de 7 a 19, durante 806 días: del 1 de enero de 2027 al 16 de marzo de 2029. */
const DIAS = 806;
const RESERVAS = DIAS * 13 * 5;
const CERRADAS = 48;
const NOW = at('2029-03-17', '10:00');

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let db: Db;
let e: Equipo;
let quincenas: PeriodoN[];

async function sembrar() {
  await db.execute(sql`insert into team_member (name, role, kind, sort_order) select 'Coach ' || n, 'Instructora', 'instructora', n + 1 from generate_series(1, 7) n`);
  await db.execute(sql`insert into student (id, name, email) select 'medida-' || n, 'Alumna ' || n, 'medida-' || n || '@prueba.mx' from generate_series(0, 799) n`);
  await db.execute(sql`
    insert into student_package (id, student_id, type_id, name, classes, starts_on, expires_on, validity_days, origin)
    select md5(s.id)::uuid, s.id, t.id, t.name, null, '2027-01-01', '2029-12-31', 30, 'recepcion' from student s join package_type t on t.key = 'ilimitado'`);
  // Una de cada diez, cubierta por otra coach; y una de cada 40, cancelada por el estudio.
  await db.execute(sql`
    insert into class_session (id, local_date, starts_at, duration_minutes, coach_id, coach_titular_id, status, cancelled_at, cancel_origen, closed_at, cupo)
    select md5('clase' || i)::uuid, dia, empieza, 50, c.id, t.id, case when cancelada then 'cancelada' else 'programada' end, case when cancelada then empieza end, case when cancelada then 'clase' end,
      case when not cancelada then empieza + interval '50 minutes' end, case when not cancelada then 5 end
    from (select i, i % 40 = 7 as cancelada, date '2027-01-01' + i / 13 as dia, ((date '2027-01-01' + i / 13) + make_time(7 + i % 13, 0, 0)) at time zone 'America/Cancun' as empieza from generate_series(0, ${DIAS * 13 - 1}) i) x
    join (select id, row_number() over (order by sort_order) - 1 as n from team_member where kind = 'instructora') t on t.n = i / 3 % 8
    join (select id, row_number() over (order by sort_order) - 1 as n from team_member where kind = 'instructora') c on c.n = (i / 3 + case when i % 10 = 0 then 1 else 0 end) % 8`);
  // Una clase de cada 30 queda vacía; de las demás, una de cada diez falta y una de cada quince no se marcó.
  await db.execute(sql`
    insert into booking (student_id, class_id, reformer_id, package_id, status, attendance)
    select 'medida-' || k % 800, md5('clase' || k / 5)::uuid, r.id, md5('medida-' || k % 800)::uuid, case when falta then 'falta' else 'tomada' end, case when falta then 'falta' when k % 15 <> 0 then 'llego' end
    from (select k, k / 5 % 30 = 3 or abs(hashtext('reserva' || k)) % 10 = 0 as falta from generate_series(0, ${RESERVAS - 1}) k) x
    join (select id, row_number() over (order by number) - 1 as n from reformer) r on r.n = k % 5`);
}

/** Lo que Gerencia escribió: una tarifa nueva cada medio año, dos con sueldo y las seis condiciones, con dos de la misma. */
async function escribir() {
  await empezado(db);
  const coaches = (await db.execute(sql`select id from team_member where kind = 'instructora' order by sort_order`)).rows as { id: string }[];
  for (const [i, { id }] of coaches.entries()) {
    for (const [j, desde] of [EMPIEZA, '2027-07-01', '2028-01-09', '2028-07-01'].entries()) await tarifa(db, id, 25000 + 500 * i + 1000 * j, desde);
    if (i < 2) await sueldo(db, id, 150000);
  }
  await regla(db, 'vinieron', 5000, { n: 4 });
  await regla(db, 'vinieron', 8000, { n: 5 });
  await regla(db, 'por_alumna', 1000, { n: 3 });
  await regla(db, 'se_lleno', 3000);
  await regla(db, 'dia_hora', 4000, { dias: [5, 6] });
  await regla(db, 'cubrio', 6000);
  await regla(db, 'n_clases', 20000, { n: 20, por: 'quincena', desde: null });
}

const cerrar = async (periodo: PeriodoN) => {
  const { coaches } = await cuentaDePeriodo(db, await leerBase(db), periodo, NOW);
  const vio = Object.fromEntries(coaches.map((c) => [c.coachId, c.totalCents]));
  const t = performance.now();
  const r = await cerrarPeriodo(db, e, { id: randomUUID(), periodo, vio }, NOW);
  const tardo = performance.now() - t;
  expect(r.estado).toBe('cerrado');
  return tardo;
};

const anotado: string[] = [];
const ms = (n: number) => `${Math.round(n)} ms`;
const mediana = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const menosDeUnSegundo = (nombre: string, tardo: number[]) => {
  anotado.push(`${nombre}: ${ms(mediana(tardo))} (de ${ms(Math.min(...tardo))} a ${ms(Math.max(...tardo))})`);
  expect(mediana(tardo), nombre).toBeLessThan(1000);
};
async function medir<T>(nombre: string, leer: () => Promise<T>): Promise<T> {
  const tardo: number[] = [];
  let r!: T;
  for (let i = 0; i < 5; i++) {
    const t = performance.now();
    r = await leer();
    tardo.push(performance.now() - t);
  }
  menosDeUnSegundo(nombre, tardo);
  return r;
}

beforeAll(async () => {
  ctx = await startRealPostgres();
  db = ctx.db;
  await makeStudio(db);
  e = await quienCobra(db);
  await sembrar();
  await escribir();
  await db.execute(sql`vacuum analyze`);
  quincenas = periodosHasta((await leerBase(db)).cal!, null, studioDate(NOW)).filter((p) => p.hasta < studioDate(NOW));
  for (const p of quincenas.slice(0, CERRADAS)) await cerrar(p);
  // Después de cerrar: a una clase de cada 100 se le corrigió la coach, y a una de cada 50, su lista.
  await db.execute(sql`
    update class_session s set coach_id = c.otra
    from (select id, coalesce(lead(id) over (order by sort_order), (select id from team_member where kind = 'instructora' order by sort_order limit 1)) as otra from team_member where kind = 'instructora') c
    where c.id = s.coach_id and s.local_date <= ${quincenas[CERRADAS - 1].hasta} and abs(hashtext('coach' || s.id::text)) % 100 = 0`);
  await db.execute(sql`
    update booking b set status = 'falta', attendance = 'falta' from class_session s
    where s.id = b.class_id and s.local_date <= ${quincenas[CERRADAS - 1].hasta} and abs(hashtext('lista' || s.id::text)) % 50 = 0`);
  await db.execute(sql`vacuum analyze`);
}, 300_000);
afterAll(async () => {
  await ctx?.stop();
  console.log(['Pago a coaches, medida con 52,390 reservas y 48 quincenas cerradas:', ...anotado].join('\n  '));
});

describe('con dos años cerrados', () => {
  it('lo sembrado se parece a un estudio: hay de todo en las fotos', async () => {
    const { rows } = await db.execute(sql`
      select (select count(*)::int from booking) as reservas, (select count(*)::int from nomina_cierre) as cierres, (select count(*)::int from nomina_cierre_coach) as coaches,
        (select count(*)::int from nomina_cierre_renglon) as renglones, (select count(distinct datos ->> 'tipo')::int from nomina_cierre_renglon) as tipos`);
    expect(rows[0]).toMatchObject({ reservas: RESERVAS, cierres: CERRADAS, coaches: CERRADAS * 8, tipos: 3 });
    expect(quincenas).toHaveLength(CERRADAS + 5);
    anotado.push(JSON.stringify(rows[0]));
  });

  it('ver lo abierto, con sus cuentas y lo que lo frena', async () => {
    const abiertos = await medir('periodosAbiertos, 6 quincenas', () => periodosAbiertos(db, e, NOW));
    expect(abiertos.map((x) => x.cuenta.coaches.length)).toEqual(Array(6).fill(8));
  });

  it('buscar lo que cambió, y pasar una', async () => {
    const difs = await medir('diferencias, 48 quincenas', async () => diferencias(db, await leerBase(db), NOW));
    expect(difs.length).toBeGreaterThan(100);
    anotado.push(`salen ${difs.length} diferencias con ${difs.reduce((n, d) => n + d.causas.length, 0)} causas`);
    const tardo: number[] = [];
    for (const d of difs.filter((x) => x.cents > 0).slice(0, 5)) {
      const t = performance.now();
      await decidir(db, e, { lote: randomUUID(), cierreId: d.cierreId, coachId: d.coachId, que: 'paso', pasaA: d.pasaA, vio: Object.fromEntries(d.causas.map((c) => [c.clave, c.cents])), vioCorrecciones: d.correcciones }, NOW);
      tardo.push(performance.now() - t);
    }
    menosDeUnSegundo('decidir, pasar una', tardo);
  });

  it('cerrar cinco quincenas, una tras otra', async () => {
    const tardo: number[] = [];
    for (const p of quincenas.slice(CERRADAS)) tardo.push(await cerrar(p));
    menosDeUnSegundo('cerrarPeriodo', tardo);
    expect((await leerBase(db)).cierres.map((c) => claveDe(c.periodo))).toEqual(quincenas.map(claveDe));
  });
});
