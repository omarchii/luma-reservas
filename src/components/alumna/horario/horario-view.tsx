'use client';

import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { saveScheduleViewAction } from '@/app/alumna/_acciones/horario';
import { CampanaPc } from '@/components/alumna/avisos/campana';
import { aButton } from '@/components/alumna/button';
import { ET } from '@/components/alumna/et';
import { aTextLink } from '@/components/alumna/text-link';
import { DIAS, MESES } from '@/lib/alumna/fechas';
import type { DayView, Horario } from '@/lib/alumna/horario';
import type { ScheduleView } from '@/lib/alumna/preferencias';
import { weekdayOf } from '@/lib/booking/time';
import { capitalizar } from '@/lib/text';
import { cn } from '@/lib/utils';
import { CoachCaritas, CoachViendo } from './coach-filter';
import { DayList } from './day-list';
import { DayStrip } from './day-strip';
import { useHorarioParam } from './params';
import { semanas, type Semana } from './semanas';
import { esTiraLarga, verHoy } from './tira';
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
 * El renglón del título (4c, 5 y 7). En computadora el título no se encoge; a la derecha van las caritas y, en su propia
 * caja, la vista y la campana, contra la que se coloca el aviso que flota (`OfertaFlota`). Es contenedor
 * (`@container`): el aviso mide su tope con el ancho de la columna (`cqw`). `data-apaga-con-aviso` (alumna.css): mientras
 * está el aviso se apaga, en celular y tableta, el título con su etiqueta (`flota-cel` en el título, `flota` en la etiqueta)
 * y los botones de vista (`flota-cel`), que además no responden al toque; en computadora, solo la etiqueta de la semana
 * (`flota`) y solo si el aviso no cabe junto a ella: «Horario» se queda a la vista (4c, sexta página, grupo 7). Si el aviso
 * pisa las caritas (con la letra al 150 %, a 1440), se apagan (`data-pisa-caritas`, alumna.css).
 */
const RENGLON = '@container flex items-end justify-between gap-3 lg:gap-4';
const TITULO = 'flex min-w-0 flex-col gap-2 lg:flex-none';
const GRUPO = 'relative flex shrink-0 items-center gap-3 lg:justify-end';
/** La vista, la campana y el aviso que flota: el aviso se centra en esta caja y se pone a 16 de la campana. */
const BOTONES = 'relative flex shrink-0 items-center gap-3';
/**
 * Si no cabe todo en un renglón (con la letra al 150 %, a 1024 y 1280; 4c, quinta página, grupo 2, corregido por el
 * usuario el 2026-12-11): dos renglones. Arriba la etiqueta («30 NOV – 7 DIC»), la vista y la campana; abajo «Horario» a la
 * izquierda y las caritas a la derecha, del mismo tamaño y con el mismo encimado. El título es `subgrid`: sus dos piezas
 * caen cada una en su renglón y él sigue siendo una sola caja (la que mide el aviso que flota para saber si la tapa).
 */
const RENGLON_DOS = 'lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-y-2';
const TITULO_DOS = 'lg:row-span-2 lg:grid lg:grid-rows-subgrid lg:justify-self-start';
const GRUPO_DOS = 'lg:contents';
const CARITAS_DOS = 'lg:col-start-2 lg:row-start-2 lg:justify-self-end';
const BOTONES_DOS = 'lg:col-start-2 lg:row-start-1 lg:justify-self-end';
/**
 * Los botones de vista no responden al toque mientras está el aviso del lugar liberado (celular y tableta, 2026-12-12), ni
 * al teclado (`invisible`: ya están en 0; cambia al terminar de apagarse, alumna.css).
 */
const VISTA_QUIETA = 'max-lg:[:root:has([data-aviso-oferta]:not([data-saliendo]))_&]:pointer-events-none max-lg:[:root:has([data-aviso-oferta]:not([data-saliendo]))_&]:invisible';

/**
 * ¿El aviso que flota pisa las caritas? Se mide dónde quedó cada uno (no el ancho de la ventana): con la letra al 150 %, a
 * 1440, el aviso va en el mismo renglón que ellas y las tapa (4c, sexta página, grupo 7, `i-150-1440`); en dos renglones
 * van debajo de él y no. Se vuelve a medir cuando el aviso llega o se va y cuando algo cambia de tamaño.
 */
