import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PasoPago, PasoPaquete } from '@/components/panel/alumnas/pasos-venta';
import type { PaqueteParaVender } from '@/lib/equipo/para-vender';
import { PAGO_VACIO, QUE_ALTA, elegirCortesia, elegirReparto, escribirMonto, tocarForma, type EstadoPago, type Forma } from '@/lib/panel/alumnas/pago';
import { noSePudo } from '@/lib/panel/alumnas/venta';

const DOCE: PaqueteParaVender = { key: '12', name: '12 clases', classes: 12, validityDays: 30, priceCents: 210000, isTrial: false, recommended: true, yaLaTomo: false, conOtraCuenta: null };
const MUESTRA: PaqueteParaVender = { ...DOCE, key: 'muestra', name: 'Clase muestra', classes: 1, priceCents: 15000, isTrial: true, recommended: false };
const NO_SE_GUARDO = noSePudo('guardar');
// Con dos o más, antes «Diferentes formas de pago» (crítica 1, 2026-12-15): sin el reparto, tocar otra la cambia.
const toca = (...fs: Forma[]) => fs.reduce((e: EstadoPago, f) => tocarForma(e, f), elegirReparto(PAGO_VACIO, fs.length > 1));
const nada = () => {};
/**
 * Cada botón, hasta su `</button>` (sin lo que viene después), por su texto. Un botón encendido no lleva `disabled=""`:
 * no se busca solo «disabled», que también sale en su clase (`disabled:cursor-not-allowed`, `button.tsx`; revisión aparte,
 * I1). Uno apagado y enfocable (`loading`) lleva `aria-disabled="true"` y, de Base UI, `data-disabled=""`: por eso, para el
 * `disabled` de verdad, `/\sdisabled=""/`.
 */
const boton = (html: string, texto: string) => html.split('<button').slice(1).map((b) => b.split('</button>')[0]).find((b) => b.includes(texto)) ?? '';
const pago = (e: EstadoPago, extra: Partial<Parameters<typeof PasoPago>[0]> = {}) =>
  renderToStaticMarkup(<PasoPago paquete={DOCE} abajo="Vence el viernes 8 de enero" pago={e} alCambiar={nada} puede={{ vender: true, cortesia: true }} error={null} guardando={false} alRegresar={nada} alPagar={nada} {...extra} />);
const paquete = (extra: Partial<Parameters<typeof PasoPaquete>[0]> = {}) =>
  renderToStaticMarkup(<PasoPaquete paquetes={[MUESTRA, DOCE]} elegido={null} alElegir={nada} apoyo={null} error={null} alSeguir={nada} {...extra} />);

describe('el paso del paquete', () => {
  it('los paquetes; «Seguir: cómo paga» apagado sin elegido; sin «No, todavía no» (sale con la ✕: D-69; crítica 1, 2026-12-15)', () => {
    const html = paquete();
    expect(html).toContain('role="radiogroup"');
    expect(boton(html, 'Seguir: cómo paga')).toContain('disabled=""');
    expect(html).not.toContain('No, todavía no');
  });
  it('con el elegido se puede seguir y dice cuándo empieza; con error, el error va solo', () => {
    const ok = paquete({ elegido: '12', apoyo: 'Empieza hoy y vence el viernes 8 de enero.' });
    expect(boton(ok, 'Seguir: cómo paga')).not.toContain('disabled=""');
    // En celular va un renglón de apoyo: el de arriba («Le quedan…»); este, solo en computadora (2026-12-12).
    expect(ok).toMatch(/<div class="max-lg:hidden"><p[^>]*>(?:(?!<\/p>)[\s\S])*Empieza hoy y vence el viernes 8 de enero\./);
    const mal = paquete({ apoyo: 'Empieza hoy y vence el viernes 8 de enero.', error: 'Ese paquete ya no se vende.' });
    expect(mal).toMatch(/role="alert"[\s\S]*Ese paquete ya no se vende\./);
    expect(mal).not.toContain('Empieza hoy');
  });
  it('sin paquetes a la venta: lo dice y no se puede seguir', () => {
    const html = paquete({ paquetes: [] });
    expect(html).toContain('No hay paquetes a la venta');
    expect(boton(html, 'Seguir: cómo paga')).toContain('disabled=""');
  });
});

