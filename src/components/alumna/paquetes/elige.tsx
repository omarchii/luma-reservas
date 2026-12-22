'use client';

import { Check } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ET } from '@/components/alumna/et';
import type { Plan } from '@/lib/alumna/precios';
import { moverEn } from '@/lib/teclas';
import { cn } from '@/lib/utils';
import { Infinito } from './boleto';
import { NoAlcanza, Sello, SinPaquetes } from './planes-lista';

/**
 * Elegir con las fichas y la tarjeta de detalle (Elige tu paquete en computadora, N2; pieza b, `b-mas.css`). `sel`: el
 * typeId elegido; `ocupado`: tocó «Continuar» (ninguna ficha se toca y las demás quedan al 55 %, `.gn-b-ocup .pe-o`);
 * `noAlcanza`: los que no cubren su clase (la tarjeta lo dice bajo sus palomitas); `accion`: «Continuar», bajo el precio
 * con 12 de aire (`.gn-b-d .pe-b .btn`); `debajo`: lo que va entre la tarjeta y «Lo que te sale cada clase» (la nota).
 */
export type EleccionFichas = { sel: string; onSel: (typeId: string) => void; ocupado: boolean; noAlcanza: (typeId: string) => boolean; noAlcanzaTexto: string; accion: ReactNode; debajo?: ReactNode };

/**
 * Computadora: «¿Cuántas clases quieres?» con una ficha por paquete (el número y su nombre sin el número), el elegido en
 * grande con «Para venir N veces por semana» y «Lo que te sale cada clase». Abre con el recomendado, o con
 * `abre` (la muestra de quien nunca ha venido, R33; el que tocó en el sitio web, `PaquetesEligeSenalado`). `comprar`: lo que va
 * bajo el precio del marcado («Comprar», con «Cobrar en línea» encendido, N4; «Pedirlo por WhatsApp», apagado); sin él, nada.
 */
