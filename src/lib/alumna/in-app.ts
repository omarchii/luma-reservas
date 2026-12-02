export type InApp = 'instagram' | 'facebook' | null;

/**
 * ¿La app se abrió dentro de Instagram o de Facebook? Su navegador bloquea «Continuar con Google»:
 * ahí solo se ofrece el código, con el aviso de abrirla en el navegador.
 */
export function inAppBrowser(userAgent: string): InApp {
  if (/Instagram/i.test(userAgent)) return 'instagram';
  if (/FBAN|FBAV|FB_IAB|FB4A|FBIOS/.test(userAgent)) return 'facebook';
  return null;
}
