'use client';

import { useState, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import { ET } from '@/components/alumna/et';
import { apagado, celdasMes, diaConTab, diaLargo, diaPorTecla, diasCelular, mesesComputadora, rangoCalendario, type Limites, type Seleccion } from '@/lib/alumna/calendario-pausa';
import { MESES } from '@/lib/alumna/fechas';
import { MONTHS } from '@/lib/booking/time';
import { cn } from '@/lib/utils';

/*
 * El calendario de la pausa (`calD` y `diaC` de mas-2d.js; `.d2-cal`, `.d2-cw`, `.d2-cg`, `.d2-dc` y `.d2-cal2` de
 * mas-2d.css). Celular: seis semanas desde el lunes de esta, o las que hagan falta para llegar al vencimiento o al tope.
 * Computadora: del mes de hoy al del vencimiento o al del tope del primer día (de dos en dos por renglón). Tocar un día
 * nunca quita semanas ni meses. Los dos se pintan y cada ancho esconde el otro.
 *
 * Con el teclado (A7 del C8) es una rejilla del ARIA APG (Date Picker): un solo Tab entra a los días (`tabindex`
 * itinerante: `diaConTab`) y las flechas, Inicio, Fin, Re Pág y Av Pág van de día en día (`diaPorTecla`), también de un
 * mes al otro en computadora. Cada semana es un renglón (`role="row"`) con su propia rejilla de 7: se ve igual que la
 * rejilla de antes (mismas columnas y 4 px entre semanas).
 */

type Props = {
  lim: Limites;
  sel: Seleccion;
  /** Los días en que tiene clase (un punto). */
  conClase: Set<string>;
  onTocar: (d: string) => void;
};

const SEMANA = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

/** `.d2-cw`: las letras de la semana. */
function Semana() {
  return (
    <div aria-hidden className="grid grid-cols-7">
      {SEMANA.map((x, i) => (
        <span key={i} className="pb-1 text-center text-[11px] leading-normal font-semibold tracking-[.08em] text-(--a-txt2)">
          {x}
        </span>
      ))}
    </div>
  );
}

/**
 * Un día (`.d2-dc`): el primero y el último en un círculo carbón de 40 px sobre media franja arena, los de en medio
 * sobre arena, un punto tierra si tiene clase. Los que ya pasaron, apagados y sin tocar (.3); los que no se pueden
 * (`apagado`), más claros (.36) y, al tocarlos, el calendario se sacude.
 */
function Dia({ d, lim, sel, conClase, onTocar, tab, onFoco }: Props & { d: string; tab: boolean; onFoco: (d: string) => void }) {
  const ini = sel?.from === d;
  const fin = sel?.to === d;
  const en = !!sel?.to && d > sel.from && d < sel.to;
  const uno = ini && (fin || sel?.to === null);
  const marcado = ini || fin;
  const pasado = d < lim.today;
  const lej = !pasado && apagado(d, sel, lim);
  const clase = conClase.has(d);
  const etiqueta = d === lim.today ? 'hoy' : d.endsWith('-01') ? MONTHS[Number(d.slice(5, 7)) - 1] : null;
  return (
    <button
      type="button"
      data-dia={d}
      tabIndex={tab ? 0 : -1}
      onFocus={() => onFoco(d)}
      disabled={pasado}
      // Los que no se pueden siguen tocables (sacuden y sale el aviso), pero se dicen apagados, como se ven.
      aria-disabled={lej || undefined}
      aria-pressed={marcado || en}
      aria-label={`${diaLargo(d)}${d === lim.today ? ', hoy' : ''}${clase ? ', tienes clase' : ''}${lej ? ', no se puede' : ''}`}
      onClick={() => onTocar(d)}
      className={cn(
        'relative isolate grid h-11 w-full place-items-center text-[15px] leading-normal outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-inset disabled:cursor-not-allowed disabled:opacity-30',
        en && 'bg-(--a-sand)',
        lej && 'opacity-[.36]',
        marcado && !uno && 'before:absolute before:inset-y-0 before:-z-20 before:bg-(--a-sand)',
        ini && !uno && 'before:right-0 before:left-1/2',
        fin && !uno && 'before:right-1/2 before:left-0',
        marcado && 'after:absolute after:top-0.5 after:left-[calc(50%-20px)] after:-z-10 after:size-10 after:rounded-full after:bg-ink',
      )}
    >
      <b className={cn('relative font-medium', marcado && 'text-background')}>{Number(d.slice(8))}</b>
      {etiqueta && !marcado ? (
        <i aria-hidden className="absolute inset-x-0 bottom-0 text-center text-[9px] leading-normal font-semibold tracking-[.06em] text-(--a-txt2) uppercase not-italic">
          {etiqueta}
        </i>
      ) : null}
      {clase ? <u aria-hidden className={cn('absolute size-[5px] rounded-full', marcado ? 'top-2 left-[calc(50%+8px)] bg-background' : 'top-[5px] left-[calc(50%+12px)] bg-em')} /> : null}
    </button>
  );
}

/** De siete en siete: los renglones de la rejilla. */
function semanas<T>(celdas: T[]): T[][] {
  return Array.from({ length: Math.ceil(celdas.length / 7) }, (_, i) => celdas.slice(i * 7, i * 7 + 7));
}

/** Una rejilla: `role="grid"` con sus semanas; los 4 px entre semanas de antes (`gap-y-1`). */
function Rejilla({ nombre, celdas }: { nombre: string; celdas: ReactNode[] }) {
  return (
    <div role="grid" aria-label={nombre} className="flex flex-col gap-1">
      {semanas(celdas).map((fila, i) => (
        <div key={i} role="row" className="grid grid-cols-7">
          {fila}
        </div>
      ))}
    </div>
  );
}

/** El `ref` es para sacudirlo al tocar un día que no se puede. */
export function Calendario({ ref, ...props }: Props & { ref?: Ref<HTMLDivElement> }) {
  const dias = diasCelular(props.sel, props.lim);
  const meses = mesesComputadora(props.sel, props.lim);
  // El último día que tuvo el foco: el que entra con Tab al volver.
  const [foco, setFoco] = useState<string | null>(null);
  const tabCel = diaConTab(dias, props.sel, props.lim, foco);
  const tabPc = diaConTab(meses.flatMap((m) => celdasMes(m).dias), props.sel, props.lim, foco);
  const celda = (d: string, tab: string) => (
    <div key={d} role="gridcell">
      <Dia d={d} {...props} tab={d === tab} onFoco={setFoco} />
    </div>
  );

  /** Las teclas de la rejilla: buscan el día de destino en el mismo ancho (si no está o no se puede, no se mueve). */
  function tecla(e: KeyboardEvent<HTMLDivElement>) {
    // Con Alt, Ctrl o Cmd la tecla es del navegador (Alt+← regresa de página): no se toca.
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const desde = (e.target as HTMLElement).closest<HTMLElement>('[data-dia]')?.dataset.dia;
    const a = desde ? diaPorTecla(desde, e.key, props.lim.today) : null;
    if (!desde || (!a && !/^(Arrow|Home$|End$|Page)/.test(e.key))) return;
    e.preventDefault();
    const destino = a ? e.currentTarget.querySelector<HTMLButtonElement>(`button[data-dia="${a}"]`) : null;
    if (destino && !destino.disabled) destino.focus();
  }

  return (
    <div ref={ref}>
      <div className="flex flex-col gap-2 lg:hidden" onKeyDown={tecla}>
        <p className={ET}>{rangoCalendario(dias)}</p>
        <Semana />
        <Rejilla nombre={`Días de tu pausa, ${rangoCalendario(dias)}`} celdas={dias.map((d) => celda(d, tabCel))} />
      </div>
      {/* `.d2-cal2`: dos meses a 24 px; uno solo, de 440 px. */}
      <div className={cn('hidden lg:grid', meses.length > 1 ? 'lg:grid-cols-2 lg:gap-6' : 'lg:grid-cols-[minmax(0,440px)]')} onKeyDown={tecla}>
        {meses.map((m, i) => {
          const c = celdasMes(m);
          return (
            <div key={m} className={cn('flex flex-col gap-2', i > 0 && 'motion-safe:animate-[a-sube_0.4s_var(--a-ease)_both]')}>
              <p className={ET}>{MESES[Number(m.slice(5)) - 1]}</p>
              <Semana />
              <Rejilla
                nombre={`Días de tu pausa, ${MESES[Number(m.slice(5)) - 1]}`}
                celdas={[...Array.from({ length: c.blancos }, (_, j) => <div key={`b${j}`} role="gridcell" />), ...c.dias.map((d) => celda(d, tabPc))]}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
