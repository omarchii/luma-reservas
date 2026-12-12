import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FiguraLugares, LeyendaLugares } from '@/components/panel/figura-lugares';
import type { Lugar } from '@/lib/panel/lugares';

const l = (numero: number, estado: Lugar['estado'], alumna: string | null = null): Lugar => ({ numero, etiqueta: `Lugar ${numero}`, estado, reformerId: `rf${numero}`, reservaId: null, alumna });
const cinco = [l(1, 'ocupado', 'Camila'), l(2, 'ocupado', 'Renata'), l(3, 'libre'), l(4, 'elegido'), l(5, 'apartado')];
const nada = () => {};

describe('la figura de lugares, chica', () => {
  it('auto: reformers en celular y círculos en computadora, con su resumen para el lector', () => {
    const html = renderToStaticMarkup(<FiguraLugares lugares={cinco} etiqueta="Clase de las 10:00 AM" />);
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Clase de las 10:00 AM: 2 de 5 lugares ocupados · 1 apartado"');
    expect(html).toMatch(/data-forma="reformers"[^>]*class="[^"]*lg:hidden/);
    expect(html).toMatch(/data-forma="circulos"[^>]*class="[^"]*hidden lg:inline-flex/);
    expect(html).not.toContain('type="radio"');
  });

  it('una sola forma cuando se pide', () => {
    const html = renderToStaticMarkup(<FiguraLugares lugares={cinco} forma="circulos" etiqueta="x" />);
    expect(html).not.toContain('data-forma="reformers"');
    expect(html.match(/<i [^>]*data-estado=/g)).toHaveLength(5);
  });

  it('una clase que ya pasó: el que faltó en aro tierra con cruz, los círculos de 13 y la leyenda', () => {
    const html = renderToStaticMarkup(<FiguraLugares lugares={[l(1, 'llego'), l(2, 'falto'), l(3, 'libre')]} forma="circulos" leyenda pasada etiqueta="x" />);
    expect(html).toMatch(/data-estado="falto"[^>]*class="[^"]*var\(--em\)/);
    expect(html).toContain('size-[0.8125rem]');
    expect(html).toContain('Llegó');
    expect(html).toContain('Faltó');
    expect(html).toContain('aria-label="x: 1 llegó · 1 faltó"');
  });

  it('los círculos son de un solo tamaño, sin marcas, con la lista a medias o con todas', () => {
    for (const estados of [['ocupado', 'ocupado', 'libre'], ['llego', 'ocupado', 'libre'], ['llego', 'falto', 'libre']] as const) {
      const html = renderToStaticMarkup(<FiguraLugares lugares={estados.map((e, i) => l(i + 1, e))} forma="circulos" etiqueta="x" />);
      expect(html.match(/size-\[0\.6875rem\]/g)).toHaveLength(3);
      expect(html).not.toContain('size-[0.8125rem]');
    }
  });

  it('`pasada`: de 13 aunque la clase pasada no haya tenido reservas', () => {
    const html = renderToStaticMarkup(<FiguraLugares lugares={[l(1, 'libre'), l(2, 'libre')]} forma="circulos" pasada etiqueta="x" />);
    expect(html.match(/size-\[0\.8125rem\]/g)).toHaveLength(2);
  });

  it('la leyenda sola, para ponerla una vez arriba de la semana', () => {
    const html = renderToStaticMarkup(<LeyendaLugares />);
    expect(html).toContain('Llegó');
    expect(html).toContain('Faltó');
    expect(html).toContain('Lugar sin reservar');
  });
});

