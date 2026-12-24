import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import * as schema from '@/db/schema';
import type { ConsultarPagos, RespuestaPago } from '@/lib/apertura/consulta-conekta';
import { ErrorLimpieza, TABLAS, aplicarLimpieza, verSeco, type Opciones } from '@/lib/apertura/limpieza';
import { book } from '@/lib/booking/book';
import { runBookingTick } from '@/lib/booking/clock';
import { grantPackage } from '@/lib/booking/packages';
import { studioDate } from '@/lib/booking/time';
import { recibirAviso } from '@/lib/pagos/aviso';
import type * as Conductores from '@/lib/pagos/conductores';
import { runPagosTick } from '@/lib/pagos/reloj';
import { readState } from '@/lib/system-state';
import { avisoDe } from '../helpers/avisos';
import { AHORA, baseConPruebas, cuenta } from '../helpers/base-limpia';
import { SISTEMA, alumna, at, makeClass, makeStudent } from '../helpers/booking';
import { compraDePrueba, pagarCompraDePrueba } from '../helpers/compra';
import { pagoEnLineaPagadoDePrueba } from '../helpers/dinero';
import { codigoDe } from '../helpers/dinero-filas';
import { nuevoConductorFalso } from '../helpers/pagos-falso';
import { publicTableNames } from '../helpers/tablas';
import { startRealPostgres } from './helpers';

/*
 * Casos para romper `pnpm base:limpia` que piden un Postgres de verdad (Fable, 2026-12-22): dos conexiones a la vez,
 * morirse a media transacción y el reloj de la computadora. Van en fila y en este orden: los primeros no cambian la base;
 * desde «dos limpiezas a la vez» cada uno arma su escena encima de lo que dejó el anterior. Las que hoy fallan están en
 * research/revisiones/apertura-casos-fable-a.md.
 */

const h = vi.hoisted(() => ({ conductor: null as unknown }));
vi.mock('@/lib/pagos/conductores', async (importOriginal) => ({ ...(await importOriginal<typeof Conductores>()), conductorDe: vi.fn(() => h.conductor) }));

const SIN: Opciones = { conservar: [], pagosDePrueba: [], avisosDePrueba: [], otraVez: false };
const nunca = async (): Promise<RespuestaPago[]> => {
  throw new Error('no debía preguntar');
};

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let e: Awaited<ReturnType<typeof baseConPruebas>>;
const propias: Pool[] = [];
/** Las pausas de la prueba en curso: se sueltan siempre, aunque la prueba falle a la mitad. */
const sueltas: (() => void)[] = [];
beforeAll(async () => {
  ctx = await startRealPostgres();
  e = await baseConPruebas(ctx.db);
});
afterEach(async () => {
  for (const soltar of sueltas.splice(0)) soltar();
  await Promise.race([ctx.closeExtras(), esperar(20_000)]);
  await Promise.race([Promise.allSettled(propias.splice(0).map((p) => p.end())), esperar(10_000)]);
});
afterAll(async () => ctx?.stop());

const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const foto = async (): Promise<Record<string, number>> => Object.fromEntries(await Promise.all((await publicTableNames(ctx.db)).map(async (n) => [n, await cuenta(ctx.db, n)] as const)));
const candadosQuitados = async () => (await ctx.db.execute(sql`select tgname from pg_trigger where not tgisinternal and tgenabled <> 'O'`)).rows;
const marca = () => readState<{ en: string; codigo: string }>(ctx.db, 'apertura.base_limpia');
const loQueSeVacia = async () => {
  const f = await foto();
  return TABLAS.filter((t) => t.que === 'va' && f[t.tabla] !== 0).map((t) => `${t.tabla}: ${f[t.tabla]}`);
};
/**
 * La escena de cada prueba parte de una base sin nada de alumnas, pase lo que pase con la prueba anterior: lo que haya
 * quedado se quita a la fuerza (sin candados ni llaves), para que una falla no arrastre a las que siguen.
 */
