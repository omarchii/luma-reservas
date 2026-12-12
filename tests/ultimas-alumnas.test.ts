import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { cerrar, ir } = vi.hoisted(() => ({ cerrar: vi.fn(), ir: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: ir, refresh: vi.fn() }) }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), dismiss: vi.fn() } }));
vi.mock('@/lib/auth-client', () => ({ authClient: { signOut: cerrar } }));

import { toast } from 'sonner';
import { useSignOut } from '@/lib/hooks/use-sign-out';
import { ESPERA_MS, ULTIMAS_KEY, ULTIMAS_MAX, debeBuscar, estadoDeBusqueda, leerUltimas, olvidarUltimas, recordarAlumna, ultimasDeTexto } from '@/lib/panel/ultimas-alumnas';

const almacen = (inicial: string | null = null) => {
  let v = inicial;
  return {
    getItem: (k: string) => (k === ULTIMAS_KEY ? v : null),
    setItem: (k: string, x: string) => void (k === ULTIMAS_KEY && (v = x)),
    removeItem: (k: string) => void (k === ULTIMAS_KEY && (v = null)),
    get valor() { return v; },
  };
};
const a = (n: number) => ({ id: `s${n}`, name: `Alumna${n}`, lastName: 'Prueba' });

describe('las últimas abiertas (por aparato)', () => {
  it('cinco como máximo, la última primero y sin repetir', () => {
    const m = almacen();
    for (let i = 1; i <= 6; i++) recordarAlumna(a(i), m);
    recordarAlumna(a(4), m);
    expect(ULTIMAS_MAX).toBe(5);
    expect(leerUltimas(m).map((x) => x.id)).toEqual(['s4', 's6', 's5', 's3', 's2']);
  });
  it('guarda solo id, nombre y apellido (ni correo ni teléfono)', () => {
    const m = almacen();
    recordarAlumna({ ...a(1), email: 'a@prueba.mx', phone: '+52 998 000 0000' } as ReturnType<typeof a>, m);
    expect(JSON.parse(m.valor!)).toEqual([a(1)]);
  });
  it('lo que no se entiende no rompe nada', () => {
    expect(ultimasDeTexto('{no es json')).toEqual([]);
    expect(ultimasDeTexto(JSON.stringify([a(1), { id: 3 }, null, 'x']))).toEqual([a(1)]);
    expect(leerUltimas(null)).toEqual([]);
    const llena = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
    expect(() => recordarAlumna(a(1), llena)).not.toThrow();
    const cerrado = { getItem: () => { throw new Error('SecurityError'); }, setItem: () => { throw new Error('SecurityError'); }, removeItem: () => { throw new Error('SecurityError'); } };
    expect(leerUltimas(cerrado)).toEqual([]);
    expect(() => recordarAlumna(a(1), cerrado)).not.toThrow();
    expect(() => olvidarUltimas(cerrado)).not.toThrow();
  });
  it('ni repetidas ni sin id o sin nombre, aunque el aparato las traiga', () => {
    expect(ultimasDeTexto(JSON.stringify([a(1), a(2), a(1), { ...a(3), id: '' }, { ...a(4), name: ' ' }]))).toEqual([a(1), a(2)]);
    expect(ultimasDeTexto(JSON.stringify([{ ...a(1), email: 'a@prueba.mx', phone: '998' }]))).toEqual([a(1)]);
    expect(ultimasDeTexto('{"id":"s1"}')).toEqual([]);
  });
  it('al cerrar sesión no queda ninguna (la tableta de recepción la usan varias personas)', () => {
    const m = almacen();
    recordarAlumna(a(1), m);
    recordarAlumna(a(2), m);
    olvidarUltimas(m);
    expect(leerUltimas(m)).toEqual([]);
    expect(() => olvidarUltimas(null)).not.toThrow();
  });
});

describe('cerrar sesión en el panel', () => {
  let m: ReturnType<typeof almacen>;
  const salir = async () => {
    let signOut = async () => {};
    renderToStaticMarkup(createElement(() => ((signOut = useSignOut().signOut), null)));
    await signOut();
  };
  beforeEach(() => {
    vi.clearAllMocks();
    m = almacen();
    recordarAlumna(a(1), m);
    vi.stubGlobal('localStorage', m);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('cuando la sesión ya se cerró, olvida las últimas, quita los avisos y va a Entrar', async () => {
    cerrar.mockResolvedValue({ error: null });
    ir.mockImplementation(() => {
      expect(leerUltimas(m)).toEqual([]);
      expect(toast.dismiss).toHaveBeenCalledWith();
    });
    await salir();
    expect(ir).toHaveBeenCalledWith('/entrar');
  });
  it('si no se pudo cerrar (el servidor dice que no, o no hay red), se quedan', async () => {
    cerrar.mockResolvedValueOnce({ error: { status: 500 } });
    await salir();
    cerrar.mockRejectedValueOnce(new Error('Failed to fetch'));
    await salir();
    expect(leerUltimas(m)).toEqual([a(1)]);
    expect(ir).not.toHaveBeenCalled();
    expect(toast.dismiss).not.toHaveBeenCalled();
  });
});

describe('qué enseña la búsqueda', () => {
  const lista = [{ id: 's1', name: 'Ana', lastName: 'Ruiz', email: 'ana@prueba.mx', phone: null }];
  it('busca con dos letras o más y espera 250 ms', () => {
    expect(debeBuscar(' a ')).toBe(false);
    expect(debeBuscar('an')).toBe(true);
    expect(ESPERA_MS).toBe(250);
  });
  it('las últimas, buscando (aún escribe o aún no llega), el error, vacío y la lista', () => {
    expect(estadoDeBusqueda('a', '', null)).toEqual({ tipo: 'ultimas' });
    expect(estadoDeBusqueda('ana', 'an', { tipo: 'lista', datos: lista })).toEqual({ tipo: 'buscando' });
    expect(estadoDeBusqueda('ana', 'ana', { tipo: 'cargando' })).toEqual({ tipo: 'buscando' });
    expect(estadoDeBusqueda('ana', 'ana', { tipo: 'error', mensaje: 'Algo salió mal.' })).toEqual({ tipo: 'error', mensaje: 'Algo salió mal.' });
    expect(estadoDeBusqueda('zz', 'zz', { tipo: 'lista', datos: [] })).toEqual({ tipo: 'vacio', q: 'zz' });
    expect(estadoDeBusqueda('ana', 'ana', { tipo: 'lista', datos: lista })).toEqual({ tipo: 'lista', alumnas: lista });
  });
});
