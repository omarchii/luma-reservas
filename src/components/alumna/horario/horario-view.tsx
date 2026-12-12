'use client';

import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, type ReactNode } from 'react';
import { saveScheduleViewAction } from '@/app/alumna/_acciones/horario';
import { CampanaPc } from '@/components/alumna/avisos/campana';
import { aButton } from '@/components/alumna/button';
import { ET } from '@/components/alumna/et';
import { DIAS, MESES } from '@/lib/alumna/fechas';
import type { DayView, Horario } from '@/lib/alumna/horario';
import type { ScheduleView } from '@/lib/alumna/preferencias';
import { weekdayOf } from '@/lib/booking/time';
import { cn } from '@/lib/utils';
import { CoachCaritas, CoachViendo } from './coach-filter';
import { DayList } from './day-list';
import { DayStrip } from './day-strip';
import { useHorarioParam } from './params';
import { semanas, type Semana } from './semanas';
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
  /** La clase llena se toca y abre su lista de espera (2e-espera). Sin cuenta, no; en «cambiar de clase» (2d), tampoco. */
  listaDeEspera?: boolean;
  /** Cambiar de clase (tarea 14 del 2d): tocar una clase lleva a `${claseHref}<id de la clase>` en lugar de Elegir lugar. */
  claseHref?: string;
  /**
   * El aviso del lugar liberado que flota (`OfertaFlota`, D-63). Va en el grupo de la derecha del renglón del título: en
   * computadora es parte del renglón y se va con él al bajar la página (4c, 5 y 6); en celular y tableta va fijo a la
   * pantalla. Solo con cuenta (con cuenta siempre hay vista elegida).
   */
  aviso?: ReactNode;
};

/**
 * El renglón del título (4c, 5 y 7). En computadora el título no se encoge y el grupo de la derecha ocupa el resto, para
 * que el aviso que flota se coloque contra la campana (`OfertaFlota`). Es contenedor (`@container`): el aviso mide su
 * tope con el ancho de la columna (`cqw`). `data-apaga-con-aviso` (alumna.css): mientras está el aviso se apaga, en
 * celular y tableta, el título con su etiqueta (`flota`) y los botones de vista (`flota-cel`); en computadora, solo el
 * título y solo si el aviso no cabe junto a él.
 */
const RENGLON = '@container flex items-end justify-between gap-3 lg:gap-4';
const TITULO = 'flex min-w-0 flex-col gap-2 lg:flex-none';
const GRUPO = 'relative flex shrink-0 items-center gap-3 lg:min-w-0 lg:flex-1 lg:basis-0 lg:justify-end';

function Flechas({ semana, pagina, total, onChange }: { semana: Semana; pagina: number; total: number; onChange: (n: number) => void }) {
  const anterior = useRef<HTMLButtonElement>(null);
  const siguiente = useRef<HTMLButtonElement>(null);
  const tocada = useRef<-1 | 1 | null>(null);
  // La flecha tocada se apaga al llegar al borde: con la página ya pintada, el foco pasa a la otra y no cae al body.
  useEffect(() => {
    const dir = tocada.current;
    tocada.current = null;
    if (dir === null) return;
    const tocadaBtn = dir < 0 ? anterior.current : siguiente.current;
    if (tocadaBtn?.disabled) (dir < 0 ? siguiente : anterior).current?.focus();
  }, [pagina]);
  const ir = (dir: -1 | 1) => {
    tocada.current = dir;
    onChange(pagina + dir);
  };
  const flecha = (dir: -1 | 1) => (
    <button
      ref={dir < 0 ? anterior : siguiente}
      type="button"
      aria-label={dir < 0 ? 'Los 7 días anteriores' : 'Los 7 días que siguen'}
      disabled={dir < 0 ? pagina === 0 : pagina >= total - 1}
      onClick={() => ir(dir)}
      className="grid size-11 place-items-center rounded-full bg-(--a-card) outline-none focus-visible:ring-2 focus-visible:ring-ink disabled:opacity-35"
    >
      {dir < 0 ? <ChevronLeft aria-hidden className="size-[18px]" strokeWidth={1.8} /> : <ChevronRight aria-hidden className="size-[18px]" strokeWidth={1.8} />}
    </button>
  );
  return (
    <div className="flex items-center justify-between gap-3 lg:justify-start lg:gap-4">
      {flecha(-1)}
      <b aria-live="polite" className="font-medium">
        {semana.nombre}
      </b>
      {flecha(1)}
    </div>
  );
}

