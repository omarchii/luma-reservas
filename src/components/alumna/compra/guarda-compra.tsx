'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { esRutaDeCompra } from '@/lib/security-headers';

/** La ruta con la que se cargó este documento (la primera que vio la guarda): de ella es la CSP que sigue puesta. */
let cargada: string | null = null;
let recargando = false;

/**
 * La CSP abierta a la pasarela solo vive en `/compra/*` (spec 3b §11.4; R2 del plan). Las ligas de la compra ya salen con
 * carga completa, pero un `redirect` del servidor al releer (`router.refresh()` del resultado) o una liga del router (la 404) la
 * sacan sin cambiar de documento, y la página siguiente se quedaría con esa CSP. Al revés, si el router la mete a la compra, Pago
 * se quedaría sin ella. Aquí, si el documento se cargó de un lado y la ruta ya es del otro, se carga entera, una sola vez. No
 * pinta nada.
 *
 * No hace bucle: el documento nuevo ya se cargó en la ruta de ahora. Lo de arriba vive fuera del componente para que dure lo
 * que dura el documento, aunque el layout se vuelva a montar.
 */
export function GuardaCompra() {
  const pathname = usePathname();
  useEffect(() => {
    cargada ??= pathname;
    if (recargando || esRutaDeCompra(cargada) === esRutaDeCompra(pathname)) return;
    recargando = true;
    window.location.reload();
  }, [pathname]);
  return null;
}
