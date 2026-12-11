import type { Metadata } from 'next';
import { getAlumna } from '@/lib/alumna/session';
import { HorarioConCuenta } from './horario-con-cuenta';
import { VitrinaHorario } from './vitrina-horario';

export const metadata: Metadata = { title: 'Horario' };

export default async function HorarioPage() {
  const alumna = await getAlumna();
  // Sin Bienvenida: de la web se llega directo al horario sin cuenta.
  if (!alumna) return <VitrinaHorario />;
  return <HorarioConCuenta alumna={alumna} avisaOferta />;
}
