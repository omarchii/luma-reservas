import type { Metadata, Viewport } from 'next';
import { GuardaCompra } from '@/components/alumna/compra/guarda-compra';
import { GuionEnLinea } from '@/components/alumna/guion-en-linea';
import { MarcoAlumna } from '@/components/alumna/marco';
import { RegisterServiceWorker } from '@/components/alumna/register-sw';
import { HydrationMarker } from '@/components/shell/hydration-marker';
import { CAPTURA_INSTALAR } from '@/lib/alumna/instalar';
import './alumna.css';

// Todo lo de src/app/alumna se sirve por la dirección de la alumna, sin este prefijo (src/proxy.ts).
export const metadata: Metadata = {
  title: { default: 'LÜMA Pilates', template: '%s · LÜMA Pilates' },
  description: 'Reserva tus clases de Pilates Reformer en LÜMA, Cancún.',
  // El link del manifiesto ya lo pone src/app/manifest.ts en todas las páginas; por esta dirección apunta al de la alumna.
  // En iPhone, instalada: se abre sin la barra de Safari y con este nombre bajo el ícono.
  appleWebApp: { capable: true, title: 'LÜMA', statusBarStyle: 'default' },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#f9f3e8' };

export default function AlumnaLayout({ children }: { children: React.ReactNode }) {
  return (
    <MarcoAlumna>
      {/* Atrapa el «¿instalar?» de Chrome de Android antes de que React tome la página (lo usa /instalar). */}
      <GuionEnLinea html={CAPTURA_INSTALAR} />
      {children}
      {/* Las pruebas de navegador esperan esta marca antes de tocar algo (tests/e2e/helpers.ts). */}
      <HydrationMarker />
      <RegisterServiceWorker />
      {/* Si el router la saca de la compra, la página se carga entera: la CSP de la pasarela no sale de ahí (R2). */}
      <GuardaCompra />
    </MarcoAlumna>
  );
}