async function aLaFuerza(): Promise<void> {
  await ctx.db.transaction(async (tx) => {
    await tx.execute(sql`set local session_replication_role = replica`);
    for (const t of TABLAS.filter((x) => x.que === 'va')) await tx.execute(sql`delete from ${sql.identifier(t.tabla)}`);
  });
  expect(await loQueSeVacia()).toEqual([]);
}
/** Con la marca puesta, repetirla con alguien nuevo pide `otraVez`. */
const opciones = async (): Promise<Opciones> => ({ ...SIN, otraVez: (await marca()) !== null });
const error = (p: Promise<unknown>) => p.then(() => null, (x: unknown) => x);
/** Espera a que haya `n` conexiones detenidas por un candado (o a que pasen 5 segundos). */
async function hastaQueEsperen(n: number): Promise<number> {
  let hay = 0;
  for (let i = 0; i < 100; i++) {
    const r = await ctx.db.execute(sql`select count(*)::int as n from pg_stat_activity where wait_event_type = 'Lock' and datname = current_database()`);
    hay = Number((r.rows[0] as { n: number }).n);
    if (hay >= n) return hay;
    await esperar(50);
  }
  return hay;
}

/**
 * Una conexión a la misma base que avisa antes de mandar cada sentencia (también `begin` y `commit`): ahí la prueba la
 * detiene, la mata o le pregunta algo por esa misma conexión (`aparte`), como si el comando se hubiera quedado en ese paso.
 */
type Gancho = (texto: string, aparte: (q: string) => Promise<{ rows: Record<string, unknown>[] }>) => Promise<void> | void;
function conGancho(gancho: Gancho): Db {
  const pool = new Pool({ connectionString: ctx.url, max: 2 });
  pool.on('error', () => {});
  pool.on('connect', (cliente) => {
    // Una conexión que se muere a propósito no debe tumbar la corrida.
    cliente.on('error', () => {});
    const original = cliente.query.bind(cliente) as unknown as (...a: unknown[]) => unknown;
    (cliente as unknown as { query: unknown }).query = (...a: unknown[]) => {
      const primero = a[0];
      const texto = typeof primero === 'string' ? primero : String((primero as { text?: unknown } | null)?.text ?? '');
      const antes = gancho(texto, (q) => original(q) as Promise<{ rows: Record<string, unknown>[] }>);
      return antes instanceof Promise ? antes.then(() => original(...a)) : original(...a);
    };
  });
  propias.push(pool);
  return drizzle({ client: pool, schema }) as unknown as Db;
}
/** Una pausa que la prueba suelta: `llego` avisa que la limpieza está detenida ahí. */
function pausaEn(donde: (texto: string) => boolean) {
  let llegar = () => {};
  let seguir = () => {};
  const llego = new Promise<void>((ok) => (llegar = ok));
  const sigue = new Promise<void>((ok) => (seguir = ok));
  let ya = false;
  const db = conGancho(async (texto) => {
    if (ya || !donde(texto)) return;
    ya = true;
    llegar();
    await sigue;
  });
  sueltas.push(seguir);
  return { db, llego, seguir };
}
/** La limpieza detenida justo antes de confirmar: ya borró todo y todavía tiene apartadas las tablas. */
function pausaAlConfirmar() {
  let aparto = false;
  return pausaEn((texto) => {
    const t = texto.trim().toLowerCase();
    // Antes de apartar hay otra transacción corta (la que lee los pagos nombrados): su `commit` no es este.
    if (t.startsWith('lock table')) aparto = true;
    return aparto && t === 'commit';
  });
}

/* ---- 1. El reloj de la computadora (no cambia la base). ---- */

