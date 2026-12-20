import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { PaqueteAjuste } from '@/lib/equipo/paquetes';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock('@/app/panel/ajustes/actions', () => ({ crearPaqueteAction: vi.fn(), cambiarPaqueteAction: vi.fn(), ponerALaVentaAction: vi.fn() }));
const { default: CargandoPaquetes } = await import('@/app/panel/ajustes/paquetes/loading');
const { PaquetesVista } = await import('@/app/panel/ajustes/paquetes/paquetes-vista');

const contar = (html: string, de: string) => html.split(de).length - 1;

describe('Paquetes mientras carga (bloque 14, E1; `p14eForma`, p14-e.js:16-30)', () => {
  const html = renderToStaticMarkup(<CargandoPaquetes />);

  it('las dos formas, cada una con aria-busy y «Cargando»: las tarjetas y la tabla', () => {
    expect(contar(html, 'role="status" aria-busy="true" aria-label="Cargando"')).toBe(2);
  });

  it('la tabla: sus títulos de verdad sin partir, seis renglones y un círculo de 40 donde va el lápiz', () => {
    for (const t of ['Paquete', 'Clases', 'Vigencia', 'Cada clase', 'Precio']) expect(html).toContain(`>${t}</th>`);
    expect(contar(html, '<tr>')).toBe(7);
    expect(contar(html, 'rounded-full')).toBe(6);
    // Los huesos de la primera columna, en rem: 248, 92, 70, 196, 76 y 74.
    for (const px of [248, 92, 70, 196, 76, 74]) expect(html).toContain(`width:${px / 16}rem`);
  });

  it('seis tarjetas de alto mínimo 164 con tres huesos, a 10 entre ellos', () => {
    expect(contar(html, 'min-h-41')).toBe(6);
    expect(contar(html, 'gap-2.5 rounded-card')).toBe(6);
  });

  it('sin «Paquete nuevo» ni el pie hasta que llega', () => {
    expect(html).not.toContain('Paquete nuevo');
    expect(html).not.toContain('Así salen');
  });
});

describe('El lápiz de la tabla (bloque 14, E2; p14-e.css:12)', () => {
  const p: PaqueteAjuste = {
    id: 'b', nombre: '8 clases', subtitulo: '', precioCents: 100000, clases: 8, vigenciaDias: 30, recomendado: false, muestra: false, aLaVenta: true, orden: 1, alumnas: 0, seVendio: false, marca: 'm',
  };
  it('de 16 con trazo 1.8, dentro del botón de 40', () => {
    const html = renderToStaticMarkup(<PaquetesVista lectura={{ paquetes: [p], puedeCambiar: true }} conTerminos={false} />);
    const boton = html.match(/<button[^>]*aria-label="Cambiar 8 clases"[^>]*>(.*?)<\/button>/)?.[0] ?? '';
    expect(boton).toContain('size-10');
    expect(boton).toContain('stroke-width="1.8"');
    expect(boton).toMatch(/class="lucide[^"]*size-4/);
  });
});
