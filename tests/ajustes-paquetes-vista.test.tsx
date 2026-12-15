import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { PaqueteAjuste } from '@/lib/equipo/paquetes';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock('@/app/panel/ajustes/actions', () => ({ crearPaqueteAction: vi.fn(), cambiarPaqueteAction: vi.fn(), ponerALaVentaAction: vi.fn() }));
const { PaquetesVista } = await import('@/app/panel/ajustes/paquetes/paquetes-vista');

const fuera: PaqueteAjuste = {
  id: 'a', nombre: 'Promoción de enero', subtitulo: 'Solo este mes', precioCents: 120000, clases: 6, vigenciaDias: 30, recomendado: false, muestra: false, aLaVenta: false, orden: 1, alumnas: 0, seVendio: false, marca: 'm',
};

describe('Paquetes sin ninguno a la venta (el tropiezo del dibujo, `vacio`, p3-linea.js:206)', () => {
  it('Gerencia: el tropiezo con «Paquete nuevo» y, abajo, los que no se venden (para volver a venderlos); sin el pie', () => {
    const html = renderToStaticMarkup(<PaquetesVista lectura={{ paquetes: [fuera], puedeCambiar: true }} conTerminos={false} />);
    expect(html).toContain('No hay paquetes a la venta');
    expect(html).toContain('Las alumnas no pueden comprar hasta que haya uno.');
    expect(html).toContain('Paquete nuevo');
    expect(html).toContain('Promoción de enero');
    expect(html).toContain('No se vende');
    expect(html).not.toContain('Así salen en la app');
  });

  it('Recepción: su texto, sin botones ni «Solo Gerencia los cambia.» (como el dibujo)', () => {
    const html = renderToStaticMarkup(<PaquetesVista lectura={{ paquetes: [], puedeCambiar: false }} conTerminos={false} />);
    expect(html).toContain('Gerencia todavía no pone ninguno a la venta.');
    expect(html).not.toContain('Solo Gerencia los cambia.');
    expect(html).not.toContain('Paquete nuevo');
    expect(html).not.toContain('<button');
  });
});
