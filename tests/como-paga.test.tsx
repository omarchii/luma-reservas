import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ComoPaga, LigaCortesia, apoyoDelPago } from '@/components/panel/alumnas/como-paga';
import type { PaqueteParaVender } from '@/lib/equipo/para-vender';
import { PAGO_VACIO, cuentaDelPago, elegirCortesia, escribirMonto, tocarForma, type EstadoPago, type Forma } from '@/lib/panel/alumnas/pago';

const DOCE: PaqueteParaVender = { key: '12', name: '12 clases', classes: 12, validityDays: 30, priceCents: 210000, isTrial: false, recommended: true, yaLaTomo: false, conOtraCuenta: null };
const toca = (...fs: Forma[]) => fs.reduce((e: EstadoPago, f) => tocarForma(e, f), PAGO_VACIO);
const pinta = (estado: EstadoPago, extra: { conFormas?: boolean; apagado?: boolean } = {}) =>
  renderToStaticMarkup(<ComoPaga paquete={DOCE} abajo="Vence el viernes 8 de enero" estado={estado} alCambiar={() => {}} {...extra} />);
const campo = (html: string, forma: string) => html.split('<input').slice(1).find((i) => i.includes(`aria-label="Cuánto paga ${forma}"`)) ?? '';
const estadoDe = (html: string) => /<p[^>]*role="status"[^>]*>([\s\S]*?)<\/p>/.exec(html)?.[1] ?? '';

