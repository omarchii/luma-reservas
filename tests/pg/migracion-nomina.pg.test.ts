import { rmSync } from 'node:fs';
import { sql, type SQL } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, createDb, type Db } from '@/db';
import { CARPETA_MIGRACIONES, carpetaAntesDe, carpetaHastaCon } from '../helpers/migraciones';
import { startRealPostgres } from './helpers';

/*
 * La migración `nomina` (pago a coaches, §11) sobre una base con equipo: quien ya había salido queda anotada, quien está no;
 * la llave compuesta de «Pagada» se crea de verdad; y desde ahí cada salida y cada regreso se anotan solos. Se busca por su
 * nombre: su número cambia al unir.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
const carpetas: string[] = [];
const abiertas: Db[] = [];
beforeAll(async () => {
  ctx = await startRealPostgres();
  carpetas.push(carpetaAntesDe('nomina'));
});
afterAll(async () => {
  await Promise.allSettled(abiertas.map((d) => closeDb(d)));
  await ctx?.stop();
  for (const c of carpetas) rmSync(c, { recursive: true, force: true });
});

const uuid = (grupo: number, n: number) => `00000000-0000-4000-8000-0000000${grupo}00${String(n).padStart(2, '0')}`;
const COACH = (n: number) => uuid(1, n);
const CIERRE = uuid(2, 1);
const CIERRE_COACH = uuid(3, 1);
const SALIO = '2026-11-20T18:00:00.000Z';

/** Una base en la migración de antes, con Gaby en el equipo y Ross quitada el 20 de noviembre. */
async function baseConEquipo(nombre: string): Promise<Db> {
  await ctx.db.execute(sql.raw(`create database "${nombre}"`));
  const db = createDb(ctx.url.replace(/\/luma$/, `/${nombre}`));
  abiertas.push(db);
  await migrate(db, { migrationsFolder: carpetas[0] });
  await db.execute(sql`insert into team_member (id, name, role, kind, sort_order, removed_at) values
    (${COACH(1)}, 'Gaby', 'Instructora', 'instructora', 1, null), (${COACH(2)}, 'Ross', 'Instructora', 'instructora', 2, ${SALIO})`);
  return db;
}

const iso = (v: string | Date | null) => (v === null ? null : new Date(v).toISOString());
const salidasDe = async (db: Db) =>
  (await db.execute<{ coach: string; salio: string | Date; volvio: string | Date | null }>(sql`select coach_id::text as coach, salio_at as salio, volvio_at as volvio from nomina_salida order by salio_at`)).rows.map((r) => [r.coach, iso(r.salio), iso(r.volvio)]);
/** `ok`, o la restricción (o el texto) con que la base lo rechazó. */
const respuesta = async (p: Promise<unknown>) => {
  try {
    await p;
    return 'ok';
  } catch (e) {
    let x = e as { cause?: unknown; constraint?: string; message?: string };
    while (x.cause) x = x.cause as typeof x;
    return x.constraint ?? x.message ?? 'sin texto';
  }
};

