'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { DayView } from '@/lib/alumna/horario';
import { prefersReducedMotion } from '@/lib/breakpoints';
import { cn } from '@/lib/utils';
import { esTiraLarga, estaLejos, flechas, mesVisible, pasoDeFlecha } from './tira';

type Props = {
  days: DayView[];
  selected: string;
  onSelect: (date: string) => void;
  /** Días en que la coach elegida no da clase. */
  apagados?: Set<string>;
  /** Con más de 7 días: el mes de lo que se ve, cada vez que cambia (D1). */
  onMes?: (mes: string) => void;
  /** Con más de 7 días: si la tira se deslizó lejos del principio, cada vez que cambia (para «Hoy»). */
  onLejos?: (lejos: boolean) => void;
  /** Cambia cuando «Hoy» pide volver: trae el elegido a la vista aunque no haya cambiado. */
  volver?: number;
};

/**
 * La tira de días (`.dias` del diseño). El elegido en carbón, que pasa por tierra al tocarlo; un puntito si ese día
 * tiene clase suya. En celular se queda arriba al bajar. Enseña 6; desde 600 px (D-58, tableta y computadora) 7, y 7 y
 * medio si hay más de 7 días. Con más de 7 (spec 10, D-53; `cal6` del bloque 6) avisa el mes de lo que se ve y, en
 * computadora, lleva flechas a los lados, 10 de hueco y el último medio día desvanecido.
 */
