import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';

/**
 * Un sello de tinta (`selloD` con `f-tinta`): dos aros, el número y «clases». Logrado, se estampa al entrar con su
 * giro; el que sigue y los que faltan, punteados y quietos. `cuenta`: el número sube contando (la meta lograda).
 * Decorativo: quien lo usa pone el texto para el lector de pantalla. (`leading-none` va después del tamaño: `cn` lo quitaría.)
 */
export function Sello({ n, estado, giro = 0, grande = false, cuenta = false, retraso }: { n: number; estado: 'rec' | 'on' | 'sig' | 'no'; giro?: number; grande?: boolean; cuenta?: boolean; /** Cuándo se estampa ("0.41s"). */ retraso?: string }) {
  const apagado = estado === 'sig' || estado === 'no';
  return (
    <span
      aria-hidden
      className={cn(
        'relative grid aspect-square shrink-0 place-content-center place-items-center',
        grande ? 'w-[188px]' : 'w-[84px]',
        estado === 'rec' ? 'text-em' : estado === 'on' ? 'text-ink' : estado === 'sig' ? 'text-ink/[.62]' : 'text-ink/[.32]',
        !apagado && 'a-estampa',
      )}
      style={{ '--a-g': `${giro}deg`, ...(retraso ? { '--a-d': retraso } : {}) } as CSSProperties}
    >
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full overflow-visible">
        <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth={apagado ? 1.6 : grande ? 2.2 : 2.6} strokeDasharray={apagado ? '3 5' : undefined} />
        {apagado ? null : <circle cx="50" cy="50" r="39" fill="none" stroke="currentColor" strokeWidth={1} />}
      </svg>
      <b className={cn('relative font-heading font-normal', grande ? 'text-[76px]' : 'text-[30px]', 'leading-none tabular-nums', cuenta && 'a-cuenta')} style={cuenta ? ({ '--a-h': n, '--a-dc': '0.8s' } as CSSProperties) : undefined}>
        {cuenta ? null : n}
      </b>
      <i className={cn('relative font-semibold tracking-[.14em] uppercase not-italic', grande ? 'mt-1 text-[13px]' : 'mt-0.5 text-[9px]')}>{n === 1 ? 'clase' : 'clases'}</i>
    </span>
  );
}
