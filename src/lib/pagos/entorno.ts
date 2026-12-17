import type { Provider } from '@/db/schema';

type Env = Record<string, string | undefined>;

/** Lo que dicen las variables de la capa de pagos. */
export type ConfigPagos = {
  /** Con qué pasarela se crean los cobros nuevos (PAYMENTS_PROVIDER). null: en línea no se ofrece nada (spec §6). */
  paraCobrar: Provider | null;
  /** La llave con que el simulado firma y revisa sus avisos, si en este ambiente se puede usar; si no, null. */
  llaveSimulado: string | null;
};

export const LLAVE_SIMULADO_MIN = 32;

/**
 * Revisa las variables de los pagos al arrancar (la llama `checkEnv`) y cada vez que se arma un conductor.
 * - Sin PAYMENTS_PROVIDER (o vacía): no hay cobro en línea. Así está producción mientras no haya pasarela.
 * - `simulado`: pide PAGOS_SIMULADO_LLAVE (32 o más; vive en el .env de quien prueba, nunca en el repo). En producción no
 *   arranca, salvo con PAGOS_SIMULADO_PERMITIR=1; aun así sus rutas responden 404 (spec §6, I9).
 * - `conekta` y `stripe` aún no tienen conductor: no arrancan.
 * - Un valor mal escrito no arranca, en ningún ambiente (como EMAIL_PROVIDER, src/lib/email/drivers.ts).
 * La llave sola, sin PAYMENTS_PROVIDER=simulado, deja consultar y reembolsar los pagos que ya eran del simulado (I10).
 */
export function pagosFromEnv(env: Env = process.env): ConfigPagos {
  const provider = env.PAYMENTS_PROVIDER;
  // Sin los espacios de los lados (un .env pegado con un espacio o un salto): una llave de puros espacios es como no tenerla.
  const llave = env.PAGOS_SIMULADO_LLAVE?.trim() || undefined;
  const permitido = env.NODE_ENV !== 'production' || env.PAGOS_SIMULADO_PERMITIR === '1';
  if (provider === 'conekta' || provider === 'stripe') {
    throw new Error(`PAYMENTS_PROVIDER=${provider} todavía no tiene conductor: quítala (sin ella no se cobra en línea)`);
  }
  if (provider && provider !== 'simulado') {
    throw new Error(`PAYMENTS_PROVIDER no válido: "${provider}". Usa "simulado" o quítala (sin ella no se cobra en línea).`);
  }
  if (llave !== undefined && llave.length < LLAVE_SIMULADO_MIN) {
    throw new Error(`PAGOS_SIMULADO_LLAVE debe tener ${LLAVE_SIMULADO_MIN} letras o más (invéntala; vive en el .env y nunca en el repo)`);
  }
  if (provider === 'simulado') {
    if (!permitido) {
      throw new Error('PAYMENTS_PROVIDER=simulado no se permite en producción: los cobros serían de mentira. Quítala (sin ella no se cobra en línea).');
    }
    if (!llave) {
      throw new Error(`PAYMENTS_PROVIDER=simulado necesita PAGOS_SIMULADO_LLAVE (${LLAVE_SIMULADO_MIN} letras o más, inventada; vive en el .env y nunca en el repo)`);
    }
  }
  return { paraCobrar: provider === 'simulado' ? 'simulado' : null, llaveSimulado: llave && permitido ? llave : null };
}
