import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, '..', 'src', 'app', 'globals.css'), 'utf8');
const menosMovimiento = css.slice(css.indexOf('@media (prefers-reduced-motion'));

describe('efectos comunes del panel (paso 4)', () => {
  it('la entrada de pantalla es la del dibujo: luma-entra (3.1), .25 s y 50 ms entre piezas', () => {
    expect(css).not.toMatch(/@keyframes luma-rise/);
    expect(css).toMatch(/\.rise\s*\{\s*animation:\s*luma-entra 0\.25s var\(--e-ui\) both;\s*animation-delay:\s*calc\(var\(--i, 0\) \* 50ms\);\s*\}/);
  });
  it('el error se mece una vez', () => {
    // [\s\S]*? y no [^}]*: el 0%, 100% de antes del 30% ya cierra su propia llave.
    expect(css).toMatch(/@keyframes luma-mece\s*\{[\s\S]*?30%\s*\{\s*transform:\s*translateX\(-0\.3125rem\);/);
    expect(css).toMatch(/\.mece\s*\{\s*animation:\s*luma-mece 0\.25s var\(--e-ui\);\s*\}/);
  });
  it('con menos movimiento nada se mece', () => {
    expect(menosMovimiento).toMatch(/\.mece\s*\{\s*animation:\s*none;\s*\}/);
  });
  it('ya no queda el temblor viejo; el esqueleto de «cargando» se queda (lo usa la 5.19)', () => {
    expect(css).not.toMatch(/luma-shake|\.shake\b/);
    expect(css).toMatch(/\.luma-skel\s*\{/);
  });
});
