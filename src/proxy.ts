import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';
import { ALUMNA_PATH_HEADER, isAlumnaHost, requestHost, routeFor } from '@/lib/alumna/host';

/** Una ruta que no existe: Next responde con «No encontramos esa página» y el código 404. Una por lado (D-60). */
const NOT_FOUND = '/_no-existe';
const NOT_FOUND_ALUMNA = '/alumna/_no-existe';

/**
 * Un solo sistema en dos direcciones: el panel y la app de las alumnas. Qué se sirve en cada una lo
 * decide routeFor (src/lib/alumna/host.ts); aquí solo se aplica.
 */
export function proxy(request: NextRequest) {
  // La dirección original: Railway la manda en x-forwarded-host (requestHost cae a Host si no viene).
  const alumna = isAlumnaHost(requestHost(request.headers));
  const route = routeFor(alumna, request.nextUrl.pathname);

  if (route.kind === 'not-found') return NextResponse.rewrite(new URL(alumna ? NOT_FOUND_ALUMNA : NOT_FOUND, request.url));

  if (route.kind === 'rewrite') {
    const url = request.nextUrl.clone();
    url.pathname = route.to;
    // La ruta que pidió, para el `volver` de Entrar (plan del 2c, tarea 12). Se pone siempre: pisa la del navegador.
    const headers = new Headers(request.headers);
    headers.set(ALUMNA_PATH_HEADER, request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.rewrite(url, { request: { headers } });
  }

  // Revisión optimista del panel: solo mira que exista la cookie de sesión. La revisión real
  // (sesión vigente, cuenta activa, permisos) se hace en el layout del panel.
  if (route.kind === 'panel' && !getSessionCookie(request)) {
    const url = new URL('/entrar', request.url);
    url.searchParams.set('volver', request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

// Todo menos los archivos de Next. Con valores fijos: Next los lee al compilar.
export const config = { matcher: ['/((?!_next/|__nextjs).*)'] };