describe('el paso del pago', () => {
  it('sin forma: «Elige cómo paga» apagado, su renglón y la cortesía', () => {
    const html = pago(PAGO_VACIO);
    expect(boton(html, 'Elige cómo paga')).toContain('disabled=""');
    expect(html).toContain('Tú le cobras; aquí queda anotado cómo pagó.');
    expect(html).toContain('Es cortesía</button>');
  });
  it('una forma: «Ya pagó $2,100» encendido, su renglón y la cortesía (D-51: con una forma, sí)', () => {
    const html = pago(toca('efectivo'));
    expect(boton(html, 'Ya pagó $2,100')).not.toContain('disabled=""');
    expect(html).toContain('Recibe los $2,100 en efectivo.');
    expect(html).toContain('Es cortesía</button>');
    expect(html).toContain('Regresar');
  });
  it('dos formas: sin cortesía y el botón dice lo que falta', () => {
    const html = pago(toca('efectivo', 'tarjeta'));
    expect(html).not.toContain('Es cortesía</button>');
    expect(boton(html, 'Falta escribir un monto')).toContain('disabled=""');
  });
  it('quitar una forma con montos escritos vuelve a «Ya pagó $2,100»', () => {
    const html = pago(tocarForma(escribirMonto(toca('efectivo', 'tarjeta'), 'efectivo', '1000'), 'tarjeta'));
    expect(boton(html, 'Ya pagó $2,100')).not.toContain('disabled=""');
    expect(html).not.toContain('<input');
  });
  it('cortesía: «Es cortesía: dárselo», su renglón y la boleta en $0', () => {
    const html = pago(elegirCortesia(toca('efectivo'), true));
    expect(boton(html, 'Es cortesía: dárselo')).not.toContain('disabled=""');
    expect(html).toContain('Queda anotado que fue cortesía y que la diste tú.');
    expect(html).toContain('$0');
  });
  it('sin `paquetes.cortesia`: nunca la liga', () => {
    expect(pago(toca('efectivo'), { puede: { vender: true, cortesia: false } })).not.toContain('Es cortesía</button>');
    expect(pago(PAGO_VACIO, { puede: { vender: true, cortesia: false } })).not.toContain('Es cortesía');
    // «Diferentes formas de pago» sí sale (crítica 1, 2026-12-15).
    expect(pago(PAGO_VACIO, { puede: { vender: true, cortesia: false } })).toContain('Diferentes formas de pago');
  });
  it('solo cortesía: sin las formas ni la liga, con su botón', () => {
    const html = pago(elegirCortesia(PAGO_VACIO, true), { puede: { vender: false, cortesia: true } });
    expect(html).not.toContain('aria-label="Cómo paga"');
    expect(html).not.toContain('Es cortesía</button>');
    expect(html).not.toContain('Diferentes formas de pago');
    expect(boton(html, 'Es cortesía: dárselo')).not.toContain('disabled=""');
  });
  it('con error se va el apoyo; las ligas, el renglón de estado y lo escrito se quedan (crítica 1, 2026-12-15)', () => {
    const una = pago(toca('efectivo'), { error: NO_SE_GUARDO });
    expect(una).toMatch(/role="alert"[\s\S]*No se pudo guardar/);
    expect(una).not.toContain('Recibe los $2,100');
    expect(una).toContain('Es cortesía</button>');
    expect(una).toContain('Diferentes formas de pago');
    const falta = pago(escribirMonto(escribirMonto(toca('efectivo', 'tarjeta'), 'efectivo', '1000'), 'tarjeta', '1000'), { error: NO_SE_GUARDO });
    expect(falta).toContain('Faltan $100 para completar los $2,100.');
    expect(falta).toContain('value="1,000"');
  });
  it('guardando: «Un momento…» apagado sin perder el foco (aria-disabled, no disabled), sin «Regresar», y las formas, los montos y la cortesía apagados', () => {
    const html = pago(toca('efectivo'), { guardando: true });
    expect(boton(html, 'Un momento…')).toContain('aria-disabled="true"');
    expect(boton(html, 'Un momento…')).not.toMatch(/\sdisabled=""/);
    expect(html).not.toContain('Regresar');
    for (const f of ['Efectivo', 'Tarjeta', 'Transferencia']) expect(boton(html, f), f).toMatch(/\sdisabled=""/);
    expect(boton(html, 'Es cortesía')).toMatch(/\sdisabled=""/);
    expect(boton(html, 'Diferentes formas de pago')).toMatch(/\sdisabled=""/);
    const dos = pago(escribirMonto(toca('efectivo', 'tarjeta'), 'efectivo', '1000'), { guardando: true });
    const campos = dos.split('<input').slice(1).map((i) => i.split('>')[0]);
    expect(campos).toHaveLength(2);
    for (const c of campos) expect(c).toMatch(/\sdisabled=""/);
    // Sin guardar, nada de eso va apagado.
    expect(boton(pago(toca('efectivo')), 'Efectivo')).not.toMatch(/\sdisabled=""/);
  });
  it('la cortesía va debajo de las formas y antes del renglón de apoyo, como el dibujo (`pago6h`, p6-linea.js:249-250)', () => {
    const html = pago(toca('efectivo'));
    expect(html.indexOf('aria-label="Cómo paga"')).toBeLessThan(html.indexOf('Es cortesía</button>'));
    expect(html.indexOf('Es cortesía</button>')).toBeLessThan(html.indexOf('Recibe los $2,100 en efectivo.'));
  });
  it('lo de las otras hojas (9, 13 y 14): arriba de la boleta, `que` en el botón, su texto al guardar y apagado mientras relee', () => {
    const html = pago(toca('efectivo'), { que: QUE_ALTA, arriba: <p aria-label="Paso 3 de 3" /> });
    expect(html.indexOf('aria-label="Paso 3 de 3"')).toBeLessThan(html.indexOf('12 clases'));
    expect(boton(html, 'Ya pagó $2,100: darla de alta')).not.toContain('disabled=""');
    expect(boton(pago(toca('efectivo'), { que: QUE_ALTA, releyendo: true }), 'Ya pagó $2,100: darla de alta')).toContain('disabled=""');
    expect(boton(pago(toca('efectivo'), { guardando: true, guardandoTexto: 'Dándola de alta…' }), 'Dándola de alta…')).toContain('aria-disabled="true"');
  });
});
