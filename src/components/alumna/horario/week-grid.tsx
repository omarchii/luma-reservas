'use client';

import { Check, Ticket, Users } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { vozLlena } from '@/lib/alumna/espera-textos';
import type { ClassView, CoachView } from '@/lib/alumna/horario';
import { DIAS, abreDiaTexto } from '@/lib/alumna/fechas';
import { timeLabel, weekdayOf } from '@/lib/booking/time';
import { cn } from '@/lib/utils';
import { zoomDe } from '@/lib/zoom';
import type { Semana, SemanaCol } from './semanas';

/** La primera columna es de las horas: 30 px en celular y 64 en computadora; luego un día por columna. */
const COLS = 'grid items-center gap-1.5 [grid-template-columns:30px_repeat(var(--n),minmax(0,1fr))] lg:gap-x-[calc(8px*var(--ge,1))] lg:gap-y-[calc(8px*var(--gh,1))] lg:[grid-template-columns:calc(64px*var(--ge,1))_repeat(var(--n),minmax(0,1fr))]';
/*
 * D-31 (ELECCIONES-2E §11, `mas-e5.css` `.pcw-c.e5-k`): la celda tiene dos formas. La del celular (número en Young Serif de
 * 16 px, punto del último debajo, raya de la llena y solo el ícono en tus clases) va en celular y, en computadora, cuando la
 * celda mide menos de 63 px. Con 63 o más, las palabras. Las clases sin variante son la forma del celular; `lg:sem-pal:`
 * son las palabras (variante de globals.css, por el ancho del cuadro). Lo que no cambia con el ancho (el contorno de la
 * elegida, el carbón al pasar el cursor) sigue en `lg:`.
 */
const CELDA = '@container group/celda flex h-11 flex-col lg:h-[calc(44px*var(--gh,1))] items-center justify-center gap-[3px] rounded-[12px] font-heading text-base leading-none lg:sem-pal:flex-row lg:sem-pal:gap-1.5 lg:sem-pal:font-sans lg:sem-pal:text-[13px] lg:sem-pal:whitespace-nowrap';
/** Lo que solo lleva la forma del celular: el número, la raya y el punto gris. */
const NUM = 'lg:sem-pal:hidden';
/** Las palabras de computadora. */
const PAL = 'hidden lg:sem-pal:inline';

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

/*
 * DESIGN_RULES §6 (decisiones del 2026-12-05): en computadora el ícono de una celda solo sale si cabe con aire; si no,
 * queda la letra sola, que no baja de 13 px. Se decide por el ancho de la celda (`@container`), que cambia con el armazón
 * y con 7 u 6 columnas (el domingo solo lleva columna si tiene clases):
 *
 *   pantalla          1024   1100   1200   1215   1280   1366   1425   1440
 *   celda, 7 columnas 48.9   59.7   51.7   53.9   63.1   75.4   83.7   83.7
 *   celda, 6 columnas 58.4   70.98  61.7   64.2   75.0   89.3   99.0   99.0
 *
 * Con la columna derecha de 372 (en la página de una clase). En el horario de inicio, con el menú angosto mide 280 (D-63) y
 * la celda gana: con 7 columnas, 62.0 a 1024 y 72.9 a 1100; con 6, 73.7 (medido) y 86.3. Desde 1200, igual.
 *
 * Medido con 7; con 6, (7 × celda de 7 + 8) / 6: la misma rejilla con una columna y un hueco de 8 px menos. A 1425 (una
 * pantalla de 1440 en Windows con la barra de desplazamiento clásica) la columna central ya está en su tope, como a 1440.
 *
 * El umbral es lo que mide la letra a 13 px en esta app (Outfit 500) más la separación, el ícono y 3 px de aire de cada
 * lado, más el contorno de 1.5 px cuando la celda lo puede llevar (el de «Te espera», o el de la clase
 * elegida en la página de la clase y al cambiar de clase, en «En lista» y «Último»; «Tuya» nunca lo lleva):
 * - «Te espera»: 55.6 + 3 + 14 + 2 × (1.5 + 3) = 81.6 → 82 px. Con 7 columnas, a 1425 y 1440; con 6, a 1366 y más.
 *   Son el piso: con letra más ancha (Linux) lo que no cabe lo esconde `useIconosQueCaben`, que mide la palabra.
 * - «En lista»: 41.4 + 6 + 14 + 2 × (1.5 + 3) = 70.4 → 71 px. Con 7, a 1366 y más; con 6, a 1280 y más (a 1100 la cuenta
 *   da 70.98, menos de 71: no sale).
 * - «Último» con su punto: 38.5 + 6 + 5 + 2 × (1.5 + 3) = 58.5 → 59 px. Con 7, a 1100, 1280 y más (no a 1024, 1200 ni
 *   1215); con 6, desde 1100 (no a 1024).
 * - «Tuya»: 27.5 + 6 + 14 + 2 × 3 = 53.5 → 54 px. Con 7, a 1100, 1280 y más (no a 1024, 1200 ni 1215, 53.9); con 6, en
 *   todos.
 */
