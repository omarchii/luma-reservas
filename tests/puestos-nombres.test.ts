// tests/puestos-nombres.test.ts
import { describe, expect, it } from 'vitest';
import {
  ETIQUETA_EN_FILTRO,
  FRASE_DE_FABRICA,
  NOMBRES_RESERVADOS,
  NOMBRE_MAX,
  ORDEN_EN_FILTRO,
  PUESTOS_DE_SIEMPRE,
  SOPORTE_NOMBRE,
  esPuestoDeSiempre,
  inicialDe,
  limpiarNombre,
  normalizarNombre,
  ordenEnFiltro,
  ordenarPuestos,
  pistaDeFicha,
  type PuestoVista,
} from '@/lib/puestos/nombres';

const p = (clave: string, orden: number, creadoAt: string): PuestoVista => ({ clave, nombre: clave, deSiempre: orden < 1000, orden, creadoAt });
const PUESTOS = [
  p('p_b', 1000, '2026-12-11T00:00:00.000Z'),
  p('duena', 3, '2026-12-01T00:00:00.000Z'),
  p('p_c', 1000, '2026-12-10T00:00:00.000Z'),
  p('coach', 1, '2026-12-01T00:00:00.000Z'),
  p('recepcion', 2, '2026-12-01T00:00:00.000Z'),
  p('p_a', 1000, '2026-12-10T00:00:00.000Z'),
];

describe('los tres de siempre, por su clave', () => {
  it('son duena, recepcion y coach; nada más lo es', () => {
    expect(PUESTOS_DE_SIEMPRE).toEqual(['duena', 'recepcion', 'coach']);
    for (const c of PUESTOS_DE_SIEMPRE) expect(esPuestoDeSiempre(c)).toBe(true);
    expect(esPuestoDeSiempre('p_redes00001')).toBe(false);
    expect(esPuestoDeSiempre('Gerencia')).toBe(false);
    expect(esPuestoDeSiempre(null)).toBe(false);
    expect(esPuestoDeSiempre(undefined)).toBe(false);
  });
});

describe('limpiarNombre (como se guarda el nombre)', () => {
  it('quita lo que no se ve: ancho cero, marcas de dirección, guion suave, selector de variante y rellenos en blanco', () => {
    for (const raro of ['Re\u200bdes', 'Redes\u200e', 'Re\u00addes', 'Redes\ufe0f', '\u2060Redes', '\ufeffRedes', ' Redes\u2800']) {
      expect(limpiarNombre(raro)).toBe('Redes');
      expect(normalizarNombre(raro)).toBe('redes');
    }
    for (const vacio of ['', '  ', '\u200b', '\u00ad', '\u3164', '\u2800', '\u0007']) expect(limpiarNombre(vacio)).toBe('');
  });

  it('junta espacios, tabuladores y controles en un espacio, y junta cada letra con su acento', () => {
    expect(limpiarNombre('  Redes\t sociales\n')).toBe('Redes sociales');
    expect(limpiarNombre('Redes\u0007sociales')).toBe('Redes sociales');
    expect(limpiarNombre('Diseño'.normalize('NFD'))).toBe('Diseño'.normalize('NFC'));
    expect([...limpiarNombre('a\u0301'.repeat(24))]).toHaveLength(24);
    // Con un invisible entre la letra y su acento, también quedan en una sola.
    expect(limpiarNombre('a\u200b\u0301')).toBe('\u00e1');
  });
});

describe('normalizarNombre (lo que guarda `nombre_comparar`)', () => {
  it('sin acentos, en minúsculas, con los espacios juntos y sin orillas', () => {
    expect(normalizarNombre('  Recepción ')).toBe('recepcion');
    expect(normalizarNombre('GERENCIA')).toBe('gerencia');
    expect(normalizarNombre('Diseño   y  Redes')).toBe('diseno y redes');
    expect(normalizarNombre('Pingüino')).toBe('pinguino');
    expect(normalizarNombre('Ángela\tÚrsula')).toBe('angela ursula');
  });

  it('los nombres reservados ya vienen normalizados y son los del filtro (duda 1)', () => {
    expect(NOMBRES_RESERVADOS).toEqual(['soporte', 'sin puesto', 'todas', 'coaches']);
    // «Sin puesto» ya no es opción del filtro (2026-12-13), pero sigue reservado.
    expect([SOPORTE_NOMBRE, 'Sin puesto', 'Todas', 'Coaches'].map(normalizarNombre)).toEqual([...NOMBRES_RESERVADOS]);
    expect(NOMBRE_MAX).toBe(24);
  });
});

describe('inicialDe', () => {
  it('la primera letra, en mayúscula, sin los espacios de la orilla', () => {
    expect(inicialDe('redes')).toBe('R');
    expect(inicialDe('  ángel')).toBe('Á');
    expect(inicialDe('')).toBe('');
  });
});

describe('el orden', () => {
  it('tarjetas y hojas: Coach, Recepción, Gerencia y luego los agregados por cuándo se crearon (y su clave)', () => {
    expect(ordenarPuestos(PUESTOS).map((x) => x.clave)).toEqual(['coach', 'recepcion', 'duena', 'p_a', 'p_c', 'p_b']);
  });

  it('el filtro: Gerencia, Recepción y Coaches, luego los agregados por cuándo se crearon', () => {
    expect(ORDEN_EN_FILTRO).toEqual(['duena', 'recepcion', 'coach']);
    expect(ordenEnFiltro(PUESTOS).map((x) => x.clave)).toEqual(['duena', 'recepcion', 'coach', 'p_a', 'p_c', 'p_b']);
    expect(ETIQUETA_EN_FILTRO).toEqual({ duena: 'Gerencia', recepcion: 'Recepción', coach: 'Coaches' });
  });

  it('no cambia la lista que recibe', () => {
    const antes = PUESTOS.map((x) => x.clave);
    ordenarPuestos(PUESTOS);
    ordenEnFiltro(PUESTOS);
    expect(PUESTOS.map((x) => x.clave)).toEqual(antes);
  });
});

describe('las frases de fábrica (las dibujadas)', () => {
  it('en tarjetas y hojas, y en el filtro', () => {
    expect(FRASE_DE_FABRICA.puesto).toEqual({
      coach: 'Su perfil, sus clases, pasar lista y la nota de la clase.',
      recepcion: 'Todas las clases, reservar por una alumna y contestar pausas.',
      duena: 'Todo en el panel.',
    });
    expect(FRASE_DE_FABRICA.filtro).toEqual({ duena: 'Hace todo en el panel', recepcion: 'Clases, alumnas y reservas', coach: 'Sus clases y su perfil' });
  });
});

describe('pistaDeFicha (la ficha se ofrece a cualquiera: decisión 12)', () => {
  it('la foto siempre; proponer cambios, solo con «Proponer cambios a su perfil»', () => {
    expect(pistaDeFicha(true)).toBe('Así su foto sale sola en el panel y podrá proponer cambios a su presentación y su foto.');
    expect(pistaDeFicha(false)).toBe('Así su foto sale sola en el panel.');
  });
});
