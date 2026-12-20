import { safeUrl } from '@/lib/email/layout';
import { isUuid } from '@/lib/validation';

/**
 * La dirección a la que regresa: solo la compra de la app de la alumna (`origen` + `/compra/<uuid>`, la de
 * `direccionDeCompra`, que ya trae `?volvio=1`). Regresa a esa misma dirección, con su consulta, sin agregar nada (revisión de T0, I1;
 * qué hace Conekta con la consulta de `success_url` no se sabe: ver src/lib/compra/volver.ts). El ancla no viaja. Cualquier otra cosa (otro origen, otra ruta, varias,
 * nada), null: los botones se quedan aquí.
 */
export function volverDeLaPasarela(volver: string | string[] | undefined, origen: string): string | null {
  if (typeof volver !== 'string' || safeUrl(volver) === '#') return null;
  let url: URL;
  let deLaAlumna: URL;
  try {
    url = new URL(volver);
    deLaAlumna = new URL(origen);
  } catch {
    return null;
  }
  if (url.origin !== deLaAlumna.origin) return null;
  const m = /^\/compra\/([^/]+)$/.exec(url.pathname);
  if (!m || !isUuid(m[1])) return null;
  return `${url.origin}/compra/${m[1]}${url.search}`;
}
