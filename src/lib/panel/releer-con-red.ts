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