it('con el reloj de la computadora adelantado tres días, el comando no ofrece borrar clases que para la base todavía no empiezan', async () => {
  // Una clase mañana y otra en diez días, por el reloj de la base (el de verdad).
  const en = (dias: number) => new Date(Date.now() + dias * 86_400_000);
  await ctx.db.insert(schema.classSession).values([1, 10].map((d) => ({ localDate: studioDate(en(d)), startsAt: en(d), durationMinutes: 50, coachId: e.studio.coachId })));
  const futuras = Number(((await ctx.db.execute(sql`select count(*)::int as n from class_session where starts_at > now()`)).rows[0] as { n: number }).n);
  expect(futuras).toBeGreaterThanOrEqual(2);

  const dir = await mkdtemp(path.join(os.tmpdir(), 'luma-casos-reloj-'));
  try {
    // El comando corre en la computadora de quien limpia: su `new Date()` es el de esa máquina, no el de la base.
    const reloj = path.join(dir, 'reloj.cjs');
    await writeFile(
      reloj,
      `const Real = Date; const corrido = 3 * 86400000;
class Corrida extends Real { constructor(...a) { if (a.length === 0) { super(Real.now() + corrido); } else { super(...a); } } static now() { return Real.now() + corrido; } }
globalThis.Date = Corrida;`,
    );
    const RAIZ = path.resolve(__dirname, '..', '..');
    const base = { ...process.env };
    for (const k of Object.keys(base)) if (/^(DATABASE_|USAR_URL_PUBLICA|CONEKTA_|PAYMENTS_|PAGOS_|NODE_OPTIONS)/.test(k)) delete base[k];
    const r = await new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve, reject) => {
      const hijo = spawn(process.execPath, [path.join(RAIZ, 'node_modules', 'tsx', 'dist', 'cli.mjs'), path.join('scripts', 'base-limpia.ts')], {
        cwd: RAIZ,
        env: { ...base, DATABASE_URL: ctx.url, NODE_OPTIONS: `--require ${reloj.replace(/\\/g, '/')}` },
      });
      let stdout = '';
      let stderr = '';
      hijo.stdout.on('data', (d: Buffer) => (stdout += d.toString()));
      hijo.stderr.on('data', (d: Buffer) => (stderr += d.toString()));
      hijo.on('error', reject);
      hijo.on('close', (code) => resolve({ code, stdout, stderr }));
      hijo.stdin.end('');
    });
    // Vale cualquiera de las dos: se niega diciendo que los relojes no coinciden, o cuenta las futuras con el reloj de la base.
    if (r.code !== 0) expect(r.stderr).toMatch(/reloj|hora/i);
    else expect(Number(/Clases futuras, tal como están: (\d+)/.exec(r.stdout)?.[1] ?? 0)).toBe(futuras);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5 });
  }
}, 120_000);

/* ---- 2. Morirse a la mitad (no cambian la base). ---- */

it('si el comando se queda mudo a media transacción (se durmió la computadora, se cayó la red), la base lo suelta sola: la transacción lleva un tope de inactividad, además del de espera', async () => {
  const { codigo } = await verSeco(ctx.db, SIN, AHORA, nunca);
  const antes = await foto();
  let topes: Record<string, string> | null = null;
  const db = conGancho(async (texto, aparte) => {
    if (!/^delete from "money_review"/.test(texto)) return;
    const { rows } = await aparte(`select name, setting from pg_settings where name in ('lock_timeout', 'idle_in_transaction_session_timeout', 'statement_timeout', 'transaction_timeout')`);
    topes = Object.fromEntries(rows.map((x) => [String(x.name), String(x.setting)]));
    throw new Error('hasta aquí');
  });
  await expect(aplicarLimpieza(db, SIN, codigo!, AHORA, nunca)).rejects.toThrow();
  expect(await foto()).toEqual(antes);
  expect(topes).not.toBeNull();
  const t = topes as unknown as Record<string, string>;
  // El de espera ya está: 15 segundos.
  expect(Number(t.lock_timeout)).toBe(15_000);
  // Sin el de inactividad, una conexión colgada deja apartadas las tablas (nadie reserva ni paga) hasta que alguien la mate.
  expect(Math.max(Number(t.idle_in_transaction_session_timeout ?? 0), Number(t.transaction_timeout ?? 0))).toBeGreaterThan(0);
  // Y el de cada paso: un borrado que no termina tampoco deja apartadas las tablas (segunda mirada, menor 3).
  expect(Number(t.statement_timeout)).toBe(60_000);
});