// Con palabras, el ícono se esconde si la celda no llega a su umbral; con la forma del celular, el ícono va siempre.
const ICONO_TE_ESPERA = 'lg:sem-pal:@max-[82px]:hidden';
const ICONO_EN_LISTA = 'lg:sem-pal:@max-[71px]:hidden';
const PUNTO_ULTIMO = 'lg:sem-pal:@max-[59px]:hidden';
const ICONO_TUYA = 'lg:sem-pal:@max-[54px]:hidden';
/** El ícono de la celda: 16 px y trazo 1.6 con la forma del celular; 14 y trazo 2 con palabras (`mas-2e.css:56`). */
const ICONO = 'size-4 shrink-0 lg:sem-pal:size-3.5 lg:sem-pal:stroke-2';

/**
 * Los umbrales de arriba se midieron con la letra de Windows («Te espera» mide 55.6 px; «Tuya», 27.5). En Linux Chromium
 * redondea el avance de cada letra a píxeles enteros y la misma palabra mide más («Te espera», 61), así que a 1440 con
 * siete columnas (celda de 83.7) el ícono de «Te espera» quedaba con 1.4 px de aire, y el de «Tuya» con 2 de 54 a 56 px.
 * Por eso, además, la semana mide en el aparato cada celda con ícono y palabra: si no llega a palabra + separación +
 * ícono + contorno (el de «Te espera» o el de la elegida, si lo lleva) + 3 px de aire de cada lado, la celda lleva
 * `data-apretada` y el ícono se esconde (DESIGN_RULES §6: sin lugar se quita el ícono, la letra se queda). Solo esconde:
 * los umbrales siguen siendo el piso, y mandan antes de que esto corra (la página que llega del servidor).
 * Lo que se mide se marca al pintar: la palabra con `data-palabra` y el ícono (o el punto) con `data-icono`.
 */
const AIRE = 3;
const SIN_LUGAR = 'lg:sem-pal:group-data-[apretada]/celda:hidden';
function useIconosQueCaben(semana: RefObject<HTMLElement | null>) {
  // Sin dependencias: corre tras cada vez que se pinta la semana (cambian las celdas, la elegida o su contorno).
  useLayoutEffect(() => {
    const sec = semana.current;
    if (!sec) return;
    const celdas = [...sec.querySelectorAll<HTMLElement>(':scope [data-icono]')].map((icono) => icono.parentElement!);
    const mide = (celda: HTMLElement) => {
      const palabra = celda.querySelector<HTMLElement>(':scope > [data-palabra]');
      const icono = celda.querySelector<HTMLElement>(':scope > [data-icono]');
      if (!palabra || !icono) return;
      // Con la forma del celular la palabra no se ve y el ícono va siempre.
      if (getComputedStyle(palabra).display === 'none') return celda.removeAttribute('data-apretada');
      const estilo = getComputedStyle(celda);
      const contorno = estilo.boxShadow.includes('inset') ? 1.5 : 0;
      // El ancho del ícono es el que tiene en su estilo, también escondido (14 px; 5 el punto de «Último»). Lo de
      // `getComputedStyle` y las constantes van sin el zoom del monitor grande: se multiplican por él (crítica 1, PC3).
      const z = zoomDe(celda);
      const necesita = palabra.getBoundingClientRect().width + ((parseFloat(estilo.columnGap) || 0) + parseFloat(getComputedStyle(icono).width) + 2 * (contorno + AIRE)) * z;
      celda.toggleAttribute('data-apretada', celda.getBoundingClientRect().width < necesita - 0.05);
    };
    celdas.forEach(mide);
    // El ancho de la celda cambia con la ventana; el de la palabra, al cargar la letra o al pasar a palabras.
    const ro = new ResizeObserver((cambios) => new Set(cambios.map((c) => (c.target.hasAttribute('data-palabra') ? c.target.parentElement! : c.target) as HTMLElement)).forEach(mide));
    for (const celda of celdas) {
      ro.observe(celda);
      const palabra = celda.querySelector(':scope > [data-palabra]');
      if (palabra) ro.observe(palabra);
    }
    return () => ro.disconnect();
  });
}

