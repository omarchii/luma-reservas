import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { afterAll, expect, inject, it, vi } from 'vitest';
import type { Db } from '@/db';
import * as schema from '@/db/schema';
import { aplicarPlan, ultimaFecha } from '@/lib/acuity/aplicar';
import { fotoDeLaBase } from '@/lib/acuity/foto';
import { ACUITY_DESCUENTA_AL_RESERVAR } from '@/lib/acuity/paquetes';
import { armarPlan, correosDeLosDatos } from '@/lib/acuity/plan';
import { sendReminders } from '@/lib/booking/clock';
import { ESCENA, EXPORTADO_EL, datosDeEscena, escenaAcuity } from './helpers/acuity';
import { at } from './helpers/booking';

/**
 * `acuity:cuadre` de verdad (proceso aparte, base PGlite en una carpeta temporal, datos inventados): los avisos del reloj
 * salen después de «Cuadra.», como dato, y no lo hacen fallar. Prueba que el comando le pasa `datos` a `cuadrar`.
 */

vi.mock('@/lib/email', () => ({ sendEmail: vi.fn(async () => {}) }));

const RAIZ = path.resolve(__dirname, '..');
const TSX = path.join(RAIZ, 'node_modules', 'tsx', 'dist', 'cli.mjs');
let dir = '';
afterAll(() => (dir ? rm(dir, { recursive: true, force: true }) : undefined));

function correr(args: string[], env: Record<string, string>): Promise<{ code: number | null; stdout: string; stderr: string }> {
  const base = { ...process.env };
  for (const k of ['DATABASE_URL', 'DATABASE_PUBLIC_URL', 'USAR_URL_PUBLICA', 'DATABASE_SSL']) delete base[k];
  return new Promise((resolve, reject) => {
    const hijo = spawn(process.execPath, [TSX, path.join('scripts', 'acuity-cuadre.ts'), ...args], { cwd: RAIZ, env: { ...base, ...env } });
    let stdout = '';
    let stderr = '';
    hijo.stdout.on('data', (d: Buffer) => (stdout += d.toString()));
    hijo.stderr.on('data', (d: Buffer) => (stderr += d.toString()));
    hijo.on('error', reject);
    hijo.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

it('el cuadre suelto dice «Cuadra.» y, aparte, los avisos del reloj como dato', async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'acuity-cuadre-'));
  const lista = new Blob([new Uint8Array(await readFile(inject('baseLista')))]);
  const client = await PGlite.create(path.join(dir, 'base'), { loadDataDir: lista });
  const db = drizzle({ client, schema }) as unknown as Db;
  let runId = '';
  try {
    await escenaAcuity(db);
    const datos = datosDeEscena();
    const foto = await fotoDeLaBase(db, correosDeLosDatos(datos), ESCENA.corte, ultimaFecha(datos, ESCENA.corte), ESCENA.ahora);
    const plan = armarPlan(datos, foto, { corte: ESCENA.corte, exportHora: EXPORTADO_EL, descuentaAlReservar: ACUITY_DESCUENTA_AL_RESERVAR });
    ({ runId } = await aplicarPlan(db, datos, { corte: ESCENA.corte, exportHora: EXPORTADO_EL, planHash: plan.hash, planSeco: plan }, ESCENA.ahora));
    // El recordatorio de la clase de A-1, una hora antes: un aviso del reloj a una importada.
    expect(await sendReminders(db, new Date(at('2027-01-04', '08:00').getTime() - 60 * 60_000))).toBeGreaterThan(0);
  } finally {
    await client.close();
  }

  const r = await correr(['--corrida', runId], { DATABASE_URL: `pglite:${path.join(dir, 'base')}` });
  expect(r.stderr).toBe('');
  expect(r.code).toBe(0);
  const renglones = r.stdout.trim().split(/\r?\n/);
  expect(renglones.slice(0, 2)).toEqual(['Cuadra.', 'Dato (no es falla):']);
  expect(renglones.slice(2).some((l) => /^- Alumna \S+: recibió \d+ avisos? del reloj \(.+\); no cuenta como uso de la app$/.test(l))).toBe(true);
}, 120_000);
