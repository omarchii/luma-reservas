import type { CuerpoDeBajar } from '@/lib/reportes/bajar';
import type { DelHilo } from './bajar-aparte';
import { pedirExcel } from './bajar-excel';

/* El otro lado de `bajar-aparte.ts`: pide un archivo y contesta lo que pasó. */

const dice = (que: DelHilo) => self.postMessage(que);
const control = new AbortController();
self.addEventListener('message', async ({ data }: MessageEvent<CuerpoDeBajar | 'suelta'>) => {
  if (data === 'suelta') return control.abort();
  dice('pide');
  dice(await pedirExcel(data, control.signal));
});
