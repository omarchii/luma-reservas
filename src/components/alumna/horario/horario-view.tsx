'use client';

import { saveScheduleViewAction } from '@/app/alumna/_acciones/horario';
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

const ET = 'text-xs leading-[18px] font-semibold tracking-[.2em] text-(--a-txt2) uppercase';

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

  if (!day) {
    return (
      <div className="flex flex-col gap-3">
        <H className="font-heading text-[27px] leading-[1.1] tracking-[-0.025em]">Horario</H>
        <p className="text-(--a-txt2)">Por ahora no hay clases en el horario. Vuelve pronto.</p>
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
