import { Eye, Globe, Pencil, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Dónde va el cambio de una coach:
 * - idle: no hay nada en camino (ningún paso marcado).
 * - editing: está escribiendo su propuesta.
 * - review: la mandó y gerencia la revisa.
 * - adjust: gerencia le pidió un ajuste (el paso 2 regresa a ella).
 * - approved: la aprobaron y sale cuando se publique.
 */
export type ProposalStage = 'idle' | 'editing' | 'review' | 'adjust' | 'approved';
type Mark = 'done' | 'now' | 'back' | null;

const MARKS: Record<ProposalStage, [Mark, Mark, Mark]> = {
  idle: [null, null, null],
  editing: ['now', null, null],
  review: ['done', 'now', null],
  adjust: ['done', 'back', null],
  approved: ['done', 'done', 'now'],
};

// Para el lector: el color y la luz no se leen.
const SR: Record<Exclude<Mark, null>, string> = { done: 'listo', now: 'aquí vas', back: 'te pidieron un ajuste' };

/** Cómo se llaman las personas de gerencia que revisan, para el paso 2: "Ximena, Valeria o Angelia". */
export function reviewersText(names: readonly string[]) {
  if (names.length === 0) return 'Te avisamos cuando responda.';
  if (names.length === 1) return `${names[0]}.`;
  return `${names.slice(0, -1).join(', ')} o ${names[names.length - 1]}.`;
}

/**
 * El camino de un cambio de la coach en 3 pasos (P3 09 .steps): "Tú propones", "Gerencia revisa",
 * "Sale en la página". Se marca el paso actual (con luz, quieta si se pidió reducir movimiento).
 * En el celular van uno debajo de otro con una línea; en computadora, en tres columnas.
 * `size="sm"` es la versión chica (para Inicio): en fila y sin la línea de explicación.
 */
export function ProposalSteps({ stage, reviewers = [], size = 'md', className }: { stage: ProposalStage; reviewers?: readonly string[]; size?: 'md' | 'sm'; className?: string }) {
  const marks = MARKS[stage];
  const steps: { icon: LucideIcon; title: string; text: string }[] = [
    { icon: Pencil, title: 'Tú propones', text: 'Cambia tu foto o tu texto.' },
    { icon: Eye, title: 'Gerencia revisa', text: reviewersText(reviewers) },
    { icon: Globe, title: 'Sale en la página', text: 'Cuando gerencia publica.' },
  ];
  const sm = size === 'sm';
  return (
    <ol aria-label="Cómo llega tu cambio a la página" className={cn('grid', sm ? 'grid-cols-3 gap-2' : 'lg:grid-cols-3', className)}>
      {steps.map((s, i) => {
        const mark = marks[i];
        const Icon = s.icon;
        return (
          <li
            key={s.title}
            aria-current={mark === 'now' || mark === 'back' ? 'step' : undefined}
            className={cn(
              'relative grid text-muted-foreground',
              sm
                ? 'justify-items-center gap-1.5 text-center'
                : 'grid-cols-[44px_1fr] gap-x-3.5 pb-4 last:pb-0 lg:pb-0 lg:pr-5 lg:[&+&]:border-l lg:[&+&]:border-border lg:[&+&]:pl-6',
            )}
          >
            {/* La línea que une los pasos en el celular. */}
            {!sm && i < 2 && <span aria-hidden className={cn('absolute top-11 bottom-0 left-[21px] w-0.5 lg:hidden', mark === 'done' ? 'bg-ok' : 'bg-border')} />}
            <span
              aria-hidden
              className={cn(
                'z-[1] grid place-items-center rounded-full transition-[background-color,color] duration-(--t-base)',
                sm ? 'size-9' : 'row-span-2 size-11',
                mark === 'done' ? 'bg-ok text-white' : mark === 'now' ? 'glow bg-[var(--hi)] text-[var(--on-hi)]' : mark === 'back' ? 'bg-warn-soft text-warn' : 'bg-tint text-ink',
              )}
            >
              <Icon className={sm ? 'size-4' : 'size-[18px]'} />
            </span>
            <b className={cn('font-medium text-ink', sm ? 'text-sm leading-tight' : 'self-end')}>
              {s.title}
              {mark && <span className="sr-only"> ({SR[mark]})</span>}
            </b>
            {!sm && <span>{s.text}</span>}
          </li>
        );
      })}
    </ol>
  );
}
