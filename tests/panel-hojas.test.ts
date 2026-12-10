import { describe, expect, it } from 'vitest';
import { abrirHoja, cerrarHoja, type EstadoDeHojas } from '@/lib/panel/hojas';

const NADA: EstadoDeHojas<string> = { hoja: null, abierta: false, vez: 0 };

describe('una hoja abierta a la vez', () => {
  it('cada apertura cuenta; al cerrar se queda pintada, con la misma `vez`', () => {
    const una = abrirHoja(NADA, 'agregar');
    expect(una).toEqual({ hoja: 'agregar', abierta: true, vez: 1 });
    expect(cerrarHoja(una, 1)).toEqual({ hoja: 'agregar', abierta: false, vez: 1 });
    expect(abrirHoja(cerrarHoja(una, 1), 'agregar').vez).toBe(2);
  });
  it('se cerró mientras guardaba y se abrió otra: el cierre de la primera no cierra la segunda', () => {
    const primera = abrirHoja(NADA, 'mover');
    const segunda = abrirHoja(cerrarHoja(primera, primera.vez), 'cancelar-clase');
    // El servidor contesta tarde y la primera llama su `onOpenChange(false)`.
    expect(cerrarHoja(segunda, primera.vez)).toBe(segunda);
    expect(cerrarHoja(segunda, segunda.vez).abierta).toBe(false);
  });
});
