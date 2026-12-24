import { sql } from 'drizzle-orm';
import { beforeAll, expect, it } from 'vitest';
import type { Db } from '@/db';
import { sinCandados } from '@/lib/apertura/candados';
import { createTestDb } from './helpers/db';
import { mensajeDe } from './helpers/dinero-filas';

/* Quitar un candado de la base solo dentro de una transacción, y dejarlo puesto pase lo que pase. */

let db: Db;
const FOLIO = [{ tabla: 'folio_counter', candado: 'folio_counter_avanza' }] as const;
const subir = (d: Pick<Db, 'execute'>, n: number) => d.execute(sql`update folio_counter set next_number = ${n} where kind = 'pago'`);
const siguiente = async () => Number(((await db.execute(sql`select next_number as n from folio_counter where kind = 'pago'`)).rows[0] as { n: number }).n);
const falla = async (p: Promise<unknown>) => mensajeDe(await p.then(() => null, (e: unknown) => e));

beforeAll(async () => {
  db = await createTestDb({ compartida: true });
  await db.execute(sql`insert into folio_counter (kind, next_number) values ('pago', 7) on conflict (kind) do nothing`);
});

it('dentro se puede; al salir, el candado vuelve a frenar', async () => {
  await db.transaction((tx) => sinCandados(tx, FOLIO, () => subir(tx, 40)));
  expect(await siguiente()).toBe(40);
  expect(await falla(subir(db, 1))).toContain('solo avanza de uno en uno');
});

it('si algo falla dentro, no queda ni el cambio ni el candado quitado', async () => {
  const antes = await siguiente();
  await expect(
    db.transaction((tx) =>
      sinCandados(tx, FOLIO, async () => {
        await subir(tx, 90);
        throw new Error('a medias');
      }),
    ),
  ).rejects.toThrow('a medias');
  expect(await siguiente()).toBe(antes);
  expect(await falla(subir(db, 1))).toContain('solo avanza de uno en uno');
});

it('un candado que no existe detiene todo antes de empezar', async () => {
  let corrio = false;
  await expect(
    db.transaction((tx) =>
      sinCandados(tx, [...FOLIO, { tabla: 'folio_counter', candado: 'no_existe' }], async () => {
        corrio = true;
      }),
    ),
  ).rejects.toThrow('no_existe');
  expect(corrio).toBe(false);
});
