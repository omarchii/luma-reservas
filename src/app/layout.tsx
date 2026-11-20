import type { Metadata, Viewport } from 'next';
import { Fraunces, Outfit, Young_Serif } from 'next/font/google';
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
    <html lang="es-MX" className={`${outfit.variable} ${youngSerif.variable} ${fraunces.variable}`}>
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        {children}
        <Toaster
          position="bottom-right"
          richColors
          containerAriaLabel="Avisos"
          // En el teléfono, arriba de la barra inferior (5rem) y del área segura.
          mobileOffset={{ bottom: 'calc(5rem + env(safe-area-inset-bottom))' }}
        />
      </body>
    </html>
  );
}
