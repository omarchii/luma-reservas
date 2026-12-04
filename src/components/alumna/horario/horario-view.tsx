'use client';

import { CalendarDays } from 'lucide-react';
import Link from 'next/link';
import { saveScheduleViewAction } from '@/app/alumna/_acciones/horario';
import { aButton } from '@/components/alumna/button';
import { ET } from '@/components/alumna/et';
import type { DayView, Horario } from '@/lib/alumna/horario';
import type { ScheduleView } from '@/lib/alumna/preferencias';
import { cn } from '@/lib/utils';
import { CoachCaritas, CoachViendo } from './coach-filter';
import { DayList } from './day-list';
import { DayStrip } from './day-strip';
import { useHorarioParam } from './params';
import { ViewToggle } from './view-toggle';
import { WeekGrid } from './week-grid';

type Props = {
  horario: Horario;
  /** Con cuenta, tocar una clase lleva a Elegir lugar; sin cuenta, a Entrar y de ahí a esa clase. */
  cuenta: boolean;
  /** Con qué vista abre si la dirección no dice otra. null: por día en celular y por semana en computadora (lectura 2). */
  vista: ScheduleView | null;
  /** El día que abre si la dirección no dice otro (Elegir lugar abre en el día de su clase). */
  dia?: string;
  /** La clase abierta en Elegir lugar: va marcada. */
  selectedId?: string;
  /** Con cuenta el título es h1; dentro de la vitrina (sin cuenta), h2. */
  level: 1 | 2;
};


/** El horario (spec, sección 5): Día o Semana, el día elegido y el filtro de coach, todo en la dirección. */
export function HorarioView({ horario, cuenta, vista: inicial, dia, selectedId, level }: Props) {
  const [vistaParam, setVista] = useHorarioParam('vista');
  const [diaParam, setDia] = useHorarioParam('dia');
  const [coachParam] = useHorarioParam('coach');
  // Un `?coach=` que no es de ninguna coach del horario se ignora: no atenúa nada.
  const coach = horario.coaches.some((c) => c.id === coachParam) ? coachParam : null;
  const vista: ScheduleView | null = vistaParam === 'dia' || vistaParam === 'semana' ? vistaParam : inicial;
  const day: DayView | undefined = horario.days.find((d) => d.date === (diaParam ?? dia)) ?? horario.days[0];
  const H = level === 1 ? 'h1' : 'h2';
  // El título del caso vacío va un nivel debajo del de la página.
  const H2 = level === 1 ? 'h2' : 'h3';

  if (!day) {
    return (
      <div className="flex flex-col gap-3">
        <H className="font-heading text-[27px] leading-[1.1] tracking-[-0.025em]">Horario</H>
        <div className="flex flex-col items-center gap-3 px-3 pt-10 pb-2 text-center">
          <span aria-hidden className="grid size-11 place-items-center rounded-full bg-(--a-card)">
            <CalendarDays className="size-5" strokeWidth={1.6} />
          </span>
          <H2 className="font-heading text-xl leading-6">Todavía no hay clases en el horario</H2>
          <p className="text-(--a-txt2) [text-wrap:balance]">{cuenta ? 'El estudio las publica pronto. Date una vuelta más tarde o escríbenos.' : 'El estudio las publica pronto. Date una vuelta más tarde.'}</p>
          {/* «Escríbenos» es de la cuenta: la pantalla la pone el 2f (/cuenta/escribenos). */}
          {cuenta ? (
            <Link href="/cuenta/escribenos" className={aButton({ variant: 'outline', size: 'sm' })}>
              Escríbenos
            </Link>
          ) : null}
        </div>
      </div>
    );
  }

  const cambiar = (v: ScheduleView) => {
    setVista(v);
    if (cuenta) void saveScheduleViewAction(v).catch(() => undefined);
  };
  const href = (classId: string) => {
    const destino = `/clase/${classId}${coach ? `?coach=${encodeURIComponent(coach)}` : ''}`;
    return cuenta ? destino : `/entrar?volver=${encodeURIComponent(destino)}`;
  };

  const titulo = (v: ScheduleView) => {
    const t = v === 'semana' ? horario.week : { eyebrow: day.month, title: day.title };
    return (
      <div className="flex items-end justify-between gap-3 lg:gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <p className={ET}>
            <span className="lg:hidden">{t.eyebrow}</span>
            <span className="hidden lg:inline">{horario.range}</span>
          </p>
          <H className={cn('font-heading text-[27px] leading-[1.1] tracking-[-0.025em]', level === 2 && 'lg:text-[28px] lg:tracking-normal')}>
            <span className="lg:hidden">{t.title}</span>
            <span className="hidden lg:inline">Horario</span>
          </H>
        </div>
        <div className={cn('flex shrink-0 items-center gap-3', level === 2 && 'lg:gap-5')}>
          <CoachCaritas coaches={horario.coaches} />
          <ViewToggle value={v} onChange={cambiar} />
        </div>
      </div>
    );
  };
  const porDia = (
    <>
      <DayStrip days={horario.days} selected={day.date} onSelect={setDia} />
      <DayList day={day} coaches={horario.coaches} coach={coach} href={href} selectedId={selectedId} />
    </>
  );
  const porSemana = <WeekGrid horario={horario} coach={coach} href={href} selectedId={selectedId} />;

  if (vista) {
    return (
      <div className="flex flex-col gap-4 lg:gap-6">
        {titulo(vista)}
        <CoachViendo coaches={horario.coaches} />
        {vista === 'dia' ? porDia : porSemana}
      </div>
    );
  }
  // Sin cuenta y sin elección: por día en celular y por semana en computadora.
  return (
    <>
      <div className="flex flex-col gap-4 lg:hidden">
        {titulo('dia')}
        <CoachViendo coaches={horario.coaches} />
        {porDia}
      </div>
      <div className="hidden flex-col gap-6 lg:flex">
        {titulo('semana')}
        <CoachViendo coaches={horario.coaches} />
        {porSemana}
      </div>
    </>
  );
}
