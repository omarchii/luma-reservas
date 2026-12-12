import { describe, expect, expectTypeOf, it } from 'vitest';
import { hrefDeFiltro } from '@/lib/equipo/inicio/enlaces';
import { FILTROS, filtroDe, type Filtro } from '@/lib/equipo/senas';
import { STUDENT_ID } from '@/lib/validation';
import {
  FILTROS_DIRECCION, ID_ALUMNA, Q_MAX, alCerrarLaFicha, hrefAlumnas, hrefDeAlumna, hrefDeLaLista, leerDireccionAlumnas,
} from '@/lib/panel/alumnas/direccion';

// Un id de Better Auth (32 letras y números), como los de `student.id`.
const ID = 'V1StGXR8Z5jdHi6BmyT9qLwE0aKcPn2f';

describe('la dirección de Alumnas (spec 7; parte 2, sección 4; contrato con el Inicio)', () => {
  it('los filtros son los del servidor, en su orden (senas.ts no es puro: se copian)', () => {
    expect(FILTROS_DIRECCION).toEqual(FILTROS);
    expectTypeOf<(typeof FILTROS_DIRECCION)[number]>().toEqualTypeOf<Filtro>();
  });
  it('el id de una alumna se revisa igual que en el servidor', () => {
    expect(ID_ALUMNA.source).toBe(STUDENT_ID.source);
    expect(ID_ALUMNA.flags).toBe(STUDENT_ID.flags);
  });
  it('sin nada: «Todas», sin búsqueda y sin ficha', () => {
    expect(leerDireccionAlumnas({})).toEqual({ filtro: 'todas', q: '', alumna: null });
  });
  it('un filtro que no existe abre «Todas», como filtroDe', () => {
    for (const f of ['nada', '', 'TODAS', 'sin clases', 'nuevas ']) {
      expect(leerDireccionAlumnas({ filtro: f }).filtro).toBe('todas');
      expect(leerDireccionAlumnas({ filtro: f }).filtro).toBe(filtroDe(f));
    }
    for (const f of FILTROS) expect(leerDireccionAlumnas({ filtro: f }).filtro).toBe(f);
  });
  it('la búsqueda se recorta y no pasa de 200 (lo que acepta listaAlumnasAction)', () => {
    expect(leerDireccionAlumnas({ q: '  Karla  ' }).q).toBe('Karla');
    expect(leerDireccionAlumnas({ q: 'x'.repeat(500) }).q).toHaveLength(Q_MAX);
    expect(Q_MAX).toBe(200);
  });
  it('la ficha solo si parece un id de alumna', () => {
    expect(leerDireccionAlumnas({ alumna: ID }).alumna).toBe(ID);
    for (const a of ['', '1 or 1=1', 'a/b', 'x'.repeat(65), '../panel']) expect(leerDireccionAlumnas({ alumna: a }).alumna).toBeNull();
  });
  it('un parámetro repetido toma el primero', () => {
    expect(leerDireccionAlumnas({ filtro: ['sin_venir', 'nuevas'], q: ['a', 'b'], alumna: [ID, 'x'] })).toEqual({ filtro: 'sin_venir', q: 'a', alumna: ID });
  });
  it('contrato: cada filtro da la misma dirección que el Inicio (hrefDeFiltro), y se lee igual', () => {
    for (const f of FILTROS) {
      expect(hrefAlumnas({ filtro: f })).toBe(hrefDeFiltro(f));
      const sp = Object.fromEntries(new URL(hrefDeFiltro(f), 'http://x').searchParams);
      expect(leerDireccionAlumnas(sp)).toEqual({ filtro: f, q: '', alumna: null });
    }
  });
  it('la ficha de una alumna: /panel/alumnas?alumna=<id>', () => {
    expect(hrefDeAlumna(ID)).toBe(`/panel/alumnas?alumna=${ID}`);
    expect(hrefAlumnas({ alumna: ID })).toBe(hrefDeAlumna(ID));
  });
  it('arma solo lo que se le pasa, en orden filtro, q, alumna; la búsqueda va codificada', () => {
    expect(hrefAlumnas({})).toBe('/panel/alumnas');
    expect(hrefAlumnas({ q: 'Ana María' })).toBe('/panel/alumnas?q=Ana%20Mar%C3%ADa');
    expect(hrefAlumnas({ alumna: ID, q: 'a&b', filtro: 'nuevas' })).toBe(`/panel/alumnas?filtro=nuevas&q=a%26b&alumna=${ID}`);
    const sp = Object.fromEntries(new URL(hrefAlumnas({ filtro: 'en_pausa', q: 'Ana María+1', alumna: ID }), 'http://x').searchParams);
    expect(leerDireccionAlumnas(sp)).toEqual({ filtro: 'en_pausa', q: 'Ana María+1', alumna: ID });
  });
  it('la lista de una dirección: sin «todas» ni búsqueda vacía; con un id, esa ficha encima', () => {
    expect(hrefDeLaLista({ filtro: 'todas', q: '', alumna: ID })).toBe('/panel/alumnas');
    expect(hrefDeLaLista({ filtro: 'sin_clases', q: 'kar', alumna: ID })).toBe('/panel/alumnas?filtro=sin_clases&q=kar');
    expect(hrefDeLaLista({ filtro: 'sin_clases', q: '', alumna: null }, ID)).toBe(`/panel/alumnas?filtro=sin_clases&alumna=${ID}`);
  });
  it('cerrar la ficha (D-56): abierta en la lista, Atrás; llegada de fuera, la ✕ del celular regresa a la pantalla anterior del panel', () => {
    for (const computadora of [true, false]) {
      for (const hayAnterior of [true, false]) {
        expect(alCerrarLaFicha('lista', { computadora, hayAnterior })).toBe('atras'); // detrás está la lista como se ve
        expect(alCerrarLaFicha(null, { computadora, hayAnterior })).toBe('lista'); // la lista de detrás ya cambió: replace
      }
    }
    expect(alCerrarLaFicha('fuera', { computadora: false, hayAnterior: true })).toBe('atras'); // «Su ficha» en una clase: a la clase
    expect(alCerrarLaFicha('fuera', { computadora: false, hayAnterior: false })).toBe('lista'); // una liga: a su madre, Alumnas
    expect(alCerrarLaFicha('fuera', { computadora: true, hayAnterior: true })).toBe('lista'); // «Alumnas» de «dónde estás» es una miga
  });
});
