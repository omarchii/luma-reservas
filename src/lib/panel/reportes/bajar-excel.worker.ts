import type { CuerpoDeBajar } from '@/lib/reportes/bajar';
import { pedirExcel } from './bajar-excel';

/* El otro lado de `bajar-aparte.ts`: pide un archivo y contesta lo que pasó. */

const control = new AbortController();
self.addEventListener('message', async ({ data }: MessageEvent<CuerpoDeBajar | 'suelta'>) => {
  if (data === 'suelta') control.abort();
  else self.postMessage(await pedirExcel(data, control.signal));
});
