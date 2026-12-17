import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/app/alumna/alumna.css', 'utf8');
const anchos = [...css.matchAll(/@media \(width >= (\d+)px\)\s*\{\s*:root:has\(\[data-alumna\]\)\s*\{\s*--g-ancho:\s*([\d.]+);\s*--g-letra:\s*([\d.]+);\s*\}\s*\}/g)].map((m) => ({ desde: +m[1], ancho: +m[2], letra: +m[3] }));
const altos = [...css.matchAll(/@media \(height < (\d+)px\)\s*\{\s*:root:has\(\[data-alumna\]\)\s*\{\s*--g-tope:\s*([\d.]+);\s*\}\s*\}/g)].map((m) => ({ hasta: +m[1], tope: +m[2] }));

/** `creceM` de mas-3e-m.js con letra ×1.15, en el escalón de cada ancho y alto (lo que hace el CSS). */
const p = (w: number) => Math.min(1, Math.max(0, (w - 1920) / 592));
function crece(w: number, h: number) {
  const a = [...anchos].reverse().find((x) => w >= x.desde) ?? { ancho: 1, letra: 1 };
  const t = altos.filter((x) => h < x.hasta).at(-1)?.tope ?? 1.5;
  const z = Math.min(a.letra, t);
  return { z, e: a.ancho / z, h: Math.max(1, Math.min(a.ancho, t) / z) };
}

describe('monitor grande (crítica 1, PC3; letra ×1.15 aprobada)', () => {
  it('cada escalón de ancho es la cuenta del dibujo en su orilla de abajo', () => {
    expect(anchos.map((x) => x.desde)).toEqual([2080, 2240, 2400, 2512]);
    for (const x of anchos) {
      expect(x.ancho, `ancho desde ${x.desde}`).toBeCloseTo(1 + 0.5 * p(x.desde), 4);
      expect(x.letra, `letra desde ${x.desde}`).toBeCloseTo(1 + 0.15 * p(x.desde), 4);
    }
  });

  it('cada escalón de alto: el tope es su orilla de abajo entre 800', () => {
    expect(altos.map((x) => x.hasta)).toEqual([1200, 1160, 1120, 1080, 1040, 1000, 960, 920, 880, 840]);
    for (const x of altos) expect(x.tope).toBeCloseTo(Math.max(1, (x.hasta - 40) / 800), 4);
  });

  it('los marcos del dibujo', () => {
    const m = crece(2512, 1328);
    expect(m.z).toBeCloseTo(1.15, 4);
    expect(1120 * m.e * m.z).toBeCloseTo(1680, 0);
    expect(1208 * m.e * m.z).toBeCloseTo(1812, 0);
    expect(16 * m.z).toBeCloseTo(18.4, 1);
    expect(36 * m.z).toBeCloseTo(41.4, 1);
    expect(44 * m.h * m.z).toBeCloseTo(66, 0);
    expect(520 * m.z).toBeCloseTo(598, 0);
    const n = crece(2240, 1180);
    expect(1120 * n.e * n.z).toBeCloseTo(1423, 0);
    expect(1208 * n.e * n.z).toBeCloseTo(1534.5, 0);
    expect(520 * n.z).toBeCloseTo(562, 0);
    for (const [w, h] of [[1920, 950], [1728, 990], [2079, 1328]]) expect(crece(w, h), `${w} × ${h}`).toEqual({ z: 1, e: 1, h: 1 });
    // Ancho y bajo: se ensancha sin alargarse.
    const b = crece(2512, 950);
    expect(b.z).toBeCloseTo(1.15, 4);
    expect(1120 * b.e * b.z).toBeCloseTo(1680, 0);
    expect(b.h).toBe(1);
  });

  it('el zoom va en el marco y en las ventanas desde 2080, y los altos de pantalla se dividen', () => {
    expect(css).toMatch(/--gz:\s*min\(var\(--g-letra\), var\(--g-tope\)\);/);
    expect(css).toMatch(/--a-alto:\s*calc\(100dvh \/ var\(--gz\)\);/);
    expect(css).toMatch(/@media \(width >= 2080px\)\s*\{\s*\[data-a-marco\]\s*\{\s*zoom:\s*var\(--gz\);\s*\}\s*\[data-a-ventana\]\s*\{\s*zoom:\s*var\(--gv\);\s*\}\s*\}/);
    const archivos = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? archivos(join(d, f)) : f.endsWith('.tsx') ? [join(d, f)] : []));
    const conDvh = [...archivos('src/components/alumna'), ...archivos('src/app/alumna')].filter((f) => /(?<![\w-])(min-h-dvh|h-dvh)\b/.test(readFileSync(f, 'utf8')));
    expect(conDvh, 'con zoom, 100dvh crece: va --a-alto').toEqual([]);
  });
});
