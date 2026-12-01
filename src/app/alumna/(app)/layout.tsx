import { redirect } from 'next/navigation';
import { getAlumna } from '@/lib/alumna/session';

/**
 * Las pantallas de la app. Sin cuenta, cada página decide (el horario sin cuenta o mandar a Entrar).
 * Con cuenta y un paso pendiente de la primera vez, primero ese paso. El armazón se pone aquí (tarea 12).
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const alumna = await getAlumna();
  if (alumna?.firstTime) redirect('/entrar');
  return children;
}
