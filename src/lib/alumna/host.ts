type Env = Record<string, string | undefined>;

/** En local, las alumnas entran por aquí (el navegador resuelve solo cualquier *.localhost). */
export const DEFAULT_ALUMNA_HOST = 'reservas.localhost:3000';

/**
 * La ruta que pidió la alumna («/clase/…?dia=…»), que el proxy pasa a la app al reescribirla. La lee el layout de
 * `(app)` para el `volver` de Entrar. El proxy siempre la pisa: la que mande el navegador no llega.
 */
export const ALUMNA_PATH_HEADER = 'x-alumna-ruta';

/** Solo la dirección y, si lo lleva, el puerto: sin https:// ni barras. */
const HOST_FORMAT = /^[a-z0-9.-]+(:\d+)?$/;

/** La dirección de la app de las alumnas, con puerto si lo lleva: "reservas.lumapilates.mx". Cualquier otra es el panel. */
export function alumnaHost(env: Env = process.env): string {
  const host = env.ALUMNA_HOST?.trim().toLowerCase();
  if (host) {
    if (!HOST_FORMAT.test(host)) throw new Error('ALUMNA_HOST debe ser solo la dirección, sin https:// ni barras: por ejemplo reservas.lumapilates.mx');
    return host;
  }
  if (env.NODE_ENV === 'production') throw new Error('Falta ALUMNA_HOST en producción (la dirección de la app de las alumnas, por ejemplo reservas.lumapilates.mx)');
  return DEFAULT_ALUMNA_HOST;
}

const LOCAL = /^(localhost|[a-z0-9-]+\.localhost|\d{1,3}(\.\d{1,3}){3})(:\d+)?$/;

/** "https://reservas.lumapilates.mx". En local (localhost o una IP de la red), con http. */
export function alumnaOrigin(env: Env = process.env): string {
  const host = alumnaHost(env);
  return `${LOCAL.test(host) ? 'http' : 'https'}://${host}`;
}

/** ¿La petición llegó por la dirección de la alumna? `host` es la cabecera Host. */
export function isAlumnaHost(host: string | null | undefined, env: Env = process.env): boolean {
  return !!host && host.trim().toLowerCase() === alumnaHost(env);
}

/**
 * La dirección por la que llegó la petición. Detrás de Railway, la original viene en x-forwarded-host
 * (puede traer una lista: se toma la primera); si no viene, se usa Host.
 * Si algún día se pone un CDN con caché delante, debe variar por esta cabecera (Vary: X-Forwarded-Host),
 * o la página de una dirección podría servirse en la otra.
 */
export function requestHost(headers: Headers): string | null {
  const forwarded = headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  return forwarded || headers.get('host');
}

export type Route =
  /** Sigue igual. */
  | { kind: 'pass' }
  /** Se sirve otra ruta sin cambiar la dirección que ve la persona. */
  | { kind: 'rewrite'; to: string }
  /** No existe por esta dirección. */
  | { kind: 'not-found' }
  /** Es del panel: el proxy revisa que haya cookie de sesión. */
  | { kind: 'panel' };

const under = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);
/**
 * Los archivos de la alumna que viven en src/app/alumna con nombre de archivo. Por su dirección se traen de ahí.
 * Por la del panel, /manifest.webmanifest es el del panel (src/app/manifest.ts) y /sw.js no existe.
 */
const ALUMNA_FILES = new Set(['/manifest.webmanifest', '/sw.js']);
/** De esos, los que el panel no tiene: por su dirección dan 404. */
const ALUMNA_ONLY_FILES = new Set(['/sw.js']);
/**
 * Los archivos que por la dirección de la alumna salen de otra ruta: los íconos que Next pone en todas las páginas
 * (src/app/apple-icon.png, icon.svg y favicon.ico) dan los de la opción elegida en Ajustes › Ícono
 * (src/lib/alumna/icono-archivo.ts). Por la del panel, los del panel.
 */
const ALUMNA_OTRA_RUTA = new Map([
  ['/apple-icon.png', '/alumna/icono-apple'],
  ['/icon.svg', '/alumna/icono-pestana'],
  ['/favicon.ico', '/alumna/icono-favicon'],
]);
/** Termina en ".algo": un archivo de public/ o un ícono de src/app (favicon.ico, icon.svg, apple-icon.png). */
const FILE = /\.[a-z0-9]+$/i;

/**
 * Qué hacer con una petición, según la dirección por la que llegó.
 * Todo se decide con la ruta decodificada: en producción Next también la compara así contra sus rutas,
 * y "/%61lumna/entrar" llegaría a /alumna/entrar. El rewrite conserva la ruta original.
 */
export function routeFor(alumna: boolean, pathname: string): Route {
  let path: string;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    return { kind: 'not-found' };
  }

  // Los archivos de Next y sus rutas de desarrollo, en las dos.
  if (path.startsWith('/_next/') || path.startsWith('/__nextjs')) return { kind: 'pass' };
  // La carpeta donde viven las páginas de la alumna no es una dirección: escrita a mano no existe.
  if (under(path, '/alumna')) return { kind: 'not-found' };

  if (!alumna) {
    if (under(path, '/api/alumna') || ALUMNA_ONLY_FILES.has(path)) return { kind: 'not-found' };
    if (under(path, '/panel')) return { kind: 'panel' };
    return { kind: 'pass' };
  }

  if (path === '/api/salud' || path.startsWith('/fotos/') || under(path, '/api/alumna')) return { kind: 'pass' };
  if (under(path, '/api') || under(path, '/panel')) return { kind: 'not-found' };
  const otra = ALUMNA_OTRA_RUTA.get(path);
  if (otra) return { kind: 'rewrite', to: otra };
  if (ALUMNA_FILES.has(path)) return { kind: 'rewrite', to: `/alumna${pathname}` };
  if (FILE.test(path)) return { kind: 'pass' };
  return { kind: 'rewrite', to: path === '/' ? '/alumna' : `/alumna${pathname}` };
}
