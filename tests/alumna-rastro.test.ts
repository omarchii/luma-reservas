import { describe, expect, it } from 'vitest';
import { MAIN_NAV } from '@/lib/alumna/menu';
import { alPop, anterior, empezar, esOtroToque, mover, nombreDe, regreso, TOPE, type Rastro } from '@/lib/alumna/rastro';

// J1 y D-56 (2026-12-08): la ✕ de una página hija regresa a la pantalla de la app de donde venía; sin ella, a la madre.

type Paso = [string, 'push' | 'replace'] | [string, 'pop', number?];
/** Entra por `inicio` y sigue los pasos como llegan del historial. */
const desde = (inicio: string, ...p: Paso[]) =>
  p.reduce<Rastro>((r, [ruta, como, salto]) => (como === 'pop' ? alPop(r, ruta, salto) : mover(r, ruta, como)), empezar(inicio));

describe('la pila de pantallas', () => {
  it('apila con ligas y quita con atrás', () => {
    const r = desde('/cuenta', ['/avisos', 'push'], ['/cuenta/avisos', 'push']);
    expect(r.pila).toEqual(['/cuenta', '/avisos', '/cuenta/avisos']);
    // Qué te avisamos → ✕ (atrás) → Tus avisos, que regresa a Cuenta: la ida y vuelta no pierde de dónde venía.
    const vuelta = alPop(r, '/avisos');
    expect(vuelta.pila).toEqual(['/cuenta', '/avisos']);
    expect(anterior(vuelta.pila, '/avisos')).toEqual({ ruta: '/cuenta', pasos: 1 });
  });

  it('una liga que reemplaza no deja nada detrás (Tu salud en computadora pasa a Mis datos)', () => {
    expect(desde('/cuenta/escribenos', ['/cuenta/salud', 'push'], ['/cuenta/datos', 'replace']).pila).toEqual(['/cuenta/escribenos', '/cuenta/datos']);
    // Entró directo a Tu salud: Mis datos no tiene anterior.
    expect(anterior(desde('/cuenta/salud', ['/cuenta/datos', 'replace']).pila, '/cuenta/datos')).toBeNull();
  });

  it('un reemplazo con la misma dirección no cambia nada (Next lo hace en cada pantalla)', () => {
    const r = desde('/cuenta', ['/cuenta/datos', 'push']);
    expect(mover(r, '/cuenta/datos', 'replace')).toBe(r);
  });

  it('la misma pantalla con otro ? cuenta como una sola: la ✕ salta todas sus entradas (history.go)', () => {
    // Términos → Privacidad con una liga que apila: la ✕ regresa a Cuenta de un toque, dos pasos atrás.
    const r = desde('/cuenta', ['/cuenta/politicas', 'push'], ['/cuenta/politicas?ver=privacidad', 'push']);
    expect(anterior(r.pila, '/cuenta/politicas')).toEqual({ ruta: '/cuenta', pasos: 2 });
    // Y al llegar ahí con esos dos pasos, la pila queda en Cuenta y Privacidad se puede volver a abrir hacia adelante.
    const vuelta = alPop(r, '/cuenta', 2);
    expect(vuelta.pila).toEqual(['/cuenta']);
    expect(vuelta.adelante).toEqual(['/cuenta/politicas?ver=privacidad', '/cuenta/politicas']);
    // La de antes de la madre también puede tener varias entradas: se regresa a la última.
    expect(anterior(desde('/', ['/?dia=2', 'push'], ['/cuenta/escribenos', 'push']).pila, '/cuenta/escribenos')).toEqual({ ruta: '/?dia=2', pasos: 1 });
  });

  it('atrás y luego adelante restaura la pila (J1, punto 2 de la revisión)', () => {
    const r = desde('/', ['/cuenta/escribenos', 'push']);
    const atras = alPop(r, '/');
    expect(atras).toEqual({ pila: ['/'], adelante: ['/cuenta/escribenos'] });
    const adelante = alPop(atras, '/cuenta/escribenos');
    expect(adelante).toEqual({ pila: ['/', '/cuenta/escribenos'], adelante: [] });
    expect(anterior(adelante.pila, '/cuenta/escribenos')).toEqual({ ruta: '/', pasos: 1 });
  });

  it('después de la ✕ de varios pasos, adelante pasa por cada entrada', () => {
    const r = alPop(desde('/cuenta', ['/cuenta/politicas', 'push'], ['/cuenta/politicas?ver=privacidad', 'push']), '/cuenta', 2);
    const uno = alPop(r, '/cuenta/politicas');
    expect(uno.pila).toEqual(['/cuenta', '/cuenta/politicas']);
    expect(alPop(uno, '/cuenta/politicas?ver=privacidad').pila).toEqual(['/cuenta', '/cuenta/politicas', '/cuenta/politicas?ver=privacidad']);
  });

  it('una liga nueva borra lo de adelante; un reemplazo, no', () => {
    const atras = alPop(desde('/', ['/cuenta/escribenos', 'push']), '/');
    expect(mover(atras, '/mis-clases', 'push')).toEqual({ pila: ['/', '/mis-clases'], adelante: [] });
    expect(mover(atras, '/?dia=3', 'replace')).toEqual({ pila: ['/?dia=3'], adelante: ['/cuenta/escribenos'] });
  });

  it('la pila no pasa de 50 entradas, como el historial del navegador; se quedan las de arriba', () => {
    let r = empezar('/');
    for (let i = 1; i <= TOPE + 10; i++) r = mover(r, `/clase/${i}`, 'push');
    expect(TOPE).toBe(50);
    expect(r.pila).toHaveLength(TOPE);
    expect(r.pila[TOPE - 1]).toBe(`/clase/${TOPE + 10}`);
    expect(anterior(r.pila, `/clase/${TOPE + 10}`)).toEqual({ ruta: `/clase/${TOPE + 9}`, pasos: 1 });
  });

  it('un ancla del navegador (#) en la misma dirección apila; un atrás o adelante desconocido empieza de nuevo', () => {
    expect(alPop(empezar('/cuenta/politicas'), '/cuenta/politicas#uso').pila).toEqual(['/cuenta/politicas', '/cuenta/politicas#uso']);
    expect(desde('/mis-clases/camino/lista', ['/mis-clases/camino', 'pop']).pila).toEqual(['/mis-clases/camino']);
  });

  it('sin pantalla anterior, o si la pila no es de la que se ve, no hay anterior', () => {
    expect(anterior(['/cuenta/datos'], '/cuenta/datos')).toBeNull();
    expect(anterior(['/cuenta/politicas', '/cuenta/politicas?ver=privacidad'], '/cuenta/politicas')).toBeNull();
    expect(anterior(['/', '/cuenta'], '/cuenta/datos')).toBeNull();
    expect(anterior(['/?dia=2', '/cuenta/escribenos'], '/cuenta/escribenos')).toEqual({ ruta: '/?dia=2', pasos: 1 });
  });
});

