import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CURVA_UI, CURVA_UI_CSS } from '@/lib/curva';

const css = readFileSync(join(__dirname, '..', 'src', 'app', 'globals.css'), 'utf8');
/* token() lee el CSS sin comentarios: un «--nombre:» escrito en un comentario no engaña a la prueba. */
const cssSinComentarios = css.replace(/\/\*[\s\S]*?\*\//g, '');
const token = (name: string) => cssSinComentarios.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1].trim();
const alumna = readFileSync(join(__dirname, '..', 'src', 'app', 'alumna', 'alumna.css'), 'utf8');
const enAlumna = (name: string) => alumna.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1].trim();
/* Las clases de ejemplo van con ‹ › en vez de corchetes (también en los comentarios): Tailwind lee tests/ y,
   escritas como clase, las metería al CSS de producción como reglas que nadie usa. */
const clase = (s: string) => s.replaceAll('‹', '[').replaceAll('›', ']');

describe('tokens LÜMA de la P3', () => {
  it('trae la paleta de la marca', () => {
    expect(token('bg')).toBe('#f9f3e8');
    expect(token('surface')).toBe('var(--paper)');
    expect(token('frame')).toBe('#efe7d6');
    expect(token('ink')).toBe('#2c2c2c');
    expect(token('em')).toBe('#9c5449');
    expect(token('em-photo')).toBe('#b2665a');
  });
  it('no trae los colores de la versión Libre', () => {
    expect(css).not.toMatch(/#1b4a3e|#f0b54a|data-color=libre/i);
  });
  it('tiene sus curvas (las del panel, la de la alumna y la común) y las cinco duraciones', () => {
    for (const t of ['e-out', 'e-in', 'e-spring', 'e-glide', 'e-ui', 'e-barra', 't-press', 't-fast', 't-base', 't-sheet', 't-slow']) expect(token(t)).toBeTruthy();
  });
  it('escala la letra por persona', () => {
    expect(css).toMatch(/\[data-letra="grande"\]/);
    expect(css).toMatch(/\[data-letra="mas-grande"\]/);
  });
  it('el texto atenuado no se vuelve una superficie', () => {
    // Desde el paso 3 es la letra secundaria de la línea (--t2 del dibujo, rgba(44,44,44,.75)) y por fin genera CSS.
    expect(token('muted-ink')).toBe('var(--ink-soft)');
    expect(token('ink-soft')).toBe('rgb(44 44 44 / 0.75)');
    expect(css).toMatch(/--color-muted-ink:\s*var\(--muted-ink\)/);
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
    // La barra de abajo (crítica 1 de la alumna, C3): pareja, para que se alcance a ver irse. Alumna y panel.
    expect(token('e-barra')).toBe('cubic-bezier(0.4, 0, 0.2, 1)');
    expect(css).toMatch(/--ease-glide:\s*var\(--e-glide\)/);
  });
  it('una sola curva con nombre común: la de la alumna, también en el panel (paso 3)', () => {
    expect(token('e-ui')).toBe('var(--e-glide)');
    expect(enAlumna('e-ui')).toBe('var(--e-glide)');
    expect(css).toMatch(/--ease-ui:\s*var\(--e-ui\)/);
  });
  it('la curva en código (Motion, el.animate) es la misma del token (técnica 8)', () => {
    expect(token('e-glide')).toBe(CURVA_UI_CSS);
    expect(CURVA_UI_CSS).toBe(`cubic-bezier(${CURVA_UI.join(', ')})`);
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
    expect(aMano(ANILLO_A_MANO)).toEqual([]);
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

describe('la línea en el panel (paso 3; libre-linea.css:6-20)', () => {
  it('tarjetas y campos en blanco, la línea fina y la marcada', () => {
    expect(token('surface')).toBe('var(--paper)');
    expect(token('line')).toBe('var(--hair)');
    expect(token('line-2')).toBe('var(--edge)');
    expect(css).toMatch(/--color-line-2:\s*var\(--line-2\)/);
    expect(css).toMatch(/--color-line:\s*var\(--line\)/);
    expect(css).toMatch(/--color-hi:\s*var\(--hi\)/);
  });
  it('la arena para lo elegido y el hueso del atajo', () => {
    expect(token('arena')).toBe('var(--sand)');
    expect(css).toMatch(/--color-arena:\s*var\(--arena\)/);
    expect(token('hueso')).toBe('#ece5d6');
    expect(css).toMatch(/--color-hueso:\s*var\(--hueso\)/);
  });
  it('la sombra de la tarjeta, una sola', () => {
    expect(token('card-shadow')).toBe('var(--sh-card)');
    expect(css).toMatch(/--shadow-card:\s*var\(--sh-card\)/);
  });
  it('el número sobre tierra va en marfil', () => {
    expect(token('on-hi')).toBe('var(--bg)');
  });
  it('la barra del celular mide 68 (libre-d.css:34) y --bottom-h deja ese mismo alto', () => {
    // Atados: el alto de la barra (shell/dock.tsx) y el de --bottom-h (globals.css) son el mismo número; si cambia uno, esta prueba falla.
    // Sin comentarios: el alto que cuenta es el de la clase, no el que nombra un comentario.
    const dock = readFileSync(join(__dirname, '..', 'src', 'components', 'shell', 'dock.tsx'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
    // Solo «h-…» suelto: ni min-h ni max-h (el lookbehind no deja letra ni guion antes).
    const altoBarra = dock.match(/(?<![\w-])h-\[([\d.]+rem)\]/)?.[1];
    const altoAbajo = cssSinComentarios.match(/--bottom-h:\s*calc\(([\d.]+rem)\s*\+\s*var\(--dock-b\)\)/)?.[1];
    expect(altoBarra).toBe('4.25rem');
    expect(altoAbajo).toBe(altoBarra);
  });
  it('la entrada de la línea: sube 8 px y aparece (b5x-entra, p5-v2.css:224)', () => {
    expect(css).toMatch(/@keyframes luma-entra\s*\{\s*from\s*\{\s*opacity:\s*0;\s*transform:\s*translateY\(8px\);\s*\}\s*\}/);
  });
  it('la alumna no lee ningún token que cambia el paso 3', () => {
    // El paso 3 ya terminó: hoy esta prueba no cuida un cambio en curso, sino que la alumna no use los tokens ni el kit del
    // panel (su capa es la suya, alumna.css). El usuario decidió el 2026-12-13 que se queda como regla (plan 4b, tarea 10).
    // Fuera de estas carpetas, la alumna importa también `components/publish/spinner.tsx`, que usa `border-border`.
    // No se suma a la lista (la prueba fallaría): las cuatro llamadas de la alumna lo pisan con `border-current` (la del botón, sin pista; las otras, con `/30`).
    // Si una llamada nueva de la alumna no lo pisa, el spinner cambia con el paso 3: revisarlo a mano.
    const cambian =
      /var\(--(surface|line|muted-ink|muted-foreground|on-hi|card|popover|border)\)|\b(bg-surface|text-muted-ink|text-muted-foreground|border-border|bg-card|bg-popover|shadow-line-ring)\b/;
    const raices = [join(__dirname, '..', 'src', 'components', 'alumna'), join(__dirname, '..', 'src', 'app', 'alumna')];
    const usan = raices.flatMap((r) =>
      (readdirSync(r, { recursive: true }) as string[])
        .filter((f) => /\.(tsx?|css)$/.test(f))
        .filter((f) => cambian.test(readFileSync(join(r, f), 'utf8')))
        .map((f) => f.replaceAll('\\', '/')),
    );
    expect(usan).toEqual([]);
  });
});

describe('la alumna: una sola animación de subir y la curva con su nombre (4b, tarea 9)', () => {
  // Las capturas no ven ni cuadros clave ni curvas (la red congela las animaciones): esta prueba es la que los cuida.
  const sinComentarios = alumna.replace(/\/\*[\s\S]*?\*\//g, '');
  const regla = (nombre: string) => sinComentarios.match(new RegExp(`\\.${nombre}\\s*\\{([^}]*)\\}`))?.[1] ?? '';
  const componente = (ruta: string) => readFileSync(join(__dirname, '..', 'src', 'components', 'alumna', ...ruta.split('/')), 'utf8');

  it('las piezas que suben y la página que entra usan el mismo @keyframes, con el cuerpo de siempre', () => {
    expect(sinComentarios.match(/@keyframes a-pagina\b/g)).toBeNull();
    expect(sinComentarios.match(/@keyframes a-sube\b/g)).toHaveLength(1);
    expect(sinComentarios).toMatch(/@keyframes a-sube\s*\{\s*from\s*\{\s*opacity:\s*0;\s*transform:\s*translateY\(24px\);\s*\}\s*\}/);
    expect(regla('a-sube')).toMatch(/^\s*animation:\s*a-sube 0\.6s var\(--a-ease\) calc\(var\(--i, 0\) \* 80ms\) both;\s*$/);
    expect(regla('a-pagina')).toMatch(/^\s*animation:\s*a-sube 0\.7s var\(--a-ease\) backwards;\s*$/);
  });
  it('la curva de la alumna va con su nombre (--e-ui), que vale lo mismo en las dos raíces', () => {
    expect(sinComentarios).not.toMatch(/cubic-bezier\(\s*0?\.16\s*,\s*1\s*,\s*0?\.3\s*,\s*1\s*\)/);
    expect(regla('a-campana-crece')).toContain('animation: a-campana-crece 0.28s var(--e-ui) both;');
    expect(regla('a-avisos-crece')).toContain('animation: a-campana-crece 0.5s var(--e-ui) backwards;');
    expect(regla('a-d2-crece')).toContain('animation: a-d2-crece 0.6s var(--e-ui) var(--a-d, 0.4s) both;');
    expect(regla('a-aparece')).toContain('animation: a-aparece 0.6s var(--e-ui) var(--a-d, 1s) both;');
    // El mismo valor que la curva escrita: --e-ui → --e-glide → cubic-bezier(0.16, 1, 0.3, 1), dentro y fuera de la alumna.
    expect(enAlumna('e-ui')).toBe('var(--e-glide)');
    expect(token('e-ui')).toBe('var(--e-glide)');
    expect(token('e-glide')).toBe(CURVA_UI_CSS);
    expect(CURVA_UI_CSS).toBe('cubic-bezier(0.16, 1, 0.3, 1)');
  });
  it('en las clases de la alumna, también: var(--e-ui) en vez de la curva escrita', () => {
    expect(componente('avisos/elegir.tsx')).toContain(clase('‹transition:transform_.3s_var(--e-ui),background-color_.3s_ease›'));
    for (const r of ['desplegable.tsx', 'escribenos/temas.tsx']) {
      const f = componente(r);
      expect(f, r).toContain(clase("'visible grid-rows-‹1fr› ‹transition:grid-template-rows_.35s_var(--e-ui)›'"));
      expect(f, r).toContain(clase("'invisible grid-rows-‹0fr› ‹transition:grid-template-rows_.35s_var(--e-ui),visibility_0s_linear_.35s›'"));
    }
    for (const r of ['avisos/elegir.tsx', 'desplegable.tsx', 'escribenos/temas.tsx']) expect(componente(r), r).not.toMatch(/\.16,1,\.3,1/);
  });
});
