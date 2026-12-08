import { describe, expect, it } from 'vitest';
import { anterior, avanzar, nombreDe, regreso } from '@/lib/alumna/rastro';

// J1 y D-56 (2026-12-08): la ✕ de una página hija regresa a la pantalla de la app de donde venía; sin ella, a la madre.

const pasos = (...p: [string, 'push' | 'replace' | 'pop'][]) => p.reduce<string[]>((pila, [ruta, como]) => avanzar(pila, ruta, como), []);

describe('la pila de pantallas', () => {
  it('apila con ligas y quita con atrás', () => {
    const pila = pasos(['/cuenta', 'push'], ['/avisos', 'push'], ['/cuenta/avisos', 'push']);
    expect(pila).toEqual(['/cuenta', '/avisos', '/cuenta/avisos']);
    // Qué te avisamos → ✕ (atrás) → Tus avisos, que regresa a Cuenta: la ida y vuelta no pierde de dónde venía.
    const vuelta = avanzar(pila, '/avisos', 'pop');
    expect(vuelta).toEqual(['/cuenta', '/avisos']);
    expect(anterior(vuelta, '/avisos')).toBe('/cuenta');
  });

  it('una liga que reemplaza no deja nada detrás (Tu salud en computadora pasa a Mis datos)', () => {
    expect(pasos(['/cuenta/escribenos', 'push'], ['/cuenta/salud', 'push'], ['/cuenta/datos', 'replace'])).toEqual(['/cuenta/escribenos', '/cuenta/datos']);
    // Entró directo a Tu salud: Mis datos no tiene anterior.
    expect(anterior(pasos(['/cuenta/salud', 'push'], ['/cuenta/datos', 'replace']), '/cuenta/datos')).toBeNull();
  });

  it('la misma pantalla con otro ? no se apila', () => {
    expect(pasos(['/', 'push'], ['/?dia=2', 'push'])).toEqual(['/?dia=2']);
  });

  it('un atrás o adelante que no es a la de abajo empieza de nuevo: no se sabe qué hay detrás', () => {
    expect(pasos(['/mis-clases/camino/lista', 'push'], ['/mis-clases/camino', 'pop'])).toEqual(['/mis-clases/camino']);
  });

  it('sin pantalla anterior, o si la pila no es de la que se ve, no hay anterior', () => {
    expect(anterior(['/cuenta/datos'], '/cuenta/datos')).toBeNull();
    expect(anterior(['/', '/cuenta'], '/cuenta/datos')).toBeNull();
    expect(anterior(['/?dia=2', '/cuenta/escribenos'], '/cuenta/escribenos')).toBe('/?dia=2');
  });
});

describe('a dónde regresa la ✕ y cómo se llama (A14)', () => {
  const cuenta = { href: '/cuenta', nombre: 'Cuenta' };
  it('sin anterior, a la madre', () => {
    expect(regreso(null, cuenta)).toEqual({ href: '/cuenta', etiqueta: 'Regresar a Cuenta', atras: false });
  });
  it('con anterior, a ella y con su nombre; sin nombre fijo, solo «Regresar»', () => {
    expect(regreso('/?dia=2', cuenta)).toEqual({ href: '/?dia=2', etiqueta: 'Regresar a Reservar', atras: true });
    expect(regreso('/avisos', cuenta).etiqueta).toBe('Regresar a Tus avisos');
    expect(regreso('/clase/abc', cuenta)).toEqual({ href: '/clase/abc', etiqueta: 'Regresar', atras: true });
  });
  it('los nombres de las pantallas', () => {
    expect(nombreDe('/mis-clases/camino/lista')).toBe('Todas mis clases');
    expect(nombreDe('/cuenta/escribenos?tema=salud')).toBe('Escríbenos');
    expect(nombreDe('/mis-clases/cambiar/1')).toBeNull();
  });
});
