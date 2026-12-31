import { afterEach, describe, expect, it, vi } from 'vitest';
import { botonDeBajar, enVerComo } from '@/lib/panel/reportes/acceso';
import { pedirExcelAparte } from '@/lib/panel/reportes/bajar-aparte';
import { NO_SE_BAJO, NO_SE_BAJO_TODO, enLaHoja, enElAviso, pedirExcel } from '@/lib/panel/reportes/bajar-excel';
import { seleccionDePeriodo } from '@/lib/panel/reportes/direccion';
import { periodoDe, type Seleccion } from '@/lib/reportes/periodo-fechas';
import type { PermissionKey } from '@/lib/permissions/catalog';

/* «Bajar a Excel», sin pantalla: qué botón sale, qué se pide y qué se hace con lo que contesta el servidor. */

const con = (...p: PermissionKey[]) => new Set(p);

describe('qué botón de bajar sale', () => {
  it('cada parte pide «Exportar a Excel» y lo suyo', () => {
    expect(botonDeBajar('clases', con('reportes.ver', 'reportes.exportar', 'clases.ver_todas'), false)).toBe('baja');
    expect(botonDeBajar('clases', con('reportes.ver', 'clases.ver_todas'), false)).toBe('no');
    expect(botonDeBajar('clases', con('reportes.exportar', 'clases.ver_todas'), false)).toBe('no');
    expect(botonDeBajar('clases', con('reportes.ver', 'reportes.exportar', 'alumnas.ver'), false)).toBe('no');
    for (const parte of ['alumnas', 'paquetes'] as const) {
      expect(botonDeBajar(parte, con('reportes.ver', 'reportes.exportar', 'alumnas.ver'), false)).toBe('baja');
      expect(botonDeBajar(parte, con('reportes.ver', 'reportes.exportar', 'clases.ver_todas'), false)).toBe('no');
    }
  });
  it('«Bajar todo» pide los dos datos', () => {
    expect(botonDeBajar('todo', con('reportes.ver', 'reportes.exportar', 'clases.ver_todas', 'alumnas.ver'), false)).toBe('baja');
    expect(botonDeBajar('todo', con('reportes.ver', 'reportes.exportar', 'clases.ver_todas'), false)).toBe('no');
    expect(botonDeBajar('todo', con('reportes.ver', 'reportes.exportar', 'alumnas.ver'), false)).toBe('no');
    expect(botonDeBajar('todo', con('reportes.ver', 'clases.ver_todas', 'alumnas.ver'), false)).toBe('no');
  });
  it('con «Ver como», apagado; también si ya venció. Sin el permiso, ni apagado', () => {
    const todos = con('reportes.ver', 'reportes.exportar', 'clases.ver_todas', 'alumnas.ver');
    expect(botonDeBajar('clases', todos, true)).toBe('apagado');
    expect(botonDeBajar('todo', todos, true)).toBe('apagado');
    expect(botonDeBajar('clases', con('reportes.ver', 'clases.ver_todas'), true)).toBe('no');
    expect(enVerComo({ viewed: null })).toBe(false);
    expect(enVerComo({ viewed: {} })).toBe(true);
    expect(enVerComo({ viewed: null, viewAsEnded: true })).toBe(true);
  });
});

it('el periodo que se ve se pide completo, también en curso', () => {
  const HOY = '2027-03-12';
  const ida = (s: Seleccion) => seleccionDePeriodo(periodoDe(s, HOY)!);
  expect(ida({ tipo: 'mes', dia: HOY })).toEqual({ tipo: 'mes', dia: '2027-03-01' });
  expect(ida({ tipo: 'semana', dia: HOY })).toEqual({ tipo: 'semana', dia: '2027-03-08' });
  expect(ida({ tipo: 'fechas', desde: '2027-03-01', hasta: '2027-03-31' })).toEqual({ tipo: 'fechas', desde: '2027-03-01', hasta: '2027-03-31' });
});

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const contesta = (r: Response | Error, extra: Partial<Response> = {}) => {
  const pide = vi.fn<typeof fetch>(async () => {
    if (r instanceof Error) throw r;
    for (const [k, v] of Object.entries(extra)) Object.defineProperty(r, k, { value: v });
    return r;
  });
  vi.stubGlobal('fetch', pide);
  return pide;
};
const pedir = () => pedirExcel({ archivo: 'alumnas' }, new AbortController().signal);
afterEach(() => vi.unstubAllGlobals());

