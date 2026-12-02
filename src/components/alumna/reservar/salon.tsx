'use client';

import { Check, User } from 'lucide-react';
import type { Seat } from '@/lib/alumna/clase';
import { cn } from '@/lib/utils';
import { CamaSvg } from './cama';

type Props = {
  seats: Seat[];
  chosen: string | null;
  onChoose: (id: string) => void;
  disabled?: boolean;
};

/**
 * El salón (`.salon` de linea.css): el frente, la coach y los reformers con su estado. El elegido va en tierra con
 * su palomita y dice «Tuyo»; uno ocupado va apagado y no se puede tocar.
 */
export function Salon({ seats, chosen, onChoose, disabled }: Props) {
  const number = seats.find((s) => s.id === chosen && s.free)?.number;
  return (
    <section aria-label="El salón" className="flex flex-col items-center gap-2.5 rounded-[24px] border border-transparent bg-(--a-card) p-4 shadow-(--a-card-shadow) lg:gap-3.5 lg:px-3">
      <div className="flex w-full justify-between text-xs leading-[18px] font-semibold tracking-[.2em] text-(--a-txt2) uppercase">
        <span>Frente del salón</span>
        <span>{seats.length} reformers</span>
      </div>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-(--a-card) px-4 py-2 text-sm leading-5 font-medium shadow-[inset_0_0_0_1px_rgb(44_44_44/0.14)]">
        <User aria-hidden className="size-4" strokeWidth={2} />
        Coach
      </span>
      <div role="group" aria-label="Elige tu reformer" className="grid w-full gap-1 [grid-template-columns:repeat(var(--n),minmax(0,1fr))]" style={{ '--n': seats.length } as React.CSSProperties}>
        {seats.map((s) => {
          const estado = !s.free ? 'tomado' : s.id === chosen ? 'tuyo' : 'libre';
          return (
            <button
              key={s.id}
              type="button"
              data-estado={estado}
              aria-pressed={estado === 'tuyo'}
              aria-label={`Reformer ${s.number}, ${estado === 'tomado' ? 'ocupado' : estado === 'tuyo' ? 'el tuyo' : 'libre'}`}
              disabled={!s.free || disabled}
              onClick={() => onChoose(s.id)}
              className={cn(
                'a-ref flex min-h-11 flex-col items-center gap-1 rounded-[12px] text-sm leading-[21px] text-(--a-txt2) outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed',
                estado === 'tuyo' && 'font-medium text-ink',
              )}
            >
              <span className="relative block w-full max-w-[50px] lg:max-w-[46px]">
                <CamaSvg />
                <span aria-hidden className={cn('absolute inset-x-0 top-[56%] grid -translate-y-1/2 place-items-center font-heading text-[18px]', estado === 'tuyo' ? 'text-background' : estado === 'tomado' ? 'text-ink/45' : 'text-ink')}>
                  {estado === 'tuyo' ? <Check className="size-4" strokeWidth={2} /> : estado === 'tomado' ? <User className="size-4" strokeWidth={2} /> : s.number}
                </span>
              </span>
              <span aria-hidden>{estado === 'tomado' ? ' ' : estado === 'tuyo' ? 'Tuyo' : 'Libre'}</span>
            </button>
          );
        })}
      </div>
      {number ? (
        <p className="text-sm leading-[1.45] text-(--a-txt2)">
          Elegiste el <b className="font-medium text-ink">reformer {number}</b>
        </p>
      ) : null}
    </section>
  );
}
