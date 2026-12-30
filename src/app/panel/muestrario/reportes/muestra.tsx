'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { avisarDeBajar } from '@/components/panel/reportes/bajar-excel';
import { ErrorDeReporte } from '@/components/panel/reportes/error-de-reporte';
import { useHijaAbierta } from '@/components/shell/hija-abierta';
import type { NoSeBajo } from '@/lib/panel/reportes/bajar-excel';

/** «Dónde estás» (o la ✕ en celular) de la parte que se enseña, como si se hubiera entrado a ella. */
export function ComoEnSuLugar({ parte }: { parte: string }) {
  const router = useRouter();
  useHijaAbierta({ migas: [{ etiqueta: 'Reportes', href: '/panel/muestrario' }, { etiqueta: parte }], alCerrar: () => router.push('/panel/muestrario') });
  return null;
}

export function NoCargo({ titulo, portada }: { titulo: string; portada?: boolean }) {
  return <ErrorDeReporte titulo={titulo} portada={portada} retry={() => {}} reset={() => {}} />;
}

/** El aviso de arriba, que se queda para verlo. */
export function AlAbrir({ aviso }: { aviso: { tipo: 'listo' } | NoSeBajo }) {
  useEffect(() => {
    const sale = setTimeout(() => avisarDeBajar(aviso, Infinity));
    return () => {
      clearTimeout(sale);
      avisarDeBajar(null);
    };
  }, [aviso]);
  return null;
}
