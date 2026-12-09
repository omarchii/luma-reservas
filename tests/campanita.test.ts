import { afterEach, describe, expect, it, vi } from 'vitest';
import { almacenDeSesion, CLAVE_CAMPANA, esPrimeraVez, mecidaDe, olvidarCampana, pasoCampanita } from '@/lib/panel/campanita';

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

describe('esPrimeraVez, olvidarCampana y almacenDeSesion cuando el almacenamiento falla', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('si no se puede dejar la marca, no se mece (si no, se mecería en cada pantalla)', () => {
    const lleno = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); }, removeItem: () => {} };
    expect(esPrimeraVez(lleno)).toBe(false);
  });
  it('olvidarCampana no truena sin almacenamiento ni si borrar falla', () => {
    expect(() => olvidarCampana(null)).not.toThrow();
    const roto = { getItem: () => null, setItem: () => {}, removeItem: () => { throw new Error('bloqueado'); } };
    expect(() => olvidarCampana(roto)).not.toThrow();
  });
  it('almacenDeSesion da el sessionStorage de la ventana', () => {
    const sessionStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
    vi.stubGlobal('window', { sessionStorage });
    expect(almacenDeSesion()).toBe(sessionStorage);
  });
  it('almacenDeSesion da null si el navegador lo bloquea o no hay ventana', () => {
    vi.stubGlobal('window', Object.defineProperty({}, 'sessionStorage', { get: () => { throw new Error('SecurityError'); } }));
    expect(almacenDeSesion()).toBeNull();
    vi.unstubAllGlobals();
    expect(almacenDeSesion()).toBeNull();
  });
});

describe('pasoCampanita (lo que decide el armazón en cada cambio de la cuenta)', () => {
  const si = () => true;
  const no = () => false;

  it('al montar en la primera vez de la sesión con avisos, entra; y la marca se pide una sola vez', () => {
    const primeraVez = vi.fn(si);
    const r1 = pasoCampanita({ antes: null, quien: null }, { cuenta: 2, quien: null, primeraVez });
    expect(r1.tipo).toBe('entra');
    // Modo estricto: el efecto corre otra vez con lo mismo; ya hay `antes`, no vuelve a avisar ni a pedir la marca.
    const r2 = pasoCampanita(r1.estado, { cuenta: 2, quien: null, primeraVez });
    expect(r2.tipo).toBeNull();
    expect(primeraVez).toHaveBeenCalledTimes(1);
  });
  it('al recargar (ya hay marca), quieta; si luego sube la cuenta, llega', () => {
    const r1 = pasoCampanita({ antes: null, quien: null }, { cuenta: 2, quien: null, primeraVez: no });
    expect(r1.tipo).toBeNull();
    expect(pasoCampanita(r1.estado, { cuenta: 3, quien: null, primeraVez: no }).tipo).toBe('llega');
  });
  it('al entrar o salir de «Ver como» la cuenta cambia sin que llegue nada: solo se anota', () => {
    const primeraVez = vi.fn(si);
    const entra = pasoCampanita({ antes: 1, quien: null }, { cuenta: 5, quien: 'Cami', primeraVez });
    expect(entra).toEqual({ estado: { antes: 5, quien: 'Cami' }, tipo: null });
    const sale = pasoCampanita(entra.estado, { cuenta: 1, quien: null, primeraVez });
    expect(sale).toEqual({ estado: { antes: 1, quien: null }, tipo: null });
    expect(primeraVez).not.toHaveBeenCalled();
    // Ya dentro de «Ver como», si sube la cuenta de esa persona, sí llega.
    expect(pasoCampanita(entra.estado, { cuenta: 6, quien: 'Cami', primeraVez }).tipo).toBe('llega');
  });
  it('al leer (baja la cuenta), quieta', () => {
    expect(pasoCampanita({ antes: 3, quien: null }, { cuenta: 1, quien: null, primeraVez: si }).tipo).toBeNull();
  });
});
