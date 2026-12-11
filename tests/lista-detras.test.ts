import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ESPERA_DE_DETRAS_MS, guardarMientrasSeVe, listaAntesDe, loDeDetras, marcarDetras, recordarLista, soltarSiNoEsPermisos,
} from '@/app/panel/usuarios/lista-detras';
import { PERMISOS_HREF } from '@/lib/puestos/direccion';

const guardado = new Map<string, string>();
const ventana = { location: { pathname: PERMISOS_HREF, search: '?puesto=recepcion' }, scrollY: 300 };
vi.stubGlobal('window', ventana);
vi.stubGlobal('sessionStorage', {
  getItem: (k: string) => guardado.get(k) ?? null,
  setItem: (k: string, v: string) => void guardado.set(k, v),
  removeItem: (k: string) => void guardado.delete(k),
});
const DETRAS = { filas: [], puestos: [], busqueda: '?puesto=recepcion', alto: 300 };

beforeEach(() => {
  guardado.clear();
  ventana.location.pathname = PERMISOS_HREF;
});

describe('cómo estaba la lista al tocar a alguien', () => {
  it('dura mientras su hoja está abierta (también al recargar) y se borra al cerrarla', () => {
    recordarLista('u1');
    ventana.location.pathname = `${PERMISOS_HREF}/u1`;
    const antes = listaAntesDe('u1');
    expect(antes).toEqual({ id: 'u1', busqueda: '?puesto=recepcion', alto: 300 });
    expect(listaAntesDe('u2')).toBeNull();
    const cerrar = guardarMientrasSeVe(antes);
    expect(listaAntesDe('u1')).toEqual(antes); // recargar con la hoja abierta: React no limpia
    cerrar();
    // Días después, llegar a ella por otro lado no trae el filtro ni la altura de entonces.
    expect(listaAntesDe('u1')).toBeNull();
  });
});

describe('lo de detrás, al cerrar la hoja hacia Permisos', () => {
  it('sigue mientras Permisos llega, y si nunca llega (falló) caduca: otra entrada no pinta la lista vieja', () => {
    ventana.location.pathname = `${PERMISOS_HREF}/u1`;
    const soltar = marcarDetras(DETRAS);
    expect(loDeDetras()).toBe(DETRAS);
    ventana.location.pathname = PERMISOS_HREF;
    const t = Date.now();
    soltar();
    expect(loDeDetras(t + 1000)).toBe(DETRAS);
    soltarSiNoEsPermisos(); // lo vuelve a llamar la forma de cargando: no reinicia la cuenta
    expect(loDeDetras(t + ESPERA_DE_DETRAS_MS + 1)).toBeNull();
    expect(loDeDetras(t)).toBeNull();
  });
  it('mientras la hoja sigue abierta no caduca', () => {
    ventana.location.pathname = `${PERMISOS_HREF}/u1`;
    marcarDetras(DETRAS);
    expect(loDeDetras(Date.now() + 10 * ESPERA_DE_DETRAS_MS)).toBe(DETRAS);
  });
  it('cerrada hacia otro lado, no queda nada', () => {
    ventana.location.pathname = `${PERMISOS_HREF}/u1`;
    const soltar = marcarDetras(DETRAS);
    ventana.location.pathname = '/panel';
    soltar();
    expect(loDeDetras()).toBeNull();
  });
});
