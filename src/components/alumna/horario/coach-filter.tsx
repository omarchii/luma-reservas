'use client';

import { Check, ChevronDown, Users } from 'lucide-react';
import { useState } from 'react';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import { ATextLink } from '@/components/alumna/text-link';
import type { CoachView, DayView } from '@/lib/alumna/horario';
import { cn } from '@/lib/utils';
import { useHorarioParam } from './params';

const cuantas = (days: DayView[], id: string) => days.reduce((n, d) => n + d.classes.filter((c) => c.coachId === id).length, 0);

/** Computadora: las caritas junto al título (`coachPc`, forma «junto»). Tocar la elegida quita el filtro. */
export function CoachCaritas({ coaches }: { coaches: CoachView[] }) {
  const [coach, setCoach] = useHorarioParam('coach');
  return (
    <div role="group" aria-label="Elegir coach" className="hidden items-center pl-1.5 lg:flex">
      {coaches.map((c) => {
        const on = c.id === coach;
        return (
          <button
            key={c.id}
            type="button"
            aria-pressed={on}
            aria-label={on ? `${c.short}: quitar el filtro` : c.short}
            title={c.short}
            onClick={() => setCoach(on ? null : c.id)}
            className={cn('relative -ml-1.5 rounded-full outline-none transition-transform duration-300 ease-(--a-ease) hover:z-[2] hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-ink motion-reduce:transition-none', on && 'z-[1]')}
          >
            <CoachAvatar coach={c} size="xs" className={on ? 'shadow-[0_0_0_2px_var(--background),0_0_0_4px_var(--ink)]' : 'shadow-[0_0_0_2px_var(--background)]'} />
          </button>
        );
      })}
    </div>
  );
}

/**
 * Celular: el botón «Coach» de la cabecera (las caritas y «Coach», como el Horario de WAqhy…) y la hoja con la lista.
 * La hoja no está dibujada: se arma con las piezas de la línea (PENDIENTES-FABLE.md).
 */
export function CoachButton({ coaches, days, className }: { coaches: CoachView[]; days: DayView[]; className?: string }) {
  const [coach, setCoach] = useHorarioParam('coach');
  const [open, setOpen] = useState(false);
  const elegida = coaches.find((c) => c.id === coach) ?? null;
  const elegir = (id: string | null) => {
    setCoach(id);
    setOpen(false);
  };
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={elegida ? `Coach: ${elegida.short}. Cambiar` : 'Elegir coach'}
        // La pastilla mide 36 px como `.dato`; el `after` deja 44 px de alto para el dedo.
        className={cn('relative inline-flex items-center gap-1.5 rounded-full bg-(--a-card) py-2 pr-4 pl-2 text-sm leading-5 font-medium whitespace-nowrap outline-none after:absolute after:inset-x-0 after:-inset-y-1 focus-visible:ring-2 focus-visible:ring-ink', className)}
      >
        <span aria-hidden className="flex">
          {(elegida ? [elegida] : coaches.slice(0, 3)).map((c, i) => (
            <CoachAvatar key={c.id} coach={c} size="xs" className={cn('-my-0.5 size-6 text-[11px] shadow-[0_0_0_2px_var(--a-card)]', i > 0 && '-ml-2')} />
          ))}
        </span>
        {elegida ? elegida.short : 'Coach'}
        <ChevronDown aria-hidden className="size-4" strokeWidth={1.8} />
      </button>
      <ASheet open={open} onClose={() => setOpen(false)}>
        <ASheetHeader compact title="Elige tu coach." lead="Ves solo sus clases; las demás quedan atenuadas." />
        <ul className="flex flex-col">
          {[null, ...coaches].map((c) => {
            const on = (c?.id ?? null) === coach;
            const n = c ? cuantas(days, c.id) : 0;
            return (
              <li key={c?.id ?? 'todas'} className="not-first:border-t not-first:border-(--a-hair)">
                <button type="button" aria-pressed={on} onClick={() => elegir(c?.id ?? null)} className="flex min-h-16 w-full items-center gap-3.5 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ink">
                  {c ? (
                    <CoachAvatar coach={c} size="xs" className="size-11" />
                  ) : (
                    <span aria-hidden className="grid size-11 place-items-center rounded-full bg-(--a-sand)">
                      <Users className="size-5" strokeWidth={1.6} />
                    </span>
                  )}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <b className="font-medium">{c ? c.short : 'Todas las coaches'}</b>
                    <span className="text-sm text-(--a-txt2)">{c ? `${n} ${n === 1 ? 'clase' : 'clases'} esta semana` : 'El horario completo'}</span>
                  </span>
                  {on ? <Check aria-hidden className="size-5" strokeWidth={2} /> : null}
                </button>
              </li>
            );
          })}
        </ul>
      </ASheet>
    </>
  );
}

/** «Solo las clases de Mary Tere. Ver todas.» (`.pc-viendo`). */
export function CoachViendo({ coaches }: { coaches: CoachView[] }) {
  const [coach, setCoach] = useHorarioParam('coach');
  const elegida = coaches.find((c) => c.id === coach);
  // La región queda siempre montada y solo cambia su contenido: así el lector de pantalla anuncia el cambio.
  return (
    <p role="status" className={elegida ? '-my-2 flex flex-wrap items-center gap-2 text-sm text-(--a-txt2)' : 'sr-only'}>
      {elegida ? (
        <>
          <Users aria-hidden className="size-4 text-ink" strokeWidth={1.6} />
          <span>
            Solo las clases de <b className="font-medium text-ink">{elegida.short}</b>.
          </span>
          <ATextLink onClick={() => setCoach(null)} className="ml-1 text-sm">
            Ver todas
          </ATextLink>
        </>
      ) : null}
    </p>
  );
}
