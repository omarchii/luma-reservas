import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { EscribenosVista } from '@/components/alumna/escribenos/vista';
import { db } from '@/db';
import { loadEscribenos } from '@/lib/alumna/escribenos';
import { getAlumna } from '@/lib/alumna/session';

export const metadata: Metadata = { title: 'Escríbenos' };

/**
 * Escríbenos (tarea 13 del 2f; `esc3` y `esc3pc` de la tercera vuelta de las pantallas compartidas). Todo lo del
 * estudio sale de «Datos del estudio». Sin cuenta, primero Entrar y de regreso aquí, como `/cuenta/avisos`.
 */
export default async function EscribenosPage() {
  const alumna = await getAlumna();
  if (!alumna) redirect(`/entrar?volver=${encodeURIComponent('/cuenta/escribenos')}`);
  return <EscribenosVista e={await loadEscribenos(db, alumna, new Date())} />;
}
