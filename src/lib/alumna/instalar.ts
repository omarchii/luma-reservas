export type InstallDevice = 'iphone' | 'android';

/**
 * En qué aparato se instala, para enseñar sus pasos (lectura 14). null: ya instalada, computadora u otro aparato,
 * o un navegador donde esos pasos no sirven: Chrome y Firefox de iPhone (CriOS, FxiOS) y los que abren Instagram
 * o Facebook (Instagram, FBAN, FBAV). Un iPad con iPadOS 13 o más se anuncia como Mac: con el agente de usuario
 * no se distingue, así que da null.
 */
export function installDevice(userAgent: string, installed: boolean): InstallDevice | null {
  if (installed) return null;
  if (/CriOS|FxiOS|Instagram|FBAN|FBAV/.test(userAgent)) return null;
  if (/iPhone|iPod/.test(userAgent)) return 'iphone';
  if (/Android/.test(userAgent)) return 'android';
  return null;
}