it('la conexión se muere en cada paso (al apartar, con los candados quitados, a medio borrar, a medio ponerlos, al dejar la marca, al confirmar): no queda nada borrado, ningún candado quitado ni la marca, y el mismo código sigue sirviendo', async () => {
  const { codigo } = await verSeco(ctx.db, SIN, AHORA, nunca);
  const antes = await foto();
  const PASOS: [string, RegExp][] = [
    ['al apartar las tablas', /^lock table "student"/],
    ['al quitar los candados', /disable trigger "sale_no_borrar"/i],
    ['a medio borrar el dinero', /^delete from "payment"/],
    ['al borrar a las alumnas', /^delete from "student" /],
    ['al regresar los folios', /^update folio_counter set next_number = 1/],
    ['antes de poner los candados', /^set constraints all immediate/],
    ['con la mitad de los candados puestos', /enable trigger "sale_no_borrar"/i],
    ['después de ponerlos', /^update student set celebrated_goal/],
    ['al dejar la marca', /^insert into "system_state"/],
    ['al confirmar', /^commit$/i],
  ];
  for (const [paso, donde] of PASOS) {
    let murio = false;
    const db = conGancho(async (texto, aparte) => {
      if (murio || !donde.test(texto.trim())) return;
      murio = true;
      await aparte('select pg_terminate_backend(pg_backend_pid())').catch(() => {});
    });
    const err = await error(aplicarLimpieza(db, SIN, codigo!, AHORA, nunca));
    expect([paso, murio, err instanceof Error]).toEqual([paso, true, true]);
    expect([paso, await foto()]).toEqual([paso, antes]);
    expect([paso, await candadosQuitados()]).toEqual([paso, []]);
    expect([paso, await marca()]).toEqual([paso, null]);
  }
  expect((await verSeco(ctx.db, SIN, AHORA, nunca)).codigo).toBe(codigo);
}, 180_000);

it('si la app tiene tomada una tabla más de 15 segundos (un cobro lento), la limpieza se rinde con «candado no disponible» y no cambia nada', async () => {
  const { codigo } = await verSeco(ctx.db, SIN, AHORA, nunca);
  const antes = await foto();
  let soltar = () => {};
  let entrar = () => {};
  const adentro = new Promise<void>((ok) => (entrar = ok));
  const suelta = new Promise<void>((ok) => (soltar = ok));
  const lenta = error(
    ctx.newDb().transaction(async (tx) => {
      await tx.insert(schema.student).values({ id: 'alta-muy-lenta', name: 'Lenta', email: 'lenta@prueba.mx' });
      entrar();
      await suelta;
      throw new Error('se deshace');
    }),
  );
  await adentro;
  const t0 = Date.now();
  const err = await error(aplicarLimpieza(ctx.newDb(), SIN, codigo!, AHORA, nunca));
  const tardo = Date.now() - t0;
  soltar();
  await lenta;
  // El código que el comando traduce a «La app estaba usando la base… vuelve a intentarlo» (scripts/base-limpia.ts).
  expect(codigoDe(err)).toBe('55P03');
  expect(tardo).toBeGreaterThan(14_000);
  expect(tardo).toBeLessThan(45_000);
  expect(await foto()).toEqual(antes);
  expect(await candadosQuitados()).toEqual([]);
  expect(await marca()).toBeNull();
}, 120_000);

/* ---- 3. A la vez (desde aquí la base queda limpia y cada prueba arma lo suyo). ---- */

it('dos limpiezas a la vez con el mismo código: una sola borra; la otra espera, ve que ya no es lo del seco y se niega', async () => {
  const s = await verSeco(ctx.db, SIN, AHORA, nunca);
  expect(s.impedimentos).toEqual([]);
  const [a, b] = await Promise.allSettled([aplicarLimpieza(ctx.newDb(), SIN, s.codigo!, AHORA, nunca), aplicarLimpieza(ctx.newDb(), SIN, s.codigo!, AHORA, nunca)]);
  const bien = [a, b].filter((x) => x.status === 'fulfilled');
  const mal = [a, b].filter((x): x is PromiseRejectedResult => x.status === 'rejected');
  expect([bien.length, mal.length]).toEqual([1, 1]);
  expect(mal[0].reason).toBeInstanceOf(ErrorLimpieza);
  expect((mal[0].reason as Error).message).toMatch(/código/);
  expect(await loQueSeVacia()).toEqual([]);
  expect(await marca()).toEqual({ en: AHORA.toISOString(), codigo: s.codigo });
  expect((await ctx.db.execute(sql`select kind, next_number as n from folio_counter order by kind`)).rows).toEqual([{ kind: 'devolucion', n: 1 }, { kind: 'pago', n: 1 }]);
  expect(await candadosQuitados()).toEqual([]);
});

