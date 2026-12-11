import { describe, expect, it } from 'vitest';
import { ICONOS_APP } from '@/lib/ajustes/icono';
import { NOMBRE_CORTO, NOTA_IPHONE, botonIcono, textoOpcion } from '@/lib/panel/ajustes/icono';

describe('Ícono de la app', () => {
  it('cada opción de ICONOS_APP tiene su nombre corto, el del dibujo, y el de hoy va marcado', () => {
    expect(Object.keys(NOMBRE_CORTO).sort()).toEqual([...ICONOS_APP].sort());
    expect(ICONOS_APP.map((i) => NOMBRE_CORTO[i])).toEqual(['Marfil', 'Marfil y tierra', 'Tierra', 'Carbón', 'La L']);
    expect(textoOpcion('marfil-carbon', 'marfil-carbon')).toBe('Marfil · hoy');
    expect(textoOpcion('carbon', 'marfil-carbon')).toBe('Carbón');
  });

  it('el botón: usar el elegido; recién guardado, «Es el ícono de hoy»; con el de hoy, elegir otro', () => {
    expect(botonIcono('carbon', 'marfil-carbon', false)).toEqual({ texto: 'Usar el ícono carbón', puede: true });
    expect(botonIcono('marfil', 'marfil-carbon', false)).toEqual({ texto: 'Usar el ícono marfil y tierra', puede: true });
    expect(botonIcono('marfil-carbon', 'tierra', false)).toEqual({ texto: 'Usar el ícono marfil', puede: true });
    expect(botonIcono('ele', 'marfil-carbon', false)).toEqual({ texto: 'Usar la L', puede: true });
    expect(botonIcono('marfil-carbon', 'marfil-carbon', false)).toEqual({ texto: 'Elige otro para cambiarlo', puede: false });
    expect(botonIcono('carbon', 'carbon', true)).toEqual({ texto: 'Es el ícono de hoy', puede: false });
  });

  it('el único renglón de apoyo dice lo del iPhone (duda nueva 4, decidida por el usuario)', () => {
    expect(NOTA_IPHONE).toBe('En iPhone, quien ya la tiene lo ve al volver a instalarla.');
  });
});
