import { spawn } from 'node:child_process';
import { createServer, type AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { laBase } from '../scripts/acuity-comun';

/**
 * Prueba de humo de los comandos del importador (plan, T10 paso 1): cada uno enseña su ayuda, y `acuity:aplicar` se
 * niega contra una base que no es local si falta `--produccion`, **antes de conectarse**. Ninguna corre contra una base:
 * las URLs son falsas y van solo al proceso hijo.
 */

const RAIZ = path.resolve(__dirname, '..');
const TSX = path.join(RAIZ, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const NO_ES_LOCAL = 'La base no es local: agrega --produccion si de verdad es la de producción.';

type Salida = { code: number | null; stdout: string; stderr: string };

/** Corre `scripts/<script>` con tsx. El entorno del hijo no hereda ninguna URL de base: solo las que se le pasen. */
function correr(script: string, args: string[], env: Record<string, string> = {}): Promise<Salida> {
  const base = { ...process.env };
  for (const k of ['DATABASE_URL', 'DATABASE_PUBLIC_URL', 'USAR_URL_PUBLICA', 'DATABASE_SSL']) delete base[k];
  return new Promise((resolve, reject) => {
    const hijo = spawn(process.execPath, [TSX, path.join('scripts', script), ...args], { cwd: RAIZ, env: { ...base, ...env } });
    let stdout = '';
    let stderr = '';
    hijo.stdout.on('data', (d: Buffer) => (stdout += d.toString()));
    hijo.stderr.on('data', (d: Buffer) => (stderr += d.toString()));
    hijo.on('error', reject);
    hijo.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

const datos = path.join(os.tmpdir(), 'acuity-humo-no-existe');
const argsAplicar = ['--datos', datos, '--corte', '2026-12-30', '--plan', 'a'.repeat(64)];

describe('comandos de Acuity (T10)', () => {
  it.each(['acuity-seco.ts', 'acuity-aplicar.ts', 'acuity-cuadre.ts', 'acuity-comparar.ts'])('%s --help sale con 0', async (script) => {
    const r = await correr(script, ['--help']);
    expect(r.stderr).toBe('');
    expect(r.code).toBe(0);
    expect(r.stdout).toMatch(/^Uso: pnpm acuity:/);
  });

  it('aplicar contra una base que no es local, sin --produccion, se niega sin conectarse', async () => {
    const r = await correr('acuity-aplicar.ts', argsAplicar, { DATABASE_URL: 'postgres://x:y@db.ejemplo.invalid/z' });
    expect(r.code).toBe(1);
    expect(r.stderr.trim()).toBe(NO_ES_LOCAL);
    // Si hubiera intentado conectarse, el nombre falso no se resolvería (ENOTFOUND / getaddrinfo).
    expect(r.stderr + r.stdout).not.toMatch(/ENOTFOUND|getaddrinfo|ECONNREFUSED/);
  });

  it('con USAR_URL_PUBLICA=1 también se niega sin --produccion, aunque el host diga localhost, y no abre conexión', async () => {
    // Un puerto local que escucha: si el script intentara conectarse, aquí se contaría.
    let conexiones = 0;
    const servidor = createServer((s) => {
      conexiones++;
      s.destroy();
    });
    await new Promise<void>((ok) => servidor.listen(0, '127.0.0.1', ok));
    const { port } = servidor.address() as AddressInfo;
    try {
      const r = await correr('acuity-aplicar.ts', argsAplicar, { USAR_URL_PUBLICA: '1', DATABASE_PUBLIC_URL: `postgres://x:y@localhost:${port}/z` });
      expect(r.code).toBe(1);
      expect(r.stderr.trim()).toBe(NO_ES_LOCAL);
      await new Promise((ok) => setTimeout(ok, 100));
      expect(conexiones).toBe(0);
    } finally {
      await new Promise((ok) => servidor.close(ok));
    }
  });

  it('aplicar sin --plan se niega antes de mirar la base', async () => {
    const r = await correr('acuity-aplicar.ts', ['--datos', datos, '--corte', '2026-12-30'], { DATABASE_URL: 'postgres://x:y@db.ejemplo.invalid/z' });
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('Falta --plan');
  });
});

describe('laBase: qué base es, sin conectarse', () => {
  it('el nombre lleva host, puerto y base, nunca el usuario ni la contraseña', () => {
    const b = laBase({ DATABASE_URL: 'postgres://usuaria:secreto@db.ejemplo.invalid:5432/luma' });
    expect(b).toEqual({ local: false, nombre: 'db.ejemplo.invalid:5432/luma' });
    expect(b.nombre).not.toMatch(/secreto|usuaria/);
  });

  it('localhost, 127.0.0.1 y PGlite son locales; con USAR_URL_PUBLICA=1 ninguna lo es', () => {
    expect(laBase({ DATABASE_URL: 'postgres://x:y@localhost:5433/luma' }).local).toBe(true);
    expect(laBase({ DATABASE_URL: 'postgres://x:y@127.0.0.1/luma' }).local).toBe(true);
    expect(laBase({ DATABASE_URL: 'pglite:memory' }).local).toBe(true);
    expect(laBase({ DATABASE_URL: 'postgres://x:y@localhost/luma', USAR_URL_PUBLICA: '1' }).local).toBe(false);
  });

  it('una dirección que no se puede leer no es local y no se imprime', () => {
    expect(laBase({ DATABASE_URL: 'esto no es una url :secreto@' })).toEqual({ local: false, nombre: '(una dirección que no se pudo leer)' });
  });
});
