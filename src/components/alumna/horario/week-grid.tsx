'use client';

import { Check } from 'lucide-react';
import Link from 'next/link';
import { Fragment, type CSSProperties } from 'react';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import type { ClassView, CoachView, DayView, Horario } from '@/lib/alumna/horario';
import { timeLabel } from '@/lib/booking/time';
import { cn } from '@/lib/utils';

/** La primera columna es de las horas: 30 px en celular y 64 en computadora; luego un día por columna. */
const COLS = 'grid items-center gap-1.5 [grid-template-columns:30px_repeat(var(--n),minmax(0,1fr))] lg:gap-2 lg:[grid-template-columns:64px_repeat(var(--n),minmax(0,1fr))]';
const CELDA = 'flex h-11 flex-col items-center justify-center gap-[3px] rounded-[12px] font-heading text-base leading-none lg:flex-row lg:gap-1.5 lg:font-sans lg:text-[13px] lg:whitespace-nowrap';

function HoraCelda({ time }: { time: string }) {
  const [h, m] = time.split(':').map(Number);
  const h12 = h % 12 || 12;
  const mm = String(m).padStart(2, '0');
  return (
    <span className="font-heading text-[15px] leading-[1.1] lg:text-[17px] lg:whitespace-nowrap">
      <span className="lg:hidden">{m ? `${h12}:${mm}` : h12}</span>
      <span className="hidden lg:inline">
        {h12}:{mm}
      </span>
      <small className="block font-sans text-[9px] font-semibold tracking-[.06em] text-(--a-txt2) lg:ml-[3px] lg:inline lg:text-[10px]">{h < 12 ? 'AM' : 'PM'}</small>
    </span>
  );
}

/** La coach de ese turno ese día. Si son varias (lectura 8), sus caritas juntas y sin nombre. */
function CoachCelda({ coaches, dimmed }: { coaches: CoachView[]; dimmed: boolean }) {
  if (coaches.length === 0) return <span />;
  return (
    <span className={cn('flex min-w-0 flex-col items-center gap-0.5', dimmed && 'opacity-[.26]')}>
      {coaches.length === 1 ? (
        <>
          <CoachAvatar coach={coaches[0]} size="s" />
          <small className="max-w-full truncate text-[10px] leading-[1.2] text-(--a-txt2) lg:text-xs lg:leading-normal">{coaches[0].first}</small>
        </>
      ) : (
        <span className="flex">
          {coaches.slice(0, 2).map((c, i) => (
            <CoachAvatar key={c.id} coach={c} size="s" className={cn(i > 0 && '-ml-3')} />
          ))}
        </span>
      )}
    </span>
  );
}

function Celda({ day, c, quien, coach, href, selected }: { day: DayView; c: ClassView | undefined; quien: CoachView | undefined; coach: string | null; href: (id: string) => string; selected: boolean }) {
  if (!c) return <span aria-hidden className="h-11" />;
  const nombre = `${day.title}, ${timeLabel(c.time)}${quien ? ` con ${quien.short}` : ''}`;
  if (coach !== null && c.coachId !== coach && c.state !== 'mia') {
    return (
      <span className={cn(CELDA, 'opacity-[.26]')}>
        <span className="sr-only">{`${nombre}, ${c.label.toLowerCase()}, de otra coach`}</span>
        <span aria-hidden className="lg:hidden">
          {c.free || '–'}
        </span>
        <span aria-hidden className="hidden lg:inline">
          {c.free ? `${c.free} lugares` : c.label}
        </span>
      </span>
    );
  }
  if (c.state === 'mia') {
    return (
      <span className={cn(CELDA, 'bg-em text-background lg:font-medium')}>
        <Check aria-hidden className="size-4 lg:size-3.5" strokeWidth={2.2} />
        <span aria-hidden className="hidden lg:inline">
          Tuya
        </span>
        <span className="sr-only">{`${nombre}, ${c.label}`}</span>
      </span>
    );
  }
  if (c.state === 'libre' || c.state === 'ultimo') {
    return (
      <Link
        href={href(c.id)}
        aria-label={`${nombre}, ${c.label.toLowerCase()}. Reservar`}
        className={cn(
          CELDA,
          'bg-background outline-none transition-colors duration-300 hover:bg-[color-mix(in_srgb,var(--em)_16%,var(--background))] lg:hover:bg-ink lg:hover:text-background focus-visible:ring-2 focus-visible:ring-ink motion-reduce:transition-none',
          c.state === 'ultimo' && 'lg:font-medium lg:text-em',
          selected && 'lg:bg-(--a-card) lg:shadow-[inset_0_0_0_1.5px_var(--ink)]',
        )}
      >
        <span aria-hidden className="lg:hidden">
          {c.free}
        </span>
        {c.state === 'ultimo' ? <i aria-hidden className="size-[5px] rounded-full bg-em" /> : null}
        <span aria-hidden className="hidden lg:inline">
          {c.state === 'ultimo' ? 'Último' : `${c.free} lugares`}
        </span>
      </Link>
    );
  }
  return (
    <span className={cn(CELDA, 'bg-background text-ink/35 lg:bg-transparent lg:text-ink/65')}>
      <span aria-hidden className="lg:hidden">
        –
      </span>
      <span aria-hidden className="hidden lg:inline">
        {c.label}
      </span>
      <span className="sr-only">{`${nombre}, ${c.label.toLowerCase()}`}</span>
    </span>
  );
}

