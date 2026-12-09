import type { DbOrTx } from '@/db';
import { archivosIcono, leerIconoApp, type IconoApp } from '@/lib/ajustes/icono';
import { NO_STORE } from '@/lib/http';

/** El manifiesto de la app instalable, con el ícono elegido en Ajustes. Lo sirve src/app/alumna/manifest.webmanifest. */
export function manifiestoAlumna(icono: IconoApp) {
  const a = archivosIcono(icono);
  return {
    name: 'LÜMA Pilates',
    short_name: 'LÜMA',
    description: 'Reserva tus clases de Pilates Reformer en LÜMA, Cancún.',
    lang: 'es-MX',
    id: '/',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#f9f3e8',
    theme_color: '#f9f3e8',
    icons: [
      { src: a.i192, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: a.i512, sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: a.maskable, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}

/**
 * La respuesta del manifiesto. Sin ajuste o con un valor raro, la de inicio (leerIconoApp). Si la base no responde,
 * 503 sin caché y no la de inicio (revisión de calidad de la 2.4, M-3): con otro ícono elegido, Chrome vería un ícono
 * distinto, rehacería la app instalada y le preguntaría a la alumna si acepta el cambio. Un manifiesto que no llega lo
 * ignora y se queda con el que tiene. Una hora de caché basta: Chrome lo revisa a lo más una vez al día.
 */
export async function respuestaManifiesto(db: DbOrTx): Promise<Response> {
  let icono: IconoApp;
  try {
    icono = await leerIconoApp(db);
  } catch (err) {
    console.error('[manifiesto] la base no responde; 503 para que Chrome se quede con el que tiene', err);
    return new Response(null, { status: 503, headers: NO_STORE });
  }
  return new Response(JSON.stringify(manifiestoAlumna(icono)), {
    headers: { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}
