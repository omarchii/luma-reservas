import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { descifrar, abrir, abrirEn, ErrorClaro, VUELTAS } = require('../scripts/red-fotos.cjs');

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

  // Un tar armado a mano (ustar): tipo «0» archivo, «5» carpeta, «1» enlace duro, «2» enlace simbólico.
  function entradaTar(nombre: string, tipo: string, contenido = '', enlace = ''): Buffer {
    const cabeza = Buffer.alloc(512);
    const datos = Buffer.from(contenido);
    const campo = (texto: string, desde: number, largo: number) => cabeza.write(texto.slice(0, largo), desde, 'latin1');
    campo(nombre, 0, 100);
    campo(tipo === '5' ? '0000755\0' : '0000644\0', 100, 8);
    campo('0000000\0', 108, 8);
    campo('0000000\0', 116, 8);
    campo(`${datos.length.toString(8).padStart(11, '0')}\0`, 124, 12);
    campo('15000000000\0', 136, 12);
    campo('        ', 148, 8);
    campo(tipo, 156, 1);
    campo(enlace, 157, 100);
    campo('ustar\0', 257, 6);
    campo('00', 263, 2);
    let suma = 0;
    for (const b of cabeza) suma += b;
    campo(`${suma.toString(8).padStart(6, '0')}\0 `, 148, 8);
    const relleno = Buffer.alloc((512 - (datos.length % 512)) % 512);
    return Buffer.concat([cabeza, datos, relleno]);
  }
  const armarTar = (...entradas: Buffer[]) => Buffer.concat([...entradas, Buffer.alloc(1024)]);
  const hayTar = spawnSync('tar', ['--version']).status === 0;

  it.skipIf(!hayTar)('desempaca archivos y carpetas, y rechaza enlaces simbólicos o duros sin dejar nada', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'red-fotos-prueba-'));
    try {
      const paquete = (nombre: string, tarClaro: Buffer) => {
        const ruta = path.join(tmp, `${nombre}.enc`);
        fs.writeFileSync(ruta, cifrarComoOpenssl(zlib.gzipSync(tarClaro), llave));
        return ruta;
      };
      const bueno = armarTar(entradaTar('nuevo/', '5'), entradaTar('nuevo/a.png', '0', 'png'), entradaTar('resumen.txt', '0', 'hola'));
      expect(abrirEn(paquete('bueno', bueno), llave, path.join(tmp, 'bueno'))).toBe(1);
      expect(fs.readFileSync(path.join(tmp, 'bueno', 'resumen.txt'), 'utf8')).toBe('hola');

      const simbolico = armarTar(entradaTar('resumen.txt', '0', 'hola'), entradaTar('nuevo', '2', '', '../../fuera'));
      expect(() => abrirEn(paquete('simbolico', simbolico), llave, path.join(tmp, 'simbolico'))).toThrow(/no es archivo ni carpeta/);
      expect(fs.existsSync(path.join(tmp, 'simbolico'))).toBe(false);

      const duro = armarTar(entradaTar('resumen.txt', '0', 'hola'), entradaTar('otro.txt', '1', '', 'resumen.txt'));
      expect(() => abrirEn(paquete('duro', duro), llave, path.join(tmp, 'duro'))).toThrow(/no es archivo ni carpeta/);
      expect(fs.existsSync(path.join(tmp, 'duro'))).toBe(false);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
