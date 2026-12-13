import { describe, expect, it } from 'vitest';
import { empezarDeNuevo, soloCodigo } from '@/lib/alumna/codigo';

describe('el código de 6 números', () => {
  it('se queda solo con los números, hasta seis', () => {
    expect(soloCodigo('482 916')).toBe('482916');
    expect(soloCodigo('Tu código es 482916.')).toBe('482916');
    expect(soloCodigo('4829167')).toBe('482916');
    expect(soloCodigo('abc')).toBe('');
  });
});

/*
 * Decisión del usuario (2026-12-11): tras un código equivocado, lo que se teclee, pegue o borre empieza de nuevo desde la
 * primera casilla. El campo trae los seis números; `seleccion` es lo que estaba seleccionado justo antes del cambio.
 */
describe('tras un código equivocado', () => {
  const MALO = '482916';

  it.each<[string, string, [number, number] | null, string]>([
    ['teclear con los seis seleccionados (como queda el campo)', '7', [0, 6], '7'],
    ['teclear el mismo primer número', '4', [0, 6], '4'],
    ['teclear con el cursor al final (la tocó)', '4829167', [6, 6], '7'],
    ['teclear con el cursor en medio', '4827916', [3, 3], '7'],
    ['teclear con el cursor al principio', '7482916', [0, 0], '7'],
    ['teclear con dos seleccionados', '48716', [2, 4], '7'],
    ['borrar con los seis seleccionados', '', [0, 6], ''],
    ['borrar con el cursor al final', '48291', [6, 6], ''],
    ['borrar con el cursor en medio', '48916', [3, 3], ''],
    ['suprimir hacia adelante con el cursor al principio', '82916', [0, 0], ''],
    ['pegar el código nuevo con los seis seleccionados', '102030', [0, 6], '102030'],
    ['pegar con espacio', '102 030', [0, 6], '102030'],
    ['pegar con el cursor al final', '482916102030', [6, 6], '102030'],
    ['el autollenado del teléfono, que cambia el campo entero sin avisar antes', '102030', null, '102030'],
    ['lo que se suma al final, si el teclado no avisa antes', '482916102030', null, '102030'],
    ['teclear una letra', 'a', [0, 6], ''],
    // Se perdió la selección (tocó las casillas) o quedó una vieja, y el teléfono cambia el campo entero.
    ['el código completo, con el cursor al final', '102030', [6, 6], '102030'],
    ['el código completo, con el cursor en medio', '102030', [3, 3], '102030'],
    ['el código completo, con el cursor al principio', '102030', [0, 0], '102030'],
    ['el código completo con espacio, con el cursor al final', '102 030', [6, 6], '102030'],
    ['el mismo código completo, con el cursor al final', '482916', [6, 6], '482916'],
    ['el mismo código completo, con los seis seleccionados', '482916', [0, 6], '482916'],
    ['teclear el mismo número sobre el único seleccionado', '482916', [1, 2], '8'],
    ['borrar de un golpe lo que hay antes del cursor', '916', [3, 3], ''],
    // Navegadores que no avisan antes (sin `beforeinput`): se compara lo escrito con lo de antes.
    ['borrar el último, sin aviso', '48291', null, ''],
    ['borrar uno de en medio, sin aviso', '48916', null, ''],
    ['teclear en medio, sin aviso', '4827916', null, '7'],
    ['teclear al principio, sin aviso', '7482916', null, '7'],
    ['pegar en medio, sin aviso', '482102030916', null, '102030'],
    ['teclear con los seis seleccionados, sin aviso: el primer número no se pierde', '7', null, '7'],
    ['el mismo código completo, sin aviso', '482916', null, '482916'],
  ])('%s', (_nombre, escrito, seleccion, queda) => {
    expect(empezarDeNuevo(MALO, escrito, seleccion)).toBe(queda);
  });
});
