import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/app/panel/clases/actions', () => ({ buscarAlumnasAction: vi.fn(), quedanAction: vi.fn() }));

import { BuscarAlumnaPaso, ResultadosBusqueda, SIN_ICONO_AL_BUSCAR, enfocarElCampo } from '@/components/panel/buscar-alumna';
import type { Quedan } from '@/lib/equipo/reservas';
import type { EstadoBusqueda } from '@/lib/panel/ultimas-alumnas';

const nada = () => {};
const ultimas = [{ id: 's1', name: 'Ivonne', lastName: 'Cruz' }];

describe('buscar una alumna', () => {
  it('el campo: «¿Para quién?», «Nombre o teléfono» y la lupa', () => {
    const html = renderToStaticMarkup(<BuscarAlumnaPaso alElegir={nada} />);
    expect(html).toContain('¿Para quién?');
    expect(html).toContain('placeholder="Nombre o teléfono"');
    expect(html).toContain('lucide-search');
  });
  it('sin escribir: las últimas abiertas bajo «Vinieron hace poco»; si no hay, nada', () => {
    expect(renderToStaticMarkup(<ResultadosBusqueda estado={{ tipo: 'ultimas' }} ultimas={ultimas} alElegir={nada} alReintentar={nada} />)).toMatch(/>Vinieron hace poco<[\s\S]*Ivonne Cruz/);
    expect(renderToStaticMarkup(<ResultadosBusqueda estado={{ tipo: 'ultimas' }} ultimas={[]} alElegir={nada} alReintentar={nada} />)).not.toContain('hace poco');
  });
  it('la hoja quita su ícono mientras se ve el paso de buscar (bloque 10, grupo E)', () => {
    expect(renderToStaticMarkup(<BuscarAlumnaPaso alElegir={nada} />)).toContain('data-buscar=""');
    expect(SIN_ICONO_AL_BUSCAR).toBe('has-[[data-buscar]]:[&_[data-icono]]:hidden');
  });
  it('buscando: la forma de cargando', () => {
    expect(renderToStaticMarkup(<ResultadosBusqueda estado={{ tipo: 'buscando' }} ultimas={ultimas} alElegir={nada} alReintentar={nada} />)).toContain('Cargando…');
  });
  it('vacío: «No encontramos a nadie con «…».»', () => {
    expect(renderToStaticMarkup(<ResultadosBusqueda estado={{ tipo: 'vacio', q: 'zzz' }} ultimas={[]} alElegir={nada} alReintentar={nada} />)).toContain('No encontramos a nadie con «zzz».');
  });
  it('error: el texto y «Intentar de nuevo»', () => {
    const html = renderToStaticMarkup(<ResultadosBusqueda estado={{ tipo: 'error', mensaje: 'Algo salió mal.' }} ultimas={[]} alElegir={nada} alReintentar={nada} />);
    expect(html).toMatch(/role="alert"[\s\S]*Algo salió mal\./);
    expect(html).toContain('Intentar de nuevo');
  });
  it('la lista: nombre y correo; lo de abajo (pie) va siempre', () => {
    const html = renderToStaticMarkup(
      <ResultadosBusqueda estado={{ tipo: 'lista', alumnas: [{ id: 's2', name: 'Ana', lastName: 'Ruiz', email: 'ana@prueba.mx', phone: null }] }} ultimas={ultimas} alElegir={nada} alReintentar={nada} pie={<p>PIE</p>} />,
    );
    expect(html).toContain('Ana Ruiz');
    expect(html).toContain('ana@prueba.mx');
    expect(html).not.toContain('Ivonne');
    expect(html).toContain('PIE');
  });
  it('para reservar: cuántas clases le quedan en lugar del correo; si dos se llaman igual, también el correo', () => {
    const a = (id: string, name: string, quedan: Quedan) => ({ id, name, lastName: 'Ruiz', email: `${id}@prueba.mx`, phone: null, quedan });
    const html = renderToStaticMarkup(
      <ResultadosBusqueda
        estado={{ tipo: 'lista', alumnas: [a('s2', 'Ana', { tipo: 'clases', paquete: '12 clases', quedan: 9 }), a('s3', 'Ana', { tipo: 'ilimitado' }), a('s4', 'Bea', { tipo: 'sin-clases', otroDia: false, ventaNoSirve: false, motivo: null })] }}
        ultimas={[]}
        alElegir={nada}
        alReintentar={nada}
      />,
    );
    expect(html).toMatch(/Ana Ruiz[\s\S]*12 clases · le quedan 9[\s\S]*s2@prueba\.mx[\s\S]*Ana Ruiz[\s\S]*Ilimitado[\s\S]*s3@prueba\.mx[\s\S]*Bea Ruiz[\s\S]*Sin clases/);
    expect(html).not.toContain('s4@prueba.mx');
  });
  it('el lector oye cuántas llegaron, o que no hay nadie, en un aviso que está siempre (y una sola vez)', () => {
    const aviso = (estado: EstadoBusqueda) =>
      renderToStaticMarkup(<ResultadosBusqueda estado={estado} ultimas={ultimas} alElegir={nada} alReintentar={nada} />).match(/<p role="status" class="([^"]*)">([^<]*)<\/p>/)!.slice(1);
    const ana = { id: 's2', name: 'Ana', lastName: 'Ruiz', email: 'ana@prueba.mx', phone: null };
    expect(aviso({ tipo: 'ultimas' })).toEqual(['sr-only', '']);
    expect(aviso({ tipo: 'buscando' })).toEqual(['sr-only', '']);
    expect(aviso({ tipo: 'error', mensaje: 'Algo salió mal.' })).toEqual(['sr-only', '']);
    expect(aviso({ tipo: 'lista', alumnas: [ana] })).toEqual(['sr-only', '1 alumna']);
    expect(aviso({ tipo: 'lista', alumnas: [ana, { ...ana, id: 's3' }] })).toEqual(['sr-only', '2 alumnas']);
    const [clase, texto] = aviso({ tipo: 'vacio', q: 'zzz' });
    expect(texto).toBe('No encontramos a nadie con «zzz».');
    expect(clase).not.toContain('sr-only');
  });
  it('un nombre largo baja de renglón y el correo se corta; el anillo del foco se ve', () => {
    const html = renderToStaticMarkup(
      <ResultadosBusqueda estado={{ tipo: 'lista', alumnas: [{ id: 's3', name: 'María Fernanda Guadalupe', lastName: 'Villavicencio Montemayor', email: 'maria.fernanda.guadalupe.villavicencio@prueba.mx', phone: null }] }} ultimas={[]} alElegir={nada} alReintentar={nada} />,
    );
    expect(html).toMatch(/<b class="[^"]*wrap-break-word[^"]*">María Fernanda/);
    expect(html).toMatch(/<span class="[^"]*\btruncate\b[^"]*">maria\.fernanda/);
    // `outline-none` apagaría también el de `focus-visible:outline-2` (Tailwind 4).
    expect(html).toContain('focus-visible:outline-2');
    expect(html).not.toMatch(/[" ]outline-none[" ]/);
  });
});

