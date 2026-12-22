import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/app/alumna/alumna.css', 'utf8');
/** Los papeles del celular (crítica 1, C7; DIBUJO-m §5): chica de 360 a 400, grande desde 430, en medio sin salto. */
const TABLA: Record<string, [number, number, number, number]> = {
  txt: [16, 16.1, 16.4, 17],
  h1: [27, 27.2, 28.2, 30],
  fecha: [24, 24.2, 25.2, 27],
  h2: [22, 22.1, 22.8, 24],
  h3: [18, 18.1, 18.8, 20],
  hora: [26, 26.3, 27.6, 30],
  precio: [22, 22.1, 22.8, 24],
};

function clamps(): Map<string, (vw: number) => number> {
  const bloque = css.match(/@media \(width < 430px\)\s*\{\s*:root:has\(\[data-alumna\]\)\s*\{([^}]*)\}/)?.[1] ?? '';
  const out = new Map<string, (vw: number) => number>();
  for (const m of bloque.matchAll(/--a-l-(\w+):\s*clamp\((\d+)px,\s*\2px \+ \(100vw - 400px\) \* (\d+) \/ 30,\s*(\d+)px\);/g)) {
    const [chica, paso, grande] = [+m[2], +m[3], +m[4]];
    expect(grande - chica, `--a-l-${m[1]}: el paso es grande − chica`).toBe(paso);
    out.set(m[1], (vw) => Math.min(grande, Math.max(chica, chica + ((vw - 400) * paso) / 30)));
  }
  return out;
}

describe('la letra del celular (crítica 1, C7)', () => {
  it('cada papel, a 360, 400, 402, 412 y 430, como la tabla de DIBUJO-m', () => {
    const c = clamps();
    expect([...c.keys()].sort()).toEqual(Object.keys(TABLA).sort());
    for (const [k, [chica, a402, a412, grande]] of Object.entries(TABLA)) {
      const f = c.get(k)!;
      expect(f(360), k).toBe(chica);
      expect(f(400), k).toBe(chica);
      expect(f(402), k).toBeCloseTo(a402, 1);
      expect(f(412), k).toBeCloseTo(a412, 1);
      expect(f(430), k).toBe(grande);
    }
  });

  it('desde 430, en tableta y en computadora, como hoy', () => {
    const base = css.match(/:root:has\(\[data-alumna\]\)\s*\{\s*--a-l-txt[^}]*\}/)?.[0] ?? '';
    for (const [k, v] of Object.entries(TABLA)) expect(base, k).toContain(`--a-l-${k}: ${v[3]}px;`);
  });

  it('ningún 17, 27 o 30 escrito a mano en celular, salvo los números y lo de computadora', () => {
    const PERMITIDOS = [
      'camino/sello.tsx',
      'paquetes/elige.tsx',
      'side-menu.tsx',
      'regalo/te-regalamos.tsx',
      // Números (la regla no los toca): el total del recibo, fijo a 30 en el dibujo (`.gp-tot .num`, mas-3e-p.css:54).
      'recibos/recibo.tsx',
      // Números: el tiempo del reloj del lugar apartado, fijo a 17 (`.go-rj .rj-t`, mas-3e-o.css:42).
      'compra/reloj-apartado.tsx',
    ];
    const archivos = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? archivos(join(d, f)) : f.endsWith('.tsx') ? [join(d, f)] : []));
    const malos = [...archivos('src/components/alumna'), ...archivos('src/app/alumna')]
      .filter((f) => !PERMITIDOS.some((p) => f.replaceAll('\\', '/').endsWith(p)))
      .filter((f) => /(?<![\w:[-])text-\[(17px|27px|30px|1\.6875rem)\]/.test(readFileSync(f, 'utf8')));
    expect(malos).toEqual([]);
  });
});
