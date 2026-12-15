import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ComoPaga, LigasDelPago, apoyoDelPago } from '@/components/panel/alumnas/como-paga';
import type { PaqueteParaVender } from '@/lib/equipo/para-vender';
import { PAGO_VACIO, cuentaDelPago, elegirCortesia, elegirReparto, escribirMonto, tocarForma, type EstadoPago, type Forma } from '@/lib/panel/alumnas/pago';

const DOCE: PaqueteParaVender = { key: '12', name: '12 clases', classes: 12, validityDays: 30, priceCents: 210000, isTrial: false, recommended: true, yaLaTomo: false, conOtraCuenta: null };
// Con dos o más, antes «Diferentes formas de pago» (crítica 1, 2026-12-15): sin el reparto, tocar otra la cambia.
const toca = (...fs: Forma[]) => fs.reduce((e: EstadoPago, f) => tocarForma(e, f), elegirReparto(PAGO_VACIO, fs.length > 1));
const ligas = (estado: EstadoPago, extra: { cortesia?: boolean; apagado?: boolean } = {}) =>
  renderToStaticMarkup(<LigasDelPago estado={estado} alCambiar={() => {}} cortesia {...extra} />);
const ligaDe = (html: string, texto: string) => html.split('<button').slice(1).find((b) => b.includes(texto)) ?? '';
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

  it('el renglón de las ligas (crítica 1, 2026-12-15): «Es cortesía» a la izquierda y «Diferentes formas de pago» a la derecha', () => {
    const html = ligas(toca('efectivo'));
    expect(html).toMatch(/Es cortesía<\/button>[\s\S]*Diferentes formas de pago<\/button>/);
    expect(html).not.toContain('no se cobra');
    expect(ligaDe(html, 'Es cortesía')).toContain('aria-pressed="false"');
    expect(ligaDe(html, 'Diferentes formas de pago')).toContain('aria-pressed="false"');
    expect(ligas(elegirCortesia(PAGO_VACIO, true))).toMatch(/aria-pressed="true"[^>]*>[\s\S]*Es cortesía<\/button>/);
  });

  it('las ligas van justo bajo las tres formas, también con el reparto: antes de los montos (crítica 1, 2026-12-15)', () => {
    const conLigas = (estado: EstadoPago, extra: { conFormas?: boolean } = {}) =>
      renderToStaticMarkup(<ComoPaga paquete={DOCE} abajo="Vence el viernes 8 de enero" estado={estado} alCambiar={() => {}} ligas={{ cortesia: true }} {...extra} />);
    const dos = conLigas(toca('efectivo', 'tarjeta'));
    expect(dos).toMatch(/aria-label="Cómo paga"[\s\S]*Diferentes formas de pago<\/button>[\s\S]*aria-label="Cuánto con cada forma"[\s\S]*role="status"/);
    expect(conLigas(toca('efectivo'))).toMatch(/aria-label="Cómo paga"[\s\S]*Es cortesía<\/button>[\s\S]*role="status"/);
    // Sin `ligas`, o sin las formas (solo cortesía), no salen.
    expect(pinta(toca('efectivo'))).not.toContain('Diferentes formas de pago');
    expect(conLigas(PAGO_VACIO, { conFormas: false })).not.toContain('Diferentes formas de pago');
  });

  it('sin dar cortesías, o con el reparto prendido, solo «Diferentes formas de pago»; prendida, lo dice', () => {
    const sin = ligas(PAGO_VACIO, { cortesia: false });
    expect(sin).not.toContain('Es cortesía');
    expect(ligaDe(sin, 'Diferentes formas de pago')).toContain('aria-pressed="false"');
    const reparto = ligas(elegirReparto(toca('efectivo'), true));
    expect(reparto).not.toContain('Es cortesía');
    expect(ligaDe(reparto, 'Diferentes formas de pago')).toContain('aria-pressed="true"');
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
    expect(ligas(PAGO_VACIO, { apagado: true }).match(/<button[^>]*\sdisabled=""/g)).toHaveLength(2);
  });
});
