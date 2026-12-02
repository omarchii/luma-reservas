import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { keyBytes, knownPushKey, pushState, readyRegistration, rememberPushKey, saveThisDevice, setBadge, syncOnOpen } from '@/components/alumna/avisos/push-cliente';

const KEY = 'BGvRM2KegF8XxWIOnEBjOSTSjzTTsOtCpLqXVQz6OW0a4jukRrW_YQmC2c2EouRwOYckXiHcPKP1X2bW6pDNouY';
const OTRA = 'BKa2sNPxFxwERxcFaRMpNIxTaNPldEyJnwwDNNIvcYS3u-XoWySE08LUpZ1py42-giB457YPd7e76chsHIKw1hw';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7)';

function fakeSub(endpoint: string, key = KEY) {
  return {
    endpoint,
    options: { applicationServerKey: keyBytes(key).buffer },
    toJSON: () => ({ endpoint, keys: { p256dh: 'p', auth: 'a' } }),
    unsubscribe: vi.fn(async () => true),
  };
}

function fakeReg(existing: ReturnType<typeof fakeSub> | null) {
  const made = fakeSub('https://fcm.googleapis.com/fcm/send/nueva');
  return {
    made,
    reg: {
      pushManager: {
        getSubscription: vi.fn(async () => existing),
        subscribe: vi.fn(async () => made),
      },
    } as unknown as ServiceWorkerRegistration,
  };
}

const deps = () => ({ save: vi.fn(async () => ({ ok: true })), remove: vi.fn(async () => ({ ok: true })) });

describe('cómo están los avisos en este aparato', () => {
  it.each([
    [{ ua: IPHONE, standalone: false, hasPush: false, permission: null }, false, 'instalar'],
    [{ ua: IPHONE, standalone: true, hasPush: true, permission: 'default' }, false, 'preguntar'],
    [{ ua: ANDROID, standalone: false, hasPush: true, permission: 'granted' }, true, 'activo'],
    [{ ua: ANDROID, standalone: false, hasPush: true, permission: 'granted' }, false, 'preguntar'],
    [{ ua: ANDROID, standalone: false, hasPush: true, permission: 'denied' }, false, 'bloqueado'],
    [{ ua: 'Firefox viejo', standalone: false, hasPush: false, permission: null }, false, 'no-disponible'],
  ] as const)('%j, suscrito %s → %s', (env, subscribed, state) => {
    expect(pushState(env, subscribed)).toBe(state);
  });
});

describe('la llave pública', () => {
  it('de base64url a sus 65 bytes', () => {
    const b = keyBytes(KEY);
    expect(b).toBeInstanceOf(Uint8Array);
    expect(b.length).toBe(65);
    expect(b[0]).toBe(4);
  });
});

describe('guardar este aparato', () => {
  it('se suscribe con la llave y lo guarda en el servidor', async () => {
    const { reg, made } = fakeReg(null);
    const d = deps();
    expect(await saveThisDevice(reg, KEY, d)).toBe(true);
    expect(reg.pushManager.subscribe).toHaveBeenCalledWith({ userVisibleOnly: true, applicationServerKey: keyBytes(KEY) });
    expect(d.save).toHaveBeenCalledWith(made.toJSON());
  });

  it('si ya estaba suscrito, solo lo guarda', async () => {
    const sub = fakeSub('https://web.push.apple.com/ya');
    const { reg } = fakeReg(sub);
    const d = deps();
    await saveThisDevice(reg, KEY, d);
    expect(reg.pushManager.subscribe).not.toHaveBeenCalled();
    expect(d.save).toHaveBeenCalledWith(sub.toJSON());
  });
});