type Props = { horario: Horario; coach: string | null; href: (classId: string) => string; selectedId?: string };

/** La semana completa (`.sem` de celular, `rejaPc` de computadora): días arriba, la coach de cada turno y las horas a un lado. */
export function WeekGrid({ horario, coach, href, selectedId }: Props) {
  const { days } = horario;
  const byId = new Map(horario.coaches.map((c) => [c.id, c]));
  const style = { '--n': days.length } as CSSProperties;
  const turnos = (['manana', 'tarde'] as const)
    .map((t) => ({ t, horas: [...new Set(days.flatMap((d) => d.classes.filter((c) => c.turno === t).map((c) => c.time)))].sort() }))
    .filter((x) => x.horas.length > 0);
  return (
    <section aria-label="Las clases de la semana" className="flex flex-col gap-2.5 rounded-[24px] border border-transparent bg-(--a-card) p-3 shadow-(--a-card-shadow) lg:gap-3 lg:px-4 lg:py-5">
      <div className={COLS} style={style}>
        <span />
        {days.map((d) => (
          <span key={d.date} className={cn('flex flex-col items-center gap-px lg:gap-0.5', d.tag === 'HOY' && 'text-em')}>
            <i className={cn('text-[10px] font-semibold tracking-[.06em] not-italic lg:text-[11px] lg:tracking-[.08em]', d.tag !== 'HOY' && 'text-(--a-txt2)')}>{d.tag}</i>
            <b className="font-heading text-base font-normal lg:text-[20px]">{d.day}</b>
          </span>
        ))}
      </div>
      {turnos.map(({ t, horas }, ti) => (
        <Fragment key={t}>
          {ti > 0 ? <div aria-hidden className="h-px bg-(--a-hair)" /> : null}
          <div className={COLS} style={style}>
            <span />
            {days.map((d) => {
              const ids = [...new Set(d.classes.filter((c) => c.turno === t).map((c) => c.coachId))];
              const quienes = ids.map((id) => byId.get(id)).filter((c): c is CoachView => !!c);
              return <CoachCelda key={d.date} coaches={quienes} dimmed={coach !== null && !ids.includes(coach)} />;
            })}
            {horas.map((time) => (
              <Fragment key={time}>
                <HoraCelda time={time} />
                {days.map((d) => {
                  const c = d.classes.find((x) => x.time === time);
                  return <Celda key={d.date} day={d} c={c} quien={c ? byId.get(c.coachId) : undefined} coach={coach} href={href} selected={!!c && c.id === selectedId} />;
                })}
              </Fragment>
            ))}
          </div>
        </Fragment>
      ))}
      <div aria-hidden className="h-px bg-(--a-hair) lg:hidden" />
      <p className="text-xs leading-[1.4] text-(--a-txt2) lg:hidden">Toca una clase para apartar tu lugar. El número dice cuántos lugares quedan; con punto, es el último.</p>
    </section>
  );
}
