import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AvisosPagina } from '@/components/alumna/avisos/avisos-pagina';
import { getAlumna } from '@/lib/alumna/session';

export const metadata: Metadata = { title: 'Tus avisos' };

/**
 * Tus avisos (celular) y la página de avisos de computadora (spec 2A, sección 5). Sin cuenta, primero Entrar y de
 * regreso aquí, como Paquetes y la clase (se llega desde un correo o un aviso del celular). Con un paso pendiente de la
 * primera vez, lo hace el layout.
 */
export default async function AvisosPage() {
  if (!(await getAlumna())) redirect(`/entrar?volver=${encodeURIComponent('/avisos')}`);
  return <AvisosPagina vista="bandeja" />;
}
