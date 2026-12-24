import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// El aviso «Listo» del panel en tableta (dibujo del 2026-12-24, 1798121430-3a78). Las medidas en pantalla las toma
// tests/e2e/piezas.spec.ts; aquí, lo que se rompería sin avisar al cambiar la pieza o la versión de sonner.
const pieza = readFileSync('src/components/ui/sonner.tsx', 'utf8');
const css = readFileSync('src/app/globals.css', 'utf8');
const sonner = readFileSync('node_modules/sonner/dist/styles.css', 'utf8');

describe('el aviso del panel, por ancho', () => {
  it('el tope: celular de orilla a orilla, tableta 120 por lado (en px), computadora sin el menú', () => {
    expect(pieza).toContain(
      '[--aviso-w:min(37.5rem,calc(100vw_-_2rem))] ventana:[--aviso-w:min(37.5rem,calc(100vw_-_240px))] lg:[--aviso-w:min(37.5rem,calc(100vw_-_31rem))]',
    );
  });
  it('desde 600 mide lo que su texto, al centro', () => {
    expect(pieza).toContain('ventana:!inset-x-0 ventana:!mx-auto ventana:!w-max ventana:!max-w-full');
  });
  it('a 600 exactos, donde sonner aún aplica su regla de celular, la lista va como desde 601', () => {
    // Si una versión nueva de sonner cambia su corte o su selector, la regla de globals.css se revisa.
    const celular = sonner.slice(sonner.indexOf('@media (max-width: 600px)'));
    expect(celular).toMatch(/^@media \(max-width: 600px\)[\s\S]*?\[data-sonner-toaster\]\[data-x-position='center'\]\s*\{[^}]*transform:\s*none/);
    const regla = css.match(/@media \(width >= 37\.5rem\) and \(max-width: 600px\) \{\s*\[data-sonner-toaster\]\[data-x-position='center'\]\[data-y-position='top'\] \{([^}]*)\}/)?.[1];
    expect(regla?.split(';').map((d) => d.trim()).filter(Boolean)).toEqual([
      'top: var(--offset-top)',
      'right: auto',
      'left: 50%',
      'width: var(--width)',
      'transform: translateX(-50%)',
    ]);
  });
});