describe('el foco llega al campo de buscar y se queda (`enfocarElCampo`)', () => {
  /** El documento y los cuadros del navegador, de mentira: `cuadro()` corre lo pedido para el que sigue. */
  const pagina = () => {
    let pedidos = new Map<number, () => void>();
    let n = 0;
    vi.stubGlobal('requestAnimationFrame', (f: () => void) => (pedidos.set(++n, f), n));
    vi.stubGlobal('cancelAnimationFrame', (id: number) => void pedidos.delete(id));
    const doc = { activeElement: null as unknown };
    const pieza = (dentro: unknown[] = []) => {
      const el = { ownerDocument: doc, focus: () => void (doc.activeElement = el), contains: (x: unknown) => x === el || dentro.includes(x) };
      return el as unknown as HTMLElement;
    };
    const cuadro = () => {
      const deEste = pedidos;
      pedidos = new Map();
      for (const f of deEste.values()) f();
    };
    return { doc, pieza, cuadro, pedidos: () => pedidos.size };
  };
  afterEach(() => void vi.unstubAllGlobals());

  it('al regresar a este paso, la hoja pide el foco para sí en el mismo cuadro: el campo lo recupera', () => {
    const { doc, pieza, cuadro } = pagina();
    const campo = pieza();
    const hoja = pieza([campo]);
    enfocarElCampo(() => campo);
    // Base UI (`restoreFocus: 'popup'`), porque se quitó el botón que se tocó: enseguida y otra vez en el cuadro que sigue.
    hoja.focus();
    requestAnimationFrame(() => hoja.focus());
    cuadro();
    expect(doc.activeElement).toBe(hoja);
    cuadro();
    expect(doc.activeElement).toBe(campo);
  });
  it('si la persona ya se fue a otro control, no se lo quita', () => {
    const { doc, pieza, cuadro } = pagina();
    const [campo, cerrar] = [pieza(), pieza()];
    enfocarElCampo(() => campo);
    cuadro();
    expect(doc.activeElement).toBe(campo);
    cerrar.focus();
    cuadro();
    expect(doc.activeElement).toBe(cerrar);
  });
  it('si el paso se quita antes, en cualquiera de los dos cuadros, ya no pide nada', () => {
    const { doc, pieza, cuadro, pedidos } = pagina();
    const campo = pieza();
    enfocarElCampo(() => campo)();
    expect(pedidos()).toBe(0);
    const soltar = enfocarElCampo(() => campo);
    cuadro();
    soltar();
    expect(pedidos()).toBe(0);
    expect(doc.activeElement).toBe(campo);
  });
});
