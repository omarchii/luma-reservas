import { describe, expect, it } from 'vitest';
import { CLAVE_CAMPANA, esPrimeraVez, mecidaDe, olvidarCampana } from '@/lib/panel/campanita';

/** Un sessionStorage de mentira. */
function almacen(inicial: Record<string, string> = {}) {
  const datos = new Map(Object.entries(inicial));
  return {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
  };
}

describe('mecidaDe', () => {
  it('al entrar al panel con avisos sin leer, se mece', () => {
    expect(mecidaDe({ primeraVez: true, antes: null, ahora: 3 })).toBe('entra');
  });
  it('sin avisos sin leer no se mueve nunca', () => {
    expect(mecidaDe({ primeraVez: true, antes: null, ahora: 0 })).toBeNull();
    expect(mecidaDe({ primeraVez: false, antes: 2, ahora: 0 })).toBeNull();
  });
  it('cuando sube la cuenta con el panel abierto, se mece y brinca el número', () => {
    expect(mecidaDe({ primeraVez: false, antes: 2, ahora: 3 })).toBe('llega');
    expect(mecidaDe({ primeraVez: false, antes: 0, ahora: 1 })).toBe('llega');
  });
  it('al cambiar de pantalla (misma cuenta) o al leer (baja), quieta', () => {
    expect(mecidaDe({ primeraVez: false, antes: 3, ahora: 3 })).toBeNull();
    expect(mecidaDe({ primeraVez: false, antes: 3, ahora: 1 })).toBeNull();
  });
  it('al recargar en la misma sesión (sin cuenta anterior y ya entró), quieta', () => {
    expect(mecidaDe({ primeraVez: false, antes: null, ahora: 3 })).toBeNull();
  });
});

describe('esPrimeraVez', () => {
  it('es verdad la primera vez de la sesión y deja la marca; la segunda, no', () => {
    const s = almacen();
    expect(esPrimeraVez(s)).toBe(true);
    expect(s.getItem(CLAVE_CAMPANA)).toBe('1');
    expect(esPrimeraVez(s)).toBe(false);
  });
  it('sin almacenamiento (o si falla) no se mece: mejor quieta que dos veces', () => {
    expect(esPrimeraVez(null)).toBe(false);
    const roto = { getItem: () => { throw new Error('bloqueado'); }, setItem: () => {}, removeItem: () => {} };
    expect(esPrimeraVez(roto)).toBe(false);
  });
  it('al cerrar sesión se borra la marca: el siguiente «entrar» vuelve a ser la primera vez', () => {
    const s = almacen({ [CLAVE_CAMPANA]: '1' });
    olvidarCampana(s);
    expect(esPrimeraVez(s)).toBe(true);
  });
});
