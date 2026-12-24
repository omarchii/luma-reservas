import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { connect, createServer, type AddressInfo, type Socket } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { closeDb, createDb } from '@/db';
import { payment, student } from '@/db/schema';
import { ErrorLimpieza, TABLAS, aplicarLimpieza, cuidarConexion, horaDeLaBase, seCortoLaConexion, verSeco } from '@/lib/apertura/limpieza';
import { AHORA, baseConPruebas, cuenta } from '../helpers/base-limpia';
import { compraDePrueba } from '../helpers/compra';
import { entornoConekta, llavesAvisoDePrueba } from '../helpers/conekta-falso';
import { startRealPostgres } from './helpers';

/* La limpieza en un Postgres de verdad: con la app escribiendo a la vez, y de principio a fin. */

const SIN = { conservar: [], pagosDePrueba: [], avisosDePrueba: [], otraVez: false };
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

/** El comando de verdad contra esa URL. Al pedir el SI corre `alPedir`, y lo que devuelve se escribe. */
function comando(url: string, args: string[], alPedir: () => Promise<string> = async () => '', extra: Record<string, string | undefined> = {}) {
  const RAIZ = path.resolve(__dirname, '..', '..');
  const base = { ...process.env };
  for (const k of Object.keys(base)) if (/^(DATABASE_|USAR_URL_PUBLICA|CONEKTA_|PAYMENTS_|PAGOS_)/.test(k)) delete base[k];
  return new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve, reject) => {
    const hijo = spawn(process.execPath, [path.join(RAIZ, 'node_modules', 'tsx', 'dist', 'cli.mjs'), path.join('scripts', 'base-limpia.ts'), ...args], { cwd: RAIZ, env: { ...base, DATABASE_URL: url, ...extra } as NodeJS.ProcessEnv });
    let stdout = '';
    let stderr = '';
    let pedido = false;
    hijo.stdout.on('data', (d: Buffer) => {
      stdout += d.toString();
      if (pedido || !stdout.includes('Escribe SI')) return;
      pedido = true;
      alPedir().then((x) => hijo.stdin.end(x), reject);
    });
    hijo.stderr.on('data', (d: Buffer) => (stderr += d.toString()));
    hijo.on('error', reject);
    hijo.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}
/** Espera a que la limpieza esté detenida por un candado, a media transacción. Devuelve su conexión. */
async function hastaQueEspere(): Promise<number> {
  for (let i = 0; i < 200; i++) {
    const { rows } = await ctx.db.execute(sql`select pid from pg_stat_activity where wait_event_type = 'Lock' and query ilike 'lock table%' and datname = current_database()`);
    if (rows.length > 0) return Number((rows[0] as { pid: number }).pid);
    await esperar(50);
  }
  throw new Error('la limpieza nunca se detuvo');
}

/** Entre el comando y la base va un intermediario: así se corta la red sin tocar a la base. `mudo`: si la base se va, no lo avisa. */
async function intermediario(opciones: { mudo?: boolean } = {}) {
  const enlaces = new Set<Socket>();
  const destino = new URL(ctx.url);
  const servidor = createServer((s) => {
    const b = connect(Number(destino.port), destino.hostname);
    for (const x of [s, b]) {
      enlaces.add(x);
      x.on('error', () => {});
    }
    s.on('close', () => b.destroy());
    if (!opciones.mudo) b.on('close', () => s.destroy());
    s.pipe(b).pipe(s);
  });
  await new Promise<void>((ok) => servidor.listen(0, '127.0.0.1', ok));
  const url = new URL(ctx.url);
  url.port = String((servidor.address() as AddressInfo).port);
  const cerrar = async () => {
    for (const x of enlaces) x.destroy();
    await new Promise((ok) => servidor.close(ok));
  };
  return { url: url.href, enlaces, cerrar };
}