it('la limpieza y la app se estorban una a la otra (interbloqueo): Postgres tumba a una de las dos y, sea cual sea, no queda nada a medias', async () => {
  await aLaFuerza();
  const una = await makeStudent(ctx.db, 'De la escena');
  await grantPackage(ctx.db, SISTEMA, { studentId: una, typeKey: '3' }, AHORA);
  const o = await opciones();
  const { codigo } = await verSeco(ctx.db, o, AHORA, nunca);
  expect(codigo).not.toBeNull();
  const antes = await foto();

  let seguir = () => {};
  let entrar = () => {};
  const adentro = new Promise<void>((ok) => (entrar = ok));
  const sigue = new Promise<void>((ok) => (seguir = ok));
  // La app ya escribió en alumnas (un alta) y después quiere escribir en ventas, que la limpieza ya apartó.
  const app = error(
    ctx.newDb().transaction(async (tx) => {
      await tx.insert(schema.student).values({ id: 'alta-con-compra', name: 'Nueva', email: 'alta.con.compra@prueba.mx' });
      entrar();
      await sigue;
      await tx.execute(sql`update sale set status = status where false`);
    }),
  );
  await adentro;
  const limpieza = error(aplicarLimpieza(ctx.newDb(), o, codigo!, AHORA, nunca));
  expect(await hastaQueEsperen(1)).toBeGreaterThanOrEqual(1);
  seguir();
  const [errApp, errLimpieza] = await Promise.all([app, limpieza]);

  const tumbadas = [errApp, errLimpieza].filter((x) => codigoDe(x) === '40P01');
  expect(tumbadas).toHaveLength(1);
  if (errLimpieza === null) {
    // Ganó la limpieza: el alta de la app se deshizo y todo lo de prueba se fue.
    expect(codigoDe(errApp)).toBe('40P01');
    expect(await loQueSeVacia()).toEqual([]);
  } else {
    // Ganó la app: la limpieza salió con el código que el comando traduce a «vuelve a intentarlo» y no borró nada.
    expect(errApp).toBeNull();
    expect(codigoDe(errLimpieza)).toBe('40P01');
    expect(await foto()).toEqual({ ...antes, student: antes.student + 1 });
  }
  expect(await candadosQuitados()).toEqual([]);
}, 60_000);

it('un aviso de Conekta (la devolución hecha desde su panel) entra cuando la limpieza ya borró su pago y aún no confirma: espera, contesta 200, no crea dinero y queda uno en «Por revisar»', async () => {
  await aLaFuerza();
  const una = await makeStudent(ctx.db, 'Pagó con tarjeta');
  const c = await compraDePrueba(ctx.db, { studentId: una, now: AHORA, pendiente: null });
  const [p] = await ctx.db.insert(schema.payment).values({ saleId: c.saleId, method: 'en_linea', amountCents: c.totalCents, status: 'pendiente', provider: 'conekta', providerRef: `ord_${c.saleId.replace(/-/g, '').slice(0, 12)}`, createdAt: AHORA }).returning();
  await pagoEnLineaPagadoDePrueba(ctx.db, { paymentId: p.id, now: AHORA });
  const devuelto: ConsultarPagos = async (pagos) => pagos.map(() => ({ sePuede: 'devuelto' }));
  const o: Opciones = { ...(await opciones()), pagosDePrueba: [p.id] };
  const s = await verSeco(ctx.db, o, AHORA, devuelto);
  expect(s.impedimentos).toEqual([]);

  const pausa = pausaAlConfirmar();
  const limpieza = aplicarLimpieza(pausa.db, o, s.codigo!, AHORA, devuelto);
  limpieza.catch(() => {});
  await pausa.llego;
  // Mientras tanto, la app sigue leyendo lo de antes.
  expect(await ctx.db.select({ id: schema.payment.id }).from(schema.payment).where(eq(schema.payment.id, p.id))).toHaveLength(1);

  h.conductor = nuevoConductorFalso('conekta');
  const cuerpo = JSON.stringify(avisoDe({ eventoId: 'ev-a-media-limpieza', tipo: 'reembolso.externo', referencia: p.providerRef, pagoId: p.id, montoCents: p.amountCents }));
  const mandar = () => recibirAviso(ctx.newDb(), { proveedor: 'conekta', cuerpo, encabezados: new Headers() }, AHORA);
  const aviso = mandar();
  expect(await hastaQueEsperen(1)).toBeGreaterThanOrEqual(1);
  pausa.seguir();
  await limpieza;
  expect(await aviso).toEqual({ status: 200 });
  expect(await mandar()).toEqual({ status: 200 });

  expect((await loQueSeVacia()).sort()).toEqual(['gateway_event: 1', 'money_review: 1']);
  const [g] = await ctx.db.select().from(schema.gatewayEvent);
  expect(g).toMatchObject({ eventId: 'ev-a-media-limpieza', result: 'no_cuadra', paymentId: null });
  expect(g.processedAt).not.toBeNull();
  expect(await candadosQuitados()).toEqual([]);
}, 60_000);

