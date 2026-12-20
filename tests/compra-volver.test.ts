import { describe, expect, it } from 'vitest';
import { PARAM_VOLVIO, vuelveDePagar } from '@/lib/compra/volver';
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
