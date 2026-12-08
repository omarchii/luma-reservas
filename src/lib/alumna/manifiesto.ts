import { archivosIcono, type IconoApp } from '@/lib/ajustes/icono';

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
