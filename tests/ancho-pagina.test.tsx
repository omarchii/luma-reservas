import { readFileSync, readdirSync } from 'node:fs';
import { join, posix } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { Breadcrumbs } from '@/components/shell/breadcrumbs';
import { HijaAbiertaProvider } from '@/components/shell/hija-abierta';
import type { PermissionKey } from '@/lib/permissions/catalog';

vi.mock('next/navigation', () => ({
  usePathname: () => '/panel/estudio',
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ back: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}));

const RAIZ = join(__dirname, '..');
const leer = (ruta: string) => readFileSync(join(RAIZ, ruta), 'utf8');
/** Los archivos de una carpeta del panel, con su ruta desde la raíz. */
const delPanel = (dir: string) =>
  (readdirSync(join(RAIZ, dir), { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).map((f) => join(dir, f).replaceAll('\\', '/'));
/** El código sin comentarios: un comentario que nombre `<AnchoPagina` no cuenta como que lo pinta. */
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
/** Lo pinta de verdad: lo importa del kit y escribe la etiqueta en el código. */
const pintaElTope = (ruta: string) => {
  const t = sinComentarios(leer(ruta));
  return /from '@\/components\/kit\/ancho-pagina'/.test(t) && /<AnchoPagina[\s>]/.test(t);
};
/** Cómo importa `pagina` a `componente` (p. ej. `./alumnas-vista`, `../users-view`). */
const importeDe = (pagina: string, componente: string) => {
  if (componente.startsWith('src/components/')) return componente.replace(/^src/, '@').replace(/\.tsx?$/, '');
  const rel = posix.relative(posix.dirname(pagina), componente).replace(/\.tsx?$/, '');
  return rel.startsWith('.') ? rel : `./${rel}`;
};

/** Las páginas del panel que no escriben `<AnchoPagina`: lo pone el componente que pintan (ese archivo debe traerlo). */
const LO_PONE: Record<string, string> = {
  'src/app/panel/ajustes/page.tsx': 'src/app/panel/ajustes/ajustes-lista.tsx',
  'src/app/panel/alumnas/page.tsx': 'src/app/panel/alumnas/alumnas-vista.tsx',
  'src/app/panel/clases/page.tsx': 'src/app/panel/clases/clases-vista.tsx',
  'src/app/panel/reportes/alumnas/error.tsx': 'src/components/panel/reportes/error-de-reporte.tsx',
  'src/app/panel/reportes/clases/error.tsx': 'src/components/panel/reportes/error-de-reporte.tsx',
  'src/app/panel/reportes/paquetes/error.tsx': 'src/components/panel/reportes/error-de-reporte.tsx',
  'src/app/panel/reportes/error.tsx': 'src/components/panel/reportes/error-de-reporte.tsx',
  'src/app/panel/usuarios/(personas)/page.tsx': 'src/app/panel/usuarios/users-view.tsx',
};

/** Las que no llevan el tope de 1280, cada una con su motivo. Toda página nueva del panel lo lleva o entra aquí con el suyo. */
const SIN_TOPE: Record<string, string> = {
  'src/app/panel/cuenta/page.tsx': 'Cuenta es un formulario: se queda en 960 al centro (F4, «Cuenta en 960»).',
  'src/app/panel/avisos/page.tsx': 'Avisos es una lista: se queda en su ancho propio (42.5rem) al centro.',
  'src/app/panel/usuarios/puestos/page.tsx': 'Solo manda a Permisos › Puestos: no pinta nada.',
  'src/app/panel/vista-previa-prueba/page.tsx': 'Solo de pruebas (no existe en producción): la vista previa de la web a anchos fijos.',
  'src/app/panel/clases/error.tsx': 'Solo pinta el aviso centrado (`Tropiezo`), sin cabeza de página.',
  'src/app/panel/usuarios/puestos/error.tsx': 'Solo pinta el aviso centrado, sin cabeza de página.',
};
/** El muestrario es solo de pruebas (`puertaDelMuestrario`): las piezas sueltas en sus estados, no una página del panel. */
const MUESTRARIO = 'src/app/panel/muestrario/';

describe('el ancho de página del panel (crítica 1, F4)', () => {
  it('tope de 1280 al centro, a todo lo ancho; suma las clases de quien lo usa', () => {
    const html = renderToStaticMarkup(<AnchoPagina className="flex flex-col gap-4">hola</AnchoPagina>);
    const clases = /class="([^"]*)"/.exec(html)?.[1].split(' ');
    expect(clases).toEqual(expect.arrayContaining(['mx-auto', 'w-full', 'max-w-[1280px]', 'flex', 'flex-col', 'gap-4']));
    expect(html).toContain('hola');
  });

  it('«Dónde estás» lleva el mismo tope y centrado: pasado el tope se mueve con el título (libre-d.js:76, dentro de `.d-pg`)', () => {
    const permisos = new Set<PermissionKey>(['estudio.ver']);
    const html = renderToStaticMarkup(
      <HijaAbiertaProvider permisos={permisos}>
        <Breadcrumbs permissions={permisos} />
      </HijaAbiertaProvider>,
    );
    const clases = /<nav aria-label="Dónde estás" class="([^"]*)"/.exec(html)?.[1].split(' ');
    expect(clases).toEqual(expect.arrayContaining(['mx-auto', 'w-full', 'max-w-[1280px]', 'hidden', 'lg:block', 'mb-1']));
  });

  it('nadie en el panel escribe el tope a mano: ni 1280 ni el 1152 de antes', () => {
    for (const f of delPanel('src/app/panel')) {
      const t = readFileSync(join(RAIZ, f), 'utf8');
      expect(t, f).not.toContain('max-w-[1280px]');
      expect(t, f).not.toContain('max-w-6xl');
    }
  });

  it('toda página del panel (y su «cargando» y su «error») lleva el tope, salvo las de la lista, con su motivo', () => {
    const paginas = delPanel('src/app/panel').filter((f) => /\/(page|loading|error)\.tsx$/.test(f) && !f.startsWith(MUESTRARIO));
    expect(paginas.length).toBeGreaterThan(30);
    const sinTope: string[] = [];
    for (const f of paginas) {
      if (f in SIN_TOPE) continue;
      const quien = f in LO_PONE ? LO_PONE[f]! : f;
      if (!pintaElTope(quien)) sinTope.push(f);
    }
    expect(sinTope, 'sin `AnchoPagina` y sin motivo en SIN_TOPE').toEqual([]);
    // Las listas no se quedan viejas: cada renglón es una página que existe (y la de LO_PONE pinta a quien lo pone), y las de
    // SIN_TOPE de verdad no lo llevan.
    for (const [f, quien] of Object.entries(LO_PONE)) {
      expect(paginas, f).toContain(f);
      expect(leer(f), f).toContain(`from '${importeDe(f, quien)}'`);
    }
    for (const f of Object.keys(SIN_TOPE)) {
      expect(paginas, f).toContain(f);
      expect(leer(f), f).not.toContain('AnchoPagina');
    }
  });

  it('lo usan Inicio, Clases, Alumnas, Mi perfil, Cuentas y Ajustes; Cuenta se queda en 960 y Avisos en 42.5rem', () => {
    for (const f of [
      'src/app/panel/page.tsx',
      'src/app/panel/clases/clases-vista.tsx',
      'src/app/panel/clases/loading.tsx',
      'src/app/panel/alumnas/alumnas-vista.tsx',
      'src/app/panel/alumnas/loading.tsx',
      'src/app/panel/mi-perfil/my-profile.tsx',
      'src/app/panel/mi-perfil/page.tsx',
      'src/app/panel/usuarios/users-view.tsx',
      'src/app/panel/usuarios/(personas)/loading.tsx',
      'src/app/panel/usuarios/[id]/page.tsx',
      'src/app/panel/usuarios/puestos/[clave]/page.tsx',
      'src/app/panel/usuarios/puestos/[clave]/loading.tsx',
      'src/app/panel/ajustes/ajustes-lista.tsx',
      'src/app/panel/ajustes/paquetes/page.tsx',
      'src/app/panel/ajustes/textos/[doc]/documento.tsx',
      'src/app/panel/equipo/page.tsx',
      'src/app/panel/galeria/page.tsx',
      'src/app/panel/estudio/page.tsx',
      'src/app/panel/publicar/page.tsx',
    ]) {
      expect(pintaElTope(f), f).toBe(true);
    }
    expect(leer('src/app/panel/cuenta/page.tsx')).toContain('max-w-[60rem]');
    expect(leer('src/app/panel/avisos/page.tsx')).toContain('max-w-[42.5rem]');
  });
});
