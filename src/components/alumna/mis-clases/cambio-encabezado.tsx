import { ArrowRightLeft } from 'lucide-react';
import Link from 'next/link';
import { aButton } from '@/components/alumna/button';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ET } from '@/components/alumna/et';
import { SalidaDelGesto } from '@/components/alumna/regresar-gesto';
import { Hora } from '@/components/alumna/hora';
import { ANotice } from '@/components/alumna/notice';
import { aTextLink } from '@/components/alumna/text-link';
import { DIAS_TITULO } from '@/lib/alumna/fechas';
import type { CoachView } from '@/lib/alumna/horario';
import { weekdayOf } from '@/lib/booking/time';
import { cn } from '@/lib/utils';
import { Renglones } from './renglones';

export type Desde = { date: string; time: string; reformer: number; coach: Pick<CoachView, 'short' | 'photo'> };

/**
 * Celular: «Cambia tu clase / Elige tu nueva clase», «No cambiar» y la clase de ahora (`d2-cab` y `d2-cb` de
 * `PINTA.otra`). Va en lugar del renglón de la marca. La barra de abajo del armazón se queda (duda D1 del fragmento D).
 * Del botón a la nota hay 24 px (los 16 de la cabecera y los 8 de la página); de la nota al horario, 16.
 */
export function CambioEncabezado({ ahora, coach }: { ahora: string; coach: string | null }) {
  return (
    <div className="-mb-2 flex flex-col gap-6 lg:hidden">
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className={ET}>Cambia tu clase</span>
          <b className="text-(length:--a-l-txt) leading-normal font-medium">Elige tu nueva clase</b>
        </span>
        {/* `.btn.sec.xs`: de contorno, 44 px de alto y 16 px a los lados. */}
        <Link href="/mis-clases" className={cn(aButton({ variant: 'outline', size: 'sm' }), 'shrink-0 px-4')}>
          No cambiar
        </Link>
        {/* Deslizar para regresar hace lo mismo que «No cambiar» (DESIGN_RULES §6). No pinta nada. */}
        <SalidaDelGesto href="/mis-clases" />
      </div>
      <ANotice icon={ArrowRightLeft}>
        <Renglones texto={`Tu clase de ahora: ${ahora}${coach ? `, con ${coach}` : ''}. No usa otra clase de tu paquete.`} />
      </ANotice>
    </div>
  );
}

/** Computadora: la columna derecha del paso 1 (`fondoPc2c` de `PINTA.otra`, paso `horario`), como «Tu reserva» del 2c. */
export function CambioRail({ desde }: { desde: Desde }) {
  const dia = `${DIAS_TITULO[weekdayOf(desde.date)]} ${Number(desde.date.slice(8))}`;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <p className={ET}>Cambia tu clase</p>
        <Link href="/mis-clases" className={aTextLink}>
          <span>No cambiar</span>
        </Link>
      </div>
      <h2 className="font-heading text-(length:--a-l-h3) leading-6 tracking-normal">Elige tu nueva clase</h2>
      <div className="flex items-center gap-4">
        <CoachAvatar coach={desde.coach} size="l" />
        <span className="flex min-w-0 flex-col gap-[3px]">
          <span className={ET}>Tu clase de ahora</span>
          <Hora time={desde.time} />
          <span className="text-sm text-(--a-txt2)">
            {dia} · con {desde.coach.short} · lugar {desde.reformer}
          </span>
        </span>
      </div>
      <ANotice icon={ArrowRightLeft}>
        <Renglones texto="Toca una clase del horario. No usa otra clase de tu paquete." />
      </ANotice>
    </div>
  );
}
