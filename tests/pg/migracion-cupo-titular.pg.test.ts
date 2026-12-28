import { rmSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, createDb, type Db } from '@/db';
import { closeFinishedClasses } from '@/lib/booking/clock';
import { CARPETA_MIGRACIONES, carpetaAntesDe, carpetaHastaCon } from '../helpers/migraciones';
import { startRealPostgres } from './helpers';

/*
 * La migración `cupo-y-titular` (reportes §3 y pago a coaches §3) sobre una base con clases: las cerradas toman su cupo,
 * aproximado; las que no se ajustaron a mano, su titular; y desde ahí toda clase nace con la suya. Se busca por su nombre:
 * su número cambia al unir.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
const carpetas: string[] = [];
const abiertas: Db[] = [];
beforeAll(async () => {
  ctx = await startRealPostgres();
  carpetas.push(carpetaAntesDe('cupo-y-titular'));
});
afterAll(async () => {
  await Promise.allSettled(abiertas.map((d) => closeDb(d)));
  await ctx?.stop();
  for (const c of carpetas) rmSync(c, { recursive: true, force: true });
});

const uuid = (grupo: number, n: number) => `00000000-0000-4000-8000-0000000${grupo}00${String(n).padStart(2, '0')}`;
const COACH = (n: number) => uuid(1, n);
const REF = (n: number) => uuid(2, n);
const CLASE = (n: number) => uuid(3, n);
const TIPO = uuid(4, 1);
const PAQ = uuid(5, 1);

/**
 * Una base en la migración de antes, con dos coaches, cinco reformers (el 4 y el 5 fuera de uso) y estas clases:
 * 1 cerrada, con el 5 `tomada`, el 4 `falta` y el 1 `tomada`; 2 cerrada, con el 5 `cancelada_tarde`; 3 cerrada y vacía;
 * 4 sin cerrar, con el 5 `reservada`; 5 sin cerrar y ajustada a mano; 6 cerrada y ajustada, con el 5 `tomada`.
 */
async function baseConClases(nombre: string): Promise<Db> {
  await ctx.db.execute(sql.raw(`create database "${nombre}"`));
  const db = createDb(ctx.url.replace(/\/luma$/, `/${nombre}`));
  abiertas.push(db);
  await migrate(db, { migrationsFolder: carpetas[0] });
  await db.execute(sql`insert into team_member (id, name, role, kind, sort_order) values (${COACH(1)}, 'Gaby', 'Instructora', 'instructora', 1), (${COACH(2)}, 'Ross', 'Instructora', 'instructora', 2)`);
  for (const n of [1, 2, 3, 4, 5]) await db.execute(sql`insert into reformer (id, number, in_use) values (${REF(n)}, ${n}, ${n <= 3})`);
  await db.execute(sql`insert into student (id, name, email, email_verified) values ('a1', 'Sofía', 'sofia@prueba.mx', true), ('a2', 'Carla', 'carla@prueba.mx', true), ('a3', 'Elsa', 'elsa@prueba.mx', true)`);
  await db.execute(sql`insert into package_type (id, key, name, price_cents, classes, validity_days, sort_order) values (${TIPO}, 'p8', '8 clases', 210000, 8, 30, 1)`);
  await db.execute(sql`insert into student_package (id, student_id, type_id, name, classes, starts_on, expires_on, validity_days, origin) values (${PAQ}, 'a1', ${TIPO}, '8 clases', 8, '2026-12-01', '2026-12-31', 30, 'recepcion')`);
  const clases: [n: number, coach: number, cerrada: boolean, ajustada: boolean][] = [[1, 1, true, false], [2, 2, true, false], [3, 1, true, false], [4, 1, false, false], [5, 2, false, true], [6, 2, true, true]];
  for (const [n, coach, cerrada, ajustada] of clases) {
    await db.execute(sql`insert into class_session (id, local_date, starts_at, duration_minutes, coach_id, closed_at, ajustada_at)
      values (${CLASE(n)}, '2026-12-07', ${`2026-12-07T${10 + n}:00:00-05:00`}::timestamptz, 50, ${COACH(coach)}, ${cerrada ? sql`now()` : null}, ${ajustada ? sql`now()` : null})`);
  }
  const reservas: [clase: number, alumna: string, reformer: number, estado: string][] = [
    [1, 'a1', 5, 'tomada'],
    [1, 'a2', 4, 'falta'],
    [1, 'a3', 1, 'tomada'],
    [2, 'a1', 5, 'cancelada_tarde'],
    [4, 'a1', 5, 'reservada'],
    [6, 'a2', 5, 'tomada'],
  ];
  for (const [clase, a, r, estado] of reservas) {
    await db.execute(sql`insert into booking (student_id, class_id, reformer_id, package_id, status) values (${a}, ${CLASE(clase)}, ${REF(r)}, ${PAQ}, ${estado})`);
  }
  return db;
}

