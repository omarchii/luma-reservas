import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { OFFLINE_HASH } from '@/lib/alumna/offline-page';
import { SERVICE_WORKER } from '@/lib/alumna/service-worker';

const ORIGIN = 'https://reservas.lumapilates.mx';
/** La caché de hoy: lleva el resumen de la página «Sin conexión» (a6fea72). */
const CACHE = `luma-sin-conexion-${OFFLINE_HASH}`;
type Handler = (event: Record<string, unknown>) => void;

/** Corre el service worker con un `self` de mentiras y devuelve lo que hizo. */
/** `preload`: `'falla'` si encenderla rechaza; `'no'` si el navegador no la tiene. `focused`: qué ventana está al frente. */
function boot(opts: { windows?: number; focused?: number; badge?: boolean; preload?: 'falla' | 'no' } = {}) {
  const handlers: Record<string, Handler> = {};
  const shown: { title: string; options: Record<string, unknown> }[] = [];
  const opened: string[] = [];
  const navigated: string[] = [];
  const badges: (number | null)[] = [];
  const preload: string[] = [];
  const network: string[] = [];
  const claimed: string[] = [];
  const clients = Array.from({ length: opts.windows ?? 0 }, (_, i) => ({
    focused: i === opts.focused,
    focus: async function (this: unknown) {
      return this;
    },
    navigate: async (url: string) => {
      navigated.push(`${i} ${url}`);
    },
  }));
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, fn: Handler) => {
      handlers[type] = fn;
    },
    registration: {
      showNotification: async (title: string, options: Record<string, unknown>) => {
        shown.push({ title, options });
      },
      navigationPreload:
        opts.preload === 'no'
          ? undefined
          : {
              enable: async () => {
                if (opts.preload === 'falla') throw new Error('no se pudo');
                preload.push('encendida');
              },
            },
    },
    clients: {
      claim: async () => {
        claimed.push('tomado');
      },
      matchAll: async () => clients,
      openWindow: async (url: string) => {
        opened.push(url);
      },
    },
    navigator:
      opts.badge === false
        ? {}
        : {
            setAppBadge: async (n: number) => {
              badges.push(n);
            },
            clearAppBadge: async () => {
              badges.push(null);
            },
          },
    skipWaiting: async () => undefined,
  };
  // Lo de «Sin conexión» (2b): con qué nombre abre la caché, qué guarda al instalarse y qué cachés borra al activarse.
  // `luma-sin-conexion-v1` es el nombre de antes de a6fea72.
  const cacheNames: string[] = [];
  const cached: string[] = [];
  const deleted: string[] = [];
  const caches = {
    open: async (name: string) => {
      cacheNames.push(name);
      return {
        addAll: async (reqs: { url: string }[]) => {
          for (const req of reqs) cached.push(req.url);
        },
      };
    },
    keys: async () => [CACHE, 'luma-sin-conexion-v1', 'otra-cache'],
    delete: async (key: string) => {
      deleted.push(key);
      return true;
    },
    match: async (key: string) => (key === '/reservas/fuentes/young-serif-400.woff2' ? 'letra-de-la-cache' : 'pagina-sin-conexion'),
  };
  class FakeRequest {
    url: string;
    constructor(url: string) {
      this.url = url;
    }
  }
  // La red de mentiras: contesta siempre y anota que se usó.
  const fetch = async () => {
    network.push('red');
    return 'pagina-de-la-red';
  };
  runInNewContext(SERVICE_WORKER, { self, URL, Promise, JSON, caches, fetch, Request: FakeRequest, Response: { error: () => 'error-de-red' } });
  return { handlers, shown, opened, navigated, badges, cacheNames, cached, deleted, preload, network, claimed };
}

/** Dispara un evento y espera lo que pidió con waitUntil. */
async function fire(sw: ReturnType<typeof boot>, type: string, event: Record<string, unknown>) {
  const waits: Promise<unknown>[] = [];
  sw.handlers[type]({ ...event, waitUntil: (p: Promise<unknown>) => waits.push(p) });
  await Promise.all(waits);
}

