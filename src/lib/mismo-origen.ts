import { requestHost } from '@/lib/alumna/host';

/**
 * ¿La petición la mandó una página de esta misma dirección? Para una ruta POST con la sesión del equipo: lo que Next ya
 * revisa en sus acciones (el Origin contra la dirección por la que llegó) y, si el navegador lo dice, Sec-Fetch-Site.
 * Sin ninguno de los dos, no.
 */
export function esDeEstaPagina(headers: Headers): boolean {
  const sitio = headers.get('sec-fetch-site');
  if (sitio !== null && sitio !== 'same-origin') return false;
  const origen = headers.get('origin');
  if (origen === null) return sitio !== null;
  try {
    return new URL(origen).host === requestHost(headers)?.toLowerCase();
  } catch {
    return false;
  }
}