/**
 * La coach de ese turno ese día. Con dos (lectura 8): sus caritas juntas, y «Dos» en celular o sus nombres en computadora.
 * G32: «Dos» va con la forma del celular (también en computadora con celdas de menos de 63 px, donde los nombres se
 * cortaban: «Andre…»); con palabras, los nombres solo si caben enteros en la celda y si no, «Dos» (DESIGN_RULES §6: sin
 * lugar se quita lo secundario antes que cortar; a 1280 «Andrea y Mary» no cabe ni con 6 días). Lo mide una copia
 * invisible de los nombres contra el ancho de la celda. El lector oye los nombres a todos los anchos.
 */
function CoachCelda({ coaches, dimmed }: { coaches: CoachView[]; dimmed: boolean }) {
  const celda = useRef<HTMLSpanElement>(null);
  const medida = useRef<HTMLSpanElement>(null);
  const [caben, setCaben] = useState(false);
  const nombres = coaches.slice(0, 2).map((c) => c.first).join(' y ');
  const dos = coaches.length > 1;
  useLayoutEffect(() => {
    const c = celda.current;
    const m = medida.current;
    if (!dos || !c || !m) return;
    const mide = () => setCaben(m.getBoundingClientRect().width <= c.getBoundingClientRect().width);
    mide();
    const ro = new ResizeObserver(mide);
    ro.observe(c);
    return () => ro.disconnect();
  }, [dos, nombres]);
  if (coaches.length === 0) return <span />;
  return (
    <span ref={celda} className={cn('flex min-w-0 flex-col items-center gap-0.5', dimmed && 'opacity-[.26]')}>
      <span className="flex">
        {coaches.slice(0, 2).map((c, i) => (
          <CoachAvatar key={c.id} coach={c} size="s" className={cn(i > 0 && '-ml-3 shadow-[0_0_0_2px_var(--a-card)]', 'lg:h-[calc(40px*var(--gh,1))] lg:w-[calc(30px*var(--gh,1))]')} />
        ))}
      </span>
      <small className="relative max-w-full truncate text-center text-[10px] leading-[1.2] text-(--a-txt2) lg:text-xs lg:leading-normal">
        {dos ? (
          <>
            <span aria-hidden className={caben ? NUM : undefined}>
              Dos
            </span>
            <span aria-hidden className={caben ? PAL : 'hidden'}>
              {nombres}
            </span>
            {/* La copia que se mide: en una caja de 0 × 0 que la recorta, para no ensanchar nada. */}
            <span aria-hidden className="invisible absolute top-0 left-0 size-0 overflow-hidden">
              <span ref={medida} className="absolute w-max whitespace-nowrap">
                {nombres}
              </span>
            </span>
            <span className="sr-only">{nombres}</span>
          </>
        ) : (
          coaches[0].first
        )}
      </small>
    </span>
  );
}

