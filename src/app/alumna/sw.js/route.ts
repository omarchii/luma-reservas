// El service worker de la app de las alumnas: «Sin conexión» y los avisos de la app (src/lib/alumna/service-worker.ts).
// Solo por la dirección de la alumna: src/proxy.ts lo trae aquí desde /sw.js. Lleva el ícono elegido en Ajustes.
import { db } from '@/db';
import { iconoParaServir } from '@/lib/ajustes/icono';
import { serviceWorker } from '@/lib/alumna/service-worker';

export const dynamic = 'force-dynamic';

export async function GET() {
  // no-cache: el navegador revisa en cada visita si cambió.
  return new Response(serviceWorker(await iconoParaServir(db)), { headers: { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-cache' } });
}
