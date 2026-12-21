import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RelojApartado } from '@/components/alumna/compra/reloj-apartado';
import type { FormaReloj } from '@/lib/alumna/compra-textos';

/*
 * El reloj del lugar apartado (T1): «Apartado · te quedan m:ss» en gris de apoyo con el número en carbón; con menos de 2
 * minutos, todo en tierra (`.gn-a-rj` y `.gn-b-rj` de la pieza a y b del dibujo; respuesta 2 del usuario).
 */

const AHORA = '2026-11-30T15:00:00.000Z';
const en = (seg: number) => new Date(Date.parse(AHORA) + seg * 1000).toISOString();
const pinta = (seg: number, forma?: FormaReloj) => renderToStaticMarkup(<RelojApartado hasta={en(seg)} ahora={AHORA} forma={forma} />);
const texto = (h: string) => h.replace(/<[^>]+>/g, '');

describe('RelojApartado', () => {
  it('a 8:47: el texto, el número en carbón y de ancho fijo, la voz entera', () => {
    const h = pinta(527);
    expect(texto(h)).toBe('Apartado · te quedan 8:47');
    expect(h).toContain('role="timer"');
    expect(h).toContain('aria-label="Tu lugar está apartado. Te quedan 8 minutos 47 segundos"');
    const numero = h.match(/<b class="([^"]*)">8:47<\/b>/)?.[1].split(' ') ?? [];
    expect(numero).toEqual(expect.arrayContaining(['text-ink', 'tabular-nums', 'font-semibold']));
    expect(h).toContain('text-(--a-txt2)');
    expect(h).not.toContain('text-em');
  });
  it('a 1:48 (menos de 2 minutos): todo en tierra', () => {
    const h = pinta(108);
    expect(texto(h)).toBe('Apartado · te quedan 1:48');
    expect(h).toContain('text-em');
    expect(h).not.toContain('text-ink');
    expect(h).not.toContain('text-(--a-txt2)');
  });
  it('a 0:00: en tierra, sin bajar de cero', () => {
    expect(texto(pinta(0))).toBe('Apartado · te quedan 0:00');
    expect(texto(pinta(-30))).toBe('Apartado · te quedan 0:00');
    expect(pinta(0)).toContain('text-em');
  });
  it('a 2:00 justos todavía no es poco', () => {
    expect(pinta(120)).not.toContain('text-em');
    expect(pinta(119)).toContain('text-em');
  });
  it.each([
    ['te-quedan', 'Te quedan 6:12'],
    ['numero', '6:12'],
  ] as const)('en el horario (R31), %s: «%s», con la voz completa', (forma, dice) => {
    const h = pinta(372, forma);
    expect(texto(h)).toBe(dice);
    expect(h).toContain('aria-label="Tu lugar está apartado. Te quedan 6 minutos 12 segundos"');
  });
  it('el color cambia en 200 ms, sin transición con menos movimiento', () => {
    const h = pinta(527);
    expect(h).toContain('transition-colors');
    expect(h).toContain('duration-200');
    expect(h).toContain('motion-reduce:transition-none');
  });
  it('variante boleto: el renglón de Pago (`.go-rj`), carbón con el número de 17 px a la derecha', () => {
    const h = renderToStaticMarkup(<RelojApartado hasta={en(527)} ahora={AHORA} variante="boleto" />);
    expect(texto(h)).toBe('Apartado · te quedan8:47');
    const fila = h.match(/^<span role="timer"[^>]*class="([^"]*)"/)?.[1].split(' ') ?? [];
    expect(fila).toEqual(expect.arrayContaining(['flex', 'w-full', 'gap-2', 'text-sm', 'text-ink', 'transition-colors', 'duration-200', 'motion-reduce:transition-none']));
    expect(h).toContain('size-4');
    const numero = h.match(/<b class="([^"]*)">8:47<\/b>/)?.[1].split(' ') ?? [];
    expect(numero).toEqual(expect.arrayContaining(['ml-auto', 'font-heading', 'text-[17px]', 'font-normal', 'tabular-nums', 'text-ink']));
    expect(h).toContain('aria-label="Tu lugar está apartado. Te quedan 8 minutos 47 segundos"');
    expect(h).not.toContain('em-photo');
  });
  it('variante boleto con menos de 2 minutos: todo el renglón en tierra (`--l-tierra`, el em-photo de la app)', () => {
    const h = renderToStaticMarkup(<RelojApartado hasta={en(108)} ahora={AHORA} variante="boleto" />);
    expect(h.match(/text-em-photo/g)).toHaveLength(2);
    expect(h).not.toContain('text-ink');
  });
  it('acepta la hora como fecha', () => {
    expect(texto(renderToStaticMarkup(<RelojApartado hasta={new Date(en(527))} ahora={AHORA} />))).toBe('Apartado · te quedan 8:47');
  });
});
