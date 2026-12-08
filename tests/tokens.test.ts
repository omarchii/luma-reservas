import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, '..', 'src', 'app', 'globals.css'), 'utf8');
const token = (name: string) => css.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1].trim();
const alumna = readFileSync(join(__dirname, '..', 'src', 'app', 'alumna', 'alumna.css'), 'utf8');
const enAlumna = (name: string) => alumna.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1].trim();
/* Las clases de ejemplo van con ‹ › en vez de corchetes (también en los comentarios): Tailwind lee tests/ y,
   escritas como clase, las metería al CSS de producción como reglas que nadie usa. */
const clase = (s: string) => s.replaceAll('‹', '[').replaceAll('›', ']');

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

describe('la animación a-late de la alumna, una sola', () => {
  // Las capturas no la ven (es infinita y la red congela las animaciones): esta prueba es la que la cuida.
  it('está una sola vez, de 0.45 a 1', () => {
    const late = [...alumna.matchAll(/@keyframes a-late\s*\{\s*from\s*\{\s*opacity:\s*([\d.]+);\s*\}\s*to\s*\{\s*opacity:\s*([\d.]+);\s*\}\s*\}/g)];
    expect(alumna.match(/@keyframes a-late\b/g)).toHaveLength(1);
    expect(late).toHaveLength(1);
    expect(late[0].slice(1, 3)).toEqual(['0.45', '1']);
  });
  it('los esqueletos de carga la siguen usando', () => {
    const datos = readFileSync(join(__dirname, '..', 'src', 'components', 'alumna', 'cuenta', 'esqueleto-datos.tsx'), 'utf8');
    expect(datos).toContain(clase('animate-‹a-late_1.2s_ease-in-out_infinite_alternate›'));
    // «ease-in.out»: escrito entero, Tailwind leería la clase ease-in-out.
    expect(alumna).toMatch(/\.a-sk\s*\{[^}]*animation:\s*a-late 1\.2s ease-in.out infinite alternate;/);
  });
});

describe('capas: lo de la alumna vive en globals.css', () => {
  const capas: [string, string, string][] = [
    ['a-card', 'paper', '#ffffff'],
    ['a-sand', 'sand', '#e3dbc9'],
    ['a-txt2', 'ink-soft', 'rgb(44 44 44 / 0.75)'],
    ['a-field', 'edge', 'rgb(44 44 44 / 0.55)'],
    ['a-hair', 'hair', 'rgb(44 44 44 / 0.1)'],
    ['a-veil', 'veil', 'rgb(44 44 44 / 0.45)'],
    ['a-copo', 'copo', '#557a96'],
    ['a-card-shadow', 'sh-card', '0 4px 24px rgb(178 102 90 / 0.06)'],
    ['a-win', 'sh-win', '0 24px 80px rgb(44 44 44 / 0.22)'],
    ['a-up', 'sh-up', '0 -8px 40px rgb(44 44 44 / 0.18)'],
    ['a-ease', 'e-glide', 'cubic-bezier(0.16, 1, 0.3, 1)'],
  ];
  it.each(capas)('--%s es un alias de --%s, con el mismo valor de antes', (viejo, nuevo, valor) => {
    expect(token(nuevo)).toBe(valor);
    expect(enAlumna(viejo)).toBe(`var(--${nuevo})`);
  });
  it('el radio de tarjeta en rem, para la letra grande del panel', () => {
    expect(token('r-card')).toBe('1.5rem');
    expect(css).toMatch(/--radius-card:\s*var\(--r-card\)/);
  });
  it('el rojo de lo que no tiene vuelta, sin tocar --err', () => {
    expect(token('irreversible')).toBe('#a23b2d');
    expect(token('err')).toBe('#a3362a');
  });
  it('las dos curvas siguen, cada una con su valor', () => {
    expect(token('e-out')).toBe('cubic-bezier(0.22, 1, 0.36, 1)');
    expect(css).toMatch(/--ease-glide:\s*var\(--e-glide\)/);
  });
  it('una curva con nombre común: en el panel vale la suya y en la alumna la suya (decisión del 2026-12-07)', () => {
    expect(token('e-ui')).toBe('var(--e-out)');
    expect(enAlumna('e-ui')).toBe('var(--e-glide)');
    expect(css).toMatch(/--ease-ui:\s*var\(--e-ui\)/);
  });
});

/** Los archivos de src (.ts, .tsx, .css) que escriben a mano lo que ya es un token. */
const aMano = (patron: RegExp) => {
  const raiz = join(__dirname, '..', 'src');
  return (readdirSync(raiz, { recursive: true }) as string[])
    .filter((f) => /\.(tsx?|css)$/.test(f))
    .filter((f) => patron.test(readFileSync(join(raiz, f), 'utf8')))
    .map((f) => f.replaceAll('\\', '/'));
};

/* El anillo solo, no en mezcla ni por dentro (inset): con o sin px en los ceros, en clase de sombra (no inset-,
   drop- ni text-shadow), en propiedad suelta, en CSS (con !important o sin ; al final) o en un style, con la clave
   entre comillas o asignada. Las mezclas (`shadow-‹var(--shadow),0_0_0_1px_var(--line)›`) no cuentan. */
