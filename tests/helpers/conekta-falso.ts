import { generateKeyPairSync, sign } from 'node:crypto';

/** Un par RSA nuevo en cada corrida: ninguna llave del aviso se escribe en el repo. */
export function llavesAvisoDePrueba(): { publica: string; privada: string } {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  return { publica: publicKey, privada: privateKey };
}

/** Como firma Conekta: SHA256withRSA del cuerpo tal como llega, en base64 (encabezado DIGEST; docs/autenticación-webhooks). */
export function firmarComoConekta(cuerpo: string, privada: string): string {
  return sign('sha256', Buffer.from(cuerpo, 'utf8'), privada).toString('base64');
}

/** Las cuatro variables de Conekta, con llaves inventadas y la del aviso en una sola línea con \n, como se pega en Railway. */
export function entornoConekta(publica: string, extra: Record<string, string | undefined> = {}): Record<string, string | undefined> {
  return {
    CONEKTA_LLAVE_PRIVADA: 'key_privada_de_mentira',
    CONEKTA_LLAVE_PUBLICA: 'key_publica_de_mentira',
    CONEKTA_LLAVE_AVISO: publica.trim().replace(/\n/g, '\\n'),
    CONEKTA_MODO: 'prueba',
    ...extra,
  };
}
