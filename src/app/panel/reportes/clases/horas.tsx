'use client';

import { ChevronDown } from 'lucide-react';
import { useId, useState } from 'react';
import { Aro, porCiento } from '@/components/panel/reportes/aro';
import { Rejilla } from '@/components/panel/reportes/rejilla';
import { LISTA } from '@/components/panel/reportes/tarjeta';
import { diaYHora, marcoDe, masLlena, type Celda, type Lugar } from '@/lib/panel/reportes/rejilla';
import { cn } from '@/lib/utils';

/** Una hora, con lo que se lee abajo de ella: cuántas clases, quién las dio y sus faltas. */
export type HoraDeClases = Celda & { dice: string[] };

/** La rejilla de todas y, abajo, la hora puesta completa (`b-det`). Abre en la más llena. */
export function PorDiaYHora({ celdas, inicial }: { celdas: HoraDeClases[]; /** Solo el muestrario. */ inicial?: Lugar }) {
  const [lugar, setLugar] = useState<Lugar | null>(inicial ?? null);
  const c = celdas.find((x) => x.dia === lugar?.dia && x.hora === lugar.hora) ?? masLlena(celdas);
  if (!c) return null;
  return (
    <>
      <Rejilla celdas={celdas} etiqueta="Ocupación por día y hora" elegida={c} alElegir={setLugar} />
      <div aria-live="polite" className="flex items-center gap-3.5 border-t border-line pt-4">
        <Aro tamano="chico" pct={c.pct} valor={c.pct} />
        <span className="flex min-w-0 flex-col gap-0.5 leading-[1.3]">
          <b className="font-heading text-[1.25rem] font-normal">{diaYHora(c)}</b>
          <em className="text-[0.875rem] text-muted-ink not-italic">{[porCiento(c.pct), `${c.n} de ${c.de}`, ...c.dice].filter(Boolean).join(' · ')}</em>
        </span>
      </div>
    </>
  );
}

export type CoachDeClases = { id: string; nombre: string; dice: string; pct: number | null; deCuantos: string; horas: Celda[] };

/** Las coaches por nombre. Una se abre en su lugar y enseña solo sus horas, en la rejilla de todas (`z-co` y `z-suya`). */
export function PorCoach({ coaches, marco, inicial = null }: { coaches: CoachDeClases[]; marco: Lugar[]; /** Solo el muestrario. */ inicial?: string | null }) {
  const [abierta, setAbierta] = useState<string | null>(inicial);
  const id = useId();
  return (
    <ul className={LISTA}>
      {coaches.map((c, i) => {
        const on = c.id === abierta;
        return (
          <li key={c.id}>
            <button
              type="button"
              aria-expanded={on}
              aria-controls={on ? `${id}${i}` : undefined}
              onClick={() => setAbierta(on ? null : c.id)}
              className="group/coach flex min-h-16 w-full items-center gap-3 rounded-md py-2.5 text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <Aro
                tamano="chico"
                pct={c.pct}
                valor={
                  c.pct === null ? null : (
                    <>
                      <span aria-hidden>{c.pct}</span>
                      <span className="sr-only">{c.pct} por ciento de ocupación, </span>
                    </>
                  )
                }
              />
              <span className="flex min-w-0 flex-1 flex-col gap-px leading-[1.3]">
                <b className="text-[1rem] font-medium wrap-anywhere">{c.nombre}</b>
                <em className="text-[0.875rem] text-muted-ink not-italic">{c.dice}</em>
              </span>
              <span className="text-[0.9375rem] whitespace-nowrap text-muted-ink">{c.deCuantos}</span>
              <ChevronDown
                aria-hidden
                strokeWidth={1.8}
                className={cn('size-[1.125rem] shrink-0 transition-[rotate,color] duration-[250ms] ease-ui motion-reduce:transition-none lg:group-hover/coach:text-em', on ? 'rotate-180 text-ink' : 'text-muted-ink')}
              />
            </button>
            {on ? (
              <div id={`${id}${i}`} className="se-abre pt-1 pb-[1.125rem]">
                <Rejilla celdas={c.horas} etiqueta={`Las horas de ${c.nombre}`} marco={marcoDe(marco)} />
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
