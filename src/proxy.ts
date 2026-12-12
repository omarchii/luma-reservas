import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';
import { ALUMNA_PATH_HEADER, isAlumnaHost, requestHost, routeFor } from '@/lib/alumna/host';
import { PANEL_PATH_HEADER, entrarCon } from '@/lib/panel/volver';

/** Una ruta que no existe: Next responde con «No encontramos esa página» y el código 404. */
const NOT_FOUND = '/_no-existe';

/** Una server action: Next la manda por POST con el encabezado next-action. */
const esAccion = (request: NextRequest) => request.method === 'POST' && request.headers.has('next-action');

/**
 * Lo pide el router de Next desde una página del panel ya abierta (encabezado rsc: al navegar, al volver a leer con
 * router.refresh o al adelantar una liga). Sin la cookie, entonces, sí había sesión y se venció: Entrar lo dice (bloque 12).
 */
const desdeElPanel = (request: NextRequest) => request.headers.get('rsc') === '1';

/**
 * Un solo sistema en dos direcciones: el panel y la app de las alumnas. Qué se sirve en cada una lo
 * decide routeFor (src/lib/alumna/host.ts); aquí solo se aplica.
 */
export function proxy(request: NextRequest) {
  // La dirección original: Railway la manda en x-forwarded-host (requestHost cae a Host si no viene).
  const route = routeFor(isAlumnaHost(requestHost(request.headers)), request.nextUrl.pathname);

  if (route.kind === 'not-found') return NextResponse.rewrite(new URL(NOT_FOUND, request.url));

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
  // Una acción (POST con next-action) pasa aunque no haya cookie: a un 307 Next no lo lee como redirección y la hoja diría
  // «Revisa tu internet». La acción revisa la sesión por su cuenta y manda a Entrar (tests/panel-acciones-sesion.test.ts).
  if (route.kind === 'panel') {
    // Con su búsqueda: al volver a entrar regresa al mismo día y la misma clase.
    const busqueda = new URLSearchParams(request.nextUrl.search);
    busqueda.delete('_rsc'); // la marca de caché del router no es parte de la página
    const ruta = request.nextUrl.pathname + (busqueda.size ? `?${busqueda}` : '');
    if (!getSessionCookie(request) && !esAccion(request)) {
      return NextResponse.redirect(new URL(entrarCon(ruta, { cerrada: desdeElPanel(request) }), request.url));
    }
    // La ruta de la página, para el `volver` de la acción que no halle sesión (src/lib/panel/volver.ts). Pisa la del navegador.
    const headers = new Headers(request.headers);
    headers.set(PANEL_PATH_HEADER, ruta);
    return NextResponse.next({ request: { headers } });
  }

  return NextResponse.next();
}

// Todo menos los archivos de Next. Con valores fijos: Next los lee al compilar.
export const config = { matcher: ['/((?!_next/|__nextjs).*)'] };
