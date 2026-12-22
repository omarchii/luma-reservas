import { sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { student } from '@/db/schema';
import { ErrorLimpieza, TABLAS, aplicarLimpieza, verSeco } from '@/lib/apertura/limpieza';
import { AHORA, baseConPruebas, cuenta } from '../helpers/base-limpia';
import { startRealPostgres } from './helpers';

/* La limpieza en un Postgres de verdad: con la app escribiendo a la vez, y de principio a fin. */

const SIN = { conservar: [], pagosDePrueba: [], otraVez: false };
const nunca = async () => {
  throw new Error('no debía preguntar');
};
let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
beforeAll(async () => {
  ctx = await startRealPostgres();
  await baseConPruebas(ctx.db);
});
afterEach(async () => ctx.closeExtras());
afterAll(async () => ctx?.stop());

const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

it('espera a lo que la app está escribiendo, lo ve, y se niega porque cambió desde el seco', async () => {
  const { codigo } = await verSeco(ctx.db, SIN, AHORA, nunca);
  let soltar = () => {};
  let dentro = () => {};
  const adentro = new Promise<void>((ok) => (dentro = ok));
  const suelta = new Promise<void>((ok) => (soltar = ok));
  // Una alumna que se está dando de alta: su transacción sigue abierta cuando empieza la limpieza.
  const alta = ctx.newDb().transaction(async (tx) => {
    await tx.insert(student).values({ id: 'alta-a-medias', name: 'Nueva', email: 'nueva@prueba.mx' });
    dentro();
    await suelta;
  });
  await adentro;
  let termino = false;
  const limpieza = aplicarLimpieza(ctx.newDb(), SIN, codigo!, AHORA, nunca).then(() => null, (e: unknown) => e).finally(() => (termino = true));
  await esperar(500);
  expect(termino).toBe(false);
  soltar();
  await alta;
  const error = await limpieza;
  expect(error).toBeInstanceOf(ErrorLimpieza);
  expect((error as Error).message).toContain('algo cambió desde el seco');
  expect(await cuenta(ctx.db, 'student')).toBe(3);
});

it('el seco no deja escribir ni a la base', async () => {
  expect((await verSeco(ctx.db, SIN, AHORA, nunca)).soloLectura).toBe(true);
});

it('de principio a fin: vacía lo de prueba, deja lo del estudio y los candados puestos', async () => {
  const s = await verSeco(ctx.db, SIN, AHORA, nunca);
  expect(s.impedimentos).toEqual([]);
  await aplicarLimpieza(ctx.db, SIN, s.codigo!, AHORA, nunca);
  // `system_state` lleva una más: la marca de que ya se hizo.
  for (const t of TABLAS) expect([t.tabla, await cuenta(ctx.db, t.tabla)]).toEqual([t.tabla, s.tablas.find((x) => x.tabla === t.tabla)!.quedan + (t.tabla === 'system_state' ? 1 : 0)]);
  expect((await ctx.db.execute(sql`select kind, next_number as n from folio_counter order by kind`)).rows).toEqual([{ kind: 'devolucion', n: 1 }, { kind: 'pago', n: 1 }]);
  expect((await ctx.db.execute(sql`select tgname from pg_trigger where not tgisinternal and tgenabled <> 'O'`)).rows).toEqual([]);
  // Correrla otra vez no rompe nada: ya no hay qué borrar.
  const otra = await verSeco(ctx.db, SIN, AHORA, nunca);
  expect(otra.tablas.every((t) => t.van === 0)).toBe(true);
  await aplicarLimpieza(ctx.db, SIN, otra.codigo!, AHORA, nunca);
});

it('una alumna que se está dando de alta mientras se repite la limpieza: la espera, la ve y se niega', async () => {
  const { codigo } = await verSeco(ctx.db, SIN, AHORA, nunca);
  let soltar = () => {};
  let dentro = () => {};
  const adentro = new Promise<void>((ok) => (dentro = ok));
  const suelta = new Promise<void>((ok) => (soltar = ok));
  const alta = ctx.newDb().transaction(async (tx) => {
    await tx.insert(student).values({ id: 'de-confianza', name: 'Nueva', email: 'confianza@prueba.mx' });
    dentro();
    await suelta;
  });
  await adentro;
  const limpieza = aplicarLimpieza(ctx.newDb(), SIN, codigo!, AHORA, nunca).then(() => null, (e: unknown) => e);
  await esperar(500);
  soltar();
  await alta;
  expect(((await limpieza) as Error).message).toMatch(/ya se hizo[\s\S]*1 alumna/);
  expect(await cuenta(ctx.db, 'student')).toBe(1);
});
