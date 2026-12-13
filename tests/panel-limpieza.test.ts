import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Todo el panel ya está vestido (base compartida, pasos 4 y 5, y el Inicio). La alumna y los correos no cuentan.
const SRC = join(__dirname, '..', 'src');
const archivos = (readdirSync(SRC, { recursive: true }) as string[])
  .map((f) => f.replaceAll('\\', '/'))
  .filter((f) => /\.(tsx?|css)$/.test(f))
  .filter((f) => !/(^|\/)alumna\//.test(f) && !f.startsWith('lib/email/'));
const con = (re: RegExp) => archivos.filter((f) => re.test(readFileSync(join(SRC, f), 'utf8')));

describe('limpieza del kit del panel (base compartida, pasos 4 y 5)', () => {
  it('el tinte y lo hundido, solo para lo elegido u ocupado (decisión 8): nadie los pone de fondo a mano', () => {
    expect(con(/\bbg-(tint|sunk)\b/)).toEqual([]);
  });
  it('sin #fffdf8 a mano (decisión 18): la letra sobre tierra va en marfil y los fondos en blanco', () => {
    expect(con(/#fffdf8|255,\s*253,\s*248/i)).toEqual([]);
  });
  it('aria-describedby se arma con describedBy, no a mano', () => {
    expect(con(/aria-describedby=\{\[[^\]]*\]\.filter\(Boolean\)\.join/)).toEqual([]);
  });
});