function usePisaCaritas(renglon: RefObject<HTMLDivElement | null>, caritas: RefObject<HTMLDivElement | null>): boolean {
  const [pisa, setPisa] = useState(false);
  useLayoutEffect(() => {
    const [r, c] = [renglon.current, caritas.current];
    if (!r || !c) return;
    const mira = new ResizeObserver(() => medir());
    let aviso: Element | null = null;
    function medir() {
      const a = r!.querySelector('[data-aviso-oferta]');
      if (a !== aviso) {
        if (aviso) mira.unobserve(aviso);
        if (a) mira.observe(a);
        aviso = a;
      }
      const q = c!.getBoundingClientRect();
      const b = a?.getBoundingClientRect();
      setPisa(!!b && q.width > 0 && b.left < q.right && b.right > q.left && b.top < q.bottom && b.bottom > q.top);
    }
    medir();
    mira.observe(r);
    mira.observe(c);
    const cambia = new MutationObserver(medir);
    cambia.observe(r, { childList: true, subtree: true });
    return () => {
      mira.disconnect();
      cambia.disconnect();
    };
  }, [renglon, caritas]);
  return pisa;
}

/** El ancho de lo que se ve de un texto (sin lo escondido): lo que pide aunque su caja mida otra cosa. */
function anchoDeTexto(e: Element): number {
  const r = document.createRange();
  r.selectNodeContents(e);
  return r.getBoundingClientRect().width;
}

/**
 * ¿Va en dos renglones? Se mide lo que pide cada pieza (no el ancho de la ventana): el título, las caritas, la vista con la
 * campana y los huecos de entre ellas, contra lo que mide el renglón. Las medidas no cambian con la forma, así que no
 * brinca de una a otra. Sin caritas (celular, tableta), nunca.
 *
 * Con la tira larga (D1), «Hoy» va antes de las caritas en computadora y no cuenta para elegir la forma: solo se pone si
 * cabe en un renglón con todo lo demás (`hoyCabe`); en dos renglones, nunca (provisional: sin dibujo con la letra al
 * 150 %). Su ancho no cambia al ponerlo o quitarlo (fuera, va encima y escondido), así que tampoco brinca.
 */
function useDosRenglones(
  refs: Record<'renglon' | 'titulo' | 'grupo' | 'caritas' | 'botones', RefObject<HTMLDivElement | null>> & { hoy: RefObject<HTMLSpanElement | null> },
  conHoy: boolean,
): { dos: boolean; hoyCabe: boolean } {
  const [dos, setDos] = useState(false);
  const [hoyCabe, setHoyCabe] = useState(false);
  useLayoutEffect(() => {
    const [renglon, titulo, grupo, caritas, botones] = [refs.renglon.current, refs.titulo.current, refs.grupo.current, refs.caritas.current, refs.botones.current];
    if (!renglon || !titulo || !grupo || !caritas || !botones) return;
    const hoy = conHoy ? refs.hoy.current : null;
    const medir = () => {
      const c = caritas.getBoundingClientRect().width;
      if (c === 0) {
        setHoyCabe(false);
        return setDos(false);
      }
      const t = Math.max(...[...titulo.children].map(anchoDeTexto));
      // Del título a las caritas, el hueco del renglón; de las caritas a la vista, el del grupo.
      const [huecoRenglon, huecoGrupo] = [renglon, grupo].map((e) => parseFloat(getComputedStyle(e).columnGap) || 0);
      const todo = t + huecoRenglon + c + huecoGrupo + botones.getBoundingClientRect().width;
      const enDos = todo > renglon.clientWidth + 0.5;
      setDos(enDos);
      // «Hoy» pide su ancho, el hueco del grupo y su margen (el que deja 16 hasta las caritas).
      const pideHoy = hoy ? hoy.getBoundingClientRect().width + huecoGrupo + (parseFloat(getComputedStyle(hoy).marginRight) || 0) : 0;
      setHoyCabe(!!hoy && !enDos && todo + pideHoy <= renglon.clientWidth + 0.5);
    };
    medir();
    const mira = new ResizeObserver(medir);
    for (const e of [renglon, caritas, botones, ...titulo.children, ...(hoy ? [hoy] : [])]) mira.observe(e);
    return () => mira.disconnect();
  }, [refs.renglon, refs.titulo, refs.grupo, refs.caritas, refs.botones, refs.hoy, conHoy]);
  return { dos, hoyCabe };
}

/**
 * «Hoy» no responde al toque ni al teclado mientras está apagado por el aviso del lugar liberado, como la fecha a cuyo lado
 * va (`flota`; provisional, sin dibujo): en celular y tableta siempre que está el aviso; en computadora si el aviso tapa la
 * etiqueta (`data-tapa`).
 */
