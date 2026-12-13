import { getURLFromRedirectError } from 'next/dist/client/components/redirect';
import { isRedirectError } from 'next/dist/client/components/redirect-error';
import { entrarCon } from '@/lib/panel/volver';

/*
 * La sesión vencida en el panel (bloque 12, ELECCIONES-P12). La acción que no halla sesión manda a Entrar, y Next lo avisa
 * rechazando su promesa con una redirección: eso no es falta de red. No se pinta error, no se regresa el botón, no se quita la
 * marca ni sale un aviso: lo que estaba esperando se queda esperando hasta que aparece Entrar.
 *
 * Se cambia de página con el navegador, no con el router. Next también navega solo, pero React no termina una navegación
 * mientras siga pendiente una transición asíncrona (todas se enredan en una, `entangleAsyncAction`), y muchas acciones del
 * panel corren dentro de una: si su promesa no se cumple nunca, Entrar no saldría. Con el navegador, la página se queda como
 * está hasta que la cambia Entrar, venga de donde venga.
 */

/** Nunca se cumple: lo que se pone después (el error, el `finally` que regresa el botón) no corre. */
const NUNCA: Promise<never> = new Promise<never>(() => {});

let yendo = false;

/**
 * ¿Ya se va a Entrar? Lo lee `useUnsavedGuard`: un formulario que guardaba sigue con cambios, y sin esto el navegador
 * preguntaría «¿Salir del sitio?» (un cuadro que no está en el dibujo; quedarse dejaría el panel trabado).
 */
export const seVaAEntrar = () => yendo;

/** Va a `destino` con el navegador, una sola vez (varias acciones pueden rechazar a la vez). */
function irA(destino: string): Promise<never> {
  if (!yendo) {
    yendo = true;
    // Si con «Atrás» el navegador devuelve esta página tal cual (bfcache), vendría trabada: mejor cargarla de nuevo.
    window.addEventListener?.('pageshow', (e: PageTransitionEvent) => {
      if (e.persisted) window.location.reload();
    });
    window.location.assign(destino);
  }
  return NUNCA;
}

/** ¿La acción mandó a otra página (con la sesión vencida, a Entrar)? */
export const esRedireccion = (e: unknown): boolean => isRedirectError(e);

/**
 * Para el `catch` de una acción del servidor: `await siRedirige(e)` antes de pintar el error. Si es la redirección, va allá y
 * no se cumple nunca; si no, se cumple ya y el error sigue como siempre.
 */
export function siRedirige(e: unknown): Promise<void> {
  return isRedirectError(e) ? irA(getURLFromRedirectError(e)) : Promise.resolve();
}

/** Para `.catch(...)`: como `siRedirige`, y si no es la redirección, lo que dé `alFallar` (por ejemplo «sin red»). */
export const salvoRedireccion =
  <T>(alFallar: () => T) =>
  async (e: unknown): Promise<T> => {
    await siRedirige(e);
    return alFallar();
  };

/**
 * Lo que no pasa por una acción (Better Auth contesta 401 a la sesión vencida): a Entrar con `volver` a esta página y la
 * marca de que se cerró, como la acción. No se cumple nunca.
 */
export function irAEntrarSinSesion(): Promise<never> {
  return irA(entrarCon(window.location.pathname + window.location.search, { cerrada: true }));
}

/** Solo para pruebas: olvida que ya se iba. */
export function _olvidarQueSeIba() {
  yendo = false;
}
