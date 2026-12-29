'use client';

import { useRouter } from 'next/navigation';
import { ErrorDeReporte } from '@/components/panel/reportes/error-de-reporte';
import { useHijaAbierta } from '@/components/shell/hija-abierta';

/** «Dónde estás» (o la ✕ en celular) de la parte que se enseña, como si se hubiera entrado a ella. */
export function ComoEnSuLugar({ parte }: { parte: string }) {
  const router = useRouter();
  useHijaAbierta({ migas: [{ etiqueta: 'Reportes', href: '/panel/muestrario' }, { etiqueta: parte }], alCerrar: () => router.push('/panel/muestrario') });
  return null;
}

export function NoCargo({ titulo }: { titulo: string }) {
  return <ErrorDeReporte titulo={titulo} retry={() => {}} reset={() => {}} />;
}
