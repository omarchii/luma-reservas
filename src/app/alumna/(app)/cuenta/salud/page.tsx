import type { Metadata } from 'next';
import { AppColumns } from '@/components/alumna/shell';
import { requireAlumna } from '@/lib/alumna/session';
import { loadTuSalud } from '../datos/cargar';
import { SaludRuta } from './salud-ruta';

export const metadata: Metadata = { title: 'Tu salud' };

/** Tu salud (pantalla C del 2f): página en celular, ventana sobre Mis datos en computadora. */
export default async function TuSaludPage() {
  const alumna = await requireAlumna();
  const { salud } = await loadTuSalud(alumna);
  return (
    <AppColumns>
      <SaludRuta salud={salud} />
    </AppColumns>
  );
}
