'use client';

import { useRef, type CSSProperties, type KeyboardEvent } from 'react';
import { DIAS_ABREV } from '@/lib/fechas-es';
import { celdaTrasTecla, claveDe, diaYHora, diceCelda, empiezaLaTarde, horaCorta, marcoDe, type Celda, type Lugar, type Marco } from '@/lib/panel/reportes/rejilla';
import { cn } from '@/lib/utils';

/*
 * La rejilla de día y hora (`r-rj` y `b-di`, rep-comun.css y rep-b.css): un disco por hora, que crece con lo lleno y trae su
 * por ciento; la llena, en carbón. De lunes a sábado o hasta el domingo, y con las horas que haya.
 */

export type RejillaProps = {
  celdas: readonly Celda[];
  /** Cómo se llama, para el lector: «Ocupación por día y hora». */
  etiqueta: string;
  /** La puesta. Con `alElegir`, los discos se tocan: con el dedo, con las flechas o, con ratón, al pasar encima. */
  elegida?: Lugar | null;
  alElegir?: (c: Lugar) => void;
  /** Los días y horas de una rejilla más grande de la que esta es parte (las de una coach): las que no son suyas van en blanco. */
  marco?: Marco;
};

function Disco({ pct, elegida }: { pct: number | null; elegida: boolean }) {
  const llena = pct === 100;
  return (
    <span
      style={{ '--d': Math.sqrt((pct ?? 0) / 100).toFixed(3) } as CSSProperties}
      className={cn(
        'relative grid size-[var(--disco)] place-items-center rounded-full outline-none transition-shadow duration-200 group-focus-visible/celda:outline-2 group-focus-visible/celda:outline-offset-[5px] group-focus-visible/celda:outline-ink motion-reduce:transition-none',
        elegida ? 'shadow-[0_0_0_2px_var(--surface),0_0_0_3.5px_var(--ink)]' : 'shadow-[inset_0_0_0_1px_rgb(44_44_44/.2)]',
      )}
    >
      <span aria-hidden className={cn('disco-crece absolute inset-0 scale-(--d) rounded-full', llena ? 'bg-ink' : 'bg-arena')} />
      <em className={cn('relative text-[length:var(--letra)] leading-none not-italic tabular-nums', llena ? 'text-luma-ivory' : 'text-ink', elegida || llena ? 'font-semibold' : 'font-medium')}>{pct ?? '—'}</em>
    </span>
  );
}

export function Rejilla({ celdas, etiqueta, elegida = null, alElegir, marco }: RejillaProps) {
  const raiz = useRef<HTMLDivElement>(null);
  const m = marco ?? marcoDe(celdas);
  const tarde = empiezaLaTarde(m.horas);
  const siete = m.dias.length === 7;
  const puesta = elegida && claveDe(elegida);
  const conTecla = (e: KeyboardEvent, desde: Celda) => {
    const va = celdaTrasTecla(e.key, desde, celdas, m);
    if (!va) return;
    e.preventDefault();
    alElegir?.(va);
    raiz.current?.querySelector<HTMLElement>(`[data-celda="${claveDe(va)}"]`)?.focus();
  };
  const renglon = 'grid grid-cols-[var(--hora)_repeat(var(--dias),minmax(0,1fr))] items-center';
  return (
    <div
      ref={raiz}
      role={alElegir ? 'grid' : 'table'}
      aria-label={etiqueta}
      style={{ '--dias': m.dias.length } as CSSProperties}
      className={cn(
        'flex flex-col [--letra:.875rem] ventana:[--disco:2.75rem] ventana:[--hora:3rem]',
        // Con domingo, en celular todo se aprieta (`z-rj7`, rep-r.css).
        siete ? 'max-ventana:[--disco:2.125rem] max-ventana:[--hora:2.25rem] max-ventana:[--letra:.8125rem]' : 'max-ventana:[--disco:2.5rem] max-ventana:[--hora:2.75rem]',
        marco ? 'gap-1' : siete ? 'gap-1 ventana:gap-1.5' : 'gap-1.5',
      )}
    >
      <div role="row" className={cn(renglon, 'text-[0.8125rem] font-medium text-muted-ink')}>
        <span />
        {m.dias.map((d) => (
          <span key={d} role="columnheader" className={cn('text-center transition-colors duration-200', elegida?.dia === d && 'font-semibold text-ink')}>
            {DIAS_ABREV[d]}
          </span>
        ))}
      </div>
      {m.horas.map((hora) => (
        <div key={hora} role="row" className={cn(renglon, hora === tarde && 'mt-3.5')}>
          {/* «8:30 AM» no cabe en un renglón: la hora arriba y AM o PM abajo. */}
          <span role="rowheader" className={cn('text-[0.8125rem] font-medium transition-colors duration-200', hora.endsWith(':00') ? 'whitespace-nowrap' : 'leading-[1.2]', elegida?.hora === hora ? 'font-semibold text-ink' : 'text-muted-ink')}>
            {horaCorta(hora)}
          </span>
          {m.dias.map((dia) => {
            const c = celdas.find((x) => x.dia === dia && x.hora === hora);
            if (!c && marco) return <span key={dia} role="cell" />;
            if (!c) {
              return (
                <span key={dia} role={alElegir ? 'gridcell' : 'cell'} aria-label={`${diaYHora({ dia, hora })}: sin clase`} className="grid place-items-center">
                  <span aria-hidden className="h-px w-2.5 bg-(--line-2) opacity-50" />
                </span>
              );
            }
            const alto = cn('flex w-full flex-col items-center justify-center', siete ? 'min-h-10 ventana:min-h-12' : 'min-h-12');
            if (!alElegir) {
              return (
                <span key={dia} role="cell" aria-label={diceCelda(c)} className={alto}>
                  <Disco pct={c.pct} elegida={false} />
                </span>
              );
            }
            const esta = claveDe(c) === puesta;
            return (
              <span key={dia} role="gridcell" aria-selected={esta} className="min-w-0">
                <button
                  type="button"
                  data-celda={claveDe(c)}
                  aria-label={diceCelda(c)}
                  // Con Tab se entra a la puesta; de una a otra, con las flechas.
                  tabIndex={esta ? 0 : -1}
                  onClick={() => alElegir(c)}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && alElegir(c)}
                  onKeyDown={(e) => conTecla(e, c)}
                  className={cn(alto, 'group/celda outline-none')}
                >
                  <Disco pct={c.pct} elegida={esta} />
                </button>
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}
