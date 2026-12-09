/*
 * El service worker de la app de las alumnas (spec, sección 6). Lo sirve src/app/alumna/sw.js/route.ts, solo por la
 * dirección de la alumna. Hace dos cosas: enseña «Sin conexión» cuando no hay red (2b) y recibe los avisos de la app (2e).
 * No guarda el horario ni ninguna otra pantalla. Es JavaScript del navegador, en texto. Lleva dos plantillas
 * `${}`: el resumen de la página «Sin conexión» en el nombre de la caché y la dirección de su letra. Si esa página cambia, cambia este texto y
 * el navegador instala el service worker nuevo con la página nueva (a6fea72). Ninguna otra.
 * El ícono de los avisos es el elegido en Ajustes › Ícono: al cambiarlo, cambian los bytes del worker y el navegador
 * instala el nuevo.
 */
import { archivosIcono, ICONO_DE_INICIO, type IconoApp } from '@/lib/ajustes/icono';
import { OFFLINE_FONT, OFFLINE_HASH } from "@/lib/alumna/offline-page";

export const serviceWorker = (icono: IconoApp) => `
const CACHE = 'luma-sin-conexion-${OFFLINE_HASH}';
const OFFLINE = '/sin-conexion';
// La letra de los títulos de «Sin conexión»: se guarda junto con la página, porque sin red no se puede pedir.
const FONT = '${OFFLINE_FONT}';
const ICON = '${archivosIcono(icono).i192}';
// El ícono chico de la barra de Android: la Ü sola, transparente (scripts/hacer-badge.ts). iPhone y computadora no lo usan.
const BADGE = '/reservas/aviso-badge.png';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll([new Request(OFFLINE, { cache: 'reload' }), new Request(FONT, { cache: 'reload' })]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      // Solo las versiones viejas de la suya: las cachés que agregue otro paquete se quedan.
      caches
        .keys()
        .then((keys) => Promise.all(keys.filter((key) => key.startsWith('luma-sin-conexion-') && key !== CACHE).map((key) => caches.delete(key)))),
      // La página se pide mientras el service worker despierta, no después. Si no se puede, igual toma el control.
      self.registration.navigationPreload ? self.registration.navigationPreload.enable().catch(() => undefined) : undefined,
    ]).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  // La letra de «Sin conexión»: de la caché si está; si no, de la red.
  if (event.request.method === 'GET' && event.request.url === self.location.origin + FONT) {
    event.respondWith(caches.match(FONT).then((font) => font || fetch(event.request)));
    return;
  }
  // Solo al abrir una pantalla. Todo lo demás va directo a la red.
  if (event.request.mode !== 'navigate' || event.request.method !== 'GET') return;
  event.respondWith(
    Promise.resolve(event.preloadResponse)
      .then((pre) => pre || fetch(event.request))
      .catch(() => caches.match(OFFLINE).then((page) => page || Response.error())),
  );
});

// Un aviso de la app. Cada push enseña su aviso, aunque llegue vacío: iPhone le quita el permiso al sitio si no.
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = (event.data && event.data.json()) || {};
  } catch (e) {
    data = {};
  }
  const options = { body: data.body || '', icon: ICON, badge: BADGE, lang: 'es-MX', data: { href: data.href || '/' } };
  if (data.tag) {
    // La misma etiqueta reemplaza al aviso anterior («Se acabó el tiempo» al «Se liberó tu lugar») y vuelve a sonar.
    options.tag = data.tag;
    options.renotify = true;
  }
  const tasks = [self.registration.showNotification(data.title || 'LÜMA', options)];
  const nav = self.navigator;
  if (typeof data.unread === 'number' && nav && nav.setAppBadge) {
    tasks.push((data.unread > 0 ? nav.setAppBadge(data.unread) : nav.clearAppBadge()).catch(() => undefined));
  }
  event.waitUntil(Promise.all(tasks));
});

// Solo direcciones de la propia app: cualquier otra lleva al inicio. Con new URL, «//otro.mx» y «/\\otro.mx» salen
// con otro origen, igual que «https://otro.mx» o «javascript:»; por eso se compara el origen y no el texto.
function inApp(href) {
  try {
    const url = new URL(typeof href === 'string' && href ? href : '/', self.location.origin);
    return url.origin === self.location.origin ? url.href : self.location.origin + '/';
  } catch (e) {
    return self.location.origin + '/';
  }
}

// Al tocar el aviso: a su pantalla, en la ventana de la app si ya está abierta.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = inApp(event.notification.data && event.notification.data.href);
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      // La que está al frente, si la hay.
      const win = list.find((c) => c.focused) || list[0];
      if (!win) return self.clients.openWindow(target);
      return win
        .focus()
        .then((focused) => (focused || win).navigate(target))
        .catch(() => self.clients.openWindow(target));
    }),
  );
});
`;

/** El de tierra: el de siempre, para las pruebas y por si la base no responde. */
export const SERVICE_WORKER = serviceWorker(ICONO_DE_INICIO);
