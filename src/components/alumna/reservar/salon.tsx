'use client';

import { Check, Info, User } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Seat } from '@/lib/alumna/clase';
import { cn } from '@/lib/utils';
import { CamaSvg } from './cama';

type Props = {
  seats: Seat[];
  chosen: string | null;
  onChoose: (id: string) => void;
  disabled?: boolean;
  /** El reformer que le acaban de ganar: dice «Ocupado» en tierra (lectura 22). */
  recien?: string | null;
  /** Cuántas veces le han ganado el lugar: cada vez que sube, el salón se sacude una vez. */
  sacude?: number;
  /** Lo que va abajo de los reformers en lugar de «Elegiste el reformer N» (el aviso de lugar tomado; en «Tu clase», su frase). */
  aviso?: ReactNode;
  /**
   * «Tu clase» (2d, H8): el reformer que ya tiene. Se puede volver a tocar aunque `loadClase` lo traiga ocupado (es
   * suyo). Mientras es el elegido dice «Tuyo»; al elegir otro, ese dice «Nuevo» y el suyo «El de ahora». Elegir lugar
   * (2c) no lo pasa y se queda igual.
   */
  mine?: string | null;
  /**
   * Lo que dice el suyo (`mine`) mientras elige otro. «Ya cambiaste tu clase.» (4c) pasa «Tuyo»: «El de ahora» se parte en
   * dos renglones bajo el reformer.
   */
  mioTexto?: string;
  /** Sin el rótulo «Elegiste el reformer N» (en «Ya cambiaste tu clase.» lo dice el botón, y ella no lo eligió). */
  sinRotulo?: boolean;
  /** Para la hoja de «Tu clase»: en computadora es la ventana de 560 px, no la columna (el dibujo, `.hoja .salon`). */
  className?: string;
};

/** La persona del reformer ocupado (`ic('persona')` del dibujo, 16 px): la de lucide es más angosta y sube 1 px. */
function Persona() {
  return (
    <svg data-persona viewBox="0 0 24 24" aria-hidden focusable="false" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0" />
    </svg>
  );
}

type Estado = 'libre' | 'tuyo' | 'nuevo' | 'ahora' | 'tomado' | 'recien';
const TEXTO: Record<Estado, string> = { libre: 'Libre', tuyo: 'Tuyo', nuevo: 'Nuevo', ahora: 'El de ahora', tomado: ' ', recien: 'Ocupado' };
const ARIA: Record<Estado, string> = { libre: 'libre', tuyo: 'el tuyo', nuevo: 'el nuevo', ahora: 'el que tienes', tomado: 'ocupado', recien: 'se acaba de ocupar' };
/** Cómo se pinta (`data-estado`, alumna.css): el nuevo como el tuyo, en tierra con su palomita. */
const PINTA: Record<Estado, string> = { libre: 'libre', tuyo: 'tuyo', nuevo: 'tuyo', ahora: 'ahora', tomado: 'tomado', recien: 'recien' };

function estadoDe(s: Seat, chosen: string | null, recien: string | null, mine: string | null): Estado {
  if (mine) {
    if (s.id === chosen && (s.free || s.id === mine)) return s.id === mine ? 'tuyo' : 'nuevo';
    if (s.id === mine) return 'ahora';
  }
  if (!s.free) return s.id === recien ? 'recien' : 'tomado';
  return s.id === chosen ? 'tuyo' : 'libre';
}

/**
 * El aviso dentro del salón: ícono y letra en tierra, sin línea (`.nota.err.sin-l`). Una frase por renglón, al centro.
 * Con `renglon` la frase ocupa todo el ancho, pegada a su ícono, sin balancear el corte y sin dejar una palabra sola abajo («le ganaron el último»).
 */
export function SalonAviso({ lineas, id, renglon = false }: { lineas: string[]; id?: string; renglon?: boolean }) {
  return (
    <p id={id} role="alert" className={cn('flex w-full gap-2 text-sm leading-normal text-em', renglon ? 'items-start [text-wrap:pretty]' : 'items-center justify-center text-center [text-wrap:balance]')}>
      <Info aria-hidden className={cn('mt-px size-[18px] shrink-0', !renglon && 'self-start lg:mt-0 lg:self-center')} strokeWidth={1.6} />
      <span className={cn(renglon && 'min-w-0 flex-1')}>
        {lineas.map((l) => (
          <span key={l} className="block">
            {l}{' '}
          </span>
        ))}
      </span>
    </p>
  );
}

/**
 * El salón (`.salon` de linea.css): el frente, la coach y los reformers con su estado. El elegido va en tierra con
 * su palomita y dice «Tuyo»; uno ocupado va apagado y no se puede tocar. En «Tu clase» (`mine`, `salonD` de mas-2d.js)
 * el que tiene dice «El de ahora» mientras elige otro (`.ref.d2-mio`: letra carbón, sin negritas, y contorno punteado).
 */
export function Salon({ seats, chosen, onChoose, disabled, recien = null, sacude = 0, aviso, mine = null, mioTexto, sinRotulo = false, className }: Props) {
  const number = seats.find((s) => s.id === chosen && s.free)?.number;
  return (
    // `key`: cada vez que le ganan el lugar se vuelve a montar y el sacudido corre otra vez.
    <section
      key={sacude}
      aria-label="El salón"
      className={cn('flex flex-col items-center gap-2.5 rounded-[24px] border border-transparent bg-(--a-card) p-4 shadow-(--a-card-shadow) lg:gap-3.5 lg:px-3', sacude > 0 && 'a-sacude', className)}
    >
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
          const estado = estadoDe(s, chosen, recien, mine);
          const marcado = estado === 'tuyo' || estado === 'nuevo';
          const ocupado = estado === 'tomado' || estado === 'recien';
          return (
            <button
              key={s.id}
              type="button"
              data-estado={PINTA[estado]}
              aria-pressed={marcado}
              aria-label={`Reformer ${s.number}, ${ARIA[estado]}`}
              disabled={ocupado || disabled}
              onClick={() => onChoose(s.id)}
              className={cn(
                'a-ref flex min-h-11 flex-col items-center gap-1 rounded-[12px] text-sm leading-[21px] text-(--a-txt2) outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed',
                marcado && 'font-medium text-ink',
                estado === 'ahora' && 'text-ink',
              )}
            >
              <span className="relative block w-full max-w-[50px] lg:max-w-[46px]">
                <CamaSvg />
                <span aria-hidden className={cn('absolute inset-x-0 top-[56%] grid -translate-y-1/2 place-items-center font-heading text-[18px]', marcado ? 'text-background' : ocupado ? 'text-ink/45' : 'text-ink')}>
                  {marcado ? <Check className="size-4" strokeWidth={2} /> : ocupado ? <Persona /> : s.number}
                </span>
              </span>
              <span aria-hidden className={cn(estado === 'recien' && 'font-medium whitespace-nowrap text-em')}>
                {estado === 'ahora' && mioTexto ? mioTexto : TEXTO[estado]}
              </span>
            </button>
          );
        })}
      </div>
      {aviso ??
        (number && !sinRotulo ? (
          <p className="text-sm leading-[1.45] text-(--a-txt2)">
            Elegiste el <b className="font-medium text-ink">reformer {number}</b>
          </p>
        ) : null)}
    </section>
  );
}