it.each(['la base la termina', 'la red la corta'])('si se corta la conexión a media limpieza (%s), lo dice en llano y sin el error crudo, y no cambia nada', async (como) => {
  const { url, enlaces, cerrar } = await intermediario();
  let soltar = () => {};
  const suelta = new Promise<void>((ok) => (soltar = ok));
  let ocupada: Promise<unknown> = Promise.resolve();
  let corte: Promise<unknown> = Promise.resolve();
  try {
    const codigo = /Código: ([0-9a-f]{12})/.exec((await comando(url, [])).stdout)![1];
    const antes = await cuenta(ctx.db, 'student');
    const r = await comando(url, ['--aplicar', '--codigo', codigo], async () => {
      // La app tiene tomadas las alumnas: la limpieza se detiene al apartarlas, y ahí se corta.
      await new Promise<void>((dentro) => {
        ocupada = ctx.newDb().transaction(async (tx) => {
          await tx.execute(sql`lock table student in share row exclusive mode`);
          dentro();
          await suelta;
        });
      });
      corte = hastaQueEspere().then(async (pid) => {
        if (como === 'la red la corta') for (const x of enlaces) x.destroy();
        else await ctx.db.execute(sql`select pg_terminate_backend(${pid})`);
      });
      return 'SI\n';
    });
    await corte;
    expect(r.stderr.trim()).toMatch(/^Se cortó la conexión\. Corre el seco para ver si alcanzó a guardarse\.\n[^\n]*«La limpieza ya se hizo el …»[^\n]*\d{1,2}:\d{2} [AP]M[^\n]*$/);
    expect(r.code).toBe(1);
    expect(r.stdout).not.toContain('Listo');
    expect(await cuenta(ctx.db, 'student')).toBe(antes);
  } finally {
    soltar();
    await ocupada;
    await cerrar();
  }
}, 120_000);

it('si la conexión se queda muda a media limpieza (nadie avisa que se cortó), el comando no espera para siempre: sale como conexión cortada', async () => {
  const { url, cerrar } = await intermediario({ mudo: true });
  const db = createDb(url);
  cuidarConexion(db, 1_500);
  const antes = await cuenta(ctx.db, 'student');
  let soltar = () => {};
  const suelta = new Promise<void>((ok) => (soltar = ok));
  let ocupada: Promise<unknown> = Promise.resolve();
  try {
    const { codigo } = await verSeco(db, SIN, AHORA, nunca);
    // Sin usarse no se corta, ni se cambia por otra: es lo que pasa mientras se escribe SI.
    const conexion = async () => (await db.execute(sql`select pg_backend_pid() as pid`)).rows[0];
    const misma = await conexion();
    await esperar(2_500);
    expect(await conexion()).toEqual(misma);
    await new Promise<void>((dentro) => {
      ocupada = ctx.newDb().transaction(async (tx) => {
        await tx.execute(sql`lock table student in share row exclusive mode`);
        dentro();
        await suelta;
      });
    });
    const limpieza = aplicarLimpieza(db, SIN, codigo!, AHORA, nunca).then(() => null, (e: unknown) => e);
    await ctx.db.execute(sql`select pg_terminate_backend(${await hastaQueEspere()})`);
    const error = await limpieza;
    expect(error).not.toBeNull();
    expect(seCortoLaConexion(error)).toBe(true);
  } finally {
    soltar();
    await ocupada;
    await cerrar();
    await closeDb(db);
  }
  expect(await cuenta(ctx.db, 'student')).toBe(antes);
}, 60_000);

it('mientras se le pregunta a Conekta no hay ninguna transacción abierta, ni en el seco ni al aplicar', async () => {
  const c = await compraDePrueba(ctx.db, { studentId: 'alta-a-medias', now: AHORA, pendiente: null });
  const [p] = await ctx.db.insert(payment).values({ saleId: c.saleId, method: 'en_linea', amountCents: c.totalCents, status: 'vencido', closedAt: AHORA, provider: 'conekta', providerRef: 'ord_1', createdAt: AHORA }).returning();
  const abiertas: number[] = [];
  const consultar = async (pagos: readonly unknown[]) => {
    const { rows } = await ctx.db.execute(sql`select count(*)::int as n from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid() and xact_start is not null and backend_type = 'client backend'`);
    abiertas.push(Number((rows[0] as { n: number }).n));
    return pagos.map(() => ({ sePuede: null, motivo: 'Hasta aquí.' }) as const);
  };
  const o = { ...SIN, pagosDePrueba: [p.id] };
  expect((await verSeco(ctx.db, o, AHORA, consultar)).impedimentos.join()).toContain('Hasta aquí.');
  await expect(aplicarLimpieza(ctx.db, o, 'x', AHORA, consultar)).rejects.toThrow('Hasta aquí.');
  expect(abiertas).toEqual([0, 0]);
  await quitarVenta(c.saleId);
});

