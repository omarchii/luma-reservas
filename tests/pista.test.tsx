import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { moverEn, Pista } from '@/components/kit/pista';
import { medidasDePista } from '@/components/kit/pista-estilos';

const OPCIONES = [
  { value: 'normal', label: 'Normal' },
  { value: 'grande', label: 'Grande' },
  { value: 'mas', label: 'Más grande' },
] as const;
type Valor = (typeof OPCIONES)[number]['value'];
const pinta = (value: Valor | null) =>
  renderToStaticMarkup(<Pista label="Tamaño de la letra" options={OPCIONES} value={value} onChange={() => {}} />);

describe('la pista: las flechas', () => {
  it('derecha y abajo avanzan, y de la última pasan a la primera', () => {
    expect(moverEn('ArrowRight', 0, 2)).toBe(1);
    expect(moverEn('ArrowDown', 2, 2)).toBe(0);
  });
  it('izquierda y arriba regresan, y de la primera pasan a la última', () => {
    expect(moverEn('ArrowLeft', 0, 2)).toBe(2);
    expect(moverEn('ArrowUp', 1, 2)).toBe(0);
  });
  it('Inicio y Fin van a la primera y a la última', () => {
    expect(moverEn('Home', 2, 2)).toBe(0);
    expect(moverEn('End', 0, 2)).toBe(2);
  });
  it('otra tecla no mueve', () => {
    expect(moverEn('a', 1, 2)).toBeNull();
    expect(moverEn('Enter', 1, 2)).toBeNull();
  });
});

describe('la pista: lo que miden sus palabras (para apretarse sola)', () => {
  it('cuántas opciones y cuánto miden juntas, en em de Outfit 500 (15.3 las de Permisos), con un poco de más', () => {
    const m = medidasDePista(['Todas', 'Gerencia', 'Recepción', 'Coaches']);
    expect(m['--n']).toBe(4);
    expect(m['--k']).toBeGreaterThan(15.3);
    expect(m['--k']).toBeLessThan(15.3 * 1.07);
  });
  it('los acentos y la ñ miden lo mismo que su letra', () => {
    expect(medidasDePista(['Más', 'ñu'])).toEqual(medidasDePista(['Mas', 'nu']));
  });
});

describe('la pista: lo que pinta', () => {
  it('es un grupo de opciones con una sola elegida', () => {
    const html = pinta('grande');
    expect(html).toContain('role="radiogroup"');
    expect(html).toContain('aria-label="Tamaño de la letra"');
    expect(html.match(/role="radio"/g)).toHaveLength(3);
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1);
  });
  it('solo la elegida lleva la pastilla arena', () => {
    const html = pinta('grande');
    expect(html.match(/bg-arena/g)).toHaveLength(1);
    expect(html).toMatch(/aria-checked="true"(?:(?!<\/button>).)*bg-arena/);
  });
  it('cada palabra va al centro y en un renglón', () => {
    const html = pinta('normal');
    expect(html).toContain('justify-center');
    expect(html).toContain('whitespace-nowrap');
  });
  it('sin elegida no hay pastilla y el Tab entra por la primera', () => {
    const html = pinta(null);
    expect(html).not.toContain('bg-arena');
    expect(html.match(/tabindex="0"/g)).toHaveLength(1);
    expect(html.indexOf('tabindex="0"')).toBeLessThan(html.indexOf('Grande'));
  });
});
