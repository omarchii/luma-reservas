import Link from 'next/link';
import { aButton } from '@/components/alumna/button';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ET } from '@/components/alumna/et';
import { Hora } from '@/components/alumna/hora';
import type { Proxima } from '@/lib/alumna/rail';
import { cn } from '@/lib/utils';

/**
 * «Tu próxima clase»: la tarjeta blanca con su coach, la hora y «Ver mi reserva». La usan la columna derecha del
 * horario y Tu cuenta en computadora. Sin clase reservada, la columna del horario dice otra cosa (no es de aquí).
 */
export function ProximaClase({ proxima: p, idTitulo, nivel: Titulo = 'h3', className }: { proxima: Proxima; idTitulo: string; /** El nivel del título: h3 en la columna del horario, h2 en Tu cuenta. */ nivel?: 'h2' | 'h3'; className?: string }) {
  return (
    <section aria-labelledby={idTitulo} className={cn('flex flex-col gap-3.5 rounded-[24px] border border-transparent bg-(--a-card) p-4 shadow-(--a-card-shadow)', className)}>
      <Titulo id={idTitulo} className={ET}>
        Tu próxima clase
      </Titulo>
      <div className="flex items-center gap-4">
        <CoachAvatar coach={p.coach} size="l" />
        <span className="flex min-w-0 flex-col gap-[3px]">
          <Hora time={p.time} />
          <b className="font-medium">{p.day.title}</b>
          <span className="text-sm text-(--a-txt2)">
            Con {p.coach.short} · reformer {p.reformer}
          </span>
        </span>
      </div>
      <Link href="/mis-clases" className={cn(aButton({ variant: 'outline', size: 'sm' }), 'self-start px-4')}>
        Ver mi reserva
      </Link>
    </section>
  );
}
