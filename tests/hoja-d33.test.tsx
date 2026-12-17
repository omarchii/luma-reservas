import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock('@/components/kit/undo-toast', () => ({ showUndo: vi.fn() }));
// La `Sheet` de verdad va en un portal, que sin navegador no pinta nada: aquí solo interesa la clase que le pasa la hoja.
vi.mock('@/components/kit/sheet', () => ({
  Sheet: ({ className, children, sinSalida }: { className?: string; children?: ReactNode; sinSalida?: boolean }) => (
    <div data-hoja="" data-sin-salida={sinSalida || undefined} className={className}>
      {children}
    </div>
  ),
}));

import { toast } from 'sonner';
import { showUndo } from '@/components/kit/undo-toast';
import { Forma } from '@/components/panel/forma';
import { BotonesHoja, CuerpoHojaD33, HojaD33, NumeroGrande, NumerosGrandes, Pie, Tropiezo, useHojaAbierta } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { arbol, todos } from './helpers/arbol-html';
import { estadoDeLectura } from '@/lib/panel/lectura';

const apoyo = [<Pie key="a" icono={<svg />}>Le avisamos a Ivonne en su app y por correo.</Pie>];
const enOrden = (html: string, textos: string[]) => {
  const pos = textos.map((t) => html.indexOf(t));
  return pos.every((n) => n >= 0) && pos.every((n, i) => i === 0 || n > pos[i - 1]);
};

