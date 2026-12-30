import type { CuerpoDeBajar } from '@/lib/reportes/bajar';
import { pedirExcel, type RespuestaDeBajar } from './bajar-excel';

/**
 * `pedirExcel`, en un hilo aparte. Dos pasos del historial casi a la vez (dos Atrás sin pausa, con el regreso de `sin-atras.ts`
 * en medio) hacen que Chrome cancele uno y, con él, todo lo que la página estaba pidiendo, también con `keepalive`; lo que pide
 * un hilo aparte sigue. Si el hilo no arranca, se pide desde la página.
 */
export function pedirExcelAparte(cuerpo: CuerpoDeBajar, signal: AbortSignal): Promise<RespuestaDeBajar> {
  let hilo: Worker;
  try {
    hilo = new Worker(new URL('./bajar-excel.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return pedirExcel(cuerpo, signal);
  }
  return new Promise<RespuestaDeBajar>((contesta) => {
    hilo.addEventListener('message', (e: MessageEvent<RespuestaDeBajar>) => contesta(e.data));
    hilo.addEventListener('error', () => contesta(pedirExcel(cuerpo, signal)));
    signal.addEventListener('abort', () => hilo.postMessage('suelta'));
    hilo.postMessage(cuerpo);
  }).finally(() => hilo.terminate());
}
