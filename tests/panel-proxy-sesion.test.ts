import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { proxy } from '@/proxy';

// El proxy sin la cookie de sesión del panel (falla que halló la tarea 15 del Inicio). Una página sin cookie se manda a
// Entrar con su `volver`. Una acción (POST con el encabezado next-action) pasa: si se mandaba a Entrar, Next no lo leía
// como redirección y la hoja decía «Revisa tu internet»; la acción revisa la sesión por su cuenta (panel-acciones-sesion).
const PANEL = 'panel.lumapilates.mx';
const COOKIE = { cookie: 'better-auth.session_token=abc.def' };

function pedir(path: string, init: { method?: string; headers?: Record<string, string> } = {}) {
  return new NextRequest(`https://${PANEL}${path}`, { method: init.method ?? 'GET', headers: { 'x-forwarded-host': PANEL, ...init.headers } });
}

const pasa = (res: Response) => res.headers.get('x-middleware-next') === '1' && !res.headers.get('location');
const aEntrar = (res: Response) => (res.status === 307 ? new URL(res.headers.get('location') ?? '').pathname + new URL(res.headers.get('location') ?? '').search : null);

describe('el proxy del panel sin la cookie de sesión', () => {
  beforeEach(() => vi.stubEnv('ALUMNA_HOST', 'reservas.lumapilates.mx'));
  afterEach(() => vi.unstubAllEnvs());

  it('una acción (POST con next-action) pasa, para que la acción mande a Entrar', () => {
    expect(pasa(proxy(pedir('/panel/clases', { method: 'POST', headers: { 'next-action': '7f00ab' } })))).toBe(true);
  });

  it('una página sigue yendo a Entrar con su volver, búsqueda incluida (el día y la clase)', () => {
    expect(aEntrar(proxy(pedir('/panel/clases?dia=2026-12-12&clase=c1')))).toBe('/entrar?volver=%2Fpanel%2Fclases%3Fdia%3D2026-12-12%26clase%3Dc1');
  });

  it('lo que pide el router desde una página del panel ya abierta va a Entrar con la marca de sesión cerrada', () => {
    // next-url: la página donde está el router (Next quita rsc antes del proxy; aquí no se pone a propósito).
    expect(aEntrar(proxy(pedir('/panel/clases?dia=2026-12-12', { headers: { 'next-url': '/panel/cuenta' } })))).toBe('/entrar?volver=%2Fpanel%2Fclases%3Fdia%3D2026-12-12&sesion=cerrada');
    // Un fetch del navegador desde una página del panel.
    const fetchDesde = (referer: string) => ({ 'sec-fetch-dest': 'empty', referer });
    expect(aEntrar(proxy(pedir('/panel', { headers: fetchDesde(`https://${PANEL}/panel/cuenta`) })))).toBe('/entrar?volver=%2Fpanel&sesion=cerrada');
    // No: abrir la página (document), un fetch desde Entrar o desde otro sitio.
    expect(aEntrar(proxy(pedir('/panel', { headers: { 'sec-fetch-dest': 'document', referer: `https://${PANEL}/panel/cuenta` } })))).toBe('/entrar?volver=%2Fpanel');
    expect(aEntrar(proxy(pedir('/panel', { headers: fetchDesde(`https://${PANEL}/entrar`) })))).toBe('/entrar?volver=%2Fpanel');
    expect(aEntrar(proxy(pedir('/panel', { headers: fetchDesde('https://otro.mx/panel') })))).toBe('/entrar?volver=%2Fpanel');
  });

  it('abrir una página sin la cookie: sin la marca (no se sabe si hubo sesión)', () => {
    expect(aEntrar(proxy(pedir('/panel/clases')))).toBe('/entrar?volver=%2Fpanel%2Fclases');
  });

  it('un POST sin next-action sigue yendo a Entrar', () => {
    expect(aEntrar(proxy(pedir('/panel/clases', { method: 'POST' })))).toBe('/entrar?volver=%2Fpanel%2Fclases');
  });

  it('un GET con next-action sigue yendo a Entrar', () => {
    expect(aEntrar(proxy(pedir('/panel/clases', { headers: { 'next-action': '7f00ab' } })))).toBe('/entrar?volver=%2Fpanel%2Fclases');
  });

  it('con la cookie, todo pasa como antes', () => {
    expect(pasa(proxy(pedir('/panel/clases', { headers: COOKIE })))).toBe(true);
    expect(pasa(proxy(pedir('/panel/clases', { method: 'POST', headers: { ...COOKIE, 'next-action': '7f00ab' } })))).toBe(true);
  });

  it('a toda petición del panel le pasa su ruta, para el volver de la acción, y pisa la que mande el navegador', () => {
    const res = proxy(pedir('/panel/clases?dia=2026-12-12', { method: 'POST', headers: { 'next-action': '7f00ab', 'x-panel-ruta': '/panel/otra' } }));
    expect(res.headers.get('x-middleware-request-x-panel-ruta')).toBe('/panel/clases?dia=2026-12-12');
    expect(proxy(pedir('/panel', { headers: COOKIE })).headers.get('x-middleware-request-x-panel-ruta')).toBe('/panel');
  });
});
