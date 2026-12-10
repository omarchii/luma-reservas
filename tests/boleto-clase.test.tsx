import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BoletoClase } from '@/components/panel/boleto-clase';

const cami = { id: 'c1', name: 'Camila Ruiz', short: 'Cami', first: 'Camila', photo: '/fotos/cami-sm.webp' };
const sinFoto = { ...cami, photo: null };

describe('el boleto de la clase', () => {
  it('la hora en Young Serif de 32, el día arriba, la foto de la coach y su nombre para el lector', () => {
    const html = renderToStaticMarkup(<BoletoClase dia="Hoy, miércoles 9" hora="10:00" coach={cami} detalle={<span>Quedan 2 lugares</span>} />);
    expect(html).toMatch(/<h3 class="[^"]*font-heading[^"]*text-\[2rem\][^"]*">10:00 AM/);
    expect(html).toContain('Hoy, miércoles 9');
    expect(html).toContain('src="/fotos/cami-sm.webp"');
    expect(html).toContain('<span class="sr-only">, con Cami</span>');
    expect(html).toContain('Quedan 2 lugares');
    // En blanco, con la sombra de tarjeta (p6-linea.css:6).
    expect(html).toContain('bg-surface');
    expect(html).toContain('shadow-card');
  });

  it('sin foto, la inicial de la coach sobre arena', () => {
    const html = renderToStaticMarkup(<BoletoClase hora="08:00" coach={sinFoto} />);
    expect(html).toMatch(/<b[^>]*>C<\/b>/);
    expect(html).toContain('bg-arena');
  });

  it('sin hora: «Elige la hora»', () => {
    const html = renderToStaticMarkup(<BoletoClase hora={null} coach={null} />);
    expect(html).toContain('Elige la hora');
    expect(html).not.toContain('sr-only');
    // En carbón, como el dibujo (p6-linea.js:105; p1-linea.css:101): no va en letra secundaria.
    expect(html).not.toContain('text-muted-ink');
  });

  it('cancelada: la hora tachada, la foto en gris y «Cancelada» en lugar del detalle', () => {
    const html = renderToStaticMarkup(<BoletoClase hora="19:00" coach={cami} cancelada detalle={<span>DETALLE</span>} />);
    expect(html).toContain('line-through');
    expect(html).toContain('grayscale');
    expect(html).toContain('Cancelada');
    expect(html).not.toContain('DETALLE');
  });

  it('lo de abajo baja de renglón si no cabe (letra «Más grande»), en lugar de salirse', () => {
    const html = renderToStaticMarkup(<BoletoClase hora="19:00" coach={cami} detalle="con Cami · 4 de 5" />);
    expect(html).toContain('flex-wrap');
    expect(html).not.toContain('whitespace-nowrap');
  });

  it('cancelada con otro texto (el Inicio: «Se canceló», «Pasó de las 7:00 PM a las 8:00 PM»)', () => {
    const html = renderToStaticMarkup(<BoletoClase hora="19:00" coach={cami} cancelada textoCancelada="Se canceló" />);
    expect(html).toContain('Se canceló');
    expect(html).not.toContain('Cancelada');
  });

  it('cancelada con un texto largo: a 390 baja de renglón sin separar la hora de su AM o PM', () => {
    const html = renderToStaticMarkup(<BoletoClase hora="19:00" coach={cami} cancelada textoCancelada="Pasó de las 7:00 PM a las 8:00 PM" />);
    expect(html).toContain('Pasó de las\u00a07:00\u00a0PM a las\u00a08:00\u00a0PM');
    expect(html).toContain('text-balance');
  });

  it('dentro de un botón (`como="span"`): sin div, p ni h3 (contenido de frase; sin un encabezado por clase)', () => {
    const html = renderToStaticMarkup(<BoletoClase como="span" dia="Hoy" hora="09:00" coach={cami} tamano="lista" detalle="Quedan 2" />);
    expect(html).not.toMatch(/<(div|p|h3)[\s>]/);
    expect(html).toContain('9:00 AM');
  });

  it('en una lista: la foto chica y la hora de 24', () => {
    const html = renderToStaticMarkup(<BoletoClase hora="09:00" coach={cami} tamano="lista" />);
    expect(html).toContain('text-[1.5rem]');
    // `cn` borra un leading que va antes de un tamaño de letra.
    expect(html).toContain('leading-[1.08]');
    expect(html).toContain('w-12');
  });
});
