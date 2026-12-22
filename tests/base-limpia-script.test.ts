import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, type AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, createDb } from '@/db';
import { runMigrations } from '@/db/migrate';
import { classSession, student } from '@/db/schema';
import { NOMBRE_ALUMNA, baseConPruebas, cuenta } from './helpers/base-limpia';
import { avisoGuardadoDePrueba } from './helpers/dinero';
import { writeState } from '@/lib/system-state';

/** La consola de `base:limpia`, contra una base PGlite en una carpeta temporal. Ninguna corre contra otra base. */

const RAIZ = path.resolve(__dirname, '..');
const TSX = path.join(RAIZ, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const NO_ES_LOCAL = 'La base no es local: agrega --produccion si de verdad es la de producción.';
type Salida = { code: number | null; stdout: string; stderr: string };

function correr(args: string[], env: Record<string, string> = {}, entrada = ''): Promise<Salida> {
  const base = { ...process.env };
  for (const k of Object.keys(base)) if (/^(DATABASE_|USAR_URL_PUBLICA|CONEKTA_|PAYMENTS_|PAGOS_)/.test(k)) delete base[k];
  return new Promise((resolve, reject) => {
    const hijo = spawn(process.execPath, [TSX, path.join('scripts', 'base-limpia.ts'), ...args], { cwd: RAIZ, env: { ...base, ...env } });
    let stdout = '';
    let stderr = '';
    hijo.stdout.on('data', (d: Buffer) => (stdout += d.toString()));
    hijo.stderr.on('data', (d: Buffer) => (stderr += d.toString()));
    hijo.on('error', reject);
    hijo.on('close', (code) => resolve({ code, stdout, stderr }));
    hijo.stdin.end(entrada);
  });
}

let dir = '';
let env: Record<string, string> = {};
let correo = '';
beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'luma-limpia-'));
  const url = `pglite:${path.join(dir, 'base')}`;
  env = { DATABASE_URL: url };
  const db = createDb(url);
  await runMigrations(db, url);
  const e = await baseConPruebas(db);
  correo = (await db.select().from(student).where(eq(student.id, e.ana)))[0].email;
  // El comando usa la hora de hoy: una clase pasada y otra futura, para siempre.
  await db.update(classSession).set({ startsAt: new Date('2020-01-01T13:00:00Z') }).where(eq(classSession.id, e.pasada));
  await db.update(classSession).set({ startsAt: new Date('2090-01-01T13:00:00Z') }).where(eq(classSession.id, e.futura));
  await avisoGuardadoDePrueba(db, { proveedor: 'conekta', tipo: 'otro', raw: { type: 'webhook_ping' }, processedAt: new Date(), result: 'no_cuadra' });
  await writeState(db, 'muestra.borradas', { huella: { correos: ['a'], celulares: ['b', 'c'] } });
  await closeDb(db);
}, 120_000);
afterAll(() => rm(dir, { recursive: true, force: true, maxRetries: 5 }));

