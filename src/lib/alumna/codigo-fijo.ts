import { alumnaOrigin } from '@/lib/alumna/host';

/**
 * Solo para las pruebas de navegador: un código que se conoce de antemano. En producción se ignora (y env-check
 * no deja arrancar con él). Por si NODE_ENV mintiera, también se ignora si la dirección no es local (http://).
 */
export function fixedCode(env: Record<string, string | undefined> = process.env): string | undefined {
  const code = env.ALUMNA_CODIGO_FIJO;
  if (env.NODE_ENV === 'production' || !code || !/^\d{6}$/.test(code)) return undefined;
  try {
    return alumnaOrigin(env).startsWith('http://') ? code : undefined;
  } catch {
    return undefined;
  }
}
