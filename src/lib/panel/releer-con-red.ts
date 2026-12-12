/*
 * Volver a leer la pantalla sin arriesgarla. Si la lectura de `router.refresh()` no sale, Next cambia la página entera por la
 * del navegador («Falling back to browser navigation», fetch-server-response.js) y se pierde lo que está a medias.
 * `navigator.onLine` no alcanza: con wifi sin salida sigue en verdadero. Por eso primero se le pregunta al servidor.
 */

/** Cuánto se espera a que conteste: con mala señal, más es como no tener red. */
const ESPERA = 8_000;
const OTRA_VEZ = 60_000;

/** Si el servidor contesta y está bien. No navega ni lanza: sin red, tarde o con un error, `false`. */
export async function hayConexion(): Promise<boolean> {
  try {
    return (await fetch('/api/salud', { cache: 'no-store', signal: AbortSignal.timeout(ESPERA) })).ok;
  } catch {
    return false;
  }
}

/** Corre `leer` una vez, en cuanto haya conexión: prueba ya y, si no, al volver la red o al minuto. Devuelve con qué dejarlo. */
export function releerConRed({ hay = hayConexion, leer, win }: { hay?: () => Promise<boolean>; leer: () => void; win: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> }): () => void {
  let suelto = false;
  let otra: ReturnType<typeof setTimeout> | undefined;
  const callar = () => {
    clearTimeout(otra);
    win.removeEventListener('online', probar);
  };
  async function probar() {
    callar();
    const contesta = await hay();
    if (suelto) return;
    if (contesta) return leer();
    otra = setTimeout(probar, OTRA_VEZ);
    win.addEventListener('online', probar);
  }
  void probar();
  return () => {
    suelto = true;
    callar();
  };
}

let pendiente = () => {};

/**
 * Como `releerConRed`, para una hoja que se va: sigue esperando la red aunque la hoja ya no exista. Una sola a la vez, y si
 * para entonces se está en otra pantalla, ya no lee. Con `dejarDeReleer` se suelta (algo guardado después ya trajo lo nuevo).
 */
export function releerAlIrse(leer: () => void, { win = window, hay }: { win?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> & { location: Pick<Location, 'pathname'> }; hay?: () => Promise<boolean> } = {}): void {
  pendiente();
  const aqui = win.location.pathname;
  pendiente = releerConRed({ hay, win, leer: () => (win.location.pathname === aqui ? leer() : undefined) });
}
export const dejarDeReleer = () => pendiente();

/**
 * Lo que está atrás de una hoja abierta. `quedoViejo`: lo que se ve pudo cambiar (un intento sin respuesta, el servidor dijo
 * algo que la pantalla no sabía); se vuelve a leer al irse la hoja (`seFue`), o ya si se había ido. `alDia`: lo que se guardó
 * ya lo trajo nuevo.
 */
export function loDeAtras(leer: () => void, releer: (leer: () => void) => void = releerAlIrse) {
  let viejo = false;
  let aLaVista = true;
  const soltar = () => {
    if (!viejo || aLaVista) return;
    viejo = false;
    releer(leer);
  };
  return {
    quedoViejo: () => {
      viejo = true;
      soltar();
    },
    alDia: () => {
      viejo = false;
      dejarDeReleer();
    },
    seAbrio: () => {
      aLaVista = true;
    },
    seFue: () => {
      aLaVista = false;
      soltar();
    },
  };
}
export type LoDeAtras = ReturnType<typeof loDeAtras>;
