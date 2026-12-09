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

/**
 * El camino de un cambio de la coach: los tres pasos en una fila (Mi perfil, bloque 5; `.b5-ps`, p5-linea.css:130-134),
 * cada uno con su círculo y su nombre, sin la frase de abajo. El de ahora (o el que regresó a ella) va en carbón.
 */
export function ProposalSteps({ stage, className }: { stage: ProposalStage; className?: string }) {
  const marks = MARKS[stage];
  const pasos: { icon: LucideIcon; title: string }[] = [
    { icon: Pencil, title: 'Tú propones' },
    { icon: Eye, title: 'Gerencia revisa' },
    { icon: Globe, title: 'Sale en la página' },
  ];
  return (
    <ol aria-label="Cómo llega tu cambio a la página" className={cn('flex gap-1.5', className)}>
      {pasos.map((p, i) => {
        const mark = marks[i];
        const aqui = mark === 'now' || mark === 'back';
        const Icon = p.icon;
        return (
          <li
            key={p.title}
            aria-current={aqui ? 'step' : undefined}
            className={cn(
              'flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center text-[0.8125rem] leading-[1.2] text-muted-ink lg:flex-row lg:justify-center lg:gap-2.5 lg:text-sm',
              aqui && 'font-semibold text-ink',
            )}
          >
            <span
              aria-hidden
              className={cn(
                'grid size-10 flex-none place-items-center rounded-full transition-[background-color,color] duration-200',
                aqui ? 'bg-ink text-background' : 'bg-background shadow-[inset_0_0_0_1px_var(--line)]',
              )}
            >
              <Icon className="size-5" />
            </span>
            <span>
              {p.title}
              {mark && <span className="sr-only"> ({SR[mark]})</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
