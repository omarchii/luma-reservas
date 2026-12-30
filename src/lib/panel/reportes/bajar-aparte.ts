import type { CuerpoDeBajar } from '@/lib/reportes/bajar';
import { pedirExcel, type RespuestaDeBajar } from './bajar-excel';

/** Lo que manda el hilo: que ya va a pedir el archivo y, al final, lo que pasó. */
export type DelHilo = 'pide' | RespuestaDeBajar;
/** Lo que se le da al hilo para soltar lo que pidió. */
const SUELTA_MS = 1_000;

/**
 * `pedirExcel`, en un hilo aparte. Dos pasos del historial casi a la vez (dos Atrás sin pausa, con el regreso de `sin-atras.ts`
 * en medio) hacen que Chrome cancele uno y, con él, todo lo que la página estaba pidiendo, también con `keepalive`; lo que pide
 * un hilo aparte sigue. Si el hilo no arranca, se pide desde la página; si ya había pedido, no: serían dos archivos.
 */
export function pedirExcelAparte(cuerpo: CuerpoDeBajar, signal: AbortSignal): Promise<RespuestaDeBajar> {
  let hilo: Worker;
  try {
    hilo = new Worker(new URL('./bajar-excel.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return pedirExcel(cuerpo, signal);
  }
  return new Promise<RespuestaDeBajar>((contesta) => {
    let pidio = false;
    const fallo = () => contesta({ tipo: 'fallo' });
    hilo.addEventListener('message', ({ data }: MessageEvent<DelHilo>) => {
      if (data === 'pide') pidio = true;
      else contesta(data);
    });
    hilo.addEventListener('messageerror', fallo);
    hilo.addEventListener('error', () => (pidio ? fallo() : contesta(pedirExcel(cuerpo, signal))));
    // Lo corta el hilo: cerrarlo a secas no siempre corta lo que pidió. Si ya no contesta, no se le espera.
    signal.addEventListener('abort', () => {
      hilo.postMessage('suelta');
      setTimeout(fallo, SUELTA_MS);
    });
    hilo.postMessage(cuerpo);
  }).finally(() => hilo.terminate());
}
