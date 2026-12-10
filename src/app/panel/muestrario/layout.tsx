import type { ReactNode } from 'react';
import { puertaDelMuestrario } from './datos';

export const dynamic = 'force-dynamic';

/** Las piezas comunes en sus estados, para el navegador y las capturas (plan de Hoy y Clases). Solo en pruebas. */
export default async function MuestrarioLayout({ children }: { children: ReactNode }) {
  await puertaDelMuestrario();
  return <div className="flex flex-col gap-10 pb-16">{children}</div>;
}
