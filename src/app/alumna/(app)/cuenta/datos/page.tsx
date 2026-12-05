import type { Metadata } from 'next';
import { AppColumns } from '@/components/alumna/shell';
import { requireAlumna } from '@/lib/alumna/session';
import { loadMisDatos } from './cargar';
import { MisDatosVista } from './mis-datos-vista';

export const metadata: Metadata = { title: 'Mis datos' };

/** Mis datos (pantalla A del 2f). En computadora, la columna de 560 px al centro (I8). */
export default async function MisDatosPage() {
  const alumna = await requireAlumna();
  const { datos } = await loadMisDatos(alumna);
  return (
    <AppColumns>
      <MisDatosVista datos={datos} />
    </AppColumns>
  );
}
