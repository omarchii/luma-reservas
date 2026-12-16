import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AnchoPagina } from '@/components/kit/ancho-pagina';

const RAIZ = join(__dirname, '..');
const leer = (ruta: string) => readFileSync(join(RAIZ, ruta), 'utf8');
/** Los archivos de una carpeta del panel, con su ruta desde la raíz. */
const delPanel = (dir: string) =>
  (readdirSync(join(RAIZ, dir), { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).map((f) => join(dir, f).replaceAll('\\', '/'));

describe('el ancho de página del panel (crítica 1, F4)', () => {
  it('tope de 1280 al centro, a todo lo ancho; suma las clases de quien lo usa', () => {
    const html = renderToStaticMarkup(<AnchoPagina className="flex flex-col gap-4">hola</AnchoPagina>);
    const clases = /class="([^"]*)"/.exec(html)?.[1].split(' ');
    expect(clases).toEqual(expect.arrayContaining(['mx-auto', 'w-full', 'max-w-[1280px]', 'flex', 'flex-col', 'gap-4']));
    expect(html).toContain('hola');
  });

  it('nadie en el panel escribe el tope a mano: ni 1280 ni el 1152 de antes', () => {
    for (const f of delPanel('src/app/panel')) {
      const t = readFileSync(join(RAIZ, f), 'utf8');
      expect(t, f).not.toContain('max-w-[1280px]');
      expect(t, f).not.toContain('max-w-6xl');
    }
  });

  it('lo usan Inicio, Clases, Alumnas, Mi perfil, Cuentas y Ajustes; Cuenta se queda en 960', () => {
    for (const f of [
      'src/app/panel/page.tsx',
      'src/app/panel/clases/clases-vista.tsx',
      'src/app/panel/clases/loading.tsx',
      'src/app/panel/alumnas/alumnas-vista.tsx',
      'src/app/panel/alumnas/loading.tsx',
      'src/app/panel/mi-perfil/my-profile.tsx',
      'src/app/panel/usuarios/users-view.tsx',
      'src/app/panel/usuarios/(personas)/loading.tsx',
      'src/app/panel/ajustes/ajustes-lista.tsx',
      'src/app/panel/ajustes/paquetes/page.tsx',
      'src/app/panel/ajustes/textos/[doc]/documento.tsx',
    ]) {
      expect(leer(f), f).toContain('<AnchoPagina');
    }
    expect(leer('src/app/panel/cuenta/page.tsx')).toContain('max-w-[60rem]');
    expect(leer('src/app/panel/cuenta/page.tsx')).not.toContain('AnchoPagina');
  });
});
