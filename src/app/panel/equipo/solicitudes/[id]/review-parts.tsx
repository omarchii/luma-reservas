'use client';

import { ArrowRight } from 'lucide-react';
import { useId } from 'react';
import { Pill } from '@/components/kit/pill';
import { Pista } from '@/components/kit/pista';
import { WebTeamCard } from '@/components/web-preview/team-card';
import { cn } from '@/lib/utils';

/** La tarjeta del kit (d-tj, libre-d.css:5,63): blanca, radio 24, 20 de relleno y 24 en computadora. */
export const CARD = 'rounded-card bg-surface p-5 shadow-card lg:p-6';
/** El antetítulo de tarjeta (d-et, libre-d.css:4): 12, 600, .2em, mayúsculas, gris. */
export const EYEBROW = 'text-xs leading-normal font-semibold tracking-[.2em] text-muted-ink uppercase';
/** «Antes» y «Ahora», sin caja de color (veto del 2026-11-26): línea fina; se distinguen por su título escrito. */
const BLOQUE = 'rounded-[1rem] px-4 py-3.5 shadow-[inset_0_0_0_1px_var(--line)]';

type Card = { name: string; role: string; certification: string; bio: string; photoUrl: string | null };

/**
 * Su tarjeta hoy y como quedaría: lado a lado si caben (30rem de tarjeta, no de ventana: a 1024 no hay lugar junto a «Tu
 * decisión»); si no, una a la vez con el selector.
 * Cada una es una región nombrada por su antetítulo (que sin lugar no se ve, pero se sigue leyendo).
 */
export function CompareCards({ today, next, view, onView }: { today: Card; next: Card; view: 'hoy' | 'nueva'; onView: (v: 'hoy' | 'nueva') => void }) {
  const id = useId();
  return (
    <section aria-label="Comparar tarjetas" className={cn(CARD, '@container/comparar flex flex-col items-center gap-4')}>
      <Pista
        // A todo lo ancho: el relleno mínimo de cada opción es de 2 porque crecen para llenarla. Con la letra «más grande» en
        // celular, letra de 13: así las dos caben enteras.
        className="self-stretch *:px-0.5! @min-[30rem]/comparar:hidden! @max-[16rem]/comparar:*:text-[0.8125rem]!"
        label="Qué versión ver"
        value={view}
        onChange={onView}
        options={[
          { value: 'hoy', label: 'Hoy en tu página' },
          { value: 'nueva', label: 'Como quedaría' },
        ]}
      />
      <div className="grid w-full max-w-[680px] grid-cols-1 @min-[30rem]/comparar:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] @min-[30rem]/comparar:items-center @min-[30rem]/comparar:gap-5">
        <section aria-labelledby={`${id}-hoy`} className={cn('flex min-w-0 flex-col items-center gap-2.5', view === 'nueva' && '@max-[30rem]/comparar:hidden')}>
          <p id={`${id}-hoy`} className={cn(EYEBROW, '@max-[30rem]/comparar:hidden')}>
            Hoy en tu página
          </p>
          <WebTeamCard {...today} caption={null} showBio={false} photoAlt="" />
        </section>
        <ArrowRight aria-hidden className="hidden size-6 text-muted-ink @min-[30rem]/comparar:block" />
        <section aria-labelledby={`${id}-nueva`} className={cn('flex min-w-0 flex-col items-center gap-2.5', view === 'hoy' && '@max-[30rem]/comparar:hidden')}>
          <p id={`${id}-nueva`} className={cn(EYEBROW, '@max-[30rem]/comparar:hidden')}>
            Como quedaría
          </p>
          <WebTeamCard {...next} caption={null} showBio={false} photoAlt="" />
        </section>
      </div>
    </section>
  );
}

/** Lo que cambió en un campo: "Antes" y "Ahora" se distinguen por su título escrito, no solo por el color. */
export function Field({ title, before, children }: { title: string; before: React.ReactNode; children: React.ReactNode }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={cn(CARD, '@container')}>
      <div className="mb-3.5 flex min-h-8 items-center justify-between gap-3">
        <h2 id={headingId} className="text-[22px]">
          {title}
        </h2>
        <Pill tone="accent">Cambió</Pill>
      </div>
      <div className="grid gap-3 @min-[26rem]:grid-cols-2">
        <div className={BLOQUE}>
          <p className={cn(EYEBROW, 'mb-1')}>Antes</p>
          {before}
        </div>
        {children}
      </div>
    </section>
  );
}

export function Now({ children }: { children: React.ReactNode }) {
  return (
    <div className={BLOQUE}>
      <p className={cn(EYEBROW, 'mb-1')}>Ahora</p>
      {children}
    </div>
  );
}

export function Text({ value, muted }: { value: string; muted?: boolean }) {
  return value ? <p className={cn('text-[17px] leading-normal whitespace-pre-line', muted && 'text-muted-ink')}>{value}</p> : <p className="text-muted-ink">(vacía)</p>;
}