const pushOf = (data: unknown) => ({ data: { json: () => data } });

/** Lo que contesta el service worker al abrir una pantalla (lo que pasó a respondWith). */
async function navigate(sw: ReturnType<typeof boot>, preloadResponse?: Promise<unknown>) {
  let answer: Promise<unknown> | undefined;
  sw.handlers.fetch({ request: { mode: 'navigate', method: 'GET' }, preloadResponse, respondWith: (p: Promise<unknown>) => (answer = p) });
  return answer;
}

describe('«Sin conexión» (2b, 741374a), con la deuda que dejó', () => {
  it('al instalarse guarda «Sin conexión» en la caché con su resumen; al activarse borra solo sus versiones viejas y enciende la precarga', async () => {
    const sw = boot();
    await fire(sw, 'install', {});
    await fire(sw, 'activate', {});
    expect(sw.cacheNames).toEqual([CACHE]);
    expect(sw.cached).toEqual(['/sin-conexion', '/reservas/fuentes/young-serif-400.woff2']);
    // La de otro paquete se queda.
    expect(sw.deleted).toEqual(['luma-sin-conexion-v1']);
    expect(sw.preload).toEqual(['encendida']);
    expect(sw.claimed).toEqual(['tomado']);
  });

  it('si encender la precarga falla, igual toma el control de las pantallas', async () => {
    const sw = boot({ preload: 'falla' });
    await fire(sw, 'activate', {});
    expect(sw.deleted).toEqual(['luma-sin-conexion-v1']);
    expect(sw.claimed).toEqual(['tomado']);
  });

  it('en un navegador sin precarga, se activa igual', async () => {
    const sw = boot({ preload: 'no' });
    await fire(sw, 'activate', {});
    expect(sw.preload).toEqual([]);
    expect(sw.deleted).toEqual(['luma-sin-conexion-v1']);
    expect(sw.claimed).toEqual(['tomado']);
  });

  it('la letra de «Sin conexión» se sirve de la caché, sin pedirla a la red', async () => {
    const sw = boot();
    let answer: Promise<unknown> | undefined;
    sw.handlers.fetch({ request: { mode: 'cors', method: 'GET', url: ORIGIN + '/reservas/fuentes/young-serif-400.woff2' }, respondWith: (p: Promise<unknown>) => (answer = p) });
    expect(await answer).toBe('letra-de-la-cache');
    expect(sw.network).toEqual([]);
  });

  it('usa la página precargada si la hay, sin pedirla otra vez', async () => {
    const sw = boot();
    expect(await navigate(sw, Promise.resolve('pagina-precargada'))).toBe('pagina-precargada');
    expect(sw.network).toEqual([]);
  });

  it('sin precarga (un navegador que no la tiene), la pide a la red', async () => {
    const sw = boot();
    expect(await navigate(sw, undefined)).toBe('pagina-de-la-red');
    expect(sw.network).toEqual(['red']);
  });

  it('sin red, la precarga falla y enseña «Sin conexión»', async () => {
    const sw = boot();
    expect(await navigate(sw, Promise.reject(new Error('sin red')))).toBe('pagina-sin-conexion');
  });

  it('solo se mete al abrir una pantalla con GET; lo demás va directo a la red', () => {
    const sw = boot();
    const answered: string[] = [];
    const request = (mode: string, method: string) => ({ request: { mode, method }, respondWith: () => answered.push(`${mode} ${method}`) });
    sw.handlers.fetch(request('navigate', 'GET'));
    sw.handlers.fetch(request('navigate', 'POST'));
    sw.handlers.fetch(request('cors', 'GET'));
    sw.handlers.fetch(request('no-cors', 'GET'));
    expect(answered).toEqual(['navigate GET']);
  });

  it('escucha lo mismo que antes, más los avisos', () => {
    expect(Object.keys(boot().handlers).sort()).toEqual(['activate', 'fetch', 'install', 'notificationclick', 'push']);
  });
});

