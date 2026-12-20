import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/app/alumna/alumna.css', 'utf8');
const anchos = [...css.matchAll(/@media \(width >= (\d+)px\)\s*\{\s*:root:has\(\[data-alumna\]\)\s*\{\s*--g-ancho:\s*([\d.]+);\s*--g-letra:\s*([\d.]+);\s*\}\s*\}/g)].map((m) => ({ desde: +m[1], ancho: +m[2], letra: +m[3] }));
const altos = [...css.matchAll(/@media \(height < (\d+)px\)\s*\{\s*:root:has\(\[data-alumna\]\)\s*\{\s*--g-tope:\s*([\d.]+);\s*\}\s*\}/g)].map((m) => ({ hasta: +m[1], tope: +m[2] }));

/** Lo que vale cada variable en `:root:has([data-alumna])`, tal cual está escrito en el CSS. */
const base = css.match(/:root:has\(\[data-alumna\]\)\s*\{([^}]*--g-ancho:\s*1;[^}]*)\}/)?.[1] ?? '';
const defin = (v: string) => base.match(new RegExp(`${v}:\\s*([^;]+);`))?.[1].trim() ?? '';

/**
 * Evalúa en JS la definición que trae el CSS (`calc`, `min`, `max`, `var`): así la prueba sigue a lo escrito y no a una copia
 * de la fórmula.
 */
function evalua(expr: string, vars: Record<string, number>): number {
  const js = expr
    .replace(/var\((--[\w-]+)\)/g, (_, n: string) => {
      if (n in vars) return String(vars[n]);
      const d = defin(n);
      if (!d) throw new Error(`sin definición: ${n}`);
      return `(${String(evalua(d, vars))})`;
    })
    .replace(/\bcalc\(/g, '(')
    .replace(/\bmin\(/g, 'Math.min(')
    .replace(/\bmax\(/g, 'Math.max(');
  if (!/^[\d\s.()+\-*/,Mathminax]+$/.test(js)) throw new Error(`no se puede evaluar: ${expr}`);
  return Function(`return (${js});`)() as number;
}

/** `creceM` de mas-3e-m.js con letra ×1.15, en el escalón de cada ancho y alto (lo que hace el CSS). */
const p = (w: number) => Math.min(1, Math.max(0, (w - 1920) / 592));
function crece(w: number, h: number) {
  const a = [...anchos].reverse().find((x) => w >= x.desde) ?? { ancho: 1, letra: 1 };
  const t = altos.filter((x) => h < x.hasta).at(-1)?.tope ?? 1.5;
  const vars = { '--g-ancho': a.ancho, '--g-letra': a.letra, '--g-tope': t };
  return { z: evalua(defin('--gz'), vars), e: evalua(defin('--ge'), vars), h: evalua(defin('--gh'), vars), v: evalua(defin('--gv'), vars) };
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
    expect(m.v).toBeCloseTo(m.z, 4);
    expect(520 * m.v).toBeCloseTo(598, 0);
    const n = crece(2240, 1180);
    expect(1120 * n.e * n.z).toBeCloseTo(1423, 0);
    expect(1208 * n.e * n.z).toBeCloseTo(1534.5, 0);
    expect(520 * n.v).toBeCloseTo(562, 0);
    for (const [w, h] of [[1920, 950], [1728, 990], [2079, 1328]]) expect(crece(w, h), `${w} × ${h}`).toEqual({ z: 1, e: 1, h: 1, v: 1 });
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
    // Todo lo que se monta dentro del marco: la alumna y la 404 que comparte con el panel.
    const archivos = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? archivos(join(d, f)) : /\.tsx?$/.test(f) ? [join(d, f)] : []));
    const todos = [...archivos('src/components/alumna'), ...archivos('src/app/alumna'), 'src/components/pagina-no-existe.tsx'];
    const conDvh = todos.filter((f) => /(?<![\w-])(min-h-dvh|h-dvh)\b/.test(readFileSync(f, 'utf8')));
    expect(conDvh, 'con zoom, 100dvh crece: va --a-alto').toEqual([]);
    // Cada `dvh` en una clase o un estilo: dividido entre el zoom, con el respaldo de --a-alto, o solo en celular (donde no hay
    // zoom): con `max-lg:` o en la lista de abajo, que el plan revisó una por una.
    const SOLO_CELULAR = [
      'src/components/alumna/sheet.tsx: max-h-[round(down,85dvh_+_0.01px,1px)]', // la hoja de abajo; desde 600 manda `min-[600px]:max-h-*`
      'src/components/alumna/sheet.tsx: 85dvh', // el tope sobre el teclado (`sobreTeclado`, menos de 600)
      'src/components/alumna/phone-field.tsx: max-h-[min(271px,max(108px,calc(85dvh-367px)))]', // la lista en su lugar (`enLugar`, celular)
    ];
    const sueltos: string[] = [];
    for (const f of todos) {
      const sinComentarios = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/(^|\s)\/\/.*$/gm, '');
      for (const [t] of sinComentarios.matchAll(/[^\s'"`]*\d+dvh[^\s'"`]*/g)) {
        if (/\/var\(--g[vz],1\)/.test(t) || t.includes('--a-alto,100dvh') || t.startsWith('max-lg:')) continue;
        const nombre = `${f.replace(/\\/g, '/')}: ${t}`;
        if (!SOLO_CELULAR.includes(nombre)) sueltos.push(nombre);
      }
    }
    expect(sueltos, 'un alto de pantalla que corre en computadora sin dividirse entre el zoom').toEqual([]);
  });
});
