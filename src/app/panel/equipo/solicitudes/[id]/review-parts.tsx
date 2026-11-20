'use client';

import { ArrowRight } from 'lucide-react';
import { useId } from 'react';
import { Pill } from '@/components/kit/pill';
import { Segmented } from '@/components/kit/segmented';
import { WebTeamCard } from '@/components/web-preview/team-card';
import { cn } from '@/lib/utils';

export const CARD = 'rounded-[var(--r-l)] bg-surface p-5 shadow-[0_0_0_1px_var(--line)] lg:p-6';
export const EYEBROW = 'text-[13px] leading-[1.2] font-medium tracking-[.16em] text-muted-foreground uppercase';

type Card = { name: string; role: string; certification: string; bio: string; photoUrl: string | null };

/**
 * Su tarjeta hoy y como quedaría: lado a lado en computadora; en el celular, una a la vez con el selector.
 * Cada una es una región nombrada por su antetítulo (que en el celular no se ve, pero se sigue leyendo).
 */
export function CompareCards({ today, next, view, onView }: { today: Card; next: Card; view: 'hoy' | 'nueva'; onView: (v: 'hoy' | 'nueva') => void }) {
  const id = useId();
  return (
    <section aria-label="Comparar tarjetas" className={cn(CARD, 'flex flex-col items-center gap-4')}>
      <Segmented
        className="lg:hidden"
        label="Qué versión ver"
        value={view}
        onChange={onView}
        options={[
          { value: 'hoy', label: 'Hoy en tu página' },
          { value: 'nueva', label: 'Como quedaría' },
        ]}
      />
      <div className="grid w-full max-w-[680px] grid-cols-1 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:items-center lg:gap-5">
        <section aria-labelledby={`${id}-hoy`} className={cn('flex min-w-0 flex-col items-center gap-2.5', view === 'nueva' && 'max-lg:hidden')}>
          <p id={`${id}-hoy`} className={cn(EYEBROW, 'max-lg:hidden')}>
            Hoy en tu página
          </p>
          <WebTeamCard {...today} caption={null} showBio={false} photoAlt="" />
        </section>
        <ArrowRight aria-hidden className="hidden size-6 text-muted-foreground lg:block" />
        <section aria-labelledby={`${id}-nueva`} className={cn('flex min-w-0 flex-col items-center gap-2.5', view === 'hoy' && 'max-lg:hidden')}>
          <p id={`${id}-nueva`} className={cn(EYEBROW, 'max-lg:hidden')}>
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
    <section aria-labelledby={headingId} className={CARD}>
      <div className="mb-3.5 flex min-h-8 items-center justify-between gap-3">
        <h2 id={headingId} className="text-[22px]">
          {title}
        </h2>
        <Pill tone="accent">Cambió</Pill>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-[var(--r-m)] bg-tint px-4 py-3.5">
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
    <div className="rounded-[var(--r-m)] bg-ok-soft px-4 py-3.5">
      <p className={cn(EYEBROW, 'mb-1')}>Ahora</p>
      {children}
    </div>
  );
}

export function Text({ value, muted }: { value: string; muted?: boolean }) {
  return value ? <p className={cn('text-[17px] leading-normal whitespace-pre-line', muted && 'text-muted-foreground')}>{value}</p> : <p className="text-muted-foreground">(vacía)</p>;
}
