import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, '..', 'src', 'app', 'globals.css'), 'utf8');
const token = (name: string) => css.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1].trim();

describe('tokens LÜMA de la P3', () => {
  it('trae la paleta de la marca', () => {
    expect(token('bg')).toBe('#f9f3e8');
    expect(token('surface')).toBe('#fffdf8');
    expect(token('frame')).toBe('#efe7d6');
    expect(token('ink')).toBe('#2c2c2c');
    expect(token('em')).toBe('#9c5449');
    expect(token('em-photo')).toBe('#b2665a');
  });
  it('no trae los colores de la versión Libre', () => {
    expect(css).not.toMatch(/#1b4a3e|#f0b54a|data-color=libre/i);
  });
  it('tiene las tres curvas y las cinco duraciones', () => {
    for (const t of ['e-out', 'e-in', 'e-spring', 't-press', 't-fast', 't-base', 't-sheet', 't-slow']) expect(token(t)).toBeTruthy();
  });
  it('escala la letra por persona', () => {
    expect(css).toMatch(/\[data-letra="grande"\]/);
    expect(css).toMatch(/\[data-letra="mas-grande"\]/);
  });
  it('el texto atenuado no se vuelve una superficie', () => {
    expect(token('muted-ink')).toBe('#5b524a');
    expect(token('muted-foreground')).toBe('var(--muted-ink)');
    expect(token('muted')).toBe('var(--sunk)');
  });
  it('con movimiento reducido no queda nada invisible esperando', () => {
    const block = css.slice(css.indexOf('prefers-reduced-motion'));
    for (const s of ['.glow', '.luma-progress', 'animation-delay']) expect(block).toContain(s);
  });
  it('la fuente sobre foto sale de Fraunces', () => {
    expect(token('font-photo')).toContain('--font-fraunces');
  });
});
