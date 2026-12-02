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

/** Un navegador de mentiras: `Notification.requestPermission()` contesta `answer` (o truena) y hay o no service worker. */
function browser(answer: () => Promise<NotificationPermission>, withSw = true) {
  const Notification = { permission: 'default', requestPermission: vi.fn(answer) };
  vi.stubGlobal('Notification', Notification);
  vi.stubGlobal('window', { Notification });
  vi.stubGlobal('navigator', withSw ? { serviceWorker: {} } : {});
  return Notification;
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
    // Si el botón esperara al guardado, esta prueba se quedaría colgada.
    fake.result = () => new Promise<never>(() => undefined);
    expect(await pedirPermisoDeAvisos()).toBe('granted');
    expect(saveAfterPermission).toHaveBeenCalledTimes(1);
    expect(saveAfterPermission).toHaveBeenCalledWith({ key: pushKeyAction, save: saveDeviceAction, remove: removeDeviceAction });
  });

  it.each(['denied', 'default'] as const)('con %s no guarda nada', async (answer) => {
    browser(async () => answer);
    expect(await pedirPermisoDeAvisos()).toBe(answer);
    expect(saveAfterPermission).not.toHaveBeenCalled();
  });

  it('con permiso pero sin service worker no intenta guardar', async () => {
    browser(async () => 'granted', false);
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
