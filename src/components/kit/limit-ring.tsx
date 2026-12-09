'use client';

import { graphemes } from '@/lib/content/limits';
import { cn } from '@/lib/utils';

/** Lo que se dice al intentar guardar un texto que no cabe. */
export const OVER_LIMIT = 'Acórtalo para que quepa en tu página.';

/**
 * Cómo va un texto contra su límite, contando letras visibles como el servidor (limitedText).
 * `kept` es lo que sí cabe y `extra` lo que sobra, para mostrarlo tachado.
 */
export function limitState(text: string, max: number) {
  const g = graphemes(text);
  const over = Math.max(0, g.length - max);
  return { used: g.length, max, over, ratio: Math.min(1, g.length / max), kept: g.slice(0, max).join(''), extra: g.slice(max).join('') };
}

/** Tramo en el que va el texto. Solo se anuncia al cambiar de tramo, no con cada tecla. */
function stage(used: number, max: number): 'normal' | 'near' | 'full' | 'over' {
  if (used > max) return 'over';
  if (used === max) return 'full';
  if (used >= Math.floor(max * 0.9)) return 'near';
  return 'normal';
}

const ANNOUNCE = {
  normal: () => '',
  near: (max: number) => `Ya casi llegas a las ${max} letras.`,
  full: (max: number) => `Llegaste a las ${max} letras.`,
  over: (max: number) => `Te pasaste de las ${max} letras. Lo que sobra no cabe en tu página.`,
} as const;

const R = 9;
const C = 2 * Math.PI * R;

/**
 * Anillo que se llena (kit .counter .ring). Pasado el límite se pone en tierra, como los demás errores de un campo, y dice "Te pasaste por N".
 * `id` va en el texto visible ("142 de 180"), que el campo enlaza con aria-describedby. Ese texto no es
 * una región viva: el lector de pantalla solo oye un aviso aparte al acercarse, llegar o pasarse del límite.
 */
export function LimitRing({ text, max, id, className }: { text: string; max: number; id?: string; className?: string }) {
  const s = limitState(text, max);
  const at = stage(s.used, max);
  return (
    <span className={cn('inline-flex items-center gap-2 text-base tabular-nums text-muted-foreground', s.over > 0 && 'font-semibold text-em', className)}>
      <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden className="-rotate-90">
        <circle cx="11" cy="11" r={R} fill="none" stroke="var(--line)" strokeWidth="3" />
        <circle
          cx="11"
          cy="11"
          r={R}
          fill="none"
          stroke="var(--em)"
          strokeWidth="3"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - s.ratio)}
          strokeLinecap="round"
          className="transition-[stroke-dashoffset,stroke] duration-[var(--t-base)] ease-[var(--e-out)] motion-reduce:transition-none"
        />
      </svg>
      <span id={id}>{s.over > 0 ? `Te pasaste por ${s.over}` : `${s.used} de ${max}`}</span>
      <span className="sr-only" aria-live="polite">
        {ANNOUNCE[at](max)}
      </span>
    </span>
  );
}