function Celda({
  col,
  c,
  quien,
  coach,
  href,
  selected,
  verbo,
  lista,
}: {
  col: SemanaCol;
  c: ClassView | undefined;
  quien: CoachView | undefined;
  coach: string | null;
  href: (id: string) => string;
  selected: boolean;
  verbo: string;
  lista: boolean;
}) {
  if (!c || !col.dia) return <span aria-hidden className="h-11 lg:h-[calc(44px*var(--gh,1))]" />;
  const nombre = `${col.dia.title}, ${timeLabel(c.time)}${quien ? ` con ${quien.short}` : ''}`;
  if (coach !== null && c.coachId !== coach && c.state !== 'mia') {
    return (
      <span className={cn(CELDA, 'opacity-[.26]')}>
        <span className="sr-only">{`${nombre}, ${c.label.toLowerCase()}, de otra coach`}</span>
        <span aria-hidden className={NUM}>
          {c.free || '–'}
        </span>
        <span aria-hidden className={PAL}>
          {c.free ? `${c.free} lugares` : c.label}
        </span>
      </span>
    );
  }
  if (c.state === 'mia') {
    return (
      <span className={cn(CELDA, 'bg-em text-background lg:sem-pal:font-medium')}>
        <Check aria-hidden data-icono className={cn('size-4 shrink-0 lg:sem-pal:size-3.5', ICONO_TUYA, SIN_LUGAR)} strokeWidth={2.2} />
        <span aria-hidden data-palabra className={PAL}>
          Tuya
        </span>
        <span className="sr-only">{`${nombre}, ${c.label}`}</span>
      </span>
    );
  }
  if (lista && c.state === 'llena') {
    // G1 a G3: la celda llena se toca. Celular: la raya, o el ícono de su lista; computadora: «Llena», «En lista» o «Te espera».
    // Valores de `.sem-c.e2-*` y `.pcw-c.e2-*` (mas-2e.css): ícono de 16 px y trazo 1.6 en celular, de 14 y trazo 2 en computadora.
    const of = c.lista === 'ofrecida';
    const en = c.lista === 'esperando';
    return (
      <Link
        href={href(c.id)}
        aria-label={`${nombre}, ${vozLlena(c.lista)}`}
        className={cn(
          CELDA,
          'outline-none transition-colors duration-300 focus-visible:ring-2 focus-visible:ring-ink motion-reduce:transition-none',
          // Al pasar el cursor, «Te espera» y «En lista» van en carbón con letra marfil, como las demás que se tocan
          // (`.ln.pc.fxt button.pcw-c:hover`; la de «Te espera» conserva su contorno en tierra).
          // G27 (`mas-2e.css:58`): en «Te espera» el ícono va a 3 px del texto (no 6), para que la «a» no se corte en la celda.
          // La llena con palabras va sin fondo; con la forma del celular, sobre marfil (`.e5-k.llena`). La elegida, siempre en
          // blanco con el contorno carbón (D-31: no se dibujó en la forma del celular; va con el mismo criterio).
          of && 'bg-(--a-card) text-em shadow-[inset_0_0_0_1.5px_var(--em)] lg:sem-pal:gap-[3px] lg:sem-pal:font-medium lg:hover:bg-ink lg:hover:text-background',
          en && 'bg-background text-ink lg:sem-pal:font-medium lg:hover:bg-ink lg:hover:text-background',
          !of && !en && 'bg-background text-ink/65 hover:text-ink lg:hover:bg-background',
          !of && !en && !selected && 'lg:sem-pal:bg-transparent lg:sem-pal:hover:bg-background',
          selected && !of && 'lg:bg-(--a-card) lg:shadow-[inset_0_0_0_1.5px_var(--ink)]',
        )}
      >
        {of ? (
          <Ticket aria-hidden data-icono className={cn(ICONO, ICONO_TE_ESPERA, SIN_LUGAR)} strokeWidth={1.6} />
        ) : en ? (
          <Users aria-hidden data-icono className={cn(ICONO, ICONO_EN_LISTA, SIN_LUGAR)} strokeWidth={1.6} />
        ) : null}
        {of || en ? null : (
          <span aria-hidden className={NUM}>
            –
          </span>
        )}
        <span aria-hidden data-palabra className={PAL}>
          {of ? 'Te espera' : en ? 'En lista' : c.label}
        </span>
      </Link>
    );
  }
  if (c.state === 'libre' || c.state === 'ultimo') {
    return (
      <Link
        href={href(c.id)}
        aria-label={`${nombre}, ${c.label.toLowerCase()}. ${verbo}`}
        className={cn(
          CELDA,
          'bg-background outline-none transition-colors duration-300 hover:bg-[color-mix(in_srgb,var(--em)_16%,var(--background))] lg:hover:bg-ink lg:hover:text-background focus-visible:ring-2 focus-visible:ring-ink motion-reduce:transition-none',
          // «Último» con palabras va en tierra; con la forma del celular, el «1» en carbón y el punto en tierra (`.e5-k.ult`).
          c.state === 'ultimo' && 'lg:sem-pal:font-medium lg:sem-pal:text-em lg:sem-pal:hover:text-background',
          selected && 'lg:bg-(--a-card) lg:shadow-[inset_0_0_0_1.5px_var(--ink)]',
        )}
      >
        <span aria-hidden className={NUM}>
          {c.free}
        </span>
        {c.state === 'ultimo' ? <i aria-hidden data-icono className={cn('size-[5px] shrink-0 rounded-full bg-em', PUNTO_ULTIMO, SIN_LUGAR)} /> : null}
        <span aria-hidden data-palabra className={PAL}>
          {c.state === 'ultimo' ? 'Último' : `${c.free} lugares`}
        </span>
      </Link>
    );
  }
  if (c.state === 'paso' || c.state === 'cerrada') {
    // Celular: un punto gris, sin número. Computadora: «Ya pasó» y «Cerrada» (`cuadroPc`).
    return (
      <span className={cn(CELDA, 'bg-transparent lg:text-ink/65')}>
        <i aria-hidden className={cn('size-[5px] rounded-full bg-ink/30', NUM)} />
        <span aria-hidden className={PAL}>
          {c.state === 'paso' ? 'Ya pasó' : 'Cerrada'}
        </span>
        <span className="sr-only">{`${nombre}, ${c.state === 'paso' ? 'ya pasó' : 'reservas cerradas'}`}</span>
      </span>
    );
  }
  return (
    <span className={cn(CELDA, 'bg-background text-ink/35 lg:sem-pal:bg-transparent lg:sem-pal:text-ink/65')}>
      <span aria-hidden className={NUM}>
        –
      </span>
      <span aria-hidden className={PAL}>
        {c.label}
      </span>
      <span className="sr-only">{`${nombre}, ${c.label.toLowerCase()}`}</span>
    </span>
  );
}

