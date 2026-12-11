import { describe, expect, it } from 'vitest';
import { altoFijo } from '@/lib/panel/botones-fijos';

describe('los botones de la hoja, fijos solo cuando no cabe', () => {
  it('si la hoja cabe entera, no se fijan (también con la fracción de píxel que redondea el navegador)', () => {
    expect(altoFijo({ contenido: 500, visible: 500, botones: 46 })).toBe(0);
    expect(altoFijo({ contenido: 501, visible: 500, botones: 46 })).toBe(0);
  });
  it('si se corta, aunque sea por 2 o 3 px, se fijan y dicen cuánto tapan', () => {
    expect(altoFijo({ contenido: 503, visible: 500, botones: 46 })).toBe(74);
    // «Agregar una clase» a 1440 × 900.
    expect(altoFijo({ contenido: 700, visible: 620, botones: 46 })).toBe(74);
  });
  it('con el teclado abierto no tapan casi la mitad de lo que queda: no se fijan', () => {
    expect(altoFijo({ contenido: 700, visible: 240, botones: 106 })).toBe(0);
    expect(altoFijo({ contenido: 700, visible: 640, botones: 106 })).toBe(134);
  });
  it('sin botones (o con un campo entre ellos), nunca', () => {
    expect(altoFijo({ contenido: 900, visible: 500, botones: 0 })).toBe(0);
  });
});
