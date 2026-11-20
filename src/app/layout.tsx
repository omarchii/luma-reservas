import type { Metadata, Viewport } from 'next';
import { Fraunces, Outfit, Young_Serif } from 'next/font/google';
import Script from 'next/script';
import { LETRA_SCRIPT } from '@/lib/accounts/text-size-cookie';
import { Toaster } from '@/components/ui/sonner';
import './globals.css';

const outfit = Outfit({ subsets: ['latin'], variable: '--font-outfit' });
const youngSerif = Young_Serif({ subsets: ['latin'], weight: '400', variable: '--font-young-serif' });
// Solo para los textos sobre foto (regla del usuario, spec P3): regular e itálica.
const fraunces = Fraunces({ subsets: ['latin'], style: ['normal', 'italic'], weight: ['400'], preload: false, variable: '--font-fraunces' });

export const metadata: Metadata = {
  title: 'LÜMA Pilates · Panel',
  robots: { index: false, follow: false },
};

// viewportFit 'cover': en teléfonos con muesca, env(safe-area-inset-*) da el margen real (barra de abajo, avisos).
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: el script "letra" pone data-letra en <html> antes de hidratar (solo afecta a esta etiqueta).
    <html lang="es-MX" className={`${outfit.variable} ${youngSerif.variable} ${fraunces.variable}`} suppressHydrationWarning>
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        {/* Tamaño de letra del panel antes de pintar, desde la cookie que deja TextSizeAttr. beforeInteractive
            solo se permite en el layout raíz; el texto es fijo, no lleva nada que venga de la petición. */}
        <Script id="letra" strategy="beforeInteractive">
          {LETRA_SCRIPT}
        </Script>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