export function PaquetesElige({ plans, eleccion, abre, comprar }: { plans: Plan[]; eleccion?: EleccionFichas; abre?: string; comprar?: (p: Plan) => ReactNode }) {
  const inicial = Math.max(0, plans.findIndex((p) => p.recommended));
  const id = useId();
  const [propio, setPropio] = useState(() => {
    const i = plans.findIndex((p) => p.id === abre);
    return i >= 0 ? i : inicial;
  });
  const fichas = useRef<(HTMLButtonElement | null)[]>([]);
  if (plans.length === 0) return <SinPaquetes />;
  // Con `eleccion` manda quien la da (Elige tu paquete); sin ella, como siempre en Paquetes.
  const marcada = eleccion ? plans.findIndex((x) => x.id === eleccion.sel) : -1;
  // Un marcado que ya no está en la lista (se recargó) cae en el recomendado, como abre Paquetes.
  const sel = eleccion ? (marcada >= 0 ? marcada : inicial) : propio;
  const setSel = (i: number) => (eleccion ? eleccion.onSel(plans[i].id) : setPropio(i));
  const ocupado = !!eleccion?.ocupado;
  const p = plans[Math.min(sel, plans.length - 1)];
  const suComprar = comprar?.(p) ?? null;
  const tope = Math.max(...plans.map((x) => x.perClassCents ?? 0));
  const columnas = plans.length > 6 ? Math.ceil(plans.length / 2) : plans.length;
  // Las flechas dan la vuelta; Inicio y Fin van a la primera y a la última (como la pista del panel).
  const mover = (e: KeyboardEvent, i: number) => {
    const j = moverEn(e.key, i, plans.length - 1);
    if (j === null) return;
    e.preventDefault();
    setSel(j);
    fichas.current[j]?.focus();
  };
  return (
    // Elige tu paquete sigue a su dibujo (`.ln.pc .pe{gap:16px}`, la pregunta 16 sobre las fichas); Paquetes, como hoy.
    <div className={cn('flex flex-col', eleccion ? 'gap-4' : 'gap-6')}>
      <p id={`${id}-cuantas`} className="font-medium">
        ¿Cuántas clases quieres?
      </p>
      <div role="radiogroup" aria-labelledby={`${id}-cuantas`} className={cn('grid gap-2.5', !eleccion && '-mt-3')} style={{ gridTemplateColumns: `repeat(${columnas}, minmax(0, 1fr))` }}>
        {plans.map((x, i) => {
          const on = x === p;
          return (
            <button
              key={x.id}
              ref={(el) => {
                fichas.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={x.recommended ? `${x.name}, recomendado` : x.name}
              tabIndex={on ? 0 : -1}
              disabled={ocupado}
              onClick={() => setSel(i)}
              onKeyDown={(e) => mover(e, i)}
              className={cn(
                'relative flex min-h-[84px] flex-col items-center justify-center gap-0.5 rounded-[20px] bg-(--a-card) shadow-(--a-card-shadow) outline-none transition-[background-color,color,transform] duration-300 focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none',
                on ? 'bg-ink text-background' : 'hover:-translate-y-[3px] motion-reduce:hover:translate-y-0',
                // La opacidad de las demás mientras espera, en 200 ms (`.gn-b-pc .gn-b-ocup .pe-o`, b-mas.css); lo demás, en 300.
                eleccion && 'transition-[background-color,color,transform,opacity] duration-[300ms,300ms,300ms,200ms] disabled:cursor-default disabled:hover:translate-y-0',
                ocupado && !on && 'opacity-55',
              )}
            >
              {x.classes === null ? <Infinito /> : <b className="font-heading text-[30px] leading-none font-normal tabular-nums">{x.classes}</b>}
              <i className={cn('px-1.5 text-center text-[10px] leading-[1.35] font-semibold tracking-[.14em] uppercase not-italic', on ? 'text-background/75' : 'text-(--a-txt2)')}>{x.ficha}</i>
              {x.recommended ? <u aria-hidden className="absolute top-2.5 right-3 size-2 rounded-full bg-em" /> : null}
            </button>
          );
        })}
      </div>
      <section aria-labelledby={`${id}-elegido`} className={cn('relative grid grid-cols-[minmax(0,1fr)_200px] items-center gap-6 rounded-[24px] bg-(--a-card) p-7 shadow-(--a-card-shadow)', p.recommended && 'mt-2')}>
        {p.recommended ? <Sello className="left-7" /> : null}
        <div className="flex flex-col gap-2.5">
          <p className={ET}>{p.name}</p>
          <h2 id={`${id}-elegido`} aria-live="polite" className="font-heading text-[28px] leading-[1.1] tracking-normal">{`${p.ritmo ?? (p.subtitle || p.name)}.`}</h2>
          <ul className="flex flex-col gap-2 pt-1">
            {p.incluye.map((l) => (
              // Elige tu paquete: el renglón de 21 del dibujo (hereda 14 × 1,5); Paquetes, el de `text-sm` (20), como hoy.
              <li key={l} className={cn('flex items-center gap-2 text-sm text-(--a-txt2)', eleccion && 'leading-[1.5]')}>
                <Check aria-hidden className="size-4 text-em-photo" strokeWidth={2.4} />
                {l}
              </li>
            ))}
          </ul>
          {/* `.gn-b-pc .gn-b-d .gn-b-no`: 2 px más abajo que las palomitas. */}
          {eleccion?.noAlcanza(p.id) ? <NoAlcanza texto={eleccion.noAlcanzaTexto} className="mt-0.5" /> : null}
        </div>
        <div className="flex flex-col items-end gap-1.5 text-right">
          <b className="font-heading text-5xl leading-none font-normal tabular-nums">{p.price}</b>
          <span className="text-sm text-(--a-txt2)">{p.por}</span>
          {/* Paquetes, «Comprar» (`btn('sec xs w', 'Comprar')` en pgPaq2c); Elige tu paquete, «Continuar». */}
          {eleccion ? <div className="mt-3 w-full">{eleccion.accion}</div> : suComprar ? <div className="mt-3 w-full">{suComprar}</div> : null}
        </div>
      </section>
      {eleccion?.debajo}
      <section aria-labelledby={`${id}-cada`} className="flex flex-col gap-2.5">
        <p id={`${id}-cada`} className={ET}>
          Lo que te sale cada clase
        </p>
        <ul className="flex flex-col gap-2">
          {plans
            .filter((x) => x.perClassCents)
            .map((x) => (
              <li key={x.id} className={cn('grid grid-cols-[110px_minmax(0,1fr)_52px] items-center gap-3 text-sm text-(--a-txt2)', x === p && 'font-medium text-ink')}>
                <span className="truncate">{x.name}</span>
                <i aria-hidden className="h-1.5 rounded-[3px] bg-ink/8">
                  <b className={cn('block h-full rounded-[3px]', x === p ? 'bg-em' : 'bg-ink/30')} style={{ width: `${((x.perClassCents! / tope) * 100).toFixed(1)}%` }} />
                </i>
                {/* `.num` (linea.css): el precio en carbón en todos, no solo en el elegido. */}
                <span className="text-right font-heading text-[15px] text-ink tabular-nums">{x.perClassLabel}</span>
              </li>
            ))}
        </ul>
        {plans.some((x) => x.classes === null) ? <p className="text-sm text-(--a-txt2)">El ilimitado no tiene precio por clase: depende de cuántas vengas.</p> : null}
      </section>
    </div>
  );
}
