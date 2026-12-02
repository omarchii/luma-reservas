import type { Metadata } from 'next';
import { Vitrina } from '@/components/alumna/vitrina';
import { getAlumna } from '@/lib/alumna/session';
import { HorarioConCuenta } from './horario-con-cuenta';

export const metadata: Metadata = { title: 'Horario' };

export default async function HorarioPage() {
  const alumna = await getAlumna();
  if (!alumna) {
    // Sin Bienvenida: de la web se llega directo al horario sin cuenta.
    return (
      <Vitrina>
        {/* El 2c pone aquí el horario de la semana y los precios. */}
        <h2 className="sr-only">Horario</h2>
      </Vitrina>
    );
  }
  return <HorarioConCuenta alumna={alumna} />;
}
