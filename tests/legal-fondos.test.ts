import { describe, expect, it } from 'vitest';
import { fondosTras, formaDelCambio, partesQueCambiaron, siguienteVersion, type Fondo } from '@/lib/legal/fondos';

const doc = (secciones: [string, string][]) => ({ intro: 'Hola.', secciones: secciones.map(([titulo, texto]) => ({ titulo, bloques: [{ tipo: 'parrafo' as const, texto }] })) });

describe('partesQueCambiaron', () => {
  // Las secciones que se quitaron no cuentan (decidido por el usuario el 2026-12-08): la tarjeta nombra solo lo que la
  // alumna puede leer en el texto nuevo.
  it('las secciones que cambiaron o son nuevas, en el orden del texto nuevo; las que se quitaron no cuentan', () => {
    const base = doc([['Reservas', 'a'], ['Cancelaciones', 'b'], ['Pagos', 'c']]);
    expect(partesQueCambiaron(base, doc([['Reservas', 'a'], ['Cancelaciones', 'B'], ['Pagos', 'c']]))).toEqual(['Cancelaciones']);
    expect(partesQueCambiaron(base, doc([['Paquetes', 'p'], ['Reservas', 'a'], ['Pagos', 'C']]))).toEqual(['Paquetes', 'Pagos']);
    expect(partesQueCambiaron(base, base)).toEqual([]);
  });
  it('si solo se quitaron secciones, no hay partes', () => {
    const base = doc([['Reservas', 'a'], ['Cancelaciones', 'b'], ['Pagos', 'c']]);
    expect(partesQueCambiaron(base, doc([['Reservas', 'a'], ['Pagos', 'c']]))).toEqual([]);
  });
  it('dos secciones con el mismo título se comparan por su lugar entre las de ese título', () => {
    const base = doc([['Notas', 'a'], ['Pagos', 'p'], ['Notas', 'b']]);
    expect(partesQueCambiaron(base, base)).toEqual([]);
    expect(partesQueCambiaron(base, doc([['Notas', 'a'], ['Pagos', 'p'], ['Notas', 'B']]))).toEqual(['Notas']);
    // Una tercera con ese título es nueva.
    expect(partesQueCambiaron(base, doc([['Notas', 'a'], ['Pagos', 'p'], ['Notas', 'b'], ['Notas', 'c']]))).toEqual(['Notas']);
  });
  it('la introducción cuenta como una parte: «Introducción»', () => {
    expect(partesQueCambiaron(doc([['Reservas', 'a']]), { ...doc([['Reservas', 'a']]), intro: 'Otra.' })).toEqual(['Introducción']);
  });
  // Como las secciones que se quitaron: la tarjeta nombra solo lo que puede leer en el texto nuevo.
  it('si la introducción se quitó, no cuenta; si se pone una donde no había, sí', () => {
    const con = doc([['Reservas', 'a']]);
    const sin = { ...con, intro: '' };
    expect(partesQueCambiaron(con, sin)).toEqual([]);
    expect(partesQueCambiaron(sin, con)).toEqual(['Introducción']);
    expect(partesQueCambiaron(con, { ...doc([['Reservas', 'b']]), intro: '' })).toEqual(['Reservas']);
  });
});

describe('formaDelCambio (bloque 14, C3)', () => {
  const base = doc([['Reservas', 'a'], ['Cancelaciones', 'b'], ['Pagos', 'c']]);
  it('quitó una sección, o la introducción: «quito», aunque además cambie el orden', () => {
    expect(formaDelCambio(base, doc([['Reservas', 'a'], ['Pagos', 'c']]))).toBe('quito');
    expect(formaDelCambio(base, doc([['Pagos', 'c'], ['Reservas', 'a']]))).toBe('quito');
    expect(formaDelCambio(base, { ...base, intro: '' })).toBe('quito');
  });
  it('sin quitar nada, las mismas secciones en otro orden: «orden»; una nueva en medio no cuenta como orden', () => {
    expect(formaDelCambio(base, doc([['Pagos', 'c'], ['Reservas', 'a'], ['Cancelaciones', 'b']]))).toBe('orden');
    expect(formaDelCambio(base, doc([['Reservas', 'a'], ['Nueva', 'n'], ['Cancelaciones', 'b'], ['Pagos', 'c']]))).toBeUndefined();
    expect(formaDelCambio(base, base)).toBeUndefined();
  });
});

describe('siguienteVersion', () => {
  it('el día de Cancún; otro cambio de fondo el mismo día, con .2, .3…', () => {
    expect(siguienteVersion('2026-12', '2026-12-08')).toBe('2026-12-08');
    expect(siguienteVersion('2026-12-08', '2026-12-08')).toBe('2026-12-08.2');
    expect(siguienteVersion('2026-12-08.2', '2026-12-08')).toBe('2026-12-08.3');
    expect(siguienteVersion('2026-12-08.3', '2026-12-09')).toBe('2026-12-09');
  });
});

describe('fondosTras', () => {
  const f = (documento: Fondo['documento'], version: string): Fondo => ({ documento, version, desde: version.slice(0, 10), cambiaron: ['X'] });
  const lista = [f('terminos', '2026-12-08'), f('privacidad', '2026-12-08.2'), f('terminos', '2026-12-09')];
  it('los que vinieron después de la versión que aceptó; con la vigente, ninguno; con una que no está (la de arranque), todos', () => {
    expect(fondosTras(lista, '2026-12-08', '2026-12-09')).toEqual(lista.slice(1));
    expect(fondosTras(lista, '2026-12-09', '2026-12-09')).toEqual([]);
    expect(fondosTras(lista, '2026-12', '2026-12-09')).toEqual(lista);
    expect(fondosTras([], '2026-12', '2026-12-09')).toEqual([]);
  });
  it('si la que aceptó ya salió del tope (MAX_FONDOS), le tocan todos los que quedan: de más, nunca de menos de lo guardado', () => {
    // La lista guardada ya no trae el de 2026-12-08 (el más viejo se quitó al pasar el tope).
    expect(fondosTras(lista.slice(1), '2026-12-08', '2026-12-09')).toEqual(lista.slice(1));
  });
});