describe('la figura de lugares, grande', () => {
  it('para elegir: radios nativos en un fieldset; solo el libre y el elegido se pueden tocar', () => {
    const html = renderToStaticMarkup(<FiguraLugares lugares={cinco} tamano="grande" alElegir={nada} paraQuien="Ivonne" etiqueta="Los cinco lugares" />);
    expect(html).toContain('<legend class="sr-only">Los cinco lugares</legend>');
    expect(html.match(/type="radio"/g)).toHaveLength(5);
    expect(html.match(/type="radio"[^>]*disabled=""/g)).toHaveLength(3);
    expect(html).toMatch(/aria-label="Lugar 4, para Ivonne"[^>]*checked=""|checked=""[^>]*aria-label="Lugar 4, para Ivonne"/);
    expect(html).toContain('aria-label="Lugar 1, de Camila"');
    expect(html).toContain('aria-label="Lugar 3, libre"');
    expect(html).toContain('aria-label="Lugar 5, apartado para la lista de espera"');
    // Debajo: el nombre de quien lo tiene, «Libre» o para quién es.
    expect(html).toContain('>Camila<');
    expect(html).toContain('>Libre<');
    expect(html).toContain('>Ivonne<');
  });

  it('sin elegir: solo se ve, cada lugar con su etiqueta', () => {
    const html = renderToStaticMarkup(<FiguraLugares lugares={cinco} tamano="grande" etiqueta="Los cinco lugares" />);
    expect(html).not.toContain('type="radio"');
    expect(html).toContain('role="group"');
    // Con papel de imagen: `aria-label` en un `span` sin papel no lo lee nadie y axe lo marca (aria-prohibited-attr).
    expect(html).toContain('role="img" aria-label="Lugar 3, libre"');
  });

  it('el toque mide al menos 44 de ancho y el foco es el del kit', () => {
    const html = renderToStaticMarkup(<FiguraLugares lugares={cinco} tamano="grande" alElegir={nada} etiqueta="x" />);
    expect(html.match(/min-w-11/g)).toHaveLength(5);
    expect(html).toContain('peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-(--em)');
    expect(html).toContain('motion-safe:peer-enabled:peer-active:scale-[.94]');
  });

  it('hasta cinco, en un renglón: columnas iguales si el contenedor mide al menos 18rem, y el nombre que no cabe, con «…»', () => {
    const html = renderToStaticMarkup(<FiguraLugares lugares={cinco} tamano="grande" alElegir={nada} paraQuien="Ivonne" etiqueta="x" />);
    expect(html).toMatch(/^<div class="@container\/lugares/);
    expect(html).toContain('@min-[18rem]/lugares:grid-cols-[repeat(var(--lugares),minmax(0,1fr))]');
    expect(html).toContain('--lugares:5');
    expect(html.match(/@min-\[18rem\]\/lugares:text-ellipsis/g)).toHaveLength(5);
    // El nombre completo, al pasar el ratón: solo donde hay una persona.
    expect(html.match(/title="/g)).toHaveLength(3);
    for (const n of ['Camila', 'Renata', 'Ivonne']) expect(html).toContain(`title="${n}"`);
    expect(renderToStaticMarkup(<FiguraLugares lugares={cinco} tamano="grande" etiqueta="x" />).match(/title="/g)).toHaveLength(2);
  });

  it('con seis o más, siguen bajando de renglón cuando no caben', () => {
    const html = renderToStaticMarkup(<FiguraLugares lugares={[...cinco, l(6, 'libre')]} tamano="grande" alElegir={nada} etiqueta="x" />);
    expect(html).toContain('auto-fit');
    expect(html).not.toContain('@min-[18rem]');
  });

  it('columnas iguales, del ancho de la palabra más larga (la de quien va a quedar también cuenta)', () => {
    const letras = (nombre: string, paraQuien?: string) =>
      renderToStaticMarkup(<FiguraLugares lugares={[l(1, 'ocupado', nombre), l(2, 'libre')]} tamano="grande" alElegir={nada} paraQuien={paraQuien} etiqueta="x" />).match(/--letras:(\d+)/)?.[1];
    expect(letras('Camila')).toBe('6');
    expect(letras('María Fernanda')).toBe('8');
    expect(letras('Camila', 'Maximiliana')).toBe('11');
  });

  it('con la lista empezada, el lector oye de quién es el lugar y si ya llegó o faltó', () => {
    const html = renderToStaticMarkup(<FiguraLugares lugares={[l(1, 'llego', 'Camila'), l(2, 'falto', 'Renata'), l(3, 'libre')]} tamano="grande" alElegir={nada} etiqueta="Los lugares" />);
    expect(html).toContain('aria-label="Lugar 1, de Camila, llegó"');
    expect(html).toContain('aria-label="Lugar 2, de Renata, faltó"');
    expect(html.match(/type="radio"[^>]*disabled=""/g)).toHaveLength(2);
  });
});
