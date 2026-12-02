import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * `saveAfterPermission` de mentiras. `calls` solo anota con qué se llamó; la promesa la da `result`, una función común:
 * un vi.fn le pone su propio manejador a la promesa que regresa y así nunca se vería un rechazo sin atrapar.
 */
const fake = vi.hoisted(() => ({
  calls: vi.fn(),
  result: (): Promise<boolean> => Promise.resolve(true),
}));

vi.mock('@/app/alumna/_acciones/avisos', () => ({
  pushKeyAction: vi.fn(async () => 'llave'),
  saveDeviceAction: vi.fn(async () => ({ ok: true })),
  removeDeviceAction: vi.fn(async () => ({ ok: true })),
}));
vi.mock('@/components/alumna/avisos/push-cliente', () => ({
  saveAfterPermission: (deps: unknown) => {
    fake.calls(deps);
    return fake.result();
  },
}));

const saveAfterPermission = fake.calls;

import { pushKeyAction, removeDeviceAction, saveDeviceAction } from '@/app/alumna/_acciones/avisos';
import { pedirPermisoDeAvisos } from '@/components/alumna/reservar/permiso-avisos';

/**
 * Un navegador de mentiras: `Notification.requestPermission()` contesta `answer` (o truena) y hay o no service worker y
 * push (`PushManager`).
 */
function browser(answer: () => Promise<NotificationPermission>, { sw = true, push = true } = {}) {
  const Notification = { permission: 'default', requestPermission: answer };
  vi.stubGlobal('Notification', Notification);
  vi.stubGlobal('window', push ? { Notification, PushManager: class {} } : { Notification });
  vi.stubGlobal('navigator', sw ? { serviceWorker: {} } : {});
  return Notification;
}

/** `p`, o 'colgada' si no llega en `ms`. */
function orHang<T>(p: Promise<T>, ms = 1_000): Promise<T | 'colgada'> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<'colgada'>((resolve) => {
    timer = setTimeout(() => resolve('colgada'), ms);
  });
  return Promise.race([p, late]).finally(() => clearTimeout(timer));
}

describe('«Sí, avísame» guarda el aparato al dar el permiso', () => {
  beforeEach(() => {
    fake.calls.mockReset();
    fake.result = () => Promise.resolve(true);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('con el permiso dado, lanza el guardado con las acciones del servidor y no lo espera', async () => {
    browser(async () => 'granted');
    // El guardado no termina nunca: si el botón lo esperara, regresaría 'colgada'.
    fake.result = () => new Promise<never>(() => undefined);
    expect(await orHang(pedirPermisoDeAvisos())).toBe('granted');
    expect(saveAfterPermission).toHaveBeenCalledTimes(1);
    expect(saveAfterPermission).toHaveBeenCalledWith({ key: pushKeyAction, save: saveDeviceAction, remove: removeDeviceAction });
  });

  it('lanza el guardado en el mismo turno en que llega el permiso, sin esperas en medio (Safari, lectura 13)', async () => {
    let grant!: (p: NotificationPermission) => void;
    browser(() => new Promise<NotificationPermission>((resolve) => (grant = resolve)));
    const pending = pedirPermisoDeAvisos();
    await Promise.resolve();
    expect(saveAfterPermission).not.toHaveBeenCalled();
    grant('granted');
    // Un solo paso de microtarea: el que toma `await Notification.requestPermission()` en reanudar. Cualquier otra
    // espera antes de llamar a saveAfterPermission lo dejaría para después y en Safari se perdería el toque.
    await Promise.resolve();
    expect(saveAfterPermission).toHaveBeenCalledTimes(1);
    expect(await pending).toBe('granted');
  });

  it('con permiso y service worker pero sin push en el navegador, no intenta guardar', async () => {
    browser(async () => 'granted', { push: false });
    expect(await pedirPermisoDeAvisos()).toBe('granted');
    expect(saveAfterPermission).not.toHaveBeenCalled();
  });

  it.each(['denied', 'default'] as const)('con %s no guarda nada', async (answer) => {
    browser(async () => answer);
    expect(await pedirPermisoDeAvisos()).toBe(answer);
    expect(saveAfterPermission).not.toHaveBeenCalled();
  });

  it('con permiso pero sin service worker no intenta guardar', async () => {
    browser(async () => 'granted', { sw: false });
    expect(await pedirPermisoDeAvisos()).toBe('granted');
    expect(saveAfterPermission).not.toHaveBeenCalled();
  });

  it('si guardarlo falla, no truena y el permiso sigue dado', async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      browser(async () => 'granted');
      fake.result = () => Promise.reject(new Error('sin red'));
      expect(await pedirPermisoDeAvisos()).toBe('granted');
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });

  it('si el navegador truena al pedir el permiso, regresa default y no guarda', async () => {
    browser(async () => {
      throw new Error('no');
    });
    expect(await pedirPermisoDeAvisos()).toBe('default');
    expect(saveAfterPermission).not.toHaveBeenCalled();
  });

  it('sin Notification en el navegador, no-disponible', async () => {
    vi.stubGlobal('window', {});
    expect(await pedirPermisoDeAvisos()).toBe('no-disponible');
    expect(saveAfterPermission).not.toHaveBeenCalled();
  });
});
