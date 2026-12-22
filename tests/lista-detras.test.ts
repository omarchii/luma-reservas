import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PERMISOS_HREF } from '@/lib/puestos/direccion';

type Modulo = typeof import('@/app/panel/usuarios/lista-detras');
const guardado = new Map<string, string>();
const ventana = { location: { pathname: PERMISOS_HREF, search: '?puesto=recepcion', href: '' }, scrollY: 300 };
/** Cómo se cargó la página: `navigate` (un enlace) o `reload`, y en qué dirección. */
const carga = { type: 'navigate', name: 'http://x/panel/usuarios' };
vi.stubGlobal('window', ventana);
vi.stubGlobal('sessionStorage', {
  getItem: (k: string) => guardado.get(k) ?? null,
  setItem: (k: string, v: string) => void guardado.set(k, v),
  removeItem: (k: string) => void guardado.delete(k),
});
vi.stubGlobal('performance', { getEntriesByType: () => [carga], now: () => 0 });
const DETRAS = { filas: [], puestos: [], busqueda: '?puesto=recepcion', alto: 300 };
const ANTES = { id: 'u1', busqueda: '?puesto=recepcion', alto: 300 };
const enLaHoja = () => {
  ventana.location.pathname = `${PERMISOS_HREF}/u1`;
  ventana.location.href = `http://x${PERMISOS_HREF}/u1`;
};
/** Una carga nueva de la página: el módulo empieza de cero. */
async function cargar(): Promise<Modulo> {
  vi.resetModules();
  return import('@/app/panel/usuarios/lista-detras');
}

beforeEach(() => {
  guardado.clear();
  ventana.location.pathname = PERMISOS_HREF;
  ventana.location.href = `http://x${PERMISOS_HREF}`;
  carga.type = 'navigate';
  carga.name = 'http://x/panel/usuarios';
});

describe('cómo estaba la lista al tocar a alguien', () => {
  it('al tocarla, su hoja la trae; también al regresar a ella con Adelante, si es de hace poco', async () => {
    const m = await cargar();
    const t = Date.now();
    m.recordarLista('u1', t);
    enLaHoja();
    expect(m.listaAntesDe('u1', t + 500)).toEqual(ANTES);
    expect(m.listaAntesDe('u2', t + 500)).toBeNull();
    m.seVeLaHoja(ANTES, t + 60_000); // la hoja se vio: cuenta desde ahí
    expect(m.listaAntesDe('u1', t + 60_000 + m.VALE_LO_GUARDADO_MS)).toEqual(ANTES);
  });
  it('tocarla y regresar antes de que salga su hoja: días después, entrar a ella no trae el filtro ni la altura', async () => {
    const m = await cargar();
    const t = Date.now();
    m.recordarLista('u1', t);
    enLaHoja();
    expect(m.listaAntesDe('u1', t + m.VALE_LO_GUARDADO_MS + 1)).toBeNull();
  });
  it('quien entra directo (un enlace, otra carga de la página) no trae lo de antes, aunque sea de hace poco', async () => {
    const t = Date.now();
    (await cargar()).recordarLista('u1', t);
    enLaHoja();
    carga.name = ventana.location.href;
    expect((await cargar()).listaAntesDe('u1', t + 1000)).toBeNull();
  });
  it('al recargar con la hoja abierta vale, aunque sea viejo', async () => {
    const t = Date.now();
    (await cargar()).recordarLista('u1', t);
    enLaHoja();
    carga.type = 'reload';
    carga.name = ventana.location.href;
    const m = await cargar();
    expect(m.listaAntesDe('u1', t + 5 * m.VALE_LO_GUARDADO_MS)).toEqual(ANTES);
  });
});

describe('lo de detrás, al cerrar la hoja hacia Permisos', () => {
  it('sigue mientras Permisos llega, y si nunca llega (falló) caduca: otra entrada no pinta la lista vieja', async () => {
    // El reloj quieto: si avanza 1 ms entre el `t` de aquí y el `Date.now()` de `soltar`, a `t + ESPERA + 1` le
    // faltaría ese milisegundo para caducar (falló así en la CI, corrida 50889544974).
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-09T17:00:00Z') });
    try {
      const m = await cargar();
      enLaHoja();
      const soltar = m.marcarDetras(DETRAS);
      expect(m.loDeDetras()).toBe(DETRAS);
      ventana.location.pathname = PERMISOS_HREF;
      const t = Date.now();
      soltar();
      expect(m.loDeDetras(t + 1000)).toBe(DETRAS);
      vi.setSystemTime(t + 500); // la forma de cargando vuelve a llamar más tarde: no reinicia la cuenta
      m.soltarSiNoEsPermisos();
      expect(m.loDeDetras(t + m.ESPERA_DE_DETRAS_MS + 1)).toBeNull();
      expect(m.loDeDetras(t)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
  it('con la red lenta, mientras se ve el Cargando no caduca; al irse, cuenta otra vez', async () => {
    const m = await cargar();
    enLaHoja();
    const soltar = m.marcarDetras(DETRAS);
    ventana.location.pathname = PERMISOS_HREF;
    soltar();
    const irse = m.mientrasCarga();
    expect(m.loDeDetras(Date.now() + 5 * m.ESPERA_DE_DETRAS_MS)).toBe(DETRAS);
    irse();
    const t = Date.now();
    expect(m.loDeDetras(t + 1000)).toBe(DETRAS);
    expect(m.loDeDetras(t + m.ESPERA_DE_DETRAS_MS + 1000)).toBeNull();
  });
  it('mientras la hoja sigue abierta no caduca', async () => {
    const m = await cargar();
    enLaHoja();
    m.marcarDetras(DETRAS);
    expect(m.loDeDetras(Date.now() + 10 * m.ESPERA_DE_DETRAS_MS)).toBe(DETRAS);
  });
  it('cerrada hacia otro lado, no queda nada', async () => {
    const m = await cargar();
    enLaHoja();
    const soltar = m.marcarDetras(DETRAS);
    ventana.location.pathname = '/panel';
    soltar();
    expect(m.loDeDetras()).toBeNull();
  });
});