describe('el aviso que llega (push)', () => {
  it('enseña el título, el texto, el ícono y a dónde lleva; pone el número en el ícono', async () => {
    const sw = boot();
    await fire(sw, 'push', pushOf({ title: 'Tu clase es hoy', body: '6:00 PM con Gaby', href: '/mis-clases', tag: 'abc', unread: 3 }));
    expect(sw.shown).toEqual([
      {
        title: 'Tu clase es hoy',
        options: { body: '6:00 PM con Gaby', icon: '/reservas/icono-192-marfil-carbon.png', badge: '/reservas/aviso-badge.png', lang: 'es-MX', data: { href: '/mis-clases' }, tag: 'abc', renotify: true },
      },
    ]);
    expect(sw.badges).toEqual([3]);
  });

  it('el ícono del aviso existe: PNG de 96 × 96 con transparencia', async () => {
    const sharp = (await import('sharp')).default;
    const meta = await sharp('public/reservas/aviso-badge.png').metadata();
    expect([meta.format, meta.width, meta.height, meta.hasAlpha]).toEqual(['png', 96, 96, true]);
  });

  it('sin avisos sin leer, quita el número', async () => {
    const sw = boot();
    await fire(sw, 'push', pushOf({ title: 'Hola', unread: 0 }));
    expect(sw.badges).toEqual([null]);
  });

  it('sin número en el ícono (el navegador no lo tiene), el aviso sale igual', async () => {
    const sw = boot({ badge: false });
    await fire(sw, 'push', pushOf({ title: 'Tu clase es hoy', unread: 2 }));
    expect(sw.shown.map((s) => s.title)).toEqual(['Tu clase es hoy']);
    expect(sw.badges).toEqual([]);
  });

  it('siempre enseña algo, aunque llegue vacío o roto (iPhone quita el permiso si no)', async () => {
    const sw = boot({ badge: false });
    await fire(sw, 'push', {});
    await fire(sw, 'push', {
      data: {
        json: () => {
          throw new Error('no es JSON');
        },
      },
    });
    expect(sw.shown.map((s) => s.title)).toEqual(['LÜMA', 'LÜMA']);
  });
});

describe('al tocar el aviso', () => {
  const click = (href: unknown) => ({ notification: { data: { href }, close: () => undefined } });

  it('con la app abierta, la trae al frente y va a la pantalla del aviso', async () => {
    const sw = boot({ windows: 1 });
    await fire(sw, 'notificationclick', click('/clase/abc'));
    expect(sw.navigated).toEqual([`0 ${ORIGIN}/clase/abc`]);
    expect(sw.opened).toEqual([]);
  });

  it('con varias ventanas abiertas, usa la que está al frente', async () => {
    const sw = boot({ windows: 3, focused: 1 });
    await fire(sw, 'notificationclick', click('/paquetes'));
    expect(sw.navigated).toEqual([`1 ${ORIGIN}/paquetes`]);
  });

  it('sin la app abierta, la abre en esa pantalla', async () => {
    const sw = boot();
    await fire(sw, 'notificationclick', click('/paquetes'));
    expect(sw.opened).toEqual([`${ORIGIN}/paquetes`]);
  });

  // La revisión de la tarea 9: el href del aviso solo puede ser de la app; `/\` el navegador lo lee como `//`.
  it.each(['https://malo.mx/x', '//malo.mx/x', '/\\malo.mx/x', 'javascript:alert(1)'])('nunca sale de la app: %s', async (href) => {
    const sw = boot();
    await fire(sw, 'notificationclick', click(href));
    expect(sw.opened).toEqual([`${ORIGIN}/`]);
  });

  it('con la app abierta tampoco sale de ella', async () => {
    const sw = boot({ windows: 1 });
    await fire(sw, 'notificationclick', click('//malo.mx/x'));
    expect(sw.navigated).toEqual([`0 ${ORIGIN}/`]);
  });
});
