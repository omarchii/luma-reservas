import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { PaqueteAjuste } from '@/lib/equipo/paquetes';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock('@/app/panel/ajustes/actions', () => ({ crearPaqueteAction: vi.fn(), cambiarPaqueteAction: vi.fn(), ponerALaVentaAction: vi.fn(), eliminarPaqueteAction: vi.fn(), paquetesAction: vi.fn() }));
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
    expect(html).not.toContain('Promoción de enero');
    // Debajo, «Ya no se venden» con su número, cerrada: la lista no está hasta que se abre (crítica 1, F5).
    expect(html).toContain('Ya no se venden');
    expect(html).toMatch(/aria-expanded="false"/);
    expect(html).not.toContain('No se vende');
    expect(html).not.toContain('Volver a vender');
    expect(html).not.toContain('Así salen en la app');
  });

  it('Recepción, sin ninguno: «Solo Gerencia los cambia.» primero y su texto, sin botones (c1-c.js:182)', () => {
    const html = renderToStaticMarkup(<PaquetesVista lectura={{ paquetes: [], puedeCambiar: false }} conTerminos={false} />);
    expect(html).toContain('Solo Gerencia los cambia.');
    expect(html.indexOf('Solo Gerencia los cambia.')).toBeLessThan(html.indexOf('No hay paquetes a la venta'));
    expect(html).toContain('Gerencia todavía no pone ninguno a la venta.');
    expect(html).not.toContain('Paquete nuevo');
    expect(html).not.toContain('<button');
    expect(html).not.toContain('Ya no se venden');
  });

  it('Recepción, con todos en «Ya no se venden»: el aviso primero, luego el tropiezo y la lista de abajo', () => {
    const html = renderToStaticMarkup(<PaquetesVista lectura={{ paquetes: [fuera], puedeCambiar: false }} conTerminos={false} />);
    const aviso = html.indexOf('Solo Gerencia los cambia.');
    expect(aviso).toBeGreaterThanOrEqual(0);
    expect(aviso).toBeLessThan(html.indexOf('No hay paquetes a la venta'));
    expect(html.indexOf('No hay paquetes a la venta')).toBeLessThan(html.indexOf('Ya no se venden'));
    expect(html).not.toContain('Paquete nuevo');
  });
});

describe('«Ya no se venden» (crítica 1, F5, vuelta 2)', () => {
  const vende: PaqueteAjuste = { ...fuera, id: 'b', nombre: '12 clases', aLaVenta: true, alumnas: 14 };
  it('los que se venden arriba, sin pestañas; los otros, abajo y cerrados, con su número', () => {
    const html = renderToStaticMarkup(<PaquetesVista lectura={{ paquetes: [vende, fuera, { ...fuera, id: 'c', nombre: '20 clases' }], puedeCambiar: true }} conTerminos={false} />);
    expect(html).not.toContain('role="tab"');
    expect(html.indexOf('12 clases')).toBeLessThan(html.indexOf('Ya no se venden'));
    expect(html).toMatch(/Ya no se venden<\/b><span[^>]*>2<\/span>/);
    expect(html).not.toContain('20 clases');
  });
  it('sin ninguno que no se venda, no sale', () => {
    const html = renderToStaticMarkup(<PaquetesVista lectura={{ paquetes: [vende], puedeCambiar: true }} conTerminos={false} />);
    expect(html).not.toContain('Ya no se venden');
  });
});