describe('la migración nomina', () => {
  it('anota a quien ya había salido y no a quien está; después, cada salida y cada regreso se anotan solos', async () => {
    const db = await baseConEquipo('nomina_salidas');
    await migrate(db, { migrationsFolder: CARPETA_MIGRACIONES });
    expect(await salidasDe(db)).toEqual([[COACH(2), SALIO, null]]);

    const cambia = (n: number, salio: string | null, cuando: string) => db.execute(sql`update team_member set removed_at = ${salio}, updated_at = ${cuando} where id = ${COACH(n)}`);
    // Ross, que ya estaba fuera antes de la migración, vuelve. Gaby sale, vuelve y sale otra vez.
    await cambia(2, null, '2027-01-04T15:00:00Z');
    await cambia(1, '2027-01-05T18:00:00Z', '2027-01-05T18:00:00Z');
    await cambia(1, null, '2027-01-08T18:00:00Z');
    await cambia(1, '2027-02-01T18:00:00Z', '2027-02-01T18:00:00Z');
    expect(await salidasDe(db)).toEqual([
      [COACH(2), SALIO, '2027-01-04T15:00:00.000Z'],
      [COACH(1), '2027-01-05T18:00:00.000Z', '2027-01-08T18:00:00.000Z'],
      [COACH(1), '2027-02-01T18:00:00.000Z', null],
    ]);
  });

  it('la llave compuesta de «Pagada» existe y rechaza un total distinto al de la foto; la foto no cambia ni crece', async () => {
    const db = await baseConEquipo('nomina_llave');
    await migrate(db, { migrationsFolder: CARPETA_MIGRACIONES });
    const llave = await db.execute<{ def: string }>(sql`select pg_get_constraintdef(oid) as def from pg_constraint where conname = 'nomina_pago_total_fk'`);
    expect(llave.rows.map((r) => r.def)).toEqual(['FOREIGN KEY (cierre_coach_id, total_cents) REFERENCES nomina_cierre_coach(id, total_cents) ON DELETE RESTRICT']);

    const renglon = (cents: number, clave: string): SQL => sql`insert into nomina_cierre_renglon (cierre_coach_id, lugar, clave, cents, datos)
      values (${CIERRE_COACH}, 0, ${clave}, ${cents}, ${JSON.stringify({ tipo: 'sueldo', clave, cents, motivo: null, incompleto: false })}::jsonb)`;
    const cerrar = (centsDelRenglon: number) =>
      respuesta(
        db.transaction(async (tx) => {
          await tx.execute(sql`insert into nomina_cierre (id, desde, hasta, cada, corto, total_cents, contar_faltas, pagar_vacias, reglas, por, por_id, created_at)
            values (${CIERRE}, '2027-01-01', '2027-01-15', 'quincena', false, 159000, false, true, '[]', 'Ana', 'u1', now())`);
          await tx.execute(sql`insert into nomina_cierre_coach (id, cierre_id, coach_id, nombre, sueldo_cents, clases_cents, reglas_cents, bonos_cents, ajustes_cents, total_cents, clases, suplencias)
            values (${CIERRE_COACH}, ${CIERRE}, ${COACH(1)}, 'Gaby', 159000, 0, 0, 0, 0, 159000, 0, 0)`);
          await tx.execute(renglon(centsDelRenglon, 'sueldo'));
        }),
      );
    expect(await cerrar(158999)).toMatch(/no cuadra/);
    expect(await cerrar(159000)).toBe('ok');

    const pagar = (total: number) => respuesta(db.execute(sql`insert into nomina_pago (cierre_coach_id, total_cents, fecha, envio, por, por_id, created_at) values (${CIERRE_COACH}, ${total}, '2027-01-16', gen_random_uuid(), 'Ana', 'u1', now())`));
    expect(await pagar(158999)).toBe('nomina_pago_total_fk');
    expect(await pagar(159000)).toBe('ok');
    expect(await respuesta(db.execute(renglon(0, 'otro')))).toMatch(/no se le agrega nada/);
    for (const t of ['nomina_cierre', 'nomina_cierre_coach', 'nomina_cierre_renglon']) {
      for (const q of [`update ${t} set id = id`, `delete from ${t}`, `truncate ${t} cascade`]) expect([q, await respuesta(db.execute(sql.raw(q)))]).toEqual([q, `Un periodo cerrado no cambia (${t}).`]);
    }
  });

  it('en el mismo lote, una migración de después puede cambiar esas tablas', async () => {
    // El migrador corre todas las pendientes en una sola transacción: el llenado de esta no deja nada pendiente.
    const tablas = ['team_member', 'nomina_salida', 'class_session', 'booking', 'nomina_cierre'];
    const carpeta = carpetaHastaCon('nomina', [tablas.map((t) => `ALTER TABLE "${t}" ADD COLUMN "prueba" text;`).join('--> statement-breakpoint\n')]);
    carpetas.push(carpeta);
    const db = await baseConEquipo('nomina_lote');
    await migrate(db, { migrationsFolder: carpeta });
    const r = await db.execute<{ n: number }>(sql`select count(*)::int as n from information_schema.columns where column_name = 'prueba'`);
    expect(r.rows[0].n).toBe(tablas.length);
    expect(await salidasDe(db)).toEqual([[COACH(2), SALIO, null]]);
  });
});
