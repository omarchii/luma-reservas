import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { conBarra } from '@/lib/alumna/menu';
import { safeReturn } from '@/lib/alumna/safe-return';
import { bajoRuta } from '@/lib/rutas';

/*
 * Las copias como estaban en 96b6c32f, tal cual, de testigo: para cualquier ruta, bajoRuta debe dar lo mismo.
 * host.ts:60, menu.ts:46, safe-return.ts:26 y textos-ruta.ts:22 tenían la misma forma; oferta-aviso.tsx:100 y
 * proxy.ts:26, con la base escrita; service.ts:20, negada.
 */
const underAntes = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);
const misClasesAntes = (pathname: string) => pathname === '/mis-clases' || pathname.startsWith('/mis-clases/');
const panelAntes = (pathname: string) => pathname === '/panel' || pathname.startsWith('/panel/');
const avisoNoValeAntes = (href: string) => href !== '/panel' && !href.startsWith('/panel/');

const BASES = ['/', '/alumna', '/api', '/api/alumna', '/panel', '/congelar', '/mis-clases', '/mis-clases/cambiar', '/entrar', '/_next', '/sw.js', '/manifest.webmanifest', '/sin-conexion', '/textos'];
const RUTAS = [
  '',
  '/',
  '//',
  '///',
  '/mis-clases',
  '/mis-clases/',
  '/mis-clases/1',
  '/mis-clasesx',
  '/mis-clases-otra',
  '/mis-clases?x=1',
  '/mis-clases/?x=1',
  '/mis-clases#a',
  '/mis-clases/#a',
  '/Mis-Clases',
  '/panel',
  '/panel/',
  '/panel/equipo',
  '/panel?volver=/x',
  '/panel#arriba',
  '/panelx',
  '//panel',
  'panel',
  '/clase/1',
  ...BASES.flatMap((b) => [b, `${b}/`, `${b}/1`, `${b}x`, `${b}?q=1`, `${b}#a`, b.toUpperCase()]),
];

describe('bajoRuta da lo mismo que cada copia que reemplaza', () => {
  it('la forma general (host.ts, menu.ts, safe-return.ts, textos-ruta.ts)', () => {
    for (const base of BASES) for (const ruta of RUTAS) expect(bajoRuta(ruta, base), `${ruta} bajo ${base}`).toBe(underAntes(ruta, base));
  });
  it('Mis clases (oferta-aviso.tsx), el panel (proxy.ts) y el aviso que no lleva al panel (service.ts)', () => {
    for (const ruta of RUTAS) {
      expect(bajoRuta(ruta, '/mis-clases'), ruta).toBe(misClasesAntes(ruta));
      expect(bajoRuta(ruta, '/panel'), ruta).toBe(panelAntes(ruta));
      expect(!bajoRuta(ruta, '/panel'), ruta).toBe(avisoNoValeAntes(ruta));
    }
  });
  it('conBarra y safeReturn siguen igual en los bordes', () => {
    expect(conBarra('/congelar')).toBe(false);
    expect(conBarra('/congelar/')).toBe(false);
    expect(conBarra('/congelarx')).toBe(true);
    expect(conBarra('/mis-clases/cambiar/3')).toBe(false);
    expect(conBarra('/mis-clases/cambiarx')).toBe(true);
    expect(conBarra('/mis-clases')).toBe(true);
    expect(safeReturn('/panel')).toBe('/');
    expect(safeReturn('/panel/x?y=1')).toBe('/');
    expect(safeReturn('/panelx?y=1#z')).toBe('/panelx?y=1#z');
    expect(safeReturn('/entrar?volver=/x')).toBe('/');
    expect(safeReturn('/entrarx')).toBe('/entrarx');
    expect(safeReturn('/clase/1?dia=2#lugar')).toBe('/clase/1?dia=2#lugar');
  });
});

/** Los archivos de src (con su ruta con «/»). */
const SRC = fileURLToPath(new URL('../src', import.meta.url));
const ARCHIVOS = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).map((f) => f.replaceAll('\\', '/'));
const conPatron = (re: RegExp) => ARCHIVOS.filter((f) => readFileSync(join(SRC, f), 'utf8').split('\n').some((l) => re.test(l))).map((f) => `src/${f}`);

describe('no queda otra copia de «la ruta o una hija»', () => {
  it('solo rutas.ts la escribe; safe-next.ts acepta además «?» y es otra regla', () => {
    // El argumento de startsWith tiene que ser la misma base más «/» ('/panel' y '/panel/', o base y `${base}/`): así no
    // entran host.ts:105 ('/api/salud' contra '/fotos/', se queda a propósito), auth.ts:148 ni panel/alumnas/venta.ts:139.
    const forma = /([\w.]+) === (?:'([^']*)' \|\| \1\.startsWith\('\2\/'\)|(\w+) \|\| \1\.startsWith\(`\$\{\3\}\/`\))/;
    const negada = /([\w.]+) !== (?:'([^']*)' && !\1\.startsWith\('\2\/'\)|(\w+) && !\1\.startsWith\(`\$\{\3\}\/`\))/;
    const fuera = new Set(['src/lib/rutas.ts', 'src/lib/safe-next.ts']);
    expect([...conPatron(forma), ...conPatron(negada)].filter((f) => !fuera.has(f))).toEqual([]);
  });
});