describe('el segundo toque de la ✕', () => {
  const x = { x: 360, y: 38, t: 1000 };
  it('ahí mismo y enseguida, no cuenta', () => {
    expect(esOtroToque(x, { x: 360, y: 38, t: 1090 })).toBe(true);
    expect(esOtroToque(x, { x: 372, y: 50, t: 1399 })).toBe(true);
  });
  it('después, en otro lugar o sin un toque antes, sí cuenta', () => {
    expect(esOtroToque(x, { x: 360, y: 38, t: 1400 })).toBe(false);
    expect(esOtroToque(x, { x: 200, y: 300, t: 1090 })).toBe(false);
    expect(esOtroToque(null, { x: 360, y: 38, t: 1090 })).toBe(false);
  });
});

describe('a dónde regresa la ✕ y cómo se llama (A14)', () => {
  const cuenta = { href: '/cuenta', nombre: 'Cuenta' };
  it('sin anterior, a la madre', () => {
    expect(regreso(null, cuenta)).toEqual({ href: '/cuenta', etiqueta: 'Regresar a Cuenta', pasos: 0 });
  });
  it('con anterior, a ella y con su nombre; sin nombre fijo, solo «Regresar»', () => {
    expect(regreso({ ruta: '/?dia=2', pasos: 1 }, cuenta)).toEqual({ href: '/?dia=2', etiqueta: 'Regresar a Reservar', pasos: 1 });
    expect(regreso({ ruta: '/avisos', pasos: 2 }, cuenta)).toEqual({ href: '/avisos', etiqueta: 'Regresar a Tus avisos', pasos: 2 });
    expect(regreso({ ruta: '/clase/abc', pasos: 1 }, cuenta)).toEqual({ href: '/clase/abc', etiqueta: 'Regresar', pasos: 1 });
  });
  it('los nombres de las pantallas; los de las cuatro secciones, los mismos del menú', () => {
    expect(nombreDe('/mis-clases/camino/lista')).toBe('Todas mis clases');
    expect(nombreDe('/cuenta/escribenos?tema=salud')).toBe('Escríbenos');
    expect(nombreDe('/cuenta/politicas#uso')).toBe('Términos y privacidad');
    expect(nombreDe('/cuenta/pagos')).toBe('Pagos y recibos');
    expect(nombreDe('/mis-clases/cambiar/1')).toBeNull();
    for (const item of MAIN_NAV) expect(nombreDe(item.href)).toBe(item.label);
  });
});