it('una alumna reserva y otra paga cuando la limpieza ya las borró y aún no confirma: las dos esperan y ninguna deja reserva, clases ni dinero sueltos', async () => {
  await aLaFuerza();
  const reserva = await makeStudent(ctx.db, 'Va a reservar');
  await grantPackage(ctx.db, SISTEMA, { studentId: reserva, typeKey: '12' }, AHORA);
  const paga = await makeStudent(ctx.db, 'Va a pagar');
  const c = await compraDePrueba(ctx.db, { studentId: paga, now: AHORA });
  const o = await opciones();
  const s = await verSeco(ctx.db, o, AHORA, nunca);
  expect(s.impedimentos).toEqual([]);

  const pausa = pausaAlConfirmar();
  const limpieza = aplicarLimpieza(pausa.db, o, s.codigo!, AHORA, nunca);
  limpieza.catch(() => {});
  await pausa.llego;
  const reservo = error(book(ctx.newDb(), alumna(reserva), { studentId: reserva, classId: e.futura }, AHORA));
  const pago = pagarCompraDePrueba(ctx.newDb(), c, AHORA).then((r) => r.result, (x: unknown) => x);
  expect(await hastaQueEsperen(2)).toBeGreaterThanOrEqual(1);
  pausa.seguir();
  await limpieza;

  expect(await reservo).toBeInstanceOf(Error);
  expect(await pago).not.toBe('aplicado');
  expect(await loQueSeVacia()).toEqual([]);
  expect(await candadosQuitados()).toEqual([]);
}, 60_000);

it('los relojes dan su vuelta cuando la limpieza ya borró y aún no confirma (una clase por cerrar, una compra por vencer): terminan y no reviven nada', async () => {
  await aLaFuerza();
  const una = await makeStudent(ctx.db, 'Con clase por cerrar');
  await grantPackage(ctx.db, SISTEMA, { studentId: una, typeKey: '12' }, at('2026-12-28', '10:00'));
  const porCerrar = await makeClass(ctx.db, e.studio, '2026-12-28', '15:00');
  await book(ctx.db, SISTEMA, { studentId: una, classId: porCerrar }, at('2026-12-28', '10:00'));
  await compraDePrueba(ctx.db, { studentId: una, now: at('2026-12-28', '19:00') });
  const o = await opciones();
  const s = await verSeco(ctx.db, o, AHORA, nunca);
  expect(s.impedimentos).toEqual([]);

  const pausa = pausaAlConfirmar();
  const limpieza = aplicarLimpieza(pausa.db, o, s.codigo!, AHORA, nunca);
  limpieza.catch(() => {});
  await pausa.llego;
  const quejas = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const vueltas = Promise.all([runBookingTick(ctx.newDb(), AHORA), runPagosTick(ctx.newDb(), AHORA)]);
    vueltas.catch(() => {});
    await hastaQueEsperen(1);
    pausa.seguir();
    await limpieza;
    await vueltas;
  } finally {
    quejas.mockRestore();
  }
  expect(await loQueSeVacia()).toEqual([]);
  expect(await ctx.db.select({ id: schema.classSession.id }).from(schema.classSession).where(eq(schema.classSession.id, porCerrar))).toEqual([]);
  expect(await candadosQuitados()).toEqual([]);
  // Y la siguiente vuelta, ya con la base limpia, no tropieza.
  const despues = { ...(await runBookingTick(ctx.db, new Date(AHORA.getTime() + 60_000))), ...(await runPagosTick(ctx.db, new Date(AHORA.getTime() + 60_000))) };
  expect(Object.entries(despues).filter(([, n]) => n < 0)).toEqual([]);
}, 60_000);
