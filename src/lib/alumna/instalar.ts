export type InstallDevice = 'iphone' | 'android';

/** En qué aparato se instala, para enseñar sus pasos (lectura 14). null: ya instalada, computadora u otro aparato. */
export function installDevice(userAgent: string, installed: boolean): InstallDevice | null {
  if (installed) return null;
  if (/iPhone|iPod/.test(userAgent)) return 'iphone';
  if (/Android/.test(userAgent)) return 'android';
  return null;
}
