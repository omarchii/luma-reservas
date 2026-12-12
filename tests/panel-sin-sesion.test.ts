import { getRedirectError } from 'next/dist/client/components/redirect';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Bloque 12 (ELECCIONES-P12): con la sesión vencida, la acción manda a Entrar y Next lo avisa rechazando su promesa con una
// redirección. No es falta de red: no se pinta el error, lo que espera se queda esperando y el navegador va a Entrar.

const { error, aviso } = vi.hoisted(() => ({ error: vi.fn(), aviso: vi.fn<(m: string, o: unknown) => number>(() => 1) }));
vi.mock('sonner', () => ({
  toast: Object.assign(aviso, { error, success: vi.fn(), dismiss: vi.fn() }),
}));

import { showUndo } from '@/components/kit/undo-toast';
import { intentar as intentarAjustes } from '@/lib/panel/ajustes-comun';
import { intentar as intentarClases } from '@/lib/panel/clases/textos';
import { _olvidarQueSeIba, esRedireccion, irAEntrarSinSesion, salvoRedireccion, seVaAEntrar, siRedirige } from '@/lib/panel/sin-sesion';
import { SESION_CERRADA, entrarCon } from '@/lib/panel/volver';

const ENTRAR = '/entrar?volver=%2Fpanel%2Fclases&sesion=cerrada';
/** Como la rechaza Next en el navegador (server-action-reducer: `createRedirectErrorForAction`). */
const redireccion = (a = ENTRAR) => getRedirectError(a, 'push');
const sinRed = () => new TypeError('Failed to fetch');

const assign = vi.fn();
/** ¿Se cumplió ya? (una promesa que se queda esperando no). */
async function seCumplio(p: Promise<unknown>) {
  let listo = false;
  void p.then(
    () => (listo = true),
    () => (listo = true),
  );
  await new Promise((r) => setTimeout(r, 10));
  return listo;
}

beforeEach(() => {
  _olvidarQueSeIba();
  assign.mockClear();
  error.mockClear();
  vi.stubGlobal('window', { location: { assign, pathname: '/panel/clases', search: '?dia=2026-12-12' } });
});
afterEach(() => vi.unstubAllGlobals());

describe('siRedirige', () => {
  it('reconoce la redirección de Next y no confunde un fallo de red', () => {
    expect(esRedireccion(redireccion())).toBe(true);
    expect(esRedireccion(sinRed())).toBe(false);
    expect(esRedireccion(null)).toBe(false);
  });

  it('con la redirección, va a Entrar con el navegador y se queda esperando', async () => {
    expect(await seCumplio(siRedirige(redireccion()))).toBe(false);
    expect(assign).toHaveBeenCalledExactlyOnceWith(ENTRAR);
  });

  it('deja dicho que ya se va (useUnsavedGuard no pregunta «¿Salir del sitio?»)', async () => {
    expect(seVaAEntrar()).toBe(false);
    void siRedirige(sinRed());
    expect(seVaAEntrar()).toBe(false);
    void siRedirige(redireccion());
    expect(seVaAEntrar()).toBe(true);
  });

  it('va una sola vez aunque rechacen varias acciones a la vez', async () => {
    void siRedirige(redireccion());
    void siRedirige(redireccion());
    expect(assign).toHaveBeenCalledOnce();
  });

  it('sin la redirección, se cumple ya y no navega', async () => {
    expect(await seCumplio(siRedirige(sinRed()))).toBe(true);
    expect(assign).not.toHaveBeenCalled();
  });

  it('salvoRedireccion: «sin red» solo si no es la redirección', async () => {
    await expect(Promise.reject(sinRed()).catch(salvoRedireccion(() => null))).resolves.toBeNull();
    expect(await seCumplio(Promise.reject(redireccion()).catch(salvoRedireccion(() => null)))).toBe(false);
  });

  it('irAEntrarSinSesion (Better Auth contesta 401): a Entrar con volver a esta página y la marca', async () => {
    expect(await seCumplio(irAEntrarSinSesion())).toBe(false);
    expect(assign).toHaveBeenCalledExactlyOnceWith('/entrar?volver=%2Fpanel%2Fclases%3Fdia%3D2026-12-12&sesion=cerrada');
  });
});

describe('intentar (Ajustes y Clases)', () => {
  for (const [nombre, intentar] of [
    ['ajustes-comun', intentarAjustes],
    ['clases/textos', intentarClases],
  ] as const) {
    it(`${nombre}: sin red da null; con la redirección se queda esperando (no sale «Revisa tu internet»)`, async () => {
      await expect(intentar(() => Promise.reject(sinRed()))).resolves.toBeNull();
      expect(await seCumplio(intentar(() => Promise.reject(redireccion())))).toBe(false);
      expect(assign).toHaveBeenCalledWith(ENTRAR);
    });
  }
});

describe('el aviso con Deshacer', () => {
  /** Toca «Deshacer» del último aviso (sonner lo cierra antes de llamar a la acción). */
  async function tocarDeshacer(deshacer: () => Promise<{ ok: true; data: undefined }>) {
    showUndo('Agregaste la clase.', deshacer, 'Listo.');
    const o = aviso.mock.calls.at(-1)?.[1] as { action: { onClick: () => void } };
    o.action.onClick();
    await new Promise((r) => setTimeout(r, 10));
  }

  it('con la redirección no sale el aviso de error y va a Entrar', async () => {
    await tocarDeshacer(() => Promise.reject(redireccion()));
    expect(error).not.toHaveBeenCalled();
    expect(assign).toHaveBeenCalledWith(ENTRAR);
  });

  it('sin red sí sale, como siempre', async () => {
    await tocarDeshacer(() => Promise.reject(sinRed()));
    expect(error).toHaveBeenCalledOnce();
  });
});

describe('Entrar con la marca', () => {
  it('entrarCon pone la marca solo si se pide', () => {
    expect(entrarCon('/panel/clases')).toBe('/entrar?volver=%2Fpanel%2Fclases');
    expect(entrarCon('/panel/clases', { cerrada: true })).toBe(`/entrar?volver=%2Fpanel%2Fclases&${SESION_CERRADA.param}=${SESION_CERRADA.valor}`);
    expect(entrarCon(null, { cerrada: true })).toBe('/entrar?sesion=cerrada');
    expect(entrarCon('https://otro.mx/panel')).toBe('/entrar');
  });
});