/**
 * «Abre…» en la columna de un día que todavía no abre (crítica 1, 2b; `.gm-ab` de mas-3e-m.css): una sola vez, del alto del
 * primer turno (la fila de la coach y sus horas), al centro y en dos renglones; la tarde queda vacía. 11 px en celular y 13
 * en computadora, el día en carbón y 500. «mañana» solo si la columna mide 42 o más (a 360 mide 38 y «mañana», 41): si no,
 * el día. El nombre del día solo si la columna mide 38 o más (el más ancho, «dom 20», mide 37,4 en Outfit 500 de 11 px; a
 * 360 y a 390 con 7 días la columna mide unos 32 y 36): si no, solo el número («Abre 20»; crítica 1, aprobado el
 * 2026-12-15). Tiene su lugar fijo en la rejilla: las celdas de los demás días se acomodan solas alrededor.
 */
function AbreCelda({ col, columna, filas, abreDias, today }: { col: SemanaCol; columna: number; filas: number; abreDias: number; today: string }) {
  const t = abreDiaTexto(col.date, abreDias, today);
  const DIA = 'font-medium text-ink';
  // El lector oye siempre el día completo («jue 17»), aunque a lo angosto se vea solo el número.
  const dia = (
    <>
      <span aria-hidden>
        <span className="@max-[38px]:hidden">{t.nombre} </span>
        {t.num}
      </span>
      <span className="sr-only">{t.dia}</span>
    </>
  );
  return (
    <span
      className="@container flex min-w-0 flex-col items-center justify-center gap-[3px] self-center text-[11px] leading-[1.15] whitespace-nowrap text-(--a-txt2) lg:text-[13px]"
      style={{ gridColumn: columna, gridRow: `1 / span ${filas}` }}
    >
      <span>Abre</span>
      {t.manana ? (
        <>
          <b className={cn(DIA, '@max-[42px]:hidden')}>mañana</b>
          <b className={cn(DIA, 'hidden @max-[42px]:inline')}>{dia}</b>
        </>
      ) : (
        <b className={DIA}>
          <span className="lg:hidden">{dia}</span>
          <span className="hidden lg:inline">{t.diaPc}</span>
        </b>
      )}
    </span>
  );
}

type Props = {
  semana: Semana;
  coaches: CoachView[];
  coach: string | null;
  href: (classId: string) => string;
  selectedId?: string;
  /** Lo que dice cada clase que se puede tocar: «Reservar», o «Elegir» al cambiar de clase (2026-12-05). */
  verbo?: string;
  abreDias: number;
  /** Hoy en Cancún: para decir «Abre mañana». */
  today: string;
  /** La clase llena se toca y abre su lista de espera, con las marcas de su lista (2e-espera). */
  lista: boolean;
};

