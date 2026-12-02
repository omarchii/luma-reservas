// El manifiesto de la app instalable. Solo por la dirección de la alumna: src/proxy.ts lo trae aquí desde
// /manifest.webmanifest. Por la del panel, esa dirección da el del panel (src/app/manifest.ts).
const MANIFEST = {
  name: 'LÜMA Pilates',
  short_name: 'LÜMA',
  description: 'Reserva tu clase de Pilates Reformer en Cancún.',
  lang: 'es-MX',
  id: '/',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  orientation: 'portrait',
  background_color: '#f9f3e8',
  theme_color: '#f9f3e8',
  // El ícono provisional (scripts/hacer-iconos.ts) hasta que elijan las dueñas.
  icons: [
    { src: '/reservas/icono-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/reservas/icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/reservas/icono-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};

export function GET() {
  return new Response(JSON.stringify(MANIFEST), {
    headers: { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}
