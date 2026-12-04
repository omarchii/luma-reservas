'use client';

import { Check, Clock } from 'lucide-react';
import Link from 'next/link';
import { aButton } from '@/components/alumna/button';
import { ET } from '@/components/alumna/et';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { Hora } from '@/components/alumna/hora';
import type { ClassView, CoachView, DayView } from '@/lib/alumna/horario';
import { timeLabel } from '@/lib/booking/time';
import { cn } from '@/lib/utils';


/** Ya pasaron todas las clases de un turno (`todoPaso` de mas-2c.js). */
export function turnoPasado(classes: Pick<ClassView, 'state'>[]): boolean {
  return classes.length > 0 && classes.every((c) => c.state === 'paso');
}

function YaPasaron({ turno }: { turno: 'manana' | 'tarde' }) {
  return (
    <p className="flex items-center gap-2 px-1 text-sm text-(--a-txt2)">
      <Clock aria-hidden className="size-4 shrink-0" strokeWidth={1.6} />
      <span>{`Las clases de la ${turno === 'manana' ? 'mañana' : 'tarde'} ya pasaron.`}</span>
    </p>
  );
}

function Estado({ c }: { c: ClassView }) {
  const acento = c.state === 'ultimo' || c.state === 'mia';
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-sm leading-5 whitespace-nowrap text-(--a-txt2)', acento && 'font-medium text-em')}>
      {c.state === 'mia' ? <Check aria-hidden className="size-3.5" strokeWidth={2} /> : null}
      {c.state === 'ultimo' ? <i aria-hidden className="size-2 rounded-full bg-em" /> : null}
      {c.label}
    </span>
  );
}

/**
 * Una clase. Celular: su tarjeta (`.cl`) con la foto, la hora, «con Mary Tere» y su estado a la derecha.
 * Computadora: un renglón (`.pc-f`) con la hora, la foto, la coach con su estado y «Reservar». Es el mismo
 * marcado: en computadora el bloque de la hora se deshace (`lg:contents`) y sus piezas quedan en fila.
 */
function ClaseRow({ c, coach, href, selected, dimmed }: { c: ClassView; coach: CoachView; href: string; selected: boolean; dimmed: boolean }) {
  const reservable = (c.state === 'libre' || c.state === 'ultimo') && !dimmed;
  const apagada = c.state === 'llena' || c.state === 'paso' || c.state === 'cerrada';
  const body = (
    <>
      <CoachAvatar coach={coach} size="m" className="lg:hidden" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 lg:contents">
        <Hora time={c.time} className="lg:min-w-32" />
        <span className="truncate text-sm text-(--a-txt2) lg:hidden">con {coach.short}</span>
      </span>
      <CoachAvatar coach={coach} size="s" className="hidden lg:grid" />
      <span className="hidden min-w-0 flex-1 flex-col gap-1.5 lg:flex">
        <b className="truncate font-medium">con {coach.short}</b>
        <Estado c={c} />
      </span>
      <span className="shrink-0 lg:hidden">
        <Estado c={c} />
      </span>
      {reservable ? (
        <span aria-hidden className={cn(aButton({ variant: selected ? 'primary' : 'outline', size: 'sm' }), 'hidden min-w-28 px-4 lg:inline-flex')}>
          {selected ? 'Elegida' : 'Reservar'}
        </span>
      ) : null}
    </>
  );
  const cls = cn(
    // `.tj` trae un borde transparente de 1 px: la tarjeta mide 86 de alto y el renglón de computadora 73 (74 con su línea).
    'flex items-center gap-3 rounded-[24px] border border-transparent bg-(--a-card) px-4 py-2.5 shadow-(--a-card-shadow)',
    'lg:min-h-[73px] lg:gap-4 lg:rounded-none lg:border-0 lg:bg-transparent lg:px-0 lg:shadow-none lg:not-first:min-h-[74px] lg:not-first:border-t lg:not-first:border-(--a-hair)',
    apagada && 'opacity-50 shadow-none lg:opacity-100 lg:[&>*]:opacity-45',
    dimmed && 'opacity-[.26] lg:opacity-[.26]',
    selected && 'lg:-mx-3 lg:rounded-[16px] lg:border-transparent lg:px-3 lg:shadow-[inset_0_0_0_1.5px_var(--ink)] lg:[&+*]:border-transparent',
  );
  if (!reservable) return <div className={cls}>{body}</div>;
  return (
    <Link
      href={href}
      aria-label={`${timeLabel(c.time)} con ${coach.short}, ${c.label}. Reservar`}
      className={cn(cls, 'outline-none transition-transform duration-300 ease-(--a-ease) hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-ink lg:hover:translate-y-0 motion-reduce:transition-none')}
    >
      {body}
    </Link>
  );
}

type Props = { day: DayView; coaches: CoachView[]; coach: string | null; href: (classId: string) => string; selectedId?: string };

/** Las clases de un día, por turno (`.turno` y `.pc-l`). Con filtro, las de otras coaches quedan atenuadas. */
export function DayList({ day, coaches, coach, href, selectedId }: Props) {
  const byId = new Map(coaches.map((c) => [c.id, c]));
  const turnos = (['manana', 'tarde'] as const).map((t) => ({ t, classes: day.classes.filter((c) => c.turno === t) })).filter((x) => x.classes.length > 0);
  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      {turnos.map(({ t, classes }) => (
        <section key={t} aria-labelledby={`turno-${t}`} className="flex flex-col gap-3">
          <p id={`turno-${t}`} className={ET}>
            {t === 'manana' ? 'Mañana' : 'Tarde'}
          </p>
          {turnoPasado(classes) ? (
            <YaPasaron turno={t} />
          ) : (
            <div className="flex flex-col gap-3 lg:gap-0 lg:rounded-[24px] lg:border lg:border-transparent lg:bg-(--a-card) lg:px-5 lg:py-1.5 lg:shadow-(--a-card-shadow)">
              {classes.map((c) => {
                const quien = byId.get(c.coachId);
                if (!quien) return null;
                return <ClaseRow key={c.id} c={c} coach={quien} href={href(c.id)} selected={c.id === selectedId} dimmed={!!coach && c.coachId !== coach && c.state !== 'mia'} />;
              })}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
