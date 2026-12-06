'use client';

import { Check, Clock } from 'lucide-react';
import Link from 'next/link';
import { aButton } from '@/components/alumna/button';
import { ET } from '@/components/alumna/et';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { Hora } from '@/components/alumna/hora';
import { ATextLink, aTextLinkFija } from '@/components/alumna/text-link';
import type { ClassView, CoachView, DayView } from '@/lib/alumna/horario';
import { timeLabel } from '@/lib/booking/time';
import { cn } from '@/lib/utils';


/** Ya pasaron todas las clases de un turno (`todoPaso` de mas-2c.js). */
export function turnoPasado(classes: Pick<ClassView, 'state'>[]): boolean {
  return classes.length > 0 && classes.every((c) => c.state === 'paso');
}

function YaPasaron({ turno, className }: { turno: 'manana' | 'tarde'; className?: string }) {
  return (
    <p className={cn('flex items-center gap-2 px-1 text-sm text-(--a-txt2)', className)}>
      <Clock aria-hidden className="size-4 shrink-0" strokeWidth={1.6} />
      <span>{`Las clases de la ${turno === 'manana' ? 'mañana' : 'tarde'} ya pasaron.`}</span>
    </p>
  );
}

function Estado({ c, apagada }: { c: ClassView; apagada: boolean }) {
  const acento = c.state === 'ultimo' || c.state === 'mia';
  // La clase apagada baja la foto y la hora, no su estado: ese se queda en carbón al 65 % (llena un poco más oscura).
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-sm leading-5 whitespace-nowrap', apagada ? 'text-ink/65 lg:text-ink/70' : 'text-(--a-txt2)', acento && 'font-medium text-em')}>
      {c.state === 'mia' ? <Check aria-hidden className="size-3.5" strokeWidth={2} /> : null}
      {c.state === 'ultimo' ? <i aria-hidden className="size-2 rounded-full bg-em" /> : null}
      {c.label}
    </span>
  );
}

/**
 * Una clase. Celular: su tarjeta (`.cl`) con la foto, la hora, «con Mary Tere» y su estado a la derecha.
 * Computadora: un renglón (`.pc-f`) con la hora, la foto, la coach con su estado y «Reservar» (`verbo`: «Elegir» al
 * cambiar de clase, decidido por el usuario el 2026-12-05; la elegida dice «Elegida»). Es el mismo
 * marcado: en computadora el bloque de la hora se deshace (`lg:contents`) y sus piezas quedan en fila.
 */
function ClaseRow({ c, coach, href, selected, dimmed, verbo }: { c: ClassView; coach: CoachView; href: string; selected: boolean; dimmed: boolean; verbo: string }) {
  const reservable = (c.state === 'libre' || c.state === 'ultimo') && !dimmed;
  const apagada = c.state === 'llena' || c.state === 'paso' || c.state === 'cerrada';
  const body = (
    <>
      <CoachAvatar coach={coach} size="m" className={cn('lg:hidden', apagada && 'opacity-50')} />
      <span className={cn('flex min-w-0 flex-1 flex-col gap-0.5 lg:contents', apagada && 'opacity-50 lg:opacity-100')}>
        <Hora time={c.time} className={cn('lg:min-w-32', apagada && 'lg:opacity-45')} />
        <span className="truncate text-sm text-(--a-txt2) lg:hidden">con {coach.short}</span>
      </span>
      <CoachAvatar coach={coach} size="s" className={cn('hidden lg:grid', apagada && 'opacity-45')} />
      <span className="hidden min-w-0 flex-1 flex-col gap-1.5 lg:flex">
        <b className={cn('truncate font-medium', apagada && 'opacity-45')}>con {coach.short}</b>
        <Estado c={c} apagada={apagada} />
      </span>
      <span className="shrink-0 lg:hidden">
        <Estado c={c} apagada={apagada} />
      </span>
      {reservable ? (
        <span aria-hidden className={cn(aButton({ variant: selected ? 'primary' : 'outline', size: 'sm' }), 'hidden min-w-28 px-4 lg:inline-flex')}>
          {selected ? 'Elegida' : verbo}
        </span>
      ) : null}
    </>
  );
  const cls = cn(
    // `.tj` trae un borde transparente de 1 px: la tarjeta mide 86 de alto y el renglón de computadora 73 (74 con su línea).
    'flex items-center gap-3 rounded-[24px] border border-transparent bg-(--a-card) px-4 py-2.5 shadow-(--a-card-shadow)',
    'lg:min-h-[73px] lg:gap-4 lg:rounded-none lg:border-0 lg:bg-transparent lg:px-0 lg:shadow-none lg:not-first:min-h-[74px] lg:not-first:border-t lg:not-first:border-(--a-hair)',
    dimmed && 'max-lg:hidden lg:opacity-[.26]',
    selected && 'lg:-mx-3 lg:rounded-[16px] lg:border-transparent lg:px-3 lg:shadow-[inset_0_0_0_1.5px_var(--ink)] lg:[&+*]:border-transparent',
  );
  if (!reservable) return <div className={cls}>{body}</div>;
  return (
    <Link
      href={href}
      aria-label={`${timeLabel(c.time)} con ${coach.short}, ${c.label}. ${verbo}`}
      className={cn(cls, 'outline-none transition-transform duration-300 ease-(--a-ease) hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-ink lg:hover:translate-y-0 motion-reduce:transition-none')}
    >
      {body}
    </Link>
  );
}