export function DayStrip({ days, selected, onSelect, apagados, onMes, onLejos, volver = 0 }: Props) {
  // El destello de «a-elige» es solo al tocar: no al cargar ni al volver de Semana a Día.
  const [tocado, setTocado] = useState<string | null>(null);
  const larga = esTiraLarga(days.length);
  const [bordes, setBordes] = useState({ atras: false, adelante: true });
  const tira = useRef<HTMLDivElement>(null);
  const elegido = useRef<HTMLButtonElement>(null);
  const atras = useRef<HTMLButtonElement>(null);
  const adelante = useRef<HTMLButtonElement>(null);
  const tocada = useRef<-1 | 1 | null>(null);
  const avisado = useRef<{ mes: string | null; lejos: boolean | null }>({ mes: null, lejos: null });
  const cuadro = useRef(0);
  const vuelta = useRef(volver);
  const montada = useRef(false);

  /** Lo que depende de dónde va la tira: el mes, «Hoy» y las flechas (`mes6`, p6-linea.js). Solo con la tira larga. */
  const medir = useCallback(() => {
    const t = tira.current;
    // Escondida (la vista por día de celular, en computadora sin cuenta) no se mide: todo saldría en 0.
    if (!t || !larga || t.clientWidth === 0) return;
    // La orilla es la de la tira, sin su relleno: un día cuyo centro aún no pasa la orilla de la pantalla cuenta (mes6).
    const orilla = t.getBoundingClientRect().left;
    const botones = Array.from(t.querySelectorAll<HTMLButtonElement>('button[data-mes]'), (b) => {
      const r = b.getBoundingClientRect();
      return { centro: r.left + r.width / 2, mes: b.dataset.mes ?? '' };
    });
    const mes = mesVisible(botones, orilla);
    if (mes && mes !== avisado.current.mes) {
      avisado.current.mes = mes;
      onMes?.(mes);
    }
    const lejos = estaLejos(t.scrollLeft);
    if (lejos !== avisado.current.lejos) {
      avisado.current.lejos = lejos;
      onLejos?.(lejos);
    }
    const f = flechas({ izquierda: t.scrollLeft, ancho: t.clientWidth, total: t.scrollWidth });
    setBordes((b) => (b.atras === f.atras && b.adelante === f.adelante ? b : f));
  }, [larga, onMes, onLejos]);

  // El día elegido se trae a la vista al abrir, al cambiar y al tocar «Hoy».
  // Solo se mueve la tira (no la ventana) y solo si se desliza.
  useEffect(() => {
    const t = tira.current;
    const el = elegido.current;
    const primera = !montada.current;
    montada.current = true;
    if (!t) return;
    if (larga && volver !== vuelta.current) {
      // «Hoy»: la tira al principio y el foco al primer día (si estaba en «Hoy», que se va, o ya cayó al body). No se
      // espera al día elegido: `setDia` llega después (va en una transición).
      vuelta.current = volver;
      t.scrollTo({ left: 0 });
      if (document.activeElement === document.body || document.activeElement?.closest('[data-tira-hoy]')) t.querySelector<HTMLButtonElement>('button[data-mes]')?.focus({ preventScroll: true });
    } else if (larga && el && t.scrollWidth > t.clientWidth) {
      // Como `tira6` del dibujo: si el día sigue a la vista, la tira se queda donde está; si no (o al abrir), lo trae con
      // medio día anterior asomado. El primero, al principio.
      const izq = el.getBoundingClientRect().left - t.getBoundingClientRect().left + t.scrollLeft;
      const ancho = el.getBoundingClientRect().width;
      const aLaVista = izq >= t.scrollLeft && izq + ancho <= t.scrollLeft + t.clientWidth;
      if (primera || !aLaVista) t.scrollTo({ left: el === t.firstElementChild ? 0 : Math.max(0, izq - ancho * 0.55) });
    } else if (!larga && el && t.scrollWidth > t.clientWidth) {
      // Sin `offsetLeft`: en computadora (`lg:static`) se mide desde otro ancestro.
      t.scrollTo({ left: t.scrollLeft + el.getBoundingClientRect().left - t.getBoundingClientRect().left - parseFloat(getComputedStyle(t).paddingLeft) });
    }
    medir();
  }, [selected, volver, larga, medir]);

  // Al cambiar el ancho de la ventana, lo que se ve cambia.
  useEffect(() => {
    const t = tira.current;
    if (!t || !larga) return;
    const ro = new ResizeObserver(() => medir());
    ro.observe(t);
    return () => ro.disconnect();
  }, [larga, medir]);

  useEffect(() => () => cancelAnimationFrame(cuadro.current), []);

  // La flecha tocada se apaga al llegar al borde: el foco pasa a la otra y no cae al body (como `Flechas` de la semana).
  // Solo si el foco sigue en ella (o ya cayó al body): si la persona se fue a otra parte, no se le mueve.
  useEffect(() => {
    const dir = tocada.current;
    const apagada = dir === -1 && !bordes.atras ? atras.current : dir === 1 && !bordes.adelante ? adelante.current : null;
    if (!apagada) return;
    tocada.current = null;
    const enFoco = document.activeElement;
    if (enFoco === apagada || enFoco === document.body) (dir === -1 ? adelante : atras).current?.focus();
  }, [bordes]);

  // Una medida por cuadro mientras se desliza.
  const alDeslizar = () => {
    if (cuadro.current) return;
    cuadro.current = requestAnimationFrame(() => {
      cuadro.current = 0;
      medir();
    });
  };

  const mover = (dir: -1 | 1) => {
    const t = tira.current;
    if (!t) return;
    const paso = dir * pasoDeFlecha(t.clientWidth);
    const destino = Math.min(Math.max(t.scrollLeft + paso, 0), t.scrollWidth - t.clientWidth);
    // Solo se anota la flecha si este toque llega al borde (y se apagará): si no, no queda nada pendiente.
    tocada.current = !flechas({ izquierda: destino, ancho: t.clientWidth, total: t.scrollWidth })[dir < 0 ? 'atras' : 'adelante'] ? dir : null;
    t.scrollBy({ left: paso, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };

  const botones = days.map((d) => {
    const on = d.date === selected;
    const sin = apagados?.has(d.date) ?? false;
    return (
      <button
        key={d.date}
        ref={on ? elegido : undefined}
        type="button"
        data-mes={d.month}
        aria-pressed={on}
        // El nombre lleva el texto que se ve («HOY 1», «MAR 2»): WCAG 2.5.3.
        aria-label={`${d.short}, ${d.tag === 'HOY' ? d.title.replace(/^Hoy, /, '') : d.title.toLowerCase()}${d.mine ? ', tienes clase' : ''}${sin ? ', sin clases de esta coach' : ''}`}
        onClick={() => {
          setTocado(d.date);
          onSelect(d.date);
        }}
        className={cn(
          'relative flex min-h-16 shrink-0 grow-0 basis-[calc((100%-40px)/6)] snap-start min-[600px]:basis-[calc((100%-48px)/7)]',
          larga && 'min-[600px]:basis-[calc((100%-56px)/7.5)]',
          // En computadora, siete y medio a la vista con 10 de hueco (`a6-tira.mas` de p6-linea.css).
          larga && 'lg:basis-[calc((100%-70px)/7.5)]',
          // Con 2 px a los lados (los del dibujo) el aro de afuera se cortaría en la orilla: en la tira larga de computadora va
          // por dentro, en marfil sobre el día elegido.
          larga && 'lg:focus-visible:ring-inset lg:focus-visible:ring-offset-0',
          larga && on && 'lg:focus-visible:ring-background',
          'flex-col items-center gap-0.5 rounded-full bg-(--a-card) pt-2.5 pb-3 outline-none transition-colors duration-300 focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none',
          on && 'bg-ink text-background',
          on && tocado === d.date && 'a-elige',
          sin && 'opacity-40',
        )}
      >
        <i className={cn('text-[11px] leading-normal font-semibold tracking-[.08em] not-italic', on ? 'opacity-85' : 'text-(--a-txt2)')}>{d.tag}</i>
        <b className="font-heading text-xl leading-[1.1] font-normal">{d.day}</b>
        {d.mine ? <u aria-hidden className={cn('absolute bottom-[5px] size-[5px] rounded-full', on ? 'bg-background' : 'bg-em')} /> : null}
      </button>
    );
  });

  if (!larga) {
    return (
      <div
        ref={tira}
        role="group"
        aria-label="Días"
        className="sticky top-0 z-10 -mx-5 flex snap-x snap-proximity scroll-px-5 gap-2 lg:scroll-px-0 overflow-x-auto bg-background px-5 py-2 [scrollbar-width:none] lg:static lg:-m-1 lg:p-1 [&::-webkit-scrollbar]:hidden"
      >
        {botones}
      </div>
    );
  }

  // Las flechas (`c-ib a6-fl`): 40 px, fondo de tarjeta con su sombra, solo en computadora; apagadas a .35.
  const flecha = (dir: -1 | 1) => (
    <button
      ref={dir < 0 ? atras : adelante}
      type="button"
      aria-label={dir < 0 ? 'Días anteriores' : 'Días que siguen'}
      disabled={dir < 0 ? !bordes.atras : !bordes.adelante}
      onClick={() => mover(dir)}
      className="hidden size-10 shrink-0 place-items-center rounded-full bg-(--a-card) shadow-(--a-card-shadow) outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ink enabled:hover:text-em disabled:cursor-default disabled:opacity-35 motion-reduce:transition-none lg:grid"
    >
      {dir < 0 ? <ChevronLeft aria-hidden className="size-[22px]" strokeWidth={1.8} /> : <ChevronRight aria-hidden className="size-[22px]" strokeWidth={1.8} />}
    </button>
  );
  // En celular y tableta, la envoltura es la que se queda arriba al bajar (la tira, adentro, no tendría a dónde pegarse).
  return (
    <div className="sticky top-0 z-10 -mx-5 bg-background lg:static lg:mx-0 lg:flex lg:min-w-0 lg:items-center lg:gap-2.5 lg:bg-transparent">
      {flecha(-1)}
      <div
        ref={tira}
        role="group"
        aria-label="Días"
        onScroll={alDeslizar}
        className={cn(
          'flex snap-x snap-proximity scroll-px-5 gap-2 overflow-x-auto overscroll-x-contain px-5 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
          // En computadora (`.pc .a6-tira.mas`): 10 de hueco, 8 arriba, 12 abajo, 2 a los lados, y el último medio día
          // desvanecido en 56 px, siempre (también al llegar al final, como el dibujo).
          'lg:-my-2 lg:min-w-0 lg:flex-1 lg:scroll-px-0.5 lg:gap-2.5 lg:px-0.5 lg:pt-2 lg:pb-3 lg:[mask-image:linear-gradient(90deg,#000_calc(100%-56px),transparent)]',
        )}
      >
        {botones}
      </div>
      {flecha(1)}
    </div>
  );
}
