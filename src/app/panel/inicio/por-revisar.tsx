import { Check, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { ArchPortrait } from '@/components/kit/arch-portrait';
import { EmptyState } from '@/components/kit/empty-state';
import { buttonVariants } from '@/components/ui/button';
import { formatWhen } from '@/lib/dates';
import { requestTitle } from '@/lib/text';
import { cn } from '@/lib/utils';
import { CARD, EYEBROW, order } from './estilos';

export type PendingItem = { id: string; name: string; changes: string[]; updatedAt: Date; photoUrl: string | null };

/** "Por revisar": las solicitudes de las coaches. La más vieja va grande, con su foto; las demás, en lista. */
export function PorRevisar({ items, now, className }: { items: PendingItem[]; now: Date; className?: string }) {
  const [first, ...rest] = items;
  return (
    <section aria-labelledby="revisar-t" className={cn(CARD, 'rise flex flex-col gap-2.5 shadow-[var(--shadow),0_0_0_1px_var(--line)]', className)} style={order(2)}>
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 id="revisar-t" className={EYEBROW}>
          Por revisar
        </h2>
        {items.length > 0 && (
          <span className="inline-grid h-[22px] min-w-[22px] place-items-center rounded-full bg-[var(--hi)] px-1.5 text-sm leading-none font-semibold text-[var(--on-hi)] tabular-nums">
            {items.length}
            <span className="sr-only">{items.length === 1 ? ' solicitud' : ' solicitudes'}</span>
          </span>
        )}
      </div>
      {first ? (
        <div className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-3.5 lg:flex-1 lg:grid-cols-1 lg:content-between lg:justify-items-start">
          <ArchPortrait src={first.photoUrl} alt="" className="w-28 lg:w-[150px]" />
          <div>
            <h3 className="text-lg leading-[1.3] font-medium">{requestTitle(first.name, first.changes)}</h3>
            <p className="text-base text-muted-foreground">Lo mandó {formatWhen(first.updatedAt, now)}. Sale en tu página solo si lo apruebas.</p>
          </div>
          <Link href={`/panel/equipo/solicitudes/${first.id}`} className={cn(buttonVariants(), 'col-span-full w-full')}>
            Revisar<span className="sr-only">: {requestTitle(first.name, first.changes)}</span>
          </Link>
        </div>
      ) : (
        <EmptyState level={3} title="Nada por revisar" icon={<Check aria-hidden />} className="pt-2 pb-1">
          Cuando una coach proponga un cambio a su perfil, aparece aquí.
        </EmptyState>
      )}
      {rest.length > 0 && (
        <ul className="mt-1 flex flex-col border-t border-[var(--line)]">
          {rest.map((p) => (
            <li key={p.id} className="border-b border-[var(--line)] last:border-b-0">
              <Link href={`/panel/equipo/solicitudes/${p.id}`} className="flex min-h-12 items-center gap-3 py-2 hover:text-em">
                <span className="flex-1">{requestTitle(p.name, p.changes)}</span>
                <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
