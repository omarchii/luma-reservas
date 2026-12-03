'use client';

import { Clock } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ET } from '@/components/alumna/et';
import { horarioHref, useHorarioParam } from '@/components/alumna/horario/params';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import { useDesktop } from '@/components/alumna/use-desktop';
import type { Clase } from '@/lib/alumna/clase';
import { timeLabel } from '@/lib/booking/time';
import { LugarCuerpo, useReservar } from './lugar-panel';

/** Celular: Elegir lugar en la hoja que sube sobre el horario (`lugar()` de WAqhy…). En computadora no se abre: va en la columna. */
export function LugarSheet({ clase }: { clase: Clase }) {
  const desktop = useDesktop();
  const router = useRouter();
  const [coach] = useHorarioParam('coach');
  const r = useReservar(clase);
  return (
    <ASheet open={desktop === false} onClose={() => router.push(horarioHref(clase.date, coach))}>
      <ASheetHeader compact step={<p className={ET}>{`${clase.day.short} · ${timeLabel(clase.time)}`}</p>} title="Elige tu lugar." />
      <div className="flex flex-wrap gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-(--a-card) py-1.5 pr-4 pl-2 text-sm font-medium">
          <CoachAvatar coach={clase.coach} size="xs" className="size-6" />
          {clase.coach.short}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-(--a-card) px-4 py-2 text-sm font-medium">
          <Clock aria-hidden className="size-4" strokeWidth={1.6} />
          {clase.duration} min
        </span>
      </div>
      <LugarCuerpo clase={clase} r={r} />
    </ASheet>
  );
}
