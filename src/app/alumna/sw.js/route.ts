// El service worker de la app de las alumnas, mínimo (spec, sección 6): enseña «Sin conexión» cuando no hay
// red. No guarda el horario ni ninguna otra pantalla. El 2e le agrega recibir los avisos (push).
import { OFFLINE_HASH } from "@/lib/alumna/offline-page";

// Solo por la dirección de la alumna: src/proxy.ts lo trae aquí desde /sw.js.
const SERVICE_WORKER = `
const CACHE = 'luma-sin-conexion-${OFFLINE_HASH}';
const OFFLINE = '/sin-conexion';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add(new Request(OFFLINE, { cache: 'reload' })))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  // Solo al abrir una pantalla. Todo lo demás va directo a la red.
  if (event.request.mode !== 'navigate' || event.request.method !== 'GET') return;
  event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE).then((page) => page || Response.error())));
});
`;

export function GET() {
  // no-cache: el navegador revisa en cada visita si cambió.
  return new Response(SERVICE_WORKER, { headers: { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-cache' } });
}
