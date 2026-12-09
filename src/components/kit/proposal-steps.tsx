import { Eye, Globe, Pencil, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Dónde va el cambio de una coach:
 * - idle: no hay nada en camino.
 * - editing: está escribiendo su propuesta.
 * - review: la mandó y gerencia la revisa.
 * - adjust: gerencia no aceptó el cambio (el turno regresa a ella).
 * - approved: la aprobaron y sale cuando se publique.
 */
export type ProposalStage = 'idle' | 'editing' | 'review' | 'adjust' | 'approved';

/** Se marca quién tiene el turno: ella (también sin cambios o si no se lo aceptaron), Gerencia o la página (p5-linea.js:229). */
const TURNO: Record<ProposalStage, 0 | 1 | 2> = { idle: 0, editing: 0, adjust: 0, review: 1, approved: 2 };

/**
 * El camino de un cambio de la coach: los tres pasos en una fila (Mi perfil, bloque 5; `.b5-ps`, p5-linea.css:130-134),
 * cada uno con su círculo y su nombre, sin la frase de abajo. El de quien tiene el turno va en carbón.
 */
export function ProposalSteps({ stage, className }: { stage: ProposalStage; className?: string }) {
  const pasos: { icon: LucideIcon; title: string }[] = [
    { icon: Pencil, title: 'Tú propones' },
    { icon: Eye, title: 'Gerencia revisa' },
    { icon: Globe, title: 'Sale en la página' },
  ];
  return (
    <ol aria-label="Cómo llega tu cambio a la página" className={cn('flex gap-1.5', className)}>
      {pasos.map((p, i) => {
        const aqui = i === TURNO[stage];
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
              {/* Para el lector: el color no se lee. */}
              {aqui && <span className="sr-only"> (aquí vas)</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
