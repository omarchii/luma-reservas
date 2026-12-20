import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { CampanaCel } from '@/components/alumna/avisos/campana';
import { ET } from '@/components/alumna/et';
import { CERRAR_CIRCULO } from '@/components/alumna/cerrar-circulo';
import { Marca } from '@/components/alumna/marca';
import { Migas } from '@/components/alumna/migas';
import { SalidaDelGesto } from '@/components/alumna/regresar-gesto';
import { cn } from '@/lib/utils';

/*
 * Piezas de la cabecera de las páginas hijas de Mis clases: en celular, la de Congelar (el círculo para regresar con
 * «LÜMA» y la campana); en computadora el renglón chico con su liga; y el título grande. Tu camino y Todas mis clases
 * llevan la ✕ en lugar de la campana (D-32): `CabeceraHija` de `cerrar-hija.tsx`. Sin nada de servidor: la usan
 * también vistas de cliente.
 */

/** `.t1`: 30 px en celular, 40 en computadora. */
export const H1 = 'font-heading text-(length:--a-l-h1) leading-[1.1] tracking-[-0.025em] [text-wrap:balance] lg:text-[40px]';

/**
 * La cabecera de celular de Congelar (`.cab` con `.circ`, y `campana` de `cel2c`): el círculo carbón para regresar,
 * «LÜMA» y la campana a la derecha, como en las pestañas (`CabeceraCel`). Congelar es una tarea con su formulario, no
 * una vuelta hacia atrás: se queda con la campana (D-32, punto 4).
 */
export function CabeceraCelular({ href, label }: { href: string; label: string }) {
  // `.cab`: centrados en el alto de la campana (44), que queda a 16 px de arriba, como en las pestañas. La columna
  // arranca a 20: sube 4 (lo de abajo no se mueve: termina a 60, como el círculo solo).
  return (
    <div className="-mt-1 flex min-h-11 items-center gap-3 lg:hidden">
      <Link
        href={href}
        aria-label={label}
        className={cn(CERRAR_CIRCULO, 'size-10 shrink-0')}
      >
        <ChevronLeft aria-hidden className="size-4" strokeWidth={2} />
      </Link>
      {/* Deslizar para regresar (celular) va a donde va el círculo. */}
      <SalidaDelGesto href={href} />
      <Marca className="mr-auto ml-1" />
      <CampanaCel />
    </div>
  );
}

/** El renglón chico de arriba con su liga («Mis clases · Tu camino»): solo en computadora (`.et` con `.lnk`). */
export function EtConLiga({ href, liga, children, className }: { href: string; liga: string; children: ReactNode; className?: string }) {
  return (
    <p className={cn(ET, className)}>
      <Migas href={href} liga={liga}>
        {children}
      </Migas>
    </p>
  );
}
