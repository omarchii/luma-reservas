import type { Metadata } from 'next';
import { Outfit, Young_Serif } from 'next/font/google';
import { Toaster } from '@/components/ui/sonner';
import './globals.css';

const outfit = Outfit({ subsets: ['latin'], variable: '--font-outfit' });
const youngSerif = Young_Serif({ subsets: ['latin'], weight: '400', variable: '--font-young-serif' });

export const metadata: Metadata = {
  title: 'LÜMA Pilates · Panel',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-MX" className={`${outfit.variable} ${youngSerif.variable}`}>
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        {children}
        <Toaster position="top-center" richColors />
      </body>
    </html>
  );
}