const ANILLO_A_MANO =
  /(?:(?<![\w-])shadow-\[|\[box-shadow:)0(?:px)?_0(?:px)?_0(?:px)?_1px_var\(--line\)\]|box-?[sS]hadow['"]?\s*[:=]\s*['"`]?0(?:px)?\s+0(?:px)?\s+0(?:px)?\s+1px\s+var\(--line\)\s*(?:!important\s*)?['"`;}]/;
/* El velo, con coma, espacio, guion bajo o barra, con o sin cero antes del punto o en porcentaje, con color: o con
   el modificador /44, en hexadecimal, y en un style con la clave entre comillas; no otro velo (.28). */
const VELO_A_MANO =
  /(?:bg-\[(?:color:)?|background(?:-?color)?['"]?\s*[:=]\s*['"`]?)(?:rgba?\(\s*24[\s,_]+18[\s,_]+12(?:[\s,_/]+(?:0?\.44|44%)\s*\)|\s*\)\]\/44\b)|#18120c70\b)/i;

describe('el borde-anillo del panel', () => {
  it('es un token con nombre, escrito igual que la forma suelta', () => {
    // Igual que shadow-‹0_0_0_1px_var(--line)›: Tailwind le pone --tw-shadow-color y lee --line donde se usa,
    // así que un shadow-<color> o un --line redefinido en una parte de la página tiñen el anillo.
    expect(css).toMatch(/--shadow-line-ring:\s*0 0 0 1px var\(--line\);/);
    expect(css).not.toMatch(/--line-ring:/);
  });
  it('la búsqueda del anillo a mano lo encuentra escrito de varias maneras', () => {
    for (const s of [
      'shadow-‹0_0_0_1px_var(--line)›',
      'lg:shadow-‹0px_0px_0px_1px_var(--line)›',
      '‹box-shadow:0_0_0_1px_var(--line)›',
      "style={{ boxShadow: '0 0 0 1px var(--line)' }}",
      'box-shadow: 0 0 0 1px var(--line);',
      'hover:!shadow-‹0_0_0_1px_var(--line)›',
      '.x { box-shadow: 0 0 0 1px var(--line) !important; }',
      '.x{box-shadow:0 0 0 1px var(--line)}',
      "{ 'box-shadow': '0 0 0 1px var(--line)' }",
      "el.style.boxShadow = '0 0 0 1px var(--line)'",
    ]) expect(clase(s)).toMatch(ANILLO_A_MANO);
    for (const s of [
      'shadow-line-ring',
      'shadow-‹var(--shadow),0_0_0_1px_var(--line)›',
      'shadow-‹0_0_0_1px_var(--line),0_12px_32px_-12px_rgb(0_0_0/.2)›',
      'shadow-‹inset_0_0_0_1px_var(--line)›',
      '--shadow-line-ring: 0 0 0 1px var(--line);',
      'inset-shadow-‹0_0_0_1px_var(--line)›',
      'drop-shadow-‹0_0_0_1px_var(--line)›',
      'text-shadow-‹0_0_0_1px_var(--line)›',
      'box-shadow: 0 0 0 1px var(--line), 0 2px 4px var(--line);',
    ]) expect(clase(s)).not.toMatch(ANILLO_A_MANO);
  });
  it('nadie escribe el borde-anillo a mano', () => {
    // CARD del Inicio convive con una mezcla que debe ganarle (ver el plan): se viste en el paso 4.
    expect(aMano(ANILLO_A_MANO)).toEqual(['app/panel/inicio/estilos.ts']);
  });
});

describe('el velo del panel', () => {
  it('el velo del panel es un token', () => {
    expect(token('scrim')).toBe('rgba(24, 18, 12, 0.44)');
    expect(css).toMatch(/--color-scrim:\s*var\(--scrim\)/);
  });
  it('la búsqueda del velo a mano lo encuentra escrito de varias maneras', () => {
    for (const s of [
      'bg-‹rgba(24,18,12,.44)›',
      'bg-‹rgba(24,18,12,0.44)›',
      'bg-‹rgb(24_18_12/0.44)›',
      'bg-‹rgb(24_18_12_/_.44)›',
      "style={{ background: 'rgba(24, 18, 12, 0.44)' }}",
      "backgroundColor: 'rgba(24, 18, 12, .44)'",
      'bg-‹rgb(24_18_12/44%)›',
      'bg-‹rgba(24,18,12,44%)›',
      'bg-‹color:rgba(24,18,12,.44)›',
      'bg-‹rgb(24,18,12)›/44',
      "{ 'background-color': 'rgba(24, 18, 12, 0.44)' }",
      'bg-‹#18120C70›',
    ]) expect(clase(s)).toMatch(VELO_A_MANO);
    for (const s of ['bg-scrim', 'bg-‹rgba(24,18,12,.28)›', 'bg-‹rgb(24,18,12)›/28', 'bg-‹rgba(24,18,12,.445)›', '--scrim: rgba(24, 18, 12, 0.44);'])
      expect(clase(s)).not.toMatch(VELO_A_MANO);
  });
  it('nadie escribe el velo a mano', () => {
    expect(aMano(VELO_A_MANO)).toEqual([]);
  });
});