const HOY_QUIETO = cn(
  VISTA_QUIETA,
  'lg:[:root:has([data-aviso-oferta][data-tapa]:not([data-saliendo]))_&]:pointer-events-none lg:[:root:has([data-aviso-oferta][data-tapa]:not([data-saliendo]))_&]:invisible',
);

/** La tira larga (D1), lo que el renglón del título necesita de ella: el mes de lo que se ve y «Hoy». */
type TiraTitulo = { mes: string; conHoy: boolean; onHoy: () => void };

/**
 * «Hoy» (`c-tx a6-hoy` del dibujo, con la liga de la app: sin raya, D-61): la flecha en tierra a 6 de la palabra, 14 px en
 * 44 de alto. Aparece y se va con opacidad (200 ms); escondido (`invisible`) no se enfoca ni lo lee el lector.
 */
function BotonHoy({ tira, className }: { tira: TiraTitulo; className?: string }) {
  return (
    <button
      type="button"
      data-tira-hoy
      onClick={tira.onHoy}
      className={cn(
        aTextLink,
        'shrink-0 gap-1.5 leading-[21px] whitespace-nowrap tracking-normal normal-case transition-[opacity,visibility] duration-200 ease-ui motion-reduce:transition-none',
        !tira.conHoy && 'invisible opacity-0',
        className,
      )}
    >
      <ChevronLeft aria-hidden className="size-[18px] text-em" strokeWidth={1.8} />
      <span>Hoy</span>
    </button>
  );
}

type TituloProps = {
  t: { eyebrow: string; title: string; rango: string };
  level: 1 | 2;
  H: 'h1' | 'h2';
  coaches: Horario['coaches'];
  v: ScheduleView;
  onCambiar: (v: ScheduleView) => void;
  cuenta: boolean;
  aviso?: ReactNode;
  /** Por día con la tira larga (D1): el mes de lo que se ve en lugar del renglón de siempre, y «Hoy». */
  tira?: TiraTitulo;
};

/**
 * El renglón del título con su etiqueta, las caritas, la vista y la campana (y el aviso que flota, si va).
 * Con la tira larga (D1; `cal6` del bloque 6), la etiqueta dice el mes de lo que se ve, en celular con «Hoy» a su lado
 * (`a6-mes`: 12 de hueco, 28 de alto) y en computadora en lugar del rango, con «Hoy» antes de las caritas (`a6-tit`). En
 * tableta (sin dibujo) se queda como siempre: el mes del día elegido, sin «Hoy».
 */