describe('¿Cómo paga?', () => {
  it('sin elegir: la boleta con su precio, las tres formas sin apretar y el renglón de estado vacío', () => {
    const html = pinta(PAGO_VACIO);
    expect(html).toMatch(/12 clases[\s\S]*Vence el viernes 8 de enero[\s\S]*\$2,100/);
    expect(html).toContain('role="group" aria-label="Cómo paga"');
    expect(html.match(/aria-pressed="false"/g)).toHaveLength(3);
    expect(html).not.toContain('<input');
    expect(html).toMatch(/<p[^>]*role="status"[^>]*aria-live="polite"[^>]*class="sr-only"/);
    expect(estadoDe(html)).toBe('');
  });

  it('una forma: apretada, sin número y sin montos', () => {
    const html = pinta(toca('efectivo'));
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).not.toContain(', primera');
    expect(html).not.toContain('<input');
  });

  it('dos formas: numeradas, dos montos y la última se pone sola', () => {
    const html = pinta(toca('efectivo', 'tarjeta'));
    expect(html).toContain(', primera');
    expect(html).toContain(', segunda');
    expect(html).toContain('role="group" aria-label="Cuánto con cada forma"');
    expect(campo(html, 'en efectivo')).toContain('inputMode="numeric"'); // React lo escribe así en el HTML
    expect(campo(html, 'con tarjeta')).toContain('aria-describedby');
    expect(html.match(/Se pone solo/g)).toHaveLength(1);
    expect(estadoDe(html)).toContain('Escribe el primer monto; el otro se pone solo.');
  });

  it('cuadra: la otra se llena con lo que falta y el estado lo dice en carbón', () => {
    const html = pinta(escribirMonto(toca('efectivo', 'tarjeta'), 'efectivo', '1000'));
    expect(campo(html, 'en efectivo')).toContain('value="1,000"');
    expect(campo(html, 'con tarjeta')).toContain('value="1,100"');
    expect(estadoDe(html)).toContain('Cuadra: los montos suman $2,100.');
    expect(html).toMatch(/role="status"[^>]*class="[^"]*font-medium/);
  });
  it('el renglón de estado no se tapa: con los botones fijos, se queda encima de ellos (Fable, dif. 5)', () => {
    const html = pinta(escribirMonto(toca('efectivo', 'tarjeta'), 'efectivo', '1000'));
    expect(html).toMatch(/role="status"[^>]*class="[^"]*sticky bottom-\(--alto-botones\)/);
    // Sin estado (una forma), nada que fijar.
    expect(pinta(toca('efectivo'))).not.toContain('sticky');
  });

  it('falta, sobra y «$1,200» escrito con signo y comas', () => {
    const falta = pinta(escribirMonto(escribirMonto(toca('efectivo', 'tarjeta'), 'efectivo', '1000'), 'tarjeta', '1000'));
    expect(falta).not.toContain('Se pone solo');
    expect(estadoDe(falta)).toContain('Faltan $100 para completar los $2,100.');
    const sobra = pinta(escribirMonto(escribirMonto(toca('efectivo', 'tarjeta'), 'efectivo', '$1,500'), 'tarjeta', '1,000'));
    expect(campo(sobra, 'en efectivo')).toContain('value="1,500"');
    expect(estadoDe(sobra)).toContain('Sobran $400: revisa los montos.');
  });

  it('la primera se lleva todo: la otra queda vacía y el estado dice qué hacer', () => {
    const html = pinta(escribirMonto(toca('efectivo', 'tarjeta'), 'efectivo', '2100'));
    expect(campo(html, 'con tarjeta')).toContain('value=""');
    expect(estadoDe(html)).toContain('Una forma quedó en $0: baja la otra o quítala.');
  });

  it('un número enorme se corta a 6 cifras y la otra queda en $0', () => {
    const html = pinta(escribirMonto(toca('efectivo', 'tarjeta'), 'efectivo', '99999999'));
    expect(campo(html, 'en efectivo')).toContain('value="999,999"');
    expect(campo(html, 'con tarjeta')).toContain('value=""');
    expect(estadoDe(html)).toContain('Sobran $997,899: revisa los montos.');
  });

  it('tres formas: tres números y la tercera se pone sola', () => {
    const html = pinta(escribirMonto(escribirMonto(toca('efectivo', 'tarjeta', 'transferencia'), 'efectivo', '700'), 'tarjeta', '700'));
    expect(html).toContain(', tercera');
    expect(campo(html, 'por transferencia')).toContain('value="700"');
    expect(estadoDe(html)).toContain('Cuadra: los montos suman $2,100.');
  });

  it('quitar una forma con montos escritos: vuelve a ser una, sin montos', () => {
    const html = pinta(tocarForma(escribirMonto(toca('efectivo', 'tarjeta'), 'efectivo', '1000'), 'tarjeta'));
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).not.toContain('<input');
  });

  it('cortesía: la boleta en $0 y ninguna forma apretada; sin formas si no vende', () => {
    const html = pinta(elegirCortesia(toca('efectivo'), true));
    expect(html).toMatch(/12 clases[\s\S]*\$0/);
    expect(html).not.toContain('$2,100');
    expect(html).not.toContain('aria-pressed="true"');
    expect(pinta(elegirCortesia(PAGO_VACIO, true), { conFormas: false })).not.toContain('aria-label="Cómo paga"');
  });

  it('la liga de cortesía dice si está prendida', () => {
    expect(renderToStaticMarkup(<LigaCortesia estado={PAGO_VACIO} alCambiar={() => {}} />)).toMatch(/aria-pressed="false"[^>]*>[\s\S]*Es cortesía: no se cobra/);
    expect(renderToStaticMarkup(<LigaCortesia estado={elegirCortesia(PAGO_VACIO, true)} alCambiar={() => {}} />)).toContain('aria-pressed="true"');
  });

  it('el renglón de apoyo: uno con una forma, sin forma o con cortesía; ninguno con el pago repartido', () => {
    const texto = (e: EstadoPago) => apoyoDelPago(cuentaDelPago(e, 210000)).map((n) => renderToStaticMarkup(<>{n}</>)).join('');
    expect(texto(toca('efectivo'))).toContain('Recibe los $2,100 en efectivo.');
    expect(texto(toca('tarjeta'))).toContain('Cóbrale los $2,100 en la terminal.');
    expect(texto(toca('transferencia'))).toContain('Revisa que ya te llegaron los $2,100.');
    expect(texto(PAGO_VACIO)).toContain('Tú le cobras; aquí queda anotado cómo pagó.');
    expect(texto(elegirCortesia(PAGO_VACIO, true))).toContain('Queda anotado que fue cortesía y que la diste tú.');
    expect(apoyoDelPago(cuentaDelPago(toca('efectivo', 'tarjeta'), 210000))).toEqual([]);
  });

  it('apagado (mientras la hoja guarda): las formas, los montos y la liga no se tocan; lo escrito se queda', () => {
    const estado = escribirMonto(toca('efectivo', 'tarjeta'), 'efectivo', '1000');
    const html = pinta(estado, { apagado: true });
    expect(html.match(/<button[^>]*\sdisabled=""/g)).toHaveLength(3);
    expect(campo(html, 'en efectivo')).toMatch(/^[^>]*\sdisabled=""/);
    expect(campo(html, 'con tarjeta')).toMatch(/^[^>]*\sdisabled=""/);
    expect(campo(html, 'en efectivo')).toContain('value="1,000"');
    expect(pinta(estado)).not.toContain('disabled=""');
    expect(renderToStaticMarkup(<LigaCortesia estado={PAGO_VACIO} alCambiar={() => {}} apagado />)).toContain('disabled=""');
  });
});
