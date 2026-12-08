'use client';

import { Check } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { ET } from '@/components/alumna/et';
import type { Plan } from '@/lib/alumna/precios';
import { cn } from '@/lib/utils';
import { Infinito } from './boleto';
import { Sello, SinPaquetes } from './planes-lista';

/**
 * Computadora: «¿Cuántas clases quieres?» con una ficha por paquete (el número y su nombre sin el número), el elegido en
 * grande con «Para venir N veces por semana» y «Lo que te sale cada clase». Abre con el recomendado. Sin comprar: el 3
 * pone «Comprar» en la tarjeta grande.
 */
export function PaquetesElige({ plans }: { plans: Plan[] }) {
  const inicial = Math.max(0, plans.findIndex((p) => p.recommended));
  const id = useId();
  const [sel, setSel] = useState(inicial);
  const fichas = useRef<(HTMLButtonElement | null)[]>([]);
  if (plans.length === 0) return <SinPaquetes />;
  const p = plans[Math.min(sel, plans.length - 1)];
  const tope = Math.max(...plans.map((x) => x.perClassCents ?? 0));
  const columnas = plans.length > 6 ? Math.ceil(plans.length / 2) : plans.length;
  const mover = (e: KeyboardEvent, i: number) => {
    if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      const j = e.key === 'Home' ? 0 : plans.length - 1;
      setSel(j);
      fichas.current[j]?.focus();
      return;
    }
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const j = (i + d + plans.length) % plans.length;
    setSel(j);
    fichas.current[j]?.focus();
  };
  return (
    <div className="flex flex-col gap-6">
      <p id={`${id}-cuantas`} className="font-medium">
        ¿Cuántas clases quieres?
      </p>
      <div role="radiogroup" aria-labelledby={`${id}-cuantas`} className="-mt-3 grid gap-2.5" style={{ gridTemplateColumns: `repeat(${columnas}, minmax(0, 1fr))` }}>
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
              onClick={() => setSel(i)}
              onKeyDown={(e) => mover(e, i)}
              className={cn(
                'relative flex min-h-[84px] flex-col items-center justify-center gap-0.5 rounded-[20px] bg-(--a-card) shadow-(--a-card-shadow) outline-none transition-[background-color,color,transform] duration-300 focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none',
                on ? 'bg-ink text-background' : 'hover:-translate-y-[3px] motion-reduce:hover:translate-y-0',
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
              <li key={l} className="flex items-center gap-2 text-sm text-(--a-txt2)">
                <Check aria-hidden className="size-4 text-em-photo" strokeWidth={2.4} />
                {l}
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col items-end gap-1.5 text-right">
          <b className="font-heading text-5xl leading-none font-normal tabular-nums">{p.price}</b>
          <span className="text-sm text-(--a-txt2)">{p.por}</span>
          {/* El 3 pone aquí «Comprar» (`btn('sec xs w', 'Comprar')` en pgPaq2c). */}
        </div>
      </section>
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