type Props = {
  day: DayView;
  coaches: CoachView[];
  coach: string | null;
  href: (classId: string) => string;
  selectedId?: string;
  /** «Reservar», o «Elegir» al cambiar de clase (2026-12-05). */
  verbo?: string;
  /** Quita el filtro de coach. */
  onVerTodas: () => void;
};

/**
 * Las clases de un día, por turno (`.turno` y `.pc-l`). Con filtro de coach: en celular solo las suyas (lectura 30),
 * con «Ver todas» a la altura del primer turno; en computadora las demás se atenúan. Un turno que ya pasó completo es un
 * renglón (tarea 23); en celular se cuenta con las que se ven.
 */
export function DayList({ day, coaches, coach, href, selectedId, verbo = 'Reservar', onVerTodas }: Props) {
  const byId = new Map(coaches.map((c) => [c.id, c]));
  const suyas = (classes: ClassView[]) => (coach ? classes.filter((c) => c.coachId === coach || c.state === 'mia') : classes);
  const turnos = (['manana', 'tarde'] as const).map((t) => ({ t, classes: day.classes.filter((c) => c.turno === t) })).filter((x) => x.classes.length > 0);
  const quien = coach ? byId.get(coach) : undefined;
  const primeroCel = turnos.findIndex(({ classes }) => suyas(classes).length > 0);
  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      {quien && primeroCel < 0 ? (
        <div className="flex flex-col items-center gap-3 px-3 pt-10 pb-2 text-center lg:hidden">
          <p className="text-(--a-txt2) [text-wrap:balance]">
            <b className="font-medium text-ink">{`${quien.short} no da clase este día.`}</b> Arriba se apagan los días en que no da clase.
          </p>
          <ATextLink onClick={onVerTodas} className={aTextLinkFija + ' text-sm'}>
            Ver todas
          </ATextLink>
        </div>
      ) : null}
      {turnos.map(({ t, classes }, i) => {
        const cel = suyas(classes);
        const pasoPc = turnoPasado(classes);
        const pasoCel = turnoPasado(cel);
        return (
          <section key={t} aria-labelledby={`turno-${t}`} className={cn('flex flex-col gap-3', cel.length === 0 && 'max-lg:hidden')}>
            <div className="flex items-center justify-between gap-3">
              <p id={`turno-${t}`} className={ET}>
                {t === 'manana' ? 'Mañana' : 'Tarde'}
              </p>
              {coach && i === primeroCel ? (
                <ATextLink onClick={onVerTodas} className={aTextLinkFija + ' text-sm lg:hidden'}>
                  Ver todas
                </ATextLink>
              ) : null}
            </div>
            {pasoCel ? <YaPasaron turno={t} className="lg:hidden" /> : null}
            {pasoPc ? <YaPasaron turno={t} className="max-lg:hidden" /> : null}
            {pasoCel && pasoPc ? null : (
              <div className={cn('flex flex-col gap-3 lg:gap-0 lg:rounded-[24px] lg:border lg:border-transparent lg:bg-(--a-card) lg:px-5 lg:py-1.5 lg:shadow-(--a-card-shadow)', pasoCel && 'max-lg:hidden', pasoPc && 'lg:hidden')}>
                {classes.map((c) => {
                  const q = byId.get(c.coachId);
                  if (!q) return null;
                  return <ClaseRow key={c.id} c={c} coach={q} href={href(c.id)} selected={c.id === selectedId} dimmed={!!coach && c.coachId !== coach && c.state !== 'mia'} verbo={verbo} />;
                })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
