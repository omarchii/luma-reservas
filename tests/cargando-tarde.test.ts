import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Falla 6 de la primera crítica del panel (2026-12-15, aprobado en ELECCIONES-CRITICA-1 §1): lo de cargando sale solo si la
// espera pasa de unos 300 ms. Antes de eso no se ve nada; si llega antes, nunca se vio.
const css = readFileSync('src/app/globals.css', 'utf8');

function loadings(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? loadings(p) : n === 'loading.tsx' ? [p] : [];
  });
}

describe('cargando, solo después de 300 ms', () => {
  it('globals.css esconde lo de cargando 300 ms, también con movimiento reducido', () => {
    expect(css).toMatch(/@keyframes luma-tarde\s*\{\s*from\s*\{\s*visibility:\s*hidden;?\s*\}\s*\}/);
    expect(css).toMatch(/@utility cargando-tarde\s*\{\s*animation:\s*luma-tarde 1ms 300ms backwards;?\s*\}/);
    // La regla de movimiento reducido pone `animation-delay: 0s !important` a todo: el umbral no es movimiento y se queda.
    const reducido = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reducido.slice(0, reducido.indexOf('\n}'))).toMatch(/\.cargando-tarde\s*\{\s*animation-delay:\s*300ms !important;?\s*\}/);
  });

  it.each(loadings('src/app/panel'))('%s lleva el umbral', (archivo) => {
    expect(readFileSync(archivo, 'utf8')).toContain('cargando-tarde');
  });

  it.each([
    ['src/app/panel/inicio/formas.tsx', 2], // FormaDelDia y FormaSeccion
    ['src/app/panel/inicio/forma-del-puesto.tsx', 1],
    ['src/app/panel/inicio/inicio-puesto.tsx', 1], // HuesosDeHacerAlgo
  ] as const)('las esperas del Inicio (%s) llevan el umbral', (archivo, veces) => {
    expect(readFileSync(archivo, 'utf8').split('cargando-tarde').length - 1).toBeGreaterThanOrEqual(veces);
  });
});
