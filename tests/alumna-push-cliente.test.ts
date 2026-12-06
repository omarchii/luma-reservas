import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  keyBytes,
  knownPushKey,
  pushState,
  readyRegistration,
  rememberPushKey,
  rememberRegistration,
  saveAfterPermission,
  saveThisDevice,
  setBadge,
  syncOnOpen,
} from '@/components/alumna/avisos/push-cliente';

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

  it('un iPad que se presenta como Mac, sin LÜMA en su inicio: instalar', () => {
    const mac = { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', standalone: false, hasPush: false, permission: null };
    expect(pushState({ ...mac, touchMac: true }, false)).toBe('instalar');
    // La misma Mac sin toque es una Mac de verdad (Safari viejo, sin avisos).
    expect(pushState(mac, false)).toBe('no-disponible');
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

  it('si estaba suscrito con otra llave, quita la dirección vieja y lo rehace con la nueva', async () => {
    const vieja = fakeSub('https://web.push.apple.com/vieja', OTRA);
    const { reg, made } = fakeReg(vieja);
    const d = deps();
    expect(await saveThisDevice(reg, KEY, d)).toBe(true);
    expect(d.remove).toHaveBeenCalledWith('https://web.push.apple.com/vieja');
    expect(d.remove.mock.invocationCallOrder[0]).toBeLessThan(vieja.unsubscribe.mock.invocationCallOrder[0]);
    expect(vieja.unsubscribe.mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(reg.pushManager.subscribe).mock.invocationCallOrder[0]);
    expect(reg.pushManager.subscribe).toHaveBeenCalledWith({ userVisibleOnly: true, applicationServerKey: keyBytes(KEY) });
    expect(d.save).toHaveBeenCalledTimes(1);
    expect(d.save).toHaveBeenCalledWith(made.toJSON());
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

  it('con otra llave, antes de rehacerla borra del servidor la dirección vieja', async () => {
    const vieja = fakeSub('https://web.push.apple.com/vieja', OTRA);
    const { reg } = fakeReg(vieja);
    const d = deps();
    await syncOnOpen(granted, reg, KEY, d);
    expect(d.remove).toHaveBeenCalledWith('https://web.push.apple.com/vieja');
    expect(d.remove.mock.invocationCallOrder[0]).toBeLessThan(vieja.unsubscribe.mock.invocationCallOrder[0]);
  });

  it('con la misma llave y ya suscrito, solo la guarda, sin suscribir', async () => {
    const sub = fakeSub('https://web.push.apple.com/ya');
    const { reg } = fakeReg(sub);
    const d = deps();
    expect(await syncOnOpen(granted, reg, KEY, d)).toBe('guardado');
    expect(reg.pushManager.subscribe).not.toHaveBeenCalled();
    expect(sub.unsubscribe).not.toHaveBeenCalled();
    expect(d.remove).not.toHaveBeenCalled();
    expect(d.save).toHaveBeenCalledWith(sub.toJSON());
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

describe('«Sí, avísame»: suscribirse en seguida del permiso (Safari, lectura 13)', () => {
  /** Un navigator.serviceWorker cuyo `ready` no llega nunca: si se esperara, la prueba se quedaría colgada. */
  const stuck = { ready: new Promise<never>(() => undefined) } as unknown as ServiceWorkerContainer;

  afterEach(() => {
    rememberPushKey(null);
    rememberRegistration(null);
  });

  it('con el service worker y la llave que dejó PushSync, se suscribe sin esperar al navegador ni al servidor', async () => {
    const { reg, made } = fakeReg(null);
    rememberRegistration(reg);
    rememberPushKey(KEY);
    const d = { ...deps(), key: vi.fn(async () => OTRA) };
    expect(await saveAfterPermission(d, stuck)).toBe(true);
    expect(d.key).not.toHaveBeenCalled();
    expect(reg.pushManager.subscribe).toHaveBeenCalledWith({ userVisibleOnly: true, applicationServerKey: keyBytes(KEY) });
    expect(d.save).toHaveBeenCalledWith(made.toJSON());
  });

  it('si PushSync todavía no los dejó, los pide al navegador y al servidor', async () => {
    const { reg } = fakeReg(null);
    const sw = { ready: Promise.resolve(reg) } as unknown as ServiceWorkerContainer;
    const d = { ...deps(), key: vi.fn(async () => KEY) };
    expect(await saveAfterPermission(d, sw)).toBe(true);
    expect(d.key).toHaveBeenCalledTimes(1);
    expect(reg.pushManager.subscribe).toHaveBeenCalled();
  });

  it('sin llave en el servidor no se suscribe', async () => {
    const { reg } = fakeReg(null);
    rememberRegistration(reg);
    const d = { ...deps(), key: vi.fn(async () => null) };
    expect(await saveAfterPermission(d, stuck)).toBe(false);
    expect(d.key).toHaveBeenCalledTimes(1);
    expect(reg.pushManager.subscribe).not.toHaveBeenCalled();
    expect(d.save).not.toHaveBeenCalled();
  });

  it('si el service worker nunca llega y no hay nada en memoria, deja de esperar al tope y regresa false', async () => {
    vi.useFakeTimers();
    try {
      const d = { ...deps(), key: vi.fn(async () => KEY) };
      let result: boolean | undefined;
      void saveAfterPermission(d, stuck, 3_000).then((r) => {
        result = r;
      });
      await vi.advanceTimersByTimeAsync(2_999);
      expect(result).toBeUndefined();
      await vi.advanceTimersByTimeAsync(1);
      expect(result).toBe(false);
      expect(d.key).not.toHaveBeenCalled();
      expect(d.save).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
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

  it('PushSync deja en memoria el service worker que ya controla la página, para «Sí, avísame»', () => {
    const src = readFileSync('src/components/alumna/avisos/push-sync.tsx', 'utf8');
    expect(src).toMatch(/readyRegistration\(\)[\s\S]*rememberRegistration\(reg\)/);
  });

  it('al cerrar sesión se quita el número del ícono', () => {
    const src = readFileSync('src/components/alumna/use-sign-out.ts', 'utf8');
    expect(src).toMatch(/setBadge\(0\)/);
  });
});
