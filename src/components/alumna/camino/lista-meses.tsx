'use client';

import { useState } from 'react';
import { aButton } from '@/components/alumna/button';
import { filaDia, type MesTomadas } from '@/lib/alumna/camino-vista';
import { timeLabel } from '@/lib/booking/time';

/** Cuántos meses se ven al abrir (`PINTA.lista`: dos) y cuántos suma «Ver meses anteriores» (uno). */
const AL_ABRIR = 2;

/**
 * Cada mes en su tarjeta (`.d2-lm`), de la clase más nueva a la más vieja (H13); en computadora, dos por renglón
 * (`.d2-lg`). Los datos ya llegaron todos: «Ver meses anteriores» suma uno sin ir al servidor y no hay «Cargando…».
 */
export function ListaMeses({ meses, cortos }: { meses: MesTomadas[]; cortos: Record<string, string> }) {
  const [ver, setVer] = useState(AL_ABRIR);
  return (
    <>
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start">
        {meses.slice(0, ver).map((g) => (
          <section key={g.month} aria-labelledby={`m-${g.month}`} className="flex flex-col rounded-[24px] border border-transparent bg-(--a-card) p-4 shadow-(--a-card-shadow)">
            <div className="mb-2 flex items-center justify-between gap-3">
              <h2 id={`m-${g.month}`} className="font-heading text-(length:--a-l-h3) leading-6">
                {g.titulo}
              </h2>
              <span className="text-sm leading-[1.45] text-(--a-txt2)">{g.clases.length === 1 ? '1 clase' : `${g.clases.length} clases`}</span>
            </div>
            <ul>
              {g.clases.map((t) => {
                const d = filaDia(t.date);
                return (
                  <li key={t.bookingId} className="grid min-h-[60px] grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-3.5 border-t border-(--a-hair) py-2.5">
                    <span className="flex flex-col items-center leading-none">
                      <b className="font-heading text-[22px] font-normal tabular-nums">{d.dia}</b>
                      <i className="mt-[3px] text-[11px] font-semibold tracking-[.08em] text-(--a-txt2) uppercase not-italic">{d.semana}</i>
                    </span>
                    <span className="flex min-w-0 flex-col gap-px">
                      <b className="font-medium">{timeLabel(t.time)}</b>
                      <span className="truncate text-sm leading-[1.45] text-(--a-txt2)">Con {cortos[t.coachId] ?? t.coachName}</span>
                    </span>
                    <span className="text-sm leading-[1.45] text-(--a-txt2)">Reformer {t.reformer}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      {ver < meses.length ? (
        <div className="flex justify-center">
          <button type="button" onClick={() => setVer((v) => v + 1)} className={aButton({ variant: 'outline', size: 'sm' })}>
            Ver meses anteriores
          </button>
        </div>
      ) : null}
    </>
  );
}