it.each([['sin TLS', undefined], ['al pedir TLS', '1']])('si la base acepta la conexión y no contesta (%s), el comando no espera para siempre: sale como conexión cortada', async (_n, ssl) => {
  const enlaces = new Set<Socket>();
  const muda = createServer((s) => {
    enlaces.add(s);
    s.on('error', () => {});
  });
  await new Promise<void>((ok) => muda.listen(0, '127.0.0.1', ok));
  const antes = process.env.DATABASE_SSL;
  if (ssl) process.env.DATABASE_SSL = ssl;
  const db = createDb(`postgres://x:y@127.0.0.1:${(muda.address() as AddressInfo).port}/z`);
  if (antes === undefined) delete process.env.DATABASE_SSL;
  else process.env.DATABASE_SSL = antes;
  try {
    cuidarConexion(db, 1_000, 500);
    const error = await Promise.race([horaDeLaBase(db).then(() => null, (e: unknown) => e), esperar(5_000).then(() => 'sigue esperando')]);
    expect(error).toBeInstanceOf(Error);
    expect(seCortoLaConexion(error)).toBe(true);
  } finally {
    for (const x of enlaces) x.destroy();
    await new Promise((ok) => muda.close(ok));
    await closeDb(db);
  }
});

it('a Conekta se le pregunta con la hora de la base: con el reloj de la computadora adelantado, un formulario que vence mañana no cuenta como vencido', async () => {
  const c = await compraDePrueba(ctx.db, { studentId: 'alta-a-medias', now: AHORA, pendiente: null });
  const [p] = await ctx.db.insert(payment).values({ saleId: c.saleId, method: 'en_linea', amountCents: c.totalCents, status: 'vencido', closedAt: AHORA, provider: 'conekta', providerRef: 'ord_1', createdAt: AHORA }).returning();
  const orden = {
    id: 'ord_1', livemode: false, currency: 'MXN', amount: c.totalCents, amount_refunded: 0, payment_status: 'expired', metadata: { pago_id: p.id },
    charges: { has_more: false, data: [] }, checkout: { status: 'Expired', expires_at: Math.floor(Date.now() / 1000) + 86_400 },
  };
  const dir = await mkdtemp(path.join(os.tmpdir(), 'luma-limpia-reloj-'));
  try {
    // La computadora va tres días adelante, y Conekta contesta desde aquí, sin red.
    await writeFile(
      path.join(dir, 'reloj.cjs'),
      `const Real = Date; const corrido = 3 * 86400000;
class Corrida extends Real { constructor(...a) { if (a.length === 0) super(Real.now() + corrido); else super(...a); } static now() { return Real.now() + corrido; } }
globalThis.Date = Corrida;
const orden = ${JSON.stringify(orden)};
globalThis.fetch = async (u) => Response.json(String(u).includes('external_reference') ? { has_more: false, data: [orden] } : orden);`,
    );
    const r = await comando(ctx.url, ['--pago-de-prueba', p.id], undefined, { ...entornoConekta(llavesAvisoDePrueba().publica), NODE_OPTIONS: `--require ${path.join(dir, 'reloj.cjs').replace(/\\/g, '/')}` });
    expect(r.stderr).toMatch(/todavía se podría pagar/);
    expect(r.code).toBe(1);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5 });
    await quitarVenta(c.saleId);
  }
}, 60_000);

/** Se quita a la fuerza: las pruebas que siguen cuentan con que no hay ningún pago de Conekta. */
async function quitarVenta(venta: string) {
  await ctx.db.transaction(async (tx) => {
    await tx.execute(sql`set local session_replication_role = replica`);
    for (const [tabla, columna] of [['payment', 'sale_id'], ['sale_line', 'sale_id'], ['sale', 'id']]) await tx.execute(sql`delete from ${sql.identifier(tabla)} where ${sql.identifier(columna)} = ${venta}`);
  });
}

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
