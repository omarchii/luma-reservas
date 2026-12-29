import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/*
 * El aro de Reportes (`b-aro`, rep-b.css): un círculo de hueso que se cierra en carbón según el por ciento y, si se pide,
 * sigue en tierra. Los tamaños son los del dibujo: `grande`, el de la portada; `paquetes`, el de sus ruedas; `medio`, el de
 * los números; `chico`, el de una hora o una coach. Se puede pintar en el servidor.
 */

const TAMANOS = {
  grande: { caja: 'size-[11.75rem] ventana:size-[14.5rem]', valor: 'text-[2.875rem] leading-[1.1] ventana:text-[3.5rem]', grueso: 7 },
  paquetes: { caja: 'size-[11.5rem]', valor: 'text-[2.125rem] leading-[1.1]', grueso: 9 },
  medio: { caja: 'size-[5.75rem] ventana:size-[6.5rem]', valor: 'text-[1.375rem] ventana:text-[1.5rem]', grueso: 9 },
  chico: { caja: 'size-12', valor: 'text-[0.9375rem]', grueso: 10 },
} as const;

/** Lo que mide la vuelta entera (radio 44 en un cuadro de 100). */
const VUELTA = 2 * Math.PI * 44;

function Arco({ pct, desde = 0, grueso, className }: { pct: number; desde?: number; grueso: number; className: string }) {
  return (
    <circle
      cx="50"
      cy="50"
      r="44"
      strokeWidth={grueso}
      strokeDasharray={`${((pct / 100) * VUELTA).toFixed(1)} ${VUELTA.toFixed(1)}`}
      transform={`rotate(${-90 + desde * 3.6} 50 50)`}
      className={cn('aro-se-cierra', className)}
    />
  );
}

/** Un número que no existe (nada que dividir): la raya, nunca «0 %» (`v-sin`, rep-v.css). */
export function Raya({ className }: { className?: string }) {
  return (
    <b role="img" aria-label="Sin número" className={cn('font-heading font-normal text-muted-ink', className)}>
      —
    </b>
  );
}

export type AroProps = {
  tamano: keyof typeof TAMANOS;
  /** Cuánto se cierra en carbón, de 0 a 100. null o 0: vacío. */
  pct: number | null;
  /** Cuánto sigue en tierra después del carbón («todavía a tiempo»). */
  tierra?: number;
  /** Lo de adentro. null: la raya. Con «%», usa `porCiento` para que no se separen. */
  valor: ReactNode;
  /** El renglón chico bajo el valor («232 de 295»). */
  debajo?: ReactNode;
  className?: string;
};

export function Aro({ tamano, pct, tierra = 0, valor, debajo, className }: AroProps) {
  const t = TAMANOS[tamano];
  return (
    <span className={cn('relative grid shrink-0 place-items-center', t.caja, className)}>
      <svg viewBox="0 0 100 100" aria-hidden className="absolute inset-0 size-full overflow-visible fill-none" strokeLinecap="round">
        <circle cx="50" cy="50" r="44" strokeWidth={t.grueso} className="stroke-hueso" />
        {pct ? <Arco pct={pct} grueso={t.grueso} className="stroke-ink" /> : null}
        {tierra > 0 ? <Arco pct={tierra} desde={pct ?? 0} grueso={t.grueso} className="stroke-em" /> : null}
      </svg>
      <span className="relative flex flex-col items-center gap-1 text-center leading-[1.15]">
        {valor === null ? (
          <Raya className={t.valor} />
        ) : (
          <b className={cn('whitespace-nowrap', tamano === 'chico' ? 'font-semibold' : 'font-heading font-normal', t.valor)}>{valor}</b>
        )}
        {debajo ? <em className="text-[1rem] text-muted-ink not-italic">{debajo}</em> : null}
      </span>
    </span>
  );
}

/** «79 %», con espacio duro: el número y su «%» nunca quedan en dos renglones. null si no hay de qué dividir. */
export const porCiento = (pct: number | null): string | null => (pct === null ? null : `${pct}\u00a0%`);
