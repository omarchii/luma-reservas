import { spawn } from 'node:child_process';
import { createServer, type AddressInfo } from 'node:net';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/** El comando `pnpm alumna:borrar`: su ayuda y lo que revisa antes de conectarse. Ninguna prueba llega a una base. */

const RAIZ = path.resolve(__dirname, '..');
const TSX = path.join(RAIZ, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const NO_ES_LOCAL = 'La base no es local: agrega --produccion si de verdad es la de producción.';

function correr(args: string[], env: Record<string, string> = {}): Promise<{ code: number | null; stdout: string; stderr: string }> {
  const base = { ...process.env };
  for (const k of ['DATABASE_URL', 'DATABASE_PUBLIC_URL', 'USAR_URL_PUBLICA', 'DATABASE_SSL']) delete base[k];
  return new Promise((resolve, reject) => {
    const hijo = spawn(process.execPath, [TSX, path.join('scripts', 'alumna-borrar.ts'), ...args], { cwd: RAIZ, env: { ...base, ...env } });
    let stdout = '';
    let stderr = '';
    hijo.stdout.on('data', (d: Buffer) => (stdout += d.toString()));
    hijo.stderr.on('data', (d: Buffer) => (stderr += d.toString()));
    hijo.on('error', reject);
    hijo.on('close', (code) => resolve({ code, stdout, stderr }));
    hijo.stdin.end('SI\n');
  });
}
const AJENA = { DATABASE_URL: 'postgres://x:y@db.ejemplo.invalid/z' };
const APLICAR = ['--correo', 'ana@ejemplo.mx', '--aplicar', '--codigo', 'abc'];

describe('pnpm alumna:borrar', () => {
  it('--help sale con 0', async () => {
    const r = await correr(['--help']);
    expect(r).toMatchObject({ code: 0, stderr: '' });
    expect(r.stdout).toMatch(/^Uso: pnpm alumna:borrar --correo/);
  });

  it.each([
    ['sin --correo', [], 'Falta --correo.'],
    ['--aplicar sin --codigo', ['--correo', 'ana@ejemplo.mx', '--aplicar'], 'Falta --codigo'],
    ['--codigo sin --aplicar', ['--correo', 'ana@ejemplo.mx', '--codigo', 'abc'], 'falta --aplicar'],
    ['una opción que no existe', ['--correo', 'ana@ejemplo.mx', '--borrar-todo'], 'No entendí las opciones.'],
  ])('%s se niega', async (_, args, mensaje) => {
    const r = await correr(args, AJENA);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain(mensaje);
  });

  it.each([['el seco', APLICAR.slice(0, 2)], ['aplicar', APLICAR]])('%s contra una base que no es local, sin --produccion, se niega sin conectarse', async (_, args) => {
    const r = await correr(args, AJENA);
    expect(r.code).toBe(1);
    expect(r.stderr.trim()).toBe(NO_ES_LOCAL);
  });

  it('con USAR_URL_PUBLICA=1 también, aunque el host diga localhost, y no abre conexión', async () => {
    let conexiones = 0;
    const servidor = createServer((s) => {
      conexiones++;
      s.destroy();
    });
    await new Promise<void>((ok) => servidor.listen(0, '127.0.0.1', ok));
    const { port } = servidor.address() as AddressInfo;
    try {
      const url = `postgres://x:y@localhost:${port}/z`;
      const r = await correr(APLICAR, { USAR_URL_PUBLICA: '1', DATABASE_PUBLIC_URL: url });
      expect(r.stderr.trim()).toBe(NO_ES_LOCAL);
      expect(conexiones).toBe(0);
      // La misma dirección como base local sí llega a conectarse: la cuenta de arriba puede fallar. Y del error no imprime la consulta.
      const local = await correr(APLICAR, { DATABASE_URL: url });
      expect(local.code).toBe(1);
      expect(conexiones).toBeGreaterThan(0);
      expect(local.stderr).toContain('no se borró nada');
      expect(local.stderr + local.stdout).not.toContain('ana@ejemplo.mx');
    } finally {
      await new Promise((ok) => servidor.close(ok));
    }
  });
});
