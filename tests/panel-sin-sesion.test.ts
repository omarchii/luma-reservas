import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getRedirectError } from 'next/dist/client/components/redirect';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Bloque 12 (ELECCIONES-P12): con la sesión vencida, la acción manda a Entrar y Next lo avisa rechazando su promesa con una
// redirección. No es falta de red: no se pinta el error, lo que espera se queda esperando y el navegador va a Entrar.

const { error, aviso } = vi.hoisted(() => ({ error: vi.fn(), aviso: vi.fn<(m: string, o: unknown) => number>(() => 1) }));
vi.mock('sonner', () => ({
  toast: Object.assign(aviso, { error, success: vi.fn(), dismiss: vi.fn() }),
}));

import { esperar } from '@/app/panel/inicio/piezas-de-hoja';
import { showUndo } from '@/components/kit/undo-toast';
import { guardarLlegada, nuevaApertura } from '@/lib/panel/alumnas/alta';
import { guardarVenta } from '@/lib/panel/alumnas/guardar-venta';
import { pendienteDe, soltarPendiente } from '@/lib/panel/alumnas/pendientes';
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

describe('Alumnas e Inicio (5a, F3): la sesión vencida no es falta de internet', () => {
  it('guardarVenta: con la redirección se queda guardando y va a Entrar; la venta sigue pendiente con su id (al volver, la misma)', async () => {
    const llave = 'vender:alumna-f3';
    soltarPendiente(llave);
    const mandar = vi.fn(() => Promise.reject(redireccion()));
    expect(await seCumplio(guardarVenta(llave, { ventaId: 'venta-f3' }, mandar))).toBe(false);
    expect(assign).toHaveBeenCalledExactlyOnceWith(ENTRAR);
    // La acción no hizo nada (revisa la sesión antes de tocar la base), pero el id se queda: al volver, la hoja lo reusa y el
    // servidor nunca hace dos ventas (`unaSolaVez`).
    expect(pendienteDe(llave)?.ventaId).toBe('venta-f3');
    soltarPendiente(llave);
  });

  it('guardarVenta: sin red, como siempre (sin respuesta, no navega)', async () => {
    const llave = 'vender:alumna-f3-red';
    await expect(guardarVenta(llave, { ventaId: 'venta-red' }, () => Promise.reject(sinRed()))).resolves.toEqual({ tipo: 'sin-respuesta' });
    expect(assign).not.toHaveBeenCalled();
    soltarPendiente(llave);
  });

  it('guardarLlegada sin paquete: con la redirección se queda esperando; sin red, sin respuesta', async () => {
    const pedido = { clase: { id: 'clase-1', startsAt: new Date('2026-12-14T14:00:00Z'), acceso: { reservar: true } }, reformerId: 'r-1', quien: { tipo: 'existe' as const, studentId: 's-1' } };
    const apertura = nuevaApertura({ ventaId: 'v-1' }, () => ({ ventaId: 'v-2' }));
    const ahora = () => new Date('2026-12-14T13:00:00Z');
    expect(await seCumplio(guardarLlegada(pedido, apertura, null, () => Promise.reject(redireccion()), ahora))).toBe(false);
    expect(assign).toHaveBeenCalledWith(ENTRAR);
    _olvidarQueSeIba();
    assign.mockClear();
    await expect(guardarLlegada(pedido, apertura, null, () => Promise.reject(sinRed()), ahora)).resolves.toEqual({ vuelta: { tipo: 'sin-respuesta' }, campo: null });
    expect(assign).not.toHaveBeenCalled();
  });

  it('esperar (hojas del Inicio): con la redirección va a Entrar y no contesta; sin red, null', async () => {
    expect(await seCumplio(esperar(Promise.reject(redireccion())))).toBe(false);
    expect(assign).toHaveBeenCalledWith(ENTRAR);
    await expect(esperar(Promise.reject(sinRed()))).resolves.toBeNull();
  });

  it('las hojas de Alumnas y el Inicio no toman el rechazo de una acción por falta de red sin ver si es la redirección', () => {
    const dirs = ['src/app/panel/alumnas', 'src/components/panel/alumnas', 'src/lib/panel/alumnas', 'src/app/panel/inicio'];
    const malos: string[] = [];
    for (const dir of dirs) {
      for (const nombre of readdirSync(join(process.cwd(), dir), { recursive: true }) as string[]) {
        if (!/\.tsx?$/.test(nombre)) continue;
        const texto = readFileSync(join(process.cwd(), dir, nombre), 'utf8');
        // `.catch(() => …)` tras una acción: el rechazo se pierde sin pasar por `salvoRedireccion`.
        for (const m of texto.matchAll(/\w+Action\([^;]*?\)\s*\.catch\(\(\)\s*=>/g)) malos.push(`${dir}/${nombre}: ${m[0]}`);
        // `try { … await algo(…) … } catch { … }`: el `catch` que no mira el error, sin la redirección.
        for (const m of texto.matchAll(/try \{(?:(?!\} catch)[\s\S])*?await [\w.]+\((?:(?!\} catch)[\s\S])*?\} catch \{/g))
          malos.push(`${dir}/${nombre}: ${m[0].slice(0, 80)}`);
      }
    }
    expect(malos).toEqual([]);
  });
});
