import type { Metadata } from 'next';
import { PaginaNoExiste } from '@/components/pagina-no-existe';

export const metadata: Metadata = { title: 'No encontramos esa página · LÜMA Pilates' };

/** La 404 del panel (D-60: una por lado). La de las alumnas está en src/app/alumna/not-found.tsx. */
export default function NotFound() {
  return <PaginaNoExiste ir="Ir al inicio" />;
}
