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
import { NoPuedeBoton, NoPuedeIcono, NoPuedeLead, noPuedeTexto } from './no-puede';

/** Las dos pastillas: la coach y los minutos (también en la hoja de la lista de espera). */
export function Datos({ clase }: { clase: Clase }) {
  return (
    <>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-(--a-card) py-1.5 pr-4 pl-2 text-sm font-medium">
        <CoachAvatar coach={clase.coach} size="xs" className="size-6" />
        {clase.coach.short}
      </span>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-(--a-card) px-4 py-2 text-sm font-medium">
        <Clock aria-hidden className="size-4" strokeWidth={1.6} />
        {clase.duration} min
      </span>
    </>
  );
}

/** Celular: Elegir lugar en la hoja que sube sobre el horario (`lugar()` de WAqhy…). En computadora no se abre: va en la columna. */
export function LugarSheet({ clase }: { clase: Clase }) {
  const desktop = useDesktop();
  const router = useRouter();
  const [coach] = useHorarioParam('coach');
  const r = useReservar(clase);
  // El hook va antes del `if` (regla de los hooks).
  if (clase.razon) {
    const t = noPuedeTexto(clase);
    return (
      <ASheet open={desktop === false} onClose={() => router.push(horarioHref(clase.date, coach))}>
        <ASheetHeader key="razon" compact center icon={<NoPuedeIcono t={t} />} step={<p className={ET}>{`${clase.day.short} · ${timeLabel(clase.time)}`}</p>} title={t.titulo} lead={<NoPuedeLead t={t} />} />
        <div className="flex flex-wrap justify-center gap-3">
          <Datos clase={clase} />
        </div>
        <div className="pt-3">
          <NoPuedeBoton t={t} horario={horarioHref(clase.date, coach)} />
        </div>
      </ASheet>
    );
  }
  return (
    <ASheet open={desktop === false} onClose={() => router.push(horarioHref(clase.date, coach))}>
      {/* Con otra `key` el encabezado se vuelve a montar y se lleva el foco (el botón de Reservar pudo apagarse al releer la clase). */}
      {/* Se llenó: sin ✕, «Ver el horario» ya cierra la hoja (D-67); sigue bajando al deslizar. */}
      <ASheetHeader
        key={clase.credit.kind}
        compact
        sinCerrar={r.llena}
        step={<p className={ET}>{`${clase.day.short} · ${timeLabel(clase.time)}`}</p>}
        title={r.llena ? 'Se llenó la clase.' : 'Elige tu lugar.'}
      />
      <div className="flex flex-wrap gap-3">
        <Datos clase={clase} />
      </div>
      <LugarCuerpo clase={clase} r={r} />
    </ASheet>
  );
}
