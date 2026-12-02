import type { MetadataRoute } from 'next';

/**
 * El panel como app del teléfono. `scope` marca su territorio (app.lumapilates.mx): lo que sale de él,
 * como "Ver mi página" (lumapilates.mx), el teléfono lo abre aparte, con su botón para volver, y no
 * dentro de la app, donde no habría forma de regresar al panel.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/panel',
    name: 'LÜMA Pilates · Panel',
    short_name: 'LÜMA',
    start_url: '/panel',
    scope: '/',
    display: 'standalone',
    background_color: '#f9f3e8',
    theme_color: '#f9f3e8',
    icons: [
      { src: '/apple-icon.png', sizes: '180x180', type: 'image/png' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
  };
}