describe('pnpm base:limpia', () => {
  it('--help sale con 0 y enseña las opciones', async () => {
    const r = await correr(['--help']);
    expect(r.code).toBe(0);
    for (const o of ['--aplicar', '--codigo', '--conservar', '--pago-de-prueba', '--aviso-de-prueba', '--otra-vez', '--produccion']) expect(r.stdout).toContain(o);
    expect(r.stdout).toMatch(/nunca[^.]*túnel[^.]*localhost/i);
  });

  it.each([[['--produccion']], [['--produccion', '--aplicar', '--codigo', 'x']]])('con %j y la base de esta computadora se niega: no limpia la que no era', async (args) => {
    const r = await correr(args, env, 'SI\n');
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('--produccion');
    expect(r.stderr).toContain('No se cambió nada.');
    expect(r.stdout).toBe('');
  });

  it.each([[[]], [['--aplicar', '--codigo', 'x']]])('si la base no es local, %j se niega sin --produccion y sin abrir conexión', async (args) => {
    let conexiones = 0;
    const servidor = createServer((s) => {
      conexiones++;
      s.destroy();
    });
    await new Promise<void>((ok) => servidor.listen(0, 'localhost', ok));
    const { port } = servidor.address() as AddressInfo;
    try {
      const r = await correr(args, { USAR_URL_PUBLICA: '1', DATABASE_PUBLIC_URL: `postgres://x:y@localhost:${port}/z` }, 'SI\n');
      expect(r.code).toBe(1);
      expect(r.stderr.trim()).toBe(NO_ES_LOCAL);
      expect(conexiones).toBe(0);
    } finally {
      await new Promise((ok) => servidor.close(ok));
    }
  });

  it.each([
    [['--aplicar'], 'Falta --codigo'],
    [['--codigo', 'x'], '--codigo va junto con --aplicar'],
    [['--borrar'], 'no se conoce'],
    [['--conservar', ' '], 'sin correo'],
    [['--pago-de-prueba', ' '], 'sin id'],
    [['--aviso-de-prueba', ' '], 'Hay un --aviso-de-prueba sin id'],
  ])('%j se niega antes de leer', async (args, texto) => {
    const r = await correr(args, env);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain(texto);
  });

  it('seco, sin confirmar, y aplicar: borra solo al final, y nunca escribe un nombre ni un correo de alumna', async () => {
    const cuantas = async () => {
      const db = createDb(env.DATABASE_URL);
      const n = await cuenta(db, 'student');
      await closeDb(db);
      return n;
    };
    const seco = await correr([], env);
    expect(seco.stderr).toBe('');
    expect(seco.code).toBe(0);
    expect(seco.stdout).toContain('Alumnas: 2');
    expect(seco.stdout).toMatch(/SE VA:[\s\S]*Marcas de «ya tomó la clase muestra» de cuentas de prueba borradas: 1 de correo y 2 de celular[\s\S]*SE QUEDA:/);
    expect(seco.stdout).toContain('Avisos de la pasarela: 2 (1 aviso de prueba del webhook)');
    expect(seco.stdout).toMatch(/Hora de la base: .+ de Cancún/);
    expect(seco.stdout).toMatch(/DINERO QUE SE VA[\s\S]*Efectivo: \$\d+\.\d{2}/);
    expect(seco.stdout).toContain('No se cambió nada');
    const codigo = /Código: ([0-9a-f]{12})/.exec(seco.stdout)![1];

    const malo = await correr(['--aplicar', '--codigo', 'aaaaaaaaaaaa'], env, 'SI\n');
    expect(malo.code).toBe(1);
    expect(malo.stderr).toContain('No se cambió nada.');
    const no = await correr(['--aplicar', '--codigo', codigo], env, 'si\n');
    expect(no.code).toBe(1);
    expect(no.stderr).toContain('No se cambió nada.');
    const falta = await correr(['--conservar', 'nadie@correo.mx'], env);
    expect(falta.code).toBe(1);
    expect(falta.stdout + falta.stderr).not.toContain('nadie');
    // Sin llaves de Conekta en este ambiente, nombrar un aviso llega a la limpieza y se niega.
    const aviso = await correr(['--aviso-de-prueba', 'ev-no-esta', '--aviso-de-prueba', 'ev-tampoco'], env);
    expect(aviso.code).toBe(1);
    expect(aviso.stderr).toContain('ev-no-esta: ese --aviso-de-prueba no es un aviso de esta base');
    expect(aviso.stderr).toContain('ev-tampoco');
    expect(await cuantas()).toBe(2);

    const listo = await correr(['--aplicar', '--codigo', codigo], env, 'SI\n');
    expect(listo.stderr).toBe('');
    expect(listo.code).toBe(0);
    expect(listo.stdout).toContain('Listo: la base quedó limpia');
    expect(await cuantas()).toBe(0);

    expect(seco.stdout).not.toContain('ya se hizo');
    // El seco de después dice que ya se hizo y cuándo: es con lo que se sabe si alcanzó a guardarse tras un corte.
    const hecha = await correr([], env);
    expect(hecha.code).toBe(0);
    expect(hecha.stdout).toMatch(/La limpieza ya se hizo el \S+ \d+ \S+, \d{1,2}:\d{2} [AP]M/);

    // Ya hecha, y entró una alumna de confianza: sin --otra-vez no; con él, enseña cuántas y SI no alcanza.
    const db = createDb(env.DATABASE_URL);
    await db.insert(student).values({ id: 'de-confianza', name: NOMBRE_ALUMNA, email: correo });
    await closeDb(db);
    const otra = await correr(['--aplicar', '--codigo', codigo], env, 'SI\n');
    expect(otra.code).toBe(1);
    expect(otra.stderr).toContain('1 alumna, 0 ventas, 0 reservas');
    const segundo = await correr(['--otra-vez'], env);
    expect(segundo.code).toBe(0);
    expect(segundo.stdout).toContain('1 alumna, 0 ventas, 0 reservas');
    expect(segundo.stdout).toMatch(/hora de su alta[\s\S]*\d{1,2}:\d{2} [AP]M/i);
    const nuevo = /Código: ([0-9a-f]{12})/.exec(segundo.stdout)![1];
    const conSi = await correr(['--otra-vez', '--aplicar', '--codigo', nuevo], env, 'SI\n');
    expect(conSi.code).toBe(1);
    expect(await cuantas()).toBe(1);
    const conFrase = await correr(['--otra-vez', '--aplicar', '--codigo', nuevo], env, 'BORRAR DE NUEVO\n');
    expect(conFrase.stderr).toBe('');
    expect(conFrase.stdout).toContain('1 alumna, 0 ventas, 0 reservas');
    expect(await cuantas()).toBe(0);

    const todo = [seco, malo, no, listo, otra, segundo, conSi, conFrase].map((r) => r.stdout + r.stderr).join('\n');
    expect(todo).not.toContain(NOMBRE_ALUMNA.split(' ')[0]);
    expect(todo).not.toContain('Bea');
    expect(todo).not.toContain(correo);
    expect(todo).not.toContain('@');
  }, 180_000);
});
