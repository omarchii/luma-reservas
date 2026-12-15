import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { abrirEn } = require('../scripts/red-fotos.cjs');
const { archivosEn } = require('../scripts/trazas.cjs');

const EMPACAR = path.resolve(__dirname, '../scripts/trazas-empacar.sh');
const llave = 'llave-de-prueba-0123456789abcdef';
const hayHerramientas = ['bash', 'openssl', 'tar'].every((c) => spawnSync(c, ['--version']).status === 0 || spawnSync(c, ['version']).status === 0);

// scripts/trazas-empacar.sh (ci.yml y hora.yml) y su vuelta con pnpm trazas: solo entran las carpetas con traza,
// error-context o pasos, cifradas como las fotos de la Red; sin ninguna, no se empaca nada.
describe.skipIf(!hayHerramientas)('trazas: empacar y abrir las de una prueba que falló', () => {
  const empacar = (salida: string, resultados: string, salidaGh: string, conLlave = true) =>
    spawnSync('bash', [EMPACAR, salida, resultados], { encoding: 'utf8', env: { ...process.env, LLAVE: conLlave ? `${llave}\n` : '', GITHUB_OUTPUT: salidaGh } });

  it('empaca solo los intentos con traza o error, y se abren con la misma llave', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trazas-prueba-'));
    try {
      const r = path.join(tmp, 'test-results');
      const archivo = (ruta: string, texto: string) => {
        fs.mkdirSync(path.dirname(path.join(r, ruta)), { recursive: true });
        fs.writeFileSync(path.join(r, ruta), texto);
      };
      archivo('falla-alumna-telefono/trace.zip', 'primer intento');
      archivo('falla-alumna-telefono/error-context.md', '# el error');
      archivo('falla-alumna-telefono-retry1/trace.zip', 'reintento');
      archivo('pasos/reservar-alumna-445-alumna-telefono-intento1.txt', 'SIN TERMINAR');
      archivo('pasa-con-su-foto/captura.png', 'de una prueba que pasó');
      archivo('.last-run.json', '{}');
      const gh = path.join(tmp, 'gh.txt');
      const enc = path.join(tmp, 'trazas.enc');
      const e = empacar(enc, r, gh);
      expect(e.status, e.stderr).toBe(0);
      expect(fs.readFileSync(gh, 'utf8')).toBe('hay=1\ntrazas=2\n');
      expect(fs.readFileSync(enc).subarray(0, 8).toString()).toBe('Salted__');

      const destino = path.join(tmp, 'abierto');
      abrirEn(enc, llave, destino);
      const { trazas, pasos } = archivosEn(destino);
      const relativas = (l: string[]) => l.map((t) => path.relative(destino, t).replace(/\\/g, '/'));
      expect(relativas(trazas)).toEqual(['falla-alumna-telefono-retry1/trace.zip', 'falla-alumna-telefono/trace.zip']);
      expect(relativas(pasos)).toEqual(['pasos/reservar-alumna-445-alumna-telefono-intento1.txt']);
      expect(fs.readFileSync(path.join(destino, 'falla-alumna-telefono', 'error-context.md'), 'utf8')).toBe('# el error');
      expect(fs.existsSync(path.join(destino, 'pasa-con-su-foto'))).toBe(false);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('sin trazas no empaca nada, y sin llave tampoco (nunca sube sin cifrar)', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trazas-prueba-'));
    try {
      const r = path.join(tmp, 'test-results');
      fs.mkdirSync(path.join(r, 'pasa-con-su-foto'), { recursive: true });
      fs.writeFileSync(path.join(r, 'pasa-con-su-foto', 'captura.png'), 'png');
      const enc = path.join(tmp, 'trazas.enc');
      const sin = empacar(enc, r, path.join(tmp, 'gh1.txt'));
      expect(sin.status).toBe(0);
      expect(fs.readFileSync(path.join(tmp, 'gh1.txt'), 'utf8')).toBe('hay=0\ntrazas=0\n');
      expect(fs.existsSync(enc)).toBe(false);

      // Una carpeta de resultados que no existe (el paso de instalar falló antes de las pruebas): tampoco.
      expect(empacar(enc, path.join(tmp, 'no-existe'), path.join(tmp, 'gh2.txt')).status).toBe(0);
      expect(fs.existsSync(enc)).toBe(false);

      fs.writeFileSync(path.join(r, 'pasa-con-su-foto', 'trace.zip'), 'traza');
      const sinLlave = empacar(enc, r, path.join(tmp, 'gh3.txt'), false);
      expect(sinLlave.status).toBe(0);
      expect(sinLlave.stdout).toMatch(/falta el secreto RED_FOTOS_LLAVE/);
      expect(fs.readFileSync(path.join(tmp, 'gh3.txt'), 'utf8')).toBe('hay=0\ntrazas=0\n');
      expect(fs.existsSync(enc)).toBe(false);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