function RenglonTitulo({ t, level, H, coaches, v, onCambiar, cuenta, aviso, tira }: TituloProps) {
  const renglon = useRef<HTMLDivElement>(null);
  const titulo = useRef<HTMLDivElement>(null);
  const grupo = useRef<HTMLDivElement>(null);
  const caritas = useRef<HTMLDivElement>(null);
  const botones = useRef<HTMLDivElement>(null);
  const hoy = useRef<HTMLSpanElement>(null);
  const { dos, hoyCabe } = useDosRenglones({ renglon, titulo, grupo, caritas, botones, hoy }, !!tira);
  const pisa = usePisaCaritas(renglon, caritas);
  return (
    <div ref={renglon} data-titulo-horario data-dos-renglones={dos || undefined} data-pisa-caritas={pisa || undefined} className={cn(RENGLON, dos && RENGLON_DOS)}>
      <div ref={titulo} data-apaga-con-aviso="flota-cel" className={cn(TITULO, dos && TITULO_DOS)}>
        {tira ? (
          <p data-apaga-con-aviso="flota" className={cn(ET, 'max-[599px]:flex max-[599px]:min-h-7 max-[599px]:items-center max-[599px]:gap-3', dos && 'lg:self-end')}>
            <span data-mes-visible className="min-[600px]:max-lg:hidden">
              {tira.mes}
            </span>
            <span className="hidden min-[600px]:max-lg:inline">{t.eyebrow}</span>
            {/* En celular «Hoy» va junto al mes, sin empujar el renglón (`a6-hoy`: 44 de alto, −10 arriba y abajo). */}
            <BotonHoy tira={tira} className={cn('-my-2.5 min-[600px]:hidden', HOY_QUIETO)} />
          </p>
        ) : (
          <p data-apaga-con-aviso="flota" className={cn(ET, dos && 'lg:self-end')}>
            <span className="lg:hidden">{t.eyebrow}</span>
            <span className="hidden lg:inline">{t.rango}</span>
          </p>
        )}
        <H className={cn('font-heading text-[27px] leading-[1.1] tracking-[-0.025em]', level === 2 && 'lg:text-[28px] lg:tracking-normal', dos && 'lg:self-center')}>
          <span className="lg:hidden">{t.title}</span>
          <span className="hidden lg:inline">Horario</span>
        </H>
      </div>
      <div ref={grupo} className={cn(GRUPO, level === 2 && 'lg:gap-5', dos && GRUPO_DOS)}>
        {tira ? (
          // En computadora «Hoy» va antes de las caritas (`a6-tit`), solo si cabe en un renglón (`hoyCabe`). Se apaga con
          // el aviso como la etiqueta (`flota`).
          // De «Hoy» a las caritas, 16 (`a6-tit`: `gap: 10px 16px`): el margen suma o resta al hueco del grupo (12; 20 en la
          // vitrina) solo de este lado.
          <span ref={hoy} data-apaga-con-aviso="flota" className={cn('hidden lg:inline-flex', level === 2 ? 'lg:-mr-1' : 'lg:mr-1', HOY_QUIETO, !hoyCabe && 'lg:pointer-events-none lg:invisible lg:absolute')}>
            <BotonHoy tira={tira} />
          </span>
        ) : null}
        <CoachCaritas ref={caritas} coaches={coaches} className={cn(dos && CARITAS_DOS)} />
        <div ref={botones} className={cn(BOTONES, level === 2 && 'lg:gap-5', dos && BOTONES_DOS)}>
          <ViewToggle value={v} onChange={onCambiar} data-apaga-con-aviso="flota-cel" className={VISTA_QUIETA} />
          {/* La campana al final, después de «Por día / Semana» (`ponCamp` del diseño). Sin cuenta no hay avisos. */}
          {cuenta ? <CampanaPc /> : null}
          {aviso}
        </div>
      </div>
    </div>
  );
}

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
  // La tira con más de 7 días (D1): el mes de lo que se ve, si se deslizó lejos y las veces que «Hoy» pidió volver.
  const [mesTira, setMesTira] = useState<string | null>(null);
  const [lejos, setLejos] = useState(false);
  const [vuelta, setVuelta] = useState(0);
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
    const mes = `${capitalizar(MESES[m - 1])} ${y}`;
    return (
      <div className="flex flex-col gap-3">
        <div data-titulo-horario className={RENGLON}>
          <div data-apaga-con-aviso="flota-cel" className={TITULO}>
            {/* También en computadora: sin clases no hay rango («4 – 10 DIC»), pero el renglón se queda y el título no brinca. */}
            <p data-apaga-con-aviso="flota" className={ET}>
              {mes}
            </p>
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

  // Los días en que la coach elegida no da clase se apagan en la tira.
  const apagados = new Set(coach ? horario.days.filter((d) => !d.classes.some((c) => c.coachId === coach)).map((d) => d.date) : []);
  // Al elegir un día, la semana vuelve a abrir en la página de ese día.
  const elegirDia = (d: string) => {
    setSemana(null);
    setDia(d);
  };
  // Con más de 7 días (spec 10, D-53; `cal6`): el mes de lo que se ve y «Hoy», que elige el primer día y regresa la tira al
  // principio. Con 7 o menos, nada de esto: la tira y el título son los de siempre.
  const primero = horario.days[0];
  const tiraTitulo: TiraTitulo | undefined = esTiraLarga(horario.days.length)
    ? {
        mes: mesTira ?? day.month,
        conHoy: verHoy({ elegidoEsElPrimero: day.date === primero.date, lejos }),
        onHoy: () => {
          elegirDia(primero.date);
          setVuelta((n) => n + 1);
        },
      }
    : undefined;

  const titulo = (v: ScheduleView, conAviso = false) => {
    const t = v === 'semana' && semana ? { eyebrow: semana.eyebrow, title: semana.titulo, rango: semana.rango } : { eyebrow: day.month, title: day.title, rango: horario.range };
    return <RenglonTitulo t={t} level={level} H={H} coaches={horario.coaches} v={v} onCambiar={cambiar} cuenta={cuenta} aviso={conAviso ? aviso : undefined} tira={v === 'dia' ? tiraTitulo : undefined} />;
  };
  const tira = <DayStrip days={horario.days} selected={day.date} onSelect={elegirDia} apagados={apagados} onMes={setMesTira} onLejos={setLejos} volver={vuelta} />;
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
