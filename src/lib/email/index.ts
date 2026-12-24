import { errorSummary } from '@/lib/alumna/safe-log';
import { driverFromEnv, type EmailMessage, type Respuesta } from './drivers';

/** El único punto de salida de los correos. No espera a que se guarde el conteo: la base no detiene ni tumba un envío. */
export async function sendEmail(msg: EmailMessage) {
  await driverFromEnv(process.env, anotar).send(msg);
}

function anotar(r: Respuesta) {
  void Promise.all([import('@/db'), import('./cupo')])
    .then(([{ db }, { anotarRespuesta }]) => anotarRespuesta(db, r))
    .catch((err: unknown) => console.error('[correo] no se pudo guardar cuántos correos van hoy', errorSummary(err)));
}
