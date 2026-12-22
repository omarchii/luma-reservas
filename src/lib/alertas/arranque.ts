import { correoDeAlertas } from './entorno';

/** Lo llama `src/instrumentation.ts` al arrancar. Sin ALERTAS_CORREO no engancha nada, y lo dice una vez. */
export async function arrancarAlertas(): Promise<void> {
  const para = correoDeAlertas();
  if (!para) {
    console.log('[alertas] sin ALERTAS_CORREO: los errores solo quedan en este registro, no se avisan por correo');
    return;
  }
  const [{ instalarAlertas }, { almacenEnBase }, { db }, { sendEmail }] = await Promise.all([import('./enganche'), import('./cuenta'), import('@/db'), import('@/lib/email')]);
  instalarAlertas({ para, almacen: almacenEnBase(() => db), enviar: sendEmail });
}