describe('al abrir la app', () => {
  const granted = { ua: IPHONE, standalone: true, hasPush: true, permission: 'granted' as const };

  it('con permiso y sin suscripción (iPhone la perdió), se vuelve a suscribir', async () => {
    const { reg, made } = fakeReg(null);
    const d = deps();
    expect(await syncOnOpen(granted, reg, KEY, d)).toBe('guardado');
    expect(d.save).toHaveBeenCalledWith(made.toJSON());
  });

  it('con otra llave (se cambiaron), la rehace', async () => {
    const vieja = fakeSub('https://web.push.apple.com/vieja', OTRA);
    const { reg, made } = fakeReg(vieja);
    const d = deps();
    expect(await syncOnOpen(granted, reg, KEY, d)).toBe('guardado');
    expect(vieja.unsubscribe).toHaveBeenCalled();
    expect(d.save).toHaveBeenCalledWith(made.toJSON());
  });

  it('sin permiso, quita el aparato del servidor y del navegador', async () => {
    const sub = fakeSub('https://web.push.apple.com/ya');
    const { reg } = fakeReg(sub);
    const d = deps();
    expect(await syncOnOpen({ ...granted, permission: 'denied' }, reg, KEY, d)).toBe('quitado');
    expect(d.remove).toHaveBeenCalledWith('https://web.push.apple.com/ya');
    expect(sub.unsubscribe).toHaveBeenCalled();
  });

  it('sin permiso y sin suscripción, o sin llave en el servidor, no hace nada', async () => {
    const { reg } = fakeReg(null);
    const d = deps();
    expect(await syncOnOpen({ ...granted, permission: 'default' }, reg, KEY, d)).toBe('nada');
    expect(await syncOnOpen(granted, reg, null, d)).toBe('nada');
    expect(d.save).not.toHaveBeenCalled();
  });
});

describe('esperar al service worker (lectura 13)', () => {
  /** Un navigator.serviceWorker de mentiras: `ready` ya resuelto y, si se pide, sin controlar la página todavía. */
  function fakeContainer(controlled: boolean) {
    const listeners: (() => void)[] = [];
    const reg = {} as ServiceWorkerRegistration;
    return {
      reg,
      take: () => listeners.forEach((fn) => fn()),
      sw: {
        ready: Promise.resolve(reg),
        controller: controlled ? {} : null,
        addEventListener: (_: string, fn: () => void) => listeners.push(fn),
      } as unknown as ServiceWorkerContainer,
    };
  }

  it('si ya controla la página, la da en seguida', async () => {
    const c = fakeContainer(true);
    expect(await readyRegistration(c.sw, 60_000)).toBe(c.reg);
  });

  it('recién instalado, espera a que tome la página (controllerchange)', async () => {
    const c = fakeContainer(false);
    let done = false;
    const p = readyRegistration(c.sw, 60_000).then((r) => {
      done = true;
      return r;
    });
    await Promise.resolve();
    expect(done).toBe(false);
    c.take();
    expect(await p).toBe(c.reg);
  });

  it('si no llega a tomarla, sigue al cumplirse el tiempo', async () => {
    const c = fakeContainer(false);
    expect(await readyRegistration(c.sw, 0)).toBe(c.reg);
  });
});

describe('la llave en memoria y el número del ícono', () => {
  afterEach(() => {
    rememberPushKey(null);
    vi.unstubAllGlobals();
  });

  it('PushSync la deja y «Sí, avísame» la lee sin ir al servidor', () => {
    expect(knownPushKey()).toBeNull();
    rememberPushKey(KEY);
    expect(knownPushKey()).toBe(KEY);
  });

  it('pone el número, lo quita con 0 y no truena si el navegador no lo sabe hacer', async () => {
    const set = vi.fn(async () => undefined);
    const clear = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { setAppBadge: set, clearAppBadge: clear });
    setBadge(3);
    setBadge(0);
    expect(set).toHaveBeenCalledWith(3);
    expect(clear).toHaveBeenCalledTimes(1);
    vi.stubGlobal('navigator', { setAppBadge: vi.fn(async () => Promise.reject(new Error('no instalada'))) });
    expect(() => setBadge(1)).not.toThrow();
    vi.stubGlobal('navigator', {});
    expect(() => setBadge(1)).not.toThrow();
  });
});

describe('el layout de la app y cerrar sesión', () => {
  it('monta PushSync, junto a RefreshAlumnaSession', () => {
    const src = readFileSync('src/app/alumna/(app)/layout.tsx', 'utf8');
    expect(src).toMatch(/import \{ PushSync \} from '@\/components\/alumna\/avisos\/push-sync'/);
    expect(src).toMatch(/<RefreshAlumnaSession \/>/);
    expect(src).toMatch(/<PushSync\b/);
  });

  it('al cerrar sesión se quita el número del ícono', () => {
    const src = readFileSync('src/components/alumna/use-sign-out.ts', 'utf8');
    expect(src).toMatch(/setBadge\(0\)/);
  });
});