/** Una semana del cuadro (`cuadroCel` y `cuadroPc` de mas-2c.js): días arriba, la coach de cada turno y las horas a un lado. */
export function WeekGrid({ semana, coaches, coach, href, selectedId, verbo = 'Reservar', abreDias, today, lista }: Props) {
  const { cols } = semana;
  const cuadro = useRef<HTMLElement>(null);
  useIconosQueCaben(cuadro);
  const byId = new Map(coaches.map((c) => [c.id, c]));
  const style = { '--n': cols.length } as CSSProperties;
  const todas = cols.flatMap((c) => c.dia?.classes ?? []);
  const turnos = (['manana', 'tarde'] as const)
    .map((t) => ({ t, horas: [...new Set(todas.filter((c) => c.turno === t).map((c) => c.time))].sort() }))
    .filter((x) => x.horas.length > 0);
  // C4 (crítica 1): sin textos abajo; cada celda se entiende sola y su nombre lo oye el lector. 2b: cuándo abre cada día va
  // en su columna, en el primer turno; ahí sus celdas no se pintan.
  const abre = (ti: number, d: SemanaCol) => ti === 0 && d.fuera;
  return (
    // D-31: el cuadro es el contenedor `sem` y lleva su número de días: con eso globals.css decide si van números o palabras.
    <section
      ref={cuadro}
      aria-label="Las clases de la semana"
      data-dias={cols.length}
      className="@container/sem flex flex-col gap-2.5 rounded-[24px] border border-transparent bg-(--a-card) p-3 shadow-(--a-card-shadow) lg:gap-[calc(12px*var(--gh,1))] lg:px-[calc(16px*var(--ge,1))] lg:py-[calc(20px*var(--gh,1))]"
    >
      <div className={COLS} style={style}>
        <span />
        {cols.map((d) => (
          <span key={d.date} className="contents">
            {/* Fuera de la ventana el día se ve apagado (aria-hidden, como las celdas de otra coach) y el lector lo oye normal. */}
            {d.fuera ? <span className="sr-only">{`${DIAS[weekdayOf(d.date)]} ${d.day}, aún sin clases abiertas`}</span> : null}
            <span inert={d.fuera || undefined} className={cn('flex flex-col items-center gap-px lg:gap-0.5', d.hoy && 'text-em', d.fuera && 'opacity-40')}>
              <i className={cn('text-[10px] font-semibold tracking-[.06em] not-italic lg:text-[11px] lg:tracking-[.08em]', !d.hoy && 'text-(--a-txt2)')}>{d.hoy ? 'HOY' : d.tag}</i>
              <b className="font-heading text-base font-normal lg:text-[20px]">{d.day}</b>
            </span>
          </span>
        ))}
      </div>
      {turnos.map(({ t, horas }, ti) => (
        <Fragment key={t}>
          {ti > 0 ? <div aria-hidden className="h-px bg-(--a-hair)" /> : null}
          <div className={COLS} style={style}>
            <span />
            {cols.map((d, i) => (abre(ti, d) ? <AbreCelda key={`abre-${d.date}`} col={d} columna={i + 2} filas={horas.length + 1} abreDias={abreDias} today={today} /> : null))}
            {cols.map((d) => {
              if (abre(ti, d)) return null;
              const ids = [...new Set((d.dia?.classes ?? []).filter((c) => c.turno === t).map((c) => c.coachId))];
              const quienes = ids.map((id) => byId.get(id)).filter((c): c is CoachView => !!c);
              return <CoachCelda key={d.date} coaches={quienes} dimmed={coach !== null && !ids.includes(coach)} />;
            })}
            {horas.map((time) => (
              <Fragment key={time}>
                <HoraCelda time={time} />
                {cols.map((d) => {
                  if (abre(ti, d)) return null;
                  const c = d.dia?.classes.find((x) => x.time === time);
                  return <Celda key={d.date} col={d} c={c} quien={c ? byId.get(c.coachId) : undefined} coach={coach} href={href} selected={!!c && c.id === selectedId} verbo={verbo} lista={lista} />;
                })}
              </Fragment>
            ))}
          </div>
        </Fragment>
      ))}
    </section>
  );
}
