/** Cómo están los avisos de la app en este aparato. 'instalar': iPhone o iPad sin LÜMA en su inicio (sin eso no hay push). */
export type PushState = 'activo' | 'preguntar' | 'bloqueado' | 'instalar' | 'no-disponible';

export type PushEnv = {
  ua: string;
  standalone: boolean;
  hasPush: boolean;
  permission: NotificationPermission | null;
  /** Safari de iPad se presenta como Mac; se reconoce por el toque. */
  touchMac?: boolean;
};

type Deps = {
  save: (sub: PushSubscriptionJSON) => Promise<{ ok: boolean }>;
  remove: (endpoint: string) => Promise<unknown>;
};

/** Lo que dice el navegador. Solo en el navegador. */
export function browserEnv(): PushEnv {
  const nav = navigator as Navigator & { standalone?: boolean };
  return {
    ua: nav.userAgent,
    standalone: window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true,
    hasPush: 'serviceWorker' in nav && 'PushManager' in window,
    permission: 'Notification' in window ? Notification.permission : null,
    touchMac: /Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1,
  };
}

/** El estado para la pantalla («En la app» del 2f, «¿Te recordamos tu clase?» del 2c). */
export function pushState(env: PushEnv, subscribed: boolean): PushState {
  if (!env.hasPush || env.permission === null) return (/iPhone|iPad|iPod/.test(env.ua) || env.touchMac) && !env.standalone ? 'instalar' : 'no-disponible';
  if (env.permission === 'denied') return 'bloqueado';
  return env.permission === 'granted' && subscribed ? 'activo' : 'preguntar';
}

/**
 * El service worker activo **y controlando esta página**. Justo después de instalarse, `ready` ya está pero todavía no
 * controla la página, y suscribir en ese momento falla sin aviso (investigación, «Límites y fallas»). El del 2b toma la
 * página con `clients.claim()`: se espera ese `controllerchange`, hasta `waitMs`; si no llega, se sigue igual.
 */
export async function readyRegistration(sw: ServiceWorkerContainer = navigator.serviceWorker, waitMs = 5_000): Promise<ServiceWorkerRegistration> {
  const reg = await sw.ready;
  if (!sw.controller) {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, waitMs);
      sw.addEventListener(
        'controllerchange',
        () => {
          clearTimeout(timer);
          resolve();
        },
        { once: true },
      );
    });
  }
  return reg;
}

let rememberedKey: string | null = null;
let rememberedReg: ServiceWorkerRegistration | null = null;

/** PushSync deja aquí la llave pública al abrir la app: «Sí, avísame» se suscribe con ella sin esperar al servidor (lectura 13). */
export function rememberPushKey(key: string | null): void {
  rememberedKey = key;
}

export function knownPushKey(): string | null {
  return rememberedKey;
}

/** PushSync deja aquí el service worker cuando ya controla la página: «Sí, avísame» no lo espera dentro del toque. */
export function rememberRegistration(reg: ServiceWorkerRegistration | null): void {
  rememberedReg = reg;
}

type BadgeNavigator = Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };

/** El número del ícono de la app (los avisos sin leer). 0 lo quita. Si el navegador no puede, no pasa nada. */
export function setBadge(unread: number): void {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as BadgeNavigator;
  const p = unread > 0 ? nav.setAppBadge?.(unread) : nav.clearAppBadge?.();
  p?.catch(() => undefined);
}

/** La llave pública, de base64url a bytes, como la pide pushManager.subscribe. */
export function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const b64 = base64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (base64url.length % 4)) % 4);
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

/** ¿La suscripción se hizo con esta llave? Si el navegador no lo dice, se da por buena. */
function sameKey(sub: PushSubscription, key: string): boolean {
  const used = sub.options?.applicationServerKey;
  if (!used) return true;
  const a = new Uint8Array(used);
  const b = keyBytes(key);
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

const subscribe = (reg: ServiceWorkerRegistration, key: string) => reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });

/**
 * La suscripción de este aparato con esta llave. Si había una con otra llave (se cambiaron), primero borra del servidor
 * la dirección vieja y la quita del navegador; si no hay, se suscribe.
 */
async function subscriptionFor(reg: ServiceWorkerRegistration, publicKey: string, deps: Deps, existing: PushSubscription | null): Promise<PushSubscription> {
  if (existing && !sameKey(existing, publicKey)) {
    await deps.remove(existing.endpoint);
    await existing.unsubscribe().catch(() => false);
    existing = null;
  }
  return existing ?? subscribe(reg, publicKey);
}

/**
 * Guarda este aparato para los avisos de la app. Con el permiso ya dado no pregunta nada.
 * Lo usan «Sí, avísame» después de pedir el permiso (2c) y el interruptor «En la app» (2f).
 */
export async function saveThisDevice(reg: ServiceWorkerRegistration, publicKey: string, deps: Deps): Promise<boolean> {
  const sub = await subscriptionFor(reg, publicKey, deps, await reg.pushManager.getSubscription());
  return (await deps.save(sub.toJSON())).ok;
}

/** `p`, o null si no llega antes de `ms`. */
function within<T>(p: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  return Promise.race([p, late]).finally(() => clearTimeout(timer));
}

/**
 * «Sí, avísame» (2c), en seguida de que da el permiso. En Safari `subscribe()` tiene que seguir al permiso sin esperas
 * o se pierde el toque (lectura 13): por eso usa el service worker y la llave que PushSync dejó en memoria al abrir, y
 * solo si faltan los pide al navegador o al servidor. Si el service worker no llega en `waitMs` (nunca se registró),
 * no se queda esperando: regresa false. Si así no alcanza, PushSync lo guarda la próxima vez que abra.
 */
export async function saveAfterPermission(
  deps: Deps & { key: () => Promise<string | null> },
  sw: ServiceWorkerContainer = navigator.serviceWorker,
  waitMs = 3_000,
): Promise<boolean> {
  const reg = rememberedReg ?? (await within(sw.ready, waitMs));
  if (!reg) return false;
  const key = rememberedKey ?? (await deps.key());
  return key ? saveThisDevice(reg, key, deps) : false;
}

/**
 * Al abrir la app (lectura 13). Con permiso: se vuelve a suscribir si iPhone perdió la suscripción o si cambiaron las
 * llaves, y la guarda (eso también la pasa a quien tenga la sesión abierta). Sin permiso: quita el aparato.
 */
export async function syncOnOpen(env: PushEnv, reg: ServiceWorkerRegistration, publicKey: string | null, deps: Deps): Promise<'guardado' | 'quitado' | 'nada'> {
  const sub = await reg.pushManager.getSubscription();
  if (!publicKey || env.permission !== 'granted') {
    if (!sub || !publicKey) return 'nada';
    await deps.remove(sub.endpoint);
    await sub.unsubscribe().catch(() => false);
    return 'quitado';
  }
  const current = await subscriptionFor(reg, publicKey, deps, sub);
  await deps.save(current.toJSON());
  return 'guardado';
}
