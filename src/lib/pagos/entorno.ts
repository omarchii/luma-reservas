import { createPublicKey } from 'node:crypto';
import type { Provider } from '@/db/schema';
import type { ConfigConekta } from './conekta';

type Env = Record<string, string | undefined>;

/** Lo que dicen las variables de la capa de pagos. */
export type ConfigPagos = {
  /** Con qué pasarela se crean los cobros nuevos (PAYMENTS_PROVIDER). null: en línea no se ofrece nada (spec §6). */
  paraCobrar: Provider | null;
  /** La llave con que el simulado firma y revisa sus avisos, si en este ambiente se puede usar; si no, null. */
  llaveSimulado: string | null;
  /** Las llaves y el modo de Conekta, si están las cuatro variables; si no hay ninguna, null. */
  conekta: ConfigConekta | null;
};

export const LLAVE_SIMULADO_MIN = 32;
const VARIABLES_CONEKTA = ['CONEKTA_LLAVE_PRIVADA', 'CONEKTA_LLAVE_PUBLICA', 'CONEKTA_LLAVE_AVISO', 'CONEKTA_MODO'] as const;

/** (extra) El PEM de la llave del aviso tiene varias líneas; en Railway y en el .env se pega en una sola, con \n. */
export function pemDeEntorno(v: string): string {
  return v.trim().replace(/\\n/g, '\n');
}

/**
 * Si el PEM es una llave pública RSA. El proxy arma el conductor en cada petición de compra (N4) y esto corre cada vez:
 * se recuerda la última llave revisada para no volver a leerla (las variables no cambian mientras corre el servidor).
 */
let ultimaRevisada: { pem: string; esRsa: boolean } | null = null;
function esPublicaRsa(pem: string): boolean {
  if (ultimaRevisada?.pem === pem) return ultimaRevisada.esRsa;
  let esRsa = false;
  try {
    // Una privada en PEM también sale como pública con createPublicKey: se pide que el PEM diga PUBLIC KEY.
    esRsa = /-----BEGIN (RSA )?PUBLIC KEY-----/.test(pem) && createPublicKey(pem).asymmetricKeyType === 'rsa';
  } catch {
    esRsa = false;
  }
  ultimaRevisada = { pem, esRsa };
  return esRsa;
}

/** Las cuatro o ninguna: unas a medias no arrancan, en ningún ambiente. Sin PAYMENTS_PROVIDER=conekta sirven para consultar (I10). */
function conektaFromEnv(env: Env): ConfigConekta | null {
  const v = (k: string) => env[k]?.trim() || undefined;
  if (VARIABLES_CONEKTA.every((k) => !v(k))) return null;
  const faltan = VARIABLES_CONEKTA.filter((k) => !v(k));
  if (faltan.length) {
    throw new Error(`Faltan variables de Conekta: ${faltan.join(', ')} (van las cuatro o ninguna; viven en el .env y en Railway, nunca en el repo)`);
  }
  const modo = v('CONEKTA_MODO');
  if (modo !== 'prueba' && modo !== 'real') throw new Error(`CONEKTA_MODO no válido: "${modo}". Usa "prueba" o "real".`);
  const pantalla = v('CONEKTA_PANTALLA') ?? 'embebido';
  if (pantalla !== 'embebido' && pantalla !== 'redirigido') {
    throw new Error(`CONEKTA_PANTALLA no válida: "${pantalla}". Usa "embebido" o "redirigido", o quítala (embebido).`);
  }
  const llaveAviso = pemDeEntorno(v('CONEKTA_LLAVE_AVISO')!);
  if (!esPublicaRsa(llaveAviso)) throw new Error('CONEKTA_LLAVE_AVISO no es una llave pública RSA en PEM (la que da POST /webhook_keys, con sus líneas BEGIN y END)');
  return { llavePrivada: v('CONEKTA_LLAVE_PRIVADA')!, llavePublica: v('CONEKTA_LLAVE_PUBLICA')!, llaveAviso, modo, pantalla };
}

/**
 * Revisa las variables de los pagos al arrancar (la llama `checkEnv`) y cada vez que se arma un conductor.
 * - Sin PAYMENTS_PROVIDER (o vacía): no hay cobro en línea.
 * - `simulado`: pide PAGOS_SIMULADO_LLAVE (32 o más; vive en el .env de quien prueba, nunca en el repo). En producción no
 *   arranca, salvo con PAGOS_SIMULADO_PERMITIR=1; aun así sus rutas responden 404 (spec §6, I9).
 * - `conekta`: pide CONEKTA_LLAVE_PRIVADA, CONEKTA_LLAVE_PUBLICA, CONEKTA_LLAVE_AVISO y CONEKTA_MODO; CONEKTA_PANTALLA es
 *   `embebido` por omisión. Con llaves de prueba en producción sí arranca: lo que no se enciende es «Cobrar en línea» (G3).
 * - `stripe` aún no tiene conductor: no arranca.
 * - Un valor mal escrito no arranca, en ningún ambiente (como EMAIL_PROVIDER, src/lib/email/drivers.ts).
 * La llave del simulado sola, o las cuatro de Conekta sin PAYMENTS_PROVIDER, dejan consultar los pagos que ya eran suyos (I10).
 */
export function pagosFromEnv(env: Env = process.env): ConfigPagos {
  const provider = env.PAYMENTS_PROVIDER;
  // Sin los espacios de los lados (un .env pegado con un espacio o un salto): una llave de puros espacios es como no tenerla.
  const llave = env.PAGOS_SIMULADO_LLAVE?.trim() || undefined;
  const permitido = env.NODE_ENV !== 'production' || env.PAGOS_SIMULADO_PERMITIR === '1';
  if (provider === 'stripe') {
    throw new Error('PAYMENTS_PROVIDER=stripe todavía no tiene conductor: quítala (sin ella no se cobra en línea)');
  }
  if (provider && provider !== 'simulado' && provider !== 'conekta') {
    throw new Error(`PAYMENTS_PROVIDER no válido: "${provider}". Usa "simulado" o "conekta", o quítala (sin ella no se cobra en línea).`);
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
  const conekta = conektaFromEnv(env);
  if (provider === 'conekta' && !conekta) {
    throw new Error('PAYMENTS_PROVIDER=conekta necesita CONEKTA_LLAVE_PRIVADA, CONEKTA_LLAVE_PUBLICA, CONEKTA_LLAVE_AVISO y CONEKTA_MODO (viven en el .env y en Railway, nunca en el repo)');
  }
  return {
    paraCobrar: provider === 'simulado' || provider === 'conekta' ? provider : null,
    llaveSimulado: llave && permitido ? llave : null,
    conekta,
  };
}
