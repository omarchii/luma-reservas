import { describe, expect, it } from 'vitest';
import { PARAM_VOLVIO, conMarca, volvioDe, vuelveDePagar } from '@/lib/compra/volver';
import { direccionDeCompra } from '@/lib/pagos/reloj';

/*
 * «Vuelve de pagar» (revisión de T0, I1): la dirección de la compra lo trae y la página lo lee aunque la pasarela sume
 * parámetros suyos (si Conekta los suma, y cuáles, no está escrito: research/tecnica/conekta-seccion-12.md).
 */
describe('vuelveDePagar', () => {
  it('la dirección que se le da a la pasarela vuelve con «volvió de pagar»', () => {
    const url = new URL(direccionDeCompra('7f1c2a8e-3b4d-4c5e-8f9a-0b1c2d3e4f5a', { NODE_ENV: 'test' }));
    expect(url.searchParams.get(PARAM_VOLVIO)).toBe('1');
    expect(vuelveDePagar(url.search)).toBe(true);
  });

  it('aguanta los parámetros que sume la pasarela', () => {
    expect(vuelveDePagar('?volvio=1&checkout_id=x')).toBe(true);
    expect(vuelveDePagar('checkout_id=x&volvio=1&order_id=ord_1')).toBe(true);
    expect(vuelveDePagar(new URLSearchParams('volvio=1&checkout_id=x'))).toBe(true);
    // Lo que da la página de Next (`searchParams`), también con el parámetro repetido.
    expect(vuelveDePagar({ volvio: '1', checkout_id: 'x' })).toBe(true);
    expect(vuelveDePagar({ volvio: ['0', '1'] })).toBe(true);
    // Si la pasarela pegara los suyos con otro «?».
    expect(vuelveDePagar('?volvio=1?checkout_id=x')).toBe(true);
  });

  it('sin «volvio=1», no vuelve de pagar', () => {
    for (const b of ['', '?', '?checkout_id=x', '?volvio=0', '?volvio=', '?volvio=11', '?volvio=si', '?Volvio=1']) expect(vuelveDePagar(b), b).toBe(false);
    expect(vuelveDePagar({})).toBe(false);
    expect(vuelveDePagar({ volvio: undefined })).toBe(false);
  });
});

describe('volvioDe: la marca con su hora (segunda revisión de T3, hallazgo 3)', () => {
  const T = 1_796_831_473_000;
  it('«1» cuenta desde ahora; una hora, desde ella, 2 minutos', () => {
    expect(volvioDe('?volvio=1&checkout_id=x', T)).toEqual({ desde: T, vigente: true });
    expect(volvioDe({ volvio: String(T - 119_999) }, T)).toEqual({ desde: T - 119_999, vigente: true });
    expect(volvioDe({ volvio: String(T - 120_000) }, T)).toEqual({ desde: T - 120_000, vigente: false });
    expect(volvioDe({ volvio: [String(T - 300_000), String(T - 5_000)] }, T)).toEqual({ desde: T - 5_000, vigente: true });
  });
  it('una hora futura no es vigente, pero cuenta: se pregunta antes de dejar pagar (tercera vuelta, 6)', () => {
    for (const v of [String(T + 1), '9999999999999']) expect(volvioDe({ volvio: v }, T), v).toEqual({ desde: T, vigente: false });
    // Con otra que ya pasó, manda esa.
    expect(volvioDe({ volvio: ['9999999999999', String(T - 5_000)] }, T)).toEqual({ desde: T - 5_000, vigente: true });
  });
  it('una rara no cuenta', () => {
    for (const v of ['0', '-1', '1e12', '17968314730001', 'si', '']) expect(volvioDe({ volvio: v }, T), v).toBeNull();
    expect(volvioDe({}, T)).toBeNull();
  });
  it('conMarca: la cambia o la quita sin tocar lo demás', () => {
    expect(conMarca('https://luma.test/compra/x?volvio=1&checkout_id=z#a', T)).toBe(`/compra/x?volvio=${T}&checkout_id=z#a`);
    expect(conMarca(`https://luma.test/compra/x?volvio=${T}`, null)).toBe('/compra/x');
  });
});
