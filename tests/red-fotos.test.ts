import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { descifrar, abrir, ErrorClaro, VUELTAS } = require('../scripts/red-fotos.cjs');

// Lo mismo que openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -md sha256 -salt (scripts/red-empacar.sh).
function cifrarComoOpenssl(datos: Buffer, llave: string): Buffer {
  const sal = crypto.randomBytes(8);
  const d = crypto.pbkdf2Sync(llave, sal, VUELTAS, 48, 'sha256');
  const c = crypto.createCipheriv('aes-256-cbc', d.subarray(0, 32), d.subarray(32, 48));
  return Buffer.concat([Buffer.from('Salted__'), sal, c.update(datos), c.final()]);
}

const tarDePrueba = Buffer.from('un tar cualquiera, para la prueba');
const llave = 'llave-de-prueba-0123456789abcdef';

describe('red-fotos: descifrar el paquete de la red', () => {
  it('con la llave buena sale el tar.gz tal cual', () => {
    const gz = zlib.gzipSync(tarDePrueba);
    const enc = cifrarComoOpenssl(gz, llave);
    expect(descifrar(enc, llave).equals(gz)).toBe(true);
    expect(abrir(enc, llave).equals(tarDePrueba)).toBe(true);
  });

  it('con otra llave o sin cifrar falla con un mensaje claro', () => {
    const enc = cifrarComoOpenssl(zlib.gzipSync(tarDePrueba), llave);
    for (let i = 0; i < 20; i++) expect(() => abrir(enc, `otra-${i}`)).toThrow(ErrorClaro);
    expect(() => descifrar(zlib.gzipSync(tarDePrueba), llave)).toThrow(/Salted__/);
  });

  const hayOpenssl = spawnSync('openssl', ['version']).status === 0;
  it.skipIf(!hayOpenssl)('abre lo que cifra openssl con el comando de red-empacar.sh', () => {
    const gz = zlib.gzipSync(tarDePrueba);
    const r = spawnSync('openssl', ['enc', '-aes-256-cbc', '-pbkdf2', '-iter', '200000', '-md', 'sha256', '-salt', '-pass', 'env:LLAVE'], {
      input: gz,
      env: { ...process.env, LLAVE: llave },
    });
    expect(r.status).toBe(0);
    expect(abrir(r.stdout, llave).equals(tarDePrueba)).toBe(true);
  });
});
