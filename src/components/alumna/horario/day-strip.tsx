'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { DayView } from '@/lib/alumna/horario';
import { isDesktop, prefersReducedMotion } from '@/lib/breakpoints';
import { cn } from '@/lib/utils';
import { zoomDe } from '@/lib/zoom';
import { asomaMedio, cortadoALaIzquierda, destinoDeLaTira, esTiraLarga, estaLejos, flechas, mesVisible, pasoDeFlecha } from './tira';

type Props = {
  days: DayView[];
  selected: string;
  onSelect: (date: string) => void;
  /** Días en que la coach elegida no da clase. */
  apagados?: Set<string>;
  /** Con más de 7 días: el mes de arriba, cada vez que cambia (D1; el del día elegido si se ve, si no el de la tira). */
  onMes?: (mes: string) => void;
  /** Con más de 7 días: si la tira se deslizó lejos del principio, cada vez que cambia (para «Hoy»). */
  onLejos?: (lejos: boolean) => void;
  /** Cambia cuando «Hoy» pide volver: trae el elegido a la vista aunque no haya cambiado. */
  volver?: number;
};

/**
 * La tira de días (`.dias` del diseño). El elegido en carbón, que pasa por tierra al tocarlo; un puntito si ese día
 * tiene clase suya. En celular se queda arriba al bajar. Enseña 6; desde 600 px (D-58, tableta y computadora) 7, y 7 y
 * medio si hay más de 7 días. Con más de 7 (spec 10, D-53; `cal6` del bloque 6 y la parte B del bloque 14, versión
 * 1797213017-de82) avisa el mes de arriba y, en computadora (y en tableta con ratón), lleva flechas a los lados. Donde la
 * tira no llega a la orilla de la pantalla (tableta y computadora), el día cortado se desvanece en una capa encima, solo
 * del lado donde hay más días (`data-tira-orilla`, alumna.css). Lleva `data-desliza`: recorrerla no regresa de pantalla
 * (`useRegresarDeslizando`).
 */