describe('la hoja D-33', () => {
  it('alta: alto fijo, 85 % en celular (el tope de toda hoja, D-66) y 680 desde 600 (el campo no brinca con cada letra); sin `alta`, el de su contenido', () => {
    const hoja = (alta?: boolean) => renderToStaticMarkup(<HojaD33 open onOpenChange={() => {}} icono={<svg />} titulo="Buscar una alumna" alta={alta} botones={null} />);
    expect(hoja(true)).toMatch(/[ "]h-\[85dvh\]/);
    expect(hoja(true)).toContain('ventana:h-[min(42.5rem,86dvh)]');
    expect(hoja(true)).not.toContain('94dvh');
    expect(hoja()).not.toMatch(/[ "](ventana:)?h-\[/);
  });

  it('desde 600 es ventana de 500 (D-66: la tableta como la computadora), no desde 1024', () => {
    const html = renderToStaticMarkup(<HojaD33 open onOpenChange={() => {}} icono={<svg />} titulo="x" botones={null} />);
    expect(html).toContain('ventana:w-[min(31.25rem,calc(100vw-2.5rem))]');
    expect(html).not.toMatch(/[ "]lg:w-/);
  });

  it('lo de adentro sabe si la hoja sigue abierta (mientras baja, ya no); fuera de una hoja, abierta', () => {
    const Dice = () => <i>{useHojaAbierta() ? 'ABIERTA' : 'CERRADA'}</i>;
    const hoja = (open: boolean) => renderToStaticMarkup(<HojaD33 open={open} onOpenChange={() => {}} icono={<svg />} titulo="x" botones={null}><Dice /></HojaD33>);
    expect(hoja(true)).toContain('ABIERTA');
    expect(hoja(false)).toContain('CERRADA');
    expect(renderToStaticMarkup(<Dice />)).toContain('ABIERTA');
  });

  it('sin error: el boleto, lo elegido, los renglones de apoyo, las ligas y los botones, en ese orden', () => {
    const html = renderToStaticMarkup(
      <CuerpoHojaD33 boleto={<div>BOLETO</div>} apoyo={apoyo} secundarias={<a href="#x">LIGA</a>} botones={<button type="button">Reservar</button>}>
        <div>ELEGIDO</div>
      </CuerpoHojaD33>,
    );
    expect(enOrden(html, ['BOLETO', 'ELEGIDO', 'Le avisamos a Ivonne', 'LIGA', 'Reservar'])).toBe(true);
    expect(html).not.toContain('role="alert"');
  });

  it('el renglón de apoyo (`Pie`) no lleva tope de 272: solo las hojas de Clases de la crítica lo ponen (decisión del usuario, 2026-12-16)', () => {
    const html = renderToStaticMarkup(<CuerpoHojaD33 apoyo={[<Pie key="p" icono={<svg />}>Le avisamos a Ivonne.</Pie>]} botones={null} />);
    expect(todos(arbol(html)).filter((n) => n.clases.some((c) => c.includes('17rem')))).toEqual([]);
  });

  it('en celular, con el teclado arriba (`data-teclado` de buscar alumna), el boleto se guarda (D-66, bloque 10)', () => {
    const html = renderToStaticMarkup(<CuerpoHojaD33 boleto={<div data-boleto="">clase</div>} botones={null}><div data-teclado="">buscar</div></CuerpoHojaD33>);
    expect(html).toContain('max-ventana:has-[[data-teclado]]:[&amp;&gt;[data-boleto]]:hidden');
  });

  it('`errorParejo`: el error se reparte parejo en sus renglones (casos 14 y 16 del dinero); sin él, como siempre', () => {
    const error = (parejo?: boolean) => renderToStaticMarkup(<CuerpoHojaD33 error="Lo más lejos que puede vencer es el 12 dic 2027, a un año de hoy." errorParejo={parejo} botones={null} />);
    expect(error(true)).toMatch(/role="alert"[^>]*>[\s\S]*?<\/svg><span class="[^"]*\btext-balance\b/);
    expect(error(true)).not.toContain('text-pretty');
    expect(error()).not.toContain('text-balance');
  });

  it('con error, el error va solo (D-54): toma el lugar del apoyo y de las ligas; lo elegido y los botones se quedan', () => {
    const html = renderToStaticMarkup(
      <CuerpoHojaD33 boleto={<div>BOLETO</div>} apoyo={apoyo} secundarias={<a href="#x">LIGA</a>} error="No se pudo reservar. Vuelve a intentar." botones={<button type="button">Reservar</button>}>
        <div>ELEGIDO</div>
      </CuerpoHojaD33>,
    );
    expect(html).not.toContain('Le avisamos a Ivonne');
    expect(html).not.toContain('LIGA');
    expect(enOrden(html, ['BOLETO', 'ELEGIDO', 'No se pudo reservar', 'Reservar'])).toBe(true);
    // Se mece una vez (.mece de la 3d, 4.3) y lo anuncia el lector.
    expect(html).toMatch(/<p[^>]*role="alert"[^>]*class="[^"]*\bmece\b/);
  });

  it('el error lleva el triángulo, no el círculo (bloque 8, J: `c-err`, 20 de ícono, 8 de espacio, 14 en tierra)', () => {
    const html = renderToStaticMarkup(<CuerpoHojaD33 error="No se pudo mover. Vuelve a intentar." botones={null} />);
    const alerta = html.match(/<p[^>]*role="alert"[^>]*>[\s\S]*?<\/p>/)![0];
    expect(alerta).toContain('lucide-triangle-alert');
    expect(alerta).not.toContain('circle-alert');
    expect(alerta).toMatch(/class="[^"]*\bgap-2\b[^"]*text-\[0\.875rem\][^"]*font-medium text-em/);
  });

  it('el error como el dibujo de la crítica 1 (c1-a.css:54-55 y 92): el triángulo fuera del texto, todo al centro, el texto a la izquierda; en celular, a 272', () => {
    const html = renderToStaticMarkup(<CuerpoHojaD33 error="Alguien acaba de agregar una clase a las 8:00. Revisa el día." botones={null} />);
    const alerta = html.match(/<p[^>]*role="alert"[^>]*>[\s\S]*?<\/p>/)![0];
    // El renglón es flex, al centro, con el ícono arriba (align-items:flex-start, libre-c.css:118) y sin encogerse.
    expect(alerta).toMatch(/^<p[^>]*class="[^"]*\bflex\b[^"]*\bitems-start\b[^"]*\bjustify-center\b[^"]*\bself-center\b/);
    expect(alerta).not.toContain('text-center');
    // El ícono va fuera del texto: primero el svg, después el texto en su caja; nada en la línea.
    expect(alerta).toMatch(/<svg[^>]*class="[^"]*\bsize-5\b[^"]*\bshrink-0\b[^"]*"[^>]*>[\s\S]*?<\/svg><span class="([^"]*)">Alguien acaba de agregar/);
    expect(alerta).not.toMatch(/\binline-block\b|\bmr-2\b/);
    const caja = /<\/svg><span class="([^"]*)">/.exec(alerta)![1].split(' ');
    expect(caja).toEqual(expect.arrayContaining(['text-left', 'text-pretty', 'max-ventana:max-w-[17rem]']));
    // En ventana (tableta y computadora) no hay tope.
    expect(caja.filter((c) => c.includes('max-w'))).toEqual(['max-ventana:max-w-[17rem]']);
  });

  it('la ✕ sale solo si la hoja no trae otra salida (`sinSalida`, D-66): sin él, no se pide', () => {
    const hoja = (sinSalida?: boolean) => renderToStaticMarkup(<HojaD33 open onOpenChange={() => {}} icono={<svg />} titulo="x" sinSalida={sinSalida} botones={null} />);
    expect(hoja(true)).toContain('data-sin-salida="true"');
    expect(hoja()).not.toContain('data-sin-salida');
    // No se cuela al cuerpo como atributo.
    expect(hoja(true).match(/sin-?salida/gi)).toHaveLength(1);
  });

  it('el renglón chico: ícono en tierra y una frase al centro (b1-pie)', () => {
    const html = renderToStaticMarkup(apoyo[0]);
    expect(html).toContain('justify-center');
    expect(html).toContain('[&amp;&gt;svg]:text-em');
    expect(html).toContain('text-[0.875rem]');
  });

  it('el número grande: el número en Young Serif de 28 y qué cuenta en 13', () => {
    const html = renderToStaticMarkup(<NumeroGrande valor={3} etiqueta="con lugar" />);
    expect(html).toMatch(/<b class="[^"]*font-heading[^"]*text-\[1\.75rem\][^"]*">3<\/b>/);
    expect(html).toContain('con lugar');
  });

  it('los números grandes en columnas iguales; con `enFila`, en celular cada uno en renglón y sin ícono (b1-nf; cambio aceptado 26)', () => {
    const nums = (enFila?: boolean) =>
      renderToStaticMarkup(
        <NumerosGrandes enFila={enFila}>
          <NumeroGrande valor={6} etiqueta="le quedan hoy" icono={<svg />} />
        </NumerosGrandes>,
      );
    expect(nums()).toContain('grid-flow-col');
    expect(nums()).not.toContain('max-ventana:');
    expect(nums(true)).toContain('max-ventana:[&amp;&gt;p]:flex-row');
    expect(nums(true)).toContain('max-ventana:[&amp;&gt;p]:text-left');
    expect(nums(true)).toContain('max-ventana:[&amp;&gt;p&gt;svg]:hidden');
  });

  it('los botones: en celular uno sobre otro (230 de ancho); desde 600 en un renglón, el principal a la derecha', () => {
    const html = renderToStaticMarkup(<BotonesHoja principal={<button type="button">Sí</button>} secundario={<button type="button">No</button>} />);
    expect(html).toContain('flex-col');
    expect(html).toContain('*:min-w-[14.375rem]');
    expect(html).toContain('ventana:flex-row-reverse');
    expect(enOrden(html, ['Sí', 'No'])).toBe(true);
    const fila = renderToStaticMarkup(<BotonesHoja enFila principal={<button type="button">Abrir clase</button>} secundario={<button type="button">Mejor no</button>} />);
    expect(fila).toContain('max-ventana:flex-row-reverse');
    expect(fila).toContain('max-ventana:[&amp;&gt;:first-child]:flex-1');
    // Con la letra grande, si los dos no caben en el renglón, el segundo baja: ninguno se corta.
    expect(html).toContain('ventana:flex-wrap');
    expect(fila).toContain('max-ventana:flex-wrap');
    expect(fila).toContain('max-ventana:[&amp;&gt;:first-child]:min-w-fit');
  });

  it('un tropiezo dentro de la hoja: ícono, título y su frase (si la lleva)', () => {
    const html = renderToStaticMarkup(<Tropiezo icono={<svg />} titulo="Sin conexión" texto="Revisa tu internet." />);
    expect(html).toMatch(/<h3[^>]*>Sin conexión<\/h3>/);
    expect(html).toContain('Revisa tu internet.');
    expect(renderToStaticMarkup(<Tropiezo icono={<svg />} titulo="Esta clase ya está llena" />)).not.toContain('<p');
  });
});

describe('«Listo» arriba', () => {
  beforeEach(() => vi.clearAllMocks());
  it('sin deshacer: el aviso de siempre', () => {
    avisarListo('Listo. Ivonne quedó en el lugar 4 de las 10:00 AM.');
    expect(toast.success).toHaveBeenCalledWith('Listo. Ivonne quedó en el lugar 4 de las 10:00 AM.');
    expect(showUndo).not.toHaveBeenCalled();
  });
  it('con deshacer: el aviso con «Deshacer» (showUndo, 7 s), con su palomita', () => {
    const deshacer = async () => ({ ok: true as const, data: undefined });
    avisarListo('Listo. Se agregó la clase de las 7:00 PM.', deshacer);
    expect(showUndo).toHaveBeenCalledWith('Listo. Se agregó la clase de las 7:00 PM.', deshacer, undefined, 'listo');
    expect(toast.success).not.toHaveBeenCalled();
  });
  it('con hecho: el aviso de después de deshacer sale del resultado', () => {
    const deshacer = async () => ({ ok: true as const, data: { siguenAbiertos: ['2026-12-18'] } });
    const hecho = (d: { siguenAbiertos: string[] }) => `Siguen ${d.siguenAbiertos.length}`;
    avisarListo('Listo. Las alumnas ya pueden reservar hasta el domingo 20.', deshacer, hecho);
    expect(showUndo).toHaveBeenCalledWith('Listo. Las alumnas ya pueden reservar hasta el domingo 20.', deshacer, hecho, 'listo');
  });
});

describe('cargando con forma', () => {
  it('tres huesos por omisión, anunciado al lector, sin círculo que gira', () => {
    const html = renderToStaticMarkup(<Forma />);
    expect(html).toContain('role="status"');
    expect(html).toContain('Cargando…');
    expect(html.match(/data-hueso=""/g)).toHaveLength(3);
    expect(html).toContain('bg-hueso');
  });
  it('los renglones y el alto que se pidan', () => {
    const html = renderToStaticMarkup(<Forma renglones={5} alto={72} />);
    expect(html.match(/data-hueso=""/g)).toHaveLength(5);
    expect(html).toContain('height:4.5rem');
  });
});

describe('la lectura que no se pisa', () => {
  it('sin clave, nada; con otra clave, cargando; con la suya, la lista o el error', () => {
    const ok = { clave: 'a', r: { ok: true as const, data: [1] } };
    expect(estadoDeLectura(null, ok)).toBeNull();
    expect(estadoDeLectura('b', ok)).toEqual({ tipo: 'cargando' });
    expect(estadoDeLectura('a', null)).toEqual({ tipo: 'cargando' });
    expect(estadoDeLectura('a', ok)).toEqual({ tipo: 'lista', datos: [1] });
    expect(estadoDeLectura('a', { clave: 'a', r: { ok: false, message: 'No encontramos esa clase.' } })).toEqual({ tipo: 'error', mensaje: 'No encontramos esa clase.' });
  });
});
