import type { Metadata } from 'next';
import { AppColumns } from '@/components/alumna/shell';
import { Vitrina } from '@/components/alumna/vitrina';
import { getAlumna } from '@/lib/alumna/session';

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
  // El 2c pone aquí el horario con cuenta (renglones 9 y 10 de computadora) y su columna derecha (`rail`).
  return (
    <AppColumns>
      <h1 className="font-heading text-[27px] leading-[1.1] tracking-[-0.025em]">Horario</h1>
    </AppColumns>
  );
}