/** El horario (spec, sección 5): Día o Semana, el día elegido y el filtro de coach, todo en la dirección. */
export function HorarioView({ horario, cuenta, vista: inicial, dia, selectedId, level, listaDeEspera, claseHref, aviso }: Props) {
  const [vistaParam, setVista] = useHorarioParam('vista');
  const [diaParam, setDia] = useHorarioParam('dia');
  const [coachParam, setCoach] = useHorarioParam('coach');
  // Antes del `if (!day)`: un hook después de un `return` rompe react-hooks/rules-of-hooks.
  const [semanaParam, setSemana] = useHorarioParam('semana');
  const paginas = semanas(horario);
  const base = paginas.findIndex((s) => s.cols.some((c) => c.date === (diaParam ?? dia ?? horario.today)));
  const pagina = Math.min(Math.max(semanaParam !== null ? Math.trunc(Number(semanaParam)) || 0 : Math.max(base, 0), 0), Math.max(paginas.length - 1, 0));
  const semana = paginas[pagina];
  // Un `?coach=` que no es de ninguna coach del horario se ignora: no atenúa nada.
  const coach = horario.coaches.some((c) => c.id === coachParam) ? coachParam : null;
  const vista: ScheduleView | null = vistaParam === 'dia' || vistaParam === 'semana' ? vistaParam : inicial;
  const day: DayView | undefined = horario.days.find((d) => d.date === (diaParam ?? dia)) ?? horario.days[0];
  const H = level === 1 ? 'h1' : 'h2';
  // El título del caso vacío va un nivel debajo del de la página.
  const H2 = level === 1 ? 'h2' : 'h3';

  if (!day) {
    // Sin clases se queda el renglón del mes y «Hoy, …» arriba, como con clases (`dayParts`, que no se importa aquí: lee la base).
    const [y, m, d] = horario.today.split('-').map(Number);
    const mes = `${MESES[m - 1].charAt(0).toUpperCase()}${MESES[m - 1].slice(1)} ${y}`;
    return (
      <div className="flex flex-col gap-3">
        <div data-titulo-horario className={RENGLON}>
          <div data-apaga-con-aviso="flota" className={TITULO}>
            {/* También en computadora: sin clases no hay rango («4 – 10 DIC»), pero el renglón se queda y el título no brinca. */}
            <p className={ET}>{mes}</p>
            <H className="font-heading text-[27px] leading-[1.1] tracking-[-0.025em]">
              <span className="lg:hidden">{`Hoy, ${DIAS[weekdayOf(horario.today)]} ${d}`}</span>
              <span className="hidden lg:inline">Horario</span>
            </H>
          </div>
          <div className={GRUPO}>
            {cuenta ? <CampanaPc /> : null}
            {aviso}
          </div>
        </div>
        <div className="flex flex-col items-center gap-3 px-3 pt-10 pb-2 text-center">
          <span aria-hidden className="grid size-11 place-items-center rounded-full bg-(--a-card)">
            <Calendar className="size-5" strokeWidth={1.6} />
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
    // La semana abre en la página del día elegido (o de hoy), no en la que se quedó antes.
    setSemana(null);
    setVista(v);
    if (cuenta) void saveScheduleViewAction(v).catch(() => undefined);
  };
  const href = (classId: string) => {
    const q = coach ? `?coach=${encodeURIComponent(coach)}` : '';
    if (claseHref) return `${claseHref}${classId}${q}`;
    const destino = `/clase/${classId}${q}`;
    return cuenta ? destino : `/entrar?volver=${encodeURIComponent(destino)}`;
  };

  const titulo = (v: ScheduleView, conAviso = false) => {
    const t = v === 'semana' && semana ? { eyebrow: semana.eyebrow, title: semana.titulo, rango: semana.rango } : { eyebrow: day.month, title: day.title, rango: horario.range };
    return (
      <div data-titulo-horario className={RENGLON}>
        <div data-apaga-con-aviso="flota" className={TITULO}>
          <p className={ET}>
            <span className="lg:hidden">{t.eyebrow}</span>
            <span className="hidden lg:inline">{t.rango}</span>
          </p>
          <H className={cn('font-heading text-[27px] leading-[1.1] tracking-[-0.025em]', level === 2 && 'lg:text-[28px] lg:tracking-normal')}>
            <span className="lg:hidden">{t.title}</span>
            <span className="hidden lg:inline">Horario</span>
          </H>
        </div>
        <div className={cn(GRUPO, level === 2 && 'lg:gap-5')}>
          <CoachCaritas coaches={horario.coaches} />
          <ViewToggle value={v} onChange={cambiar} data-apaga-con-aviso="flota-cel" />
          {/* La campana al final, después de «Por día / Semana» (`ponCamp` del diseño). Sin cuenta no hay avisos. */}
          {cuenta ? <CampanaPc /> : null}
          {conAviso ? aviso : null}
        </div>
      </div>
    );
  };
  // Los días en que la coach elegida no da clase se apagan en la tira.
  const apagados = new Set(coach ? horario.days.filter((d) => !d.classes.some((c) => c.coachId === coach)).map((d) => d.date) : []);
  // Al elegir un día, la semana vuelve a abrir en la página de ese día.
  const elegirDia = (d: string) => {
    setSemana(null);
    setDia(d);
  };
  const tira = <DayStrip days={horario.days} selected={day.date} onSelect={elegirDia} apagados={apagados} />;
  // La lista de espera (2e-espera): solo con cuenta, y no donde la apaga quien pinta el horario. En «cambiar de clase»
  // (con `claseHref`) nunca: la clase llena no se toca ni dice «Lista de espera».
  const conLista = cuenta && !claseHref && (listaDeEspera ?? true);
  // Al cambiar de clase no reserva: elige (decidido por el usuario el 2026-12-05).
  const verbo = claseHref ? 'Elegir' : 'Reservar';
  const lista = <DayList day={day} coaches={horario.coaches} coach={coach} href={href} selectedId={selectedId} verbo={verbo} onVerTodas={() => setCoach(null)} lista={conLista} />;

  // En computadora las flechas van antes del renglón «Solo las clases de…» (`s.nav + viendo` de mas-2c.js).
  const flechas = semana ? <Flechas semana={semana} pagina={pagina} total={paginas.length} onChange={(n) => setSemana(String(n))} /> : null;
  const cuadro = semana ? <WeekGrid semana={semana} coaches={horario.coaches} coach={coach} href={href} selectedId={selectedId} verbo={verbo} abreDias={horario.abreDias} lista={conLista} /> : null;

  if (vista) {
    return (
      <div className="flex flex-col gap-4 lg:gap-6">
        {titulo(vista, true)}
        {vista === 'dia' ? (
          <>
            {tira}
            <CoachViendo coaches={horario.coaches} />
            {lista}
          </>
        ) : (
          <>
            {flechas}
            <CoachViendo coaches={horario.coaches} />
            {cuadro}
          </>
        )}
      </div>
    );
  }
  // Sin cuenta y sin elección: por día en celular y por semana en computadora.
  return (
    <>
      <div className="flex flex-col gap-4 lg:hidden">
        {titulo('dia')}
        {tira}
        <CoachViendo coaches={horario.coaches} />
        {lista}
      </div>
      <div className="hidden flex-col gap-6 lg:flex">
        {titulo('semana')}
        {flechas}
        <CoachViendo coaches={horario.coaches} />
        {cuadro}
      </div>
    </>
  );
}