/** El ratón en tableta (B1): una ventana angosta en una computadora. Las flechas salen y la tira va entre ellas. */
const RATON_TABLETA = '(min-width: 600px) and (max-width: 63.99rem) and (hover: hover) and (pointer: fine)';
export function DayStrip({ days, selected, onSelect, apagados, onMes, onLejos, volver = 0 }: Props) {
  // El destello de «a-elige» es solo al tocar: no al cargar ni al volver de Semana a Día.
  const [tocado, setTocado] = useState<string | null>(null);
  const larga = esTiraLarga(days.length);
  // `cortada`: un día queda rebanado en la orilla izquierda (el desvanecido de la izquierda en computadora, B5).
  const [bordes, setBordes] = useState({ atras: false, adelante: true, cortada: false });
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
    const caja = (e: Element) => {
      const r = e.getBoundingClientRect();
      return { izq: r.left, der: r.right };
    };
    const tiraCaja = caja(t);
    const botones = Array.from(t.querySelectorAll<HTMLButtonElement>('button[data-mes]'), (b) => ({ ...caja(b), mes: b.dataset.mes ?? '' }));
    const el = elegido.current;
    const mes = mesVisible({ elegido: el ? { ...caja(el), mes: el.dataset.mes ?? '' } : null, botones, tira: tiraCaja });
    if (mes && mes !== avisado.current.mes) {
      avisado.current.mes = mes;
      onMes?.(mes);
    }
    const lejos = estaLejos(t.scrollLeft);
    if (lejos !== avisado.current.lejos) {
      avisado.current.lejos = lejos;
      onLejos?.(lejos);
    }
    const f = { ...flechas({ izquierda: t.scrollLeft, ancho: t.clientWidth, total: t.scrollWidth }), cortada: cortadoALaIzquierda(botones, tiraCaja.izq, t.scrollLeft) };
    setBordes((b) => (b.atras === f.atras && b.adelante === f.adelante && b.cortada === f.cortada ? b : f));
  }, [larga, onMes, onLejos]);

  // El día elegido se trae a la vista al abrir, al cambiar y al tocar «Hoy».
  // Solo se mueve la tira (no la ventana) y solo si se desliza. Se desliza suave (B, «Efectos»), menos al abrir.
  useEffect(() => {
    const t = tira.current;
    const el = elegido.current;
    const primera = !montada.current;
    montada.current = true;
    if (!t) return;
    const suave = primera || prefersReducedMotion() ? 'auto' : 'smooth';
    if (larga && volver !== vuelta.current) {
      // «Hoy»: la tira al principio y el foco al primer día (si estaba en «Hoy», que se va, o ya cayó al body). No se
      // espera al día elegido: `setDia` llega después (va en una transición).
      vuelta.current = volver;
      t.scrollTo({ left: 0, behavior: suave });
      if (document.activeElement === document.body || document.activeElement?.closest('[data-tira-hoy]')) t.querySelector<HTMLButtonElement>('button[data-mes]')?.focus({ preventScroll: true });
    } else if (larga && el && t.scrollWidth > t.clientWidth) {
      // B6, «medio día» (aprobado el 2026-12-13): si el día sigue a la vista entero, la tira se queda donde está; si no (o al
      // abrir), lo trae con medio día del anterior asomado (celular y tableta) o pegado a su relleno (con flechas: computadora
      // y tableta con ratón, donde avisan las flechas). El primero, al principio.
      const estilo = getComputedStyle(t);
      const rellenoIzq = parseFloat(estilo.paddingLeft) || 0;
      // Lo de `getBoundingClientRect` va con el zoom del monitor grande y `scrollLeft`, `clientWidth` y los rellenos sin él: se
      // divide entre él (crítica 1, PC3).
      const z = zoomDe(t);
      const ancho = el.getBoundingClientRect().width / z;
      const conFlechas = isDesktop() || window.matchMedia(RATON_TABLETA).matches;
      const destino =
        el === t.querySelector('button[data-mes]')
          ? t.scrollLeft > 0
            ? 0
            : null
          : destinoDeLaTira({
              izq: (el.getBoundingClientRect().left - t.getBoundingClientRect().left) / z + t.scrollLeft,
              ancho,
              x: t.scrollLeft,
              vista: t.clientWidth,
              rellenoIzq,
              rellenoDer: parseFloat(estilo.paddingRight) || 0,
              asoma: conFlechas ? rellenoIzq : asomaMedio(ancho, parseFloat(estilo.columnGap) || 8),
              max: t.scrollWidth - t.clientWidth,
            });
      if (destino !== null) t.scrollTo({ left: destino, behavior: suave });
    } else if (!larga && el && t.scrollWidth > t.clientWidth) {
      // Sin `offsetLeft`: en computadora (`lg:static`) se mide desde otro ancestro.
      t.scrollTo({ left: t.scrollLeft + (el.getBoundingClientRect().left - t.getBoundingClientRect().left) / zoomDe(t) - parseFloat(getComputedStyle(t).paddingLeft) });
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
          // Los huecos se descuentan en rem, como van (`gap-2`, `lg:gap-2.5`): con la letra al 150 % crecen y siguen cabiendo los
          // días y medio del dibujo (B2). El celular con la letra al 150 % es de otra tanda.
          'relative flex min-h-16 shrink-0 grow-0 basis-[calc((100%-40px)/6)] snap-start min-[600px]:basis-[calc((100%-3rem)/7)]',
          larga && 'min-[600px]:basis-[calc((100%-3.5rem)/7.5)]',
          // En computadora, siete y medio a la vista con 10 de hueco (`a6-tira.mas` de p6-linea.css).
          larga && 'lg:basis-[calc((100%-4.375rem)/7.5)]',
          // La tira de computadora angosta (menos de 22 rem: la letra al 150 % a 1024 y 1280), 5 días y medio (B2).
          larga && 'lg:@max-[22rem]/tira:basis-[calc((100%-3.125rem)/5.5)]',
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
        <i className={cn('text-[0.6875rem] leading-normal font-semibold tracking-[.08em] not-italic', on ? 'opacity-85' : 'text-(--a-txt2)')}>{d.tag}</i>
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
        data-desliza=""
        className="sticky top-0 z-10 -mx-5 flex snap-x snap-proximity scroll-px-5 gap-2 lg:scroll-px-0 overflow-x-auto bg-background px-5 py-2 [scrollbar-width:none] lg:static lg:-m-1 lg:p-1 [&::-webkit-scrollbar]:hidden"
      >
        {botones}
      </div>
    );
  }

  // Las flechas (`c-ib a6-fl`): 40 px, fondo de tarjeta con su sombra, en computadora y en tableta con ratón (alumna.css);
  // apagadas a .35.
  const flecha = (dir: -1 | 1) => (
    <button
      ref={dir < 0 ? atras : adelante}
      type="button"
      data-tira-flecha
      aria-label={dir < 0 ? 'Días anteriores' : 'Días que siguen'}
      disabled={dir < 0 ? !bordes.atras : !bordes.adelante}
      onClick={() => mover(dir)}
      className="hidden size-10 shrink-0 place-items-center rounded-full bg-(--a-card) shadow-(--a-card-shadow) outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ink enabled:hover:text-em disabled:cursor-default disabled:opacity-35 motion-reduce:transition-none lg:grid"
    >
      {dir < 0 ? <ChevronLeft aria-hidden className="size-[1.375rem]" strokeWidth={1.8} /> : <ChevronRight aria-hidden className="size-[1.375rem]" strokeWidth={1.8} />}
    </button>
  );
  // En celular y tableta, la envoltura es la que se queda arriba al bajar (la tira, adentro, no tendría a dónde pegarse).
  // La caja de la tira lleva el desvanecido de cada orilla (capas, para quitarlas y ponerlas con su efecto) y es el
  // contenedor que mide si la tira de computadora es angosta.
  // Con el dedo y con ratón, la misma altura (revisión de Fable del bloque 14 B, punto 1): los días a 45 del título y la
  // lista a 36 de ellos (37 en celular), como el dibujo (`margin: -8px` y `padding: 8px … 12px` de `.a6-tira.mas`, con su
  // lugar en la columna). La envoltura sube 6 y deja 4 abajo, en lugar de sacar la tira de su caja: así, pegada arriba al
  // bajar, su fondo cubre toda la tira.
  return (
    <div data-tira-larga className="sticky top-0 z-10 -mx-5 bg-background max-lg:-mt-1.5 max-lg:mb-1 lg:static lg:mx-0 lg:flex lg:min-w-0 lg:items-center lg:gap-2.5 lg:bg-transparent">
      {flecha(-1)}
      <div
        data-tira-caja
        data-izq={bordes.atras || undefined}
        data-fin={!bordes.adelante || undefined}
        data-cortada={bordes.cortada || undefined}
        className="@container/tira relative min-w-0 lg:-my-2 lg:flex-1"
      >
        <div
          ref={tira}
          role="group"
          aria-label="Días"
          data-desliza=""
          onScroll={alDeslizar}
          className={cn(
            // 8 arriba y 12 abajo en todos los anchos, como el dibujo.
            'flex snap-x snap-proximity gap-2 overflow-x-auto overscroll-x-contain px-5 pt-2 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
            // B6, «medio día»: la tira descansa con medio día del anterior a la vista (medio botón y 8).
            'scroll-pr-5 scroll-pl-[calc((100%-80px)/12+8px)] min-[600px]:scroll-pl-[calc((100%-6rem)/15+0.5rem)]',
            // En computadora (`.pc .a6-tira.mas`): 10 de hueco, 8 arriba, 12 abajo y 2 a los lados.
            'lg:min-w-0 lg:scroll-px-0.5 lg:gap-2.5 lg:px-0.5 lg:pt-2 lg:pb-3',
          )}
        >
          {botones}
        </div>
        <span aria-hidden data-tira-orilla="izq" />
        <span aria-hidden data-tira-orilla="der" />
      </div>
      {flecha(1)}
    </div>
  );
}
