import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Lo que queda por vestir después del paso 5 de la base compartida: solo el Inicio, que quita sus renglones cuando se
// vista. La alumna y los correos no cuentan.
const SRC = join(__dirname, '..', 'src');
const archivos = (readdirSync(SRC, { recursive: true }) as string[])
  .map((f) => f.replaceAll('\\', '/'))
  .filter((f) => /\.(tsx?|css)$/.test(f))
  .filter((f) => !/(^|\/)alumna\//.test(f) && !f.startsWith('lib/email/'));
const con = (re: RegExp) => archivos.filter((f) => re.test(readFileSync(join(SRC, f), 'utf8')));

/** El tinte y lo hundido, solo para lo elegido u ocupado (decisión 8): estas pantallas todavía lo usan para otra cosa. */
const TINTE_PENDIENTE = ['app/panel/inicio/atajos.tsx', 'app/panel/inicio/mi-perfil.tsx', 'app/panel/inicio/secciones.tsx'];

describe('limpieza del kit del panel (base compartida, pasos 4 y 5)', () => {
  it('el tinte y lo hundido solo quedan donde falta vestir', () => {
    expect(con(/\bbg-(tint|sunk)\b/).filter((f) => !TINTE_PENDIENTE.includes(f))).toEqual([]);
  });
  it('sin #fffdf8 a mano (decisión 18): la letra sobre tierra va en marfil y los fondos en blanco', () => {
    expect(con(/#fffdf8|255,\s*253,\s*248/i)).toEqual([]);
  });
  it('aria-describedby se arma con describedBy, no a mano', () => {
    expect(con(/aria-describedby=\{\[[^\]]*\]\.filter\(Boolean\)\.join/)).toEqual([]);
  });
});