describe('lo que contesta el servidor', () => {
  it('el archivo, con el nombre que trae', async () => {
    const pide = contesta(new Response('xlsx', { headers: { 'Content-Type': XLSX, 'Content-Disposition': 'attachment; filename="luma-alumnas-2027-03-12.xlsx"' } }));
    const r = await pedir();
    expect(r).toMatchObject({ tipo: 'listo', nombre: 'luma-alumnas-2027-03-12.xlsx' });
    expect(r.tipo === 'listo' && (await r.contenido.text())).toBe('xlsx');
    const [ruta, init] = pide.mock.calls[0];
    expect([ruta, init?.method, init?.body]).toEqual(['/api/panel/reportes/exportar', 'POST', '{"archivo":"alumnas"}']);
  });
  it('un 200 que no es el archivo no se guarda: ni otra página ni uno sin nombre', async () => {
    contesta(new Response('<html>', { headers: { 'Content-Type': 'text/html' } }));
    expect(await pedir()).toEqual({ tipo: 'fallo' });
    contesta(new Response('xlsx', { headers: { 'Content-Type': XLSX } }));
    expect(await pedir()).toEqual({ tipo: 'fallo' });
  });
  it('sin sesión: lo dice la ruta o lo mandaron a Entrar', async () => {
    contesta(Response.json({ error: 'sesion', message: 'Tu sesión terminó. Vuelve a entrar.' }, { status: 401 }));
    expect(await pedir()).toEqual({ tipo: 'sesion' });
    contesta(new Response('<html>', { headers: { 'Content-Type': 'text/html' } }), { redirected: true, url: 'http://localhost/entrar?volver=%2Fpanel' });
    expect(await pedir()).toEqual({ tipo: 'sesion' });
  });
  it('el tope y el permiso traen su texto; lo demás, sin red o sin que se entienda, es una falla', async () => {
    for (const tipo of ['tope', 'permiso'] as const) {
      contesta(Response.json({ error: tipo, message: 'Lo del servidor.' }, { status: 400 }));
      expect(await pedir()).toEqual({ tipo, texto: 'Lo del servidor.' });
    }
    for (const r of [Response.json({ error: 'fallo', message: 'x' }, { status: 500 }), Response.json({ error: 'datos', message: 'Revisa los datos.' }, { status: 400 }), Response.json({ error: 'tope' }, { status: 429 }), new Response('<html>', { status: 502 }), new TypeError('Failed to fetch')]) {
      contesta(r);
      expect(await pedir()).toEqual({ tipo: 'fallo' });
    }
  });
});

describe('el hilo aparte', () => {
  /** Un `Worker` de mentira: la prueba dice qué le pasa. */
  const conHilo = () => {
    const hilo = Object.assign(new EventTarget(), { postMessage: vi.fn(), terminate: vi.fn() });
    vi.stubGlobal('Worker', function () {
      return hilo;
    });
    return hilo;
  };
  it('contesta lo que dijo el hilo y lo cierra', async () => {
    const [hilo, pide] = [conHilo(), contesta(new TypeError('No se pide desde aquí.'))];
    const r = pedirExcelAparte({ archivo: 'todo' }, new AbortController().signal);
    expect(hilo.postMessage.mock.calls).toEqual([[{ archivo: 'todo' }]]);
    hilo.dispatchEvent(new MessageEvent('message', { data: 'pide' }));
    await Promise.resolve();
    expect(hilo.terminate).not.toHaveBeenCalled();
    hilo.dispatchEvent(new MessageEvent('message', { data: { tipo: 'sesion' } }));
    expect(await r).toEqual({ tipo: 'sesion' });
    expect(hilo.terminate).toHaveBeenCalledOnce();
    expect(pide).not.toHaveBeenCalled();
  });
  it('al soltarlo se le avisa; si ya no contesta, al segundo se cierra', async () => {
    vi.useFakeTimers();
    try {
      const [hilo, control] = [conHilo(), new AbortController()];
      const r = pedirExcelAparte({ archivo: 'todo' }, control.signal);
      control.abort();
      expect(hilo.postMessage).toHaveBeenLastCalledWith('suelta');
      await vi.advanceTimersByTimeAsync(999);
      expect(hilo.terminate).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(await r).toEqual({ tipo: 'fallo' });
      expect(hilo.terminate).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });
  it('si falla cuando ya había pedido, o no se le entiende, no se pide otra vez', async () => {
    const pide = contesta(new TypeError('No se pide desde aquí.'));
    for (const evento of ['error', 'messageerror']) {
      const hilo = conHilo();
      const r = pedirExcelAparte({ archivo: 'todo' }, new AbortController().signal);
      hilo.dispatchEvent(new MessageEvent('message', { data: 'pide' }));
      hilo.dispatchEvent(new Event(evento));
      expect(await r).toEqual({ tipo: 'fallo' });
      expect(hilo.terminate).toHaveBeenCalledOnce();
    }
    expect(pide).not.toHaveBeenCalled();
  });
  it('si el hilo no arranca, se pide desde la página', async () => {
    const hilo = conHilo();
    const sinSesion = () => contesta(Response.json({ error: 'sesion', message: 'x' }, { status: 401 }));
    const pide = sinSesion();
    const r = pedirExcelAparte({ archivo: 'todo' }, new AbortController().signal);
    hilo.dispatchEvent(new Event('error'));
    expect(await r).toEqual({ tipo: 'sesion' });
    expect(pide).toHaveBeenCalledOnce();
    vi.stubGlobal('Worker', undefined);
    sinSesion();
    expect(await pedirExcelAparte({ archivo: 'todo' }, new AbortController().signal)).toEqual({ tipo: 'sesion' });
  });
});

it('en el aviso y en la hoja, el tope y el permiso con el texto del servidor; la falla, cada quien con el suyo', () => {
  const tope = { tipo: 'tope', texto: 'Ya bajaste 20.' } as const;
  const permiso = { tipo: 'permiso', texto: 'Estás usando "Ver como".' } as const;
  expect([enElAviso(tope), enElAviso(permiso), enElAviso({ tipo: 'fallo' })]).toEqual([tope.texto, permiso.texto, NO_SE_BAJO]);
  expect([enLaHoja(tope), enLaHoja(permiso), enLaHoja({ tipo: 'fallo' })]).toEqual([tope.texto, permiso.texto, NO_SE_BAJO_TODO]);
  expect([NO_SE_BAJO, NO_SE_BAJO_TODO]).toEqual(['No se pudo bajar. Intenta de nuevo en un momento.', 'No se pudo bajar. Revisa tu internet y vuelve a intentar.']);
});
