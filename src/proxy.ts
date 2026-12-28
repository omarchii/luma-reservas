import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';
import { ALUMNA_PATH_HEADER, isAlumnaHost, requestHost, routeFor, type Route } from '@/lib/alumna/host';
import { origenesParaCobrar } from '@/lib/pagos/conductores';
import { PANEL_PATH_HEADER, entrarCon } from '@/lib/panel/volver';
import { bajoRuta } from '@/lib/rutas';
import { RUTA_COMPRA, esRutaDeCompra, securityHeaders } from '@/lib/security-headers';

/**
 * Una ruta que no existe: Next responde con «No encontramos esa página» y el código 404. Cuál de las dos (D-60) la
 * decide src/app/not-found.tsx por la dirección.
 */
const NOT_FOUND = '/_no-existe';

/** Una server action: Next la manda por POST con el encabezado next-action. */
const esAccion = (request: NextRequest) => request.method === 'POST' && request.headers.has('next-action');

/**
 * Lo pide el router de Next desde una página del panel ya abierta (al navegar, al volver a leer con router.refresh o al
 * adelantar una liga). Sin la cookie, entonces, sí había sesión y se venció: Entrar lo dice (bloque 12). El encabezado rsc
 * no sirve: Next lo quita antes del proxy (FLIGHT_HEADERS, server/web/adapter.js). Sí llegan `next-url` (la página donde
 * está el router) y, en un fetch del navegador (`sec-fetch-dest: empty`, no una página que se abre), el Referer.
 */
function desdeElPanel(request: NextRequest): boolean {
  if (request.headers.has('next-url')) return true;
  if (request.headers.get('sec-fetch-dest') !== 'empty') return false;
  try {
    const de = new URL(request.headers.get('referer') ?? '');
    return de.origin === request.nextUrl.origin && bajoRuta(de.pathname, '/panel');
  } catch {
    return false;
  }
}

/**
 * Un solo sistema en dos direcciones: el panel y la app de las alumnas. Qué se sirve en cada una lo
 * decide routeFor (src/lib/alumna/host.ts); aquí solo se aplica.
 */
export function proxy(request: NextRequest) {
  // La dirección original: Railway la manda en x-forwarded-host (requestHost cae a Host si no viene).
  const route = routeFor(isAlumnaHost(requestHost(request.headers)), request.nextUrl.pathname);
  const res = responder(request, route);
  // La CSP de la compra (spec 3b, §11.4): next.config no la pone en estas rutas, así que aquí va siempre, abierta o cerrada.
  // Si las dos se aplicaran (una ruta que next.config no excluye y el proxy sí toma), gana esta: Next 16.4.6 guarda primero
  // los encabezados del config y después los del proxy (server/lib/router-utils/resolve-routes.js) y los escribe con
  // setHeader en ese orden (router-server.js), que reemplaza al anterior. Lo comprueba tests/e2e/compra-csp.spec.ts: sale
  // una sola.
  if (esRutaDeCompra(request.nextUrl.pathname)) res.headers.set('Content-Security-Policy', cspDeCompra(route));
  // Igual aquí: gana la del proxy sobre la de next.config.
  else if (llevaAlPanel(request, route)) res.headers.set('Content-Security-Policy', securityHeaders(process.env, { fotosDeAlumnas: true })[0].value);
  return res;
}

/**
 * Las páginas de fuera del panel desde las que se entra. De Entrar y de Poner contraseña se pasa al panel sin cargar la
 * página otra vez (`router.replace`), y las otras dos llevan a Entrar con una liga: en todas, la CSP con la que se abrió la
 * primera es la que manda cuando ya se ven las fotos de las alumnas.
 */
const ENTRADAS_AL_PANEL = new Set(['/entrar', '/olvide-mi-contrasena', '/poner-contrasena', '/confirmar-correo']);

/** El panel y sus entradas, solo por la dirección del panel: por la de la alumna, `/entrar` es `rewrite`. */
const llevaAlPanel = (request: NextRequest, route: Route) => route.kind === 'panel' || (route.kind === 'pass' && ENTRADAS_AL_PANEL.has(request.nextUrl.pathname));

/**
 * Abierta en toda ruta `/compra/*` de la alumna, también si esa compra no existe (o con `/compra/..%2fcuenta`, que Next
 * no lleva a `/cuenta`): se abre lo que la pieza necesite y nada fuera de `/compra/*` (pregunta 4 del plan). Cualquier otra
 * cosa (panel, el 404 de `routeFor`, una ruta que no se deja decodificar, sin pasarela que cobrar, una falla al leer los
 * orígenes), la de siempre.
 */
function cspDeCompra(route: Route): string {
  const cerrada = securityHeaders()[0].value;
  // Todo dentro del `try`, también decodificar (revisión, hallazgo 38): una ruta que no se deja decodificar no tumba el
  // proxy; se lleva la cerrada. Un origen mal escrito (securityHeaders lanza) tampoco abre nada.
  try {
    if (route.kind !== 'rewrite' || !RUTA_COMPRA.test(decodeURIComponent(route.to))) return cerrada;
    const pasarela = origenesParaCobrar();
    return pasarela ? securityHeaders(process.env, { pasarela })[0].value : cerrada;
  } catch (e) {
    console.error('[proxy] no se pudieron leer los orígenes de la pasarela', e);
    return cerrada;
  }
}

/** Qué hacer con la petición según su ruta (routeFor); la CSP de la compra la suma `proxy` después. */
function responder(request: NextRequest, route: Route): NextResponse {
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
    busqueda.delete('_rsc'); // Next ya la quita antes del proxy (stripInternalSearchParams); por si acaso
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