const clasesDe = async (db: Db) =>
  (
    await db.execute<{ id: string; cupo: number | null; aprox: boolean; titular: string | null }>(
      sql`select id::text, cupo, cupo_aproximado as aprox, coach_titular_id::text as titular from class_session order by starts_at`,
    )
  ).rows;

describe('la migración cupo-y-titular', () => {
  it('llena el cupo de las cerradas y la titular de las no ajustadas; después, cada clase nace con la suya', async () => {
    const db = await baseConClases('cupo_titular');
    await migrate(db, { migrationsFolder: CARPETA_MIGRACIONES });
    expect(await clasesDe(db)).toEqual([
      { id: CLASE(1), cupo: 5, aprox: true, titular: COACH(1) },
      { id: CLASE(2), cupo: 3, aprox: true, titular: COACH(2) },
      { id: CLASE(3), cupo: 3, aprox: true, titular: COACH(1) },
      { id: CLASE(4), cupo: null, aprox: false, titular: COACH(1) },
      { id: CLASE(5), cupo: null, aprox: false, titular: null },
      { id: CLASE(6), cupo: 4, aprox: true, titular: null },
    ]);

    // La versión anterior de la app sigue creando clases durante el despliegue y no conoce la columna.
    const nueva = await db.execute<{ titular: string; cupo: number | null; aprox: boolean }>(
      sql`insert into class_session (local_date, starts_at, duration_minutes, coach_id) values ('2026-12-08', '2026-12-08T10:00:00-05:00', 50, ${COACH(2)}) returning coach_titular_id::text as titular, cupo, cupo_aproximado as aprox`,
    );
    expect(nueva.rows).toEqual([{ titular: COACH(2), cupo: null, aprox: false }]);
    // Solo al crearla: cambiar quién la da no mueve la titular.
    const cambiada = await db.execute<{ titular: string }>(sql`update class_session set coach_id = ${COACH(1)} where local_date = '2026-12-08' returning coach_titular_id::text as titular`);
    expect(cambiada.rows).toEqual([{ titular: COACH(2) }]);

    // El reloj cierra lo que faltaba, en Postgres de verdad: la 4 con la reserva en el 5, la 5 vacía. Las otras no cambian.
    expect(await closeFinishedClasses(db, new Date('2026-12-08T09:00:00-05:00'))).toBe(2);
    expect((await clasesDe(db)).slice(0, 6).map((c) => [c.cupo, c.aprox])).toEqual([[5, true], [3, true], [3, true], [4, false], [3, false], [4, true]]);
  });

  it('en el mismo lote, una migración de después puede cambiar class_session y team_member', async () => {
    // El migrador corre todas las pendientes en una sola transacción: los UPDATE de esta no dejan nada pendiente.
    const carpeta = carpetaHastaCon('cupo-y-titular', ['ALTER TABLE "class_session" ADD COLUMN "prueba" text;--> statement-breakpoint\nALTER TABLE "team_member" ADD COLUMN "prueba" text;']);
    carpetas.push(carpeta);
    const db = await baseConClases('cupo_titular_lote');
    await migrate(db, { migrationsFolder: carpeta });
    const r = await db.execute<{ n: number }>(sql`select count(*)::int as n from information_schema.columns where table_name in ('class_session', 'team_member') and column_name = 'prueba'`);
    expect(r.rows[0].n).toBe(2);
    expect((await clasesDe(db))[0]).toEqual({ id: CLASE(1), cupo: 5, aprox: true, titular: COACH(1) });
  });
});
