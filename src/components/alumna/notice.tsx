import { Info, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Un aviso de la línea (`.nota` de linea.css): ícono, letra y una línea fina arriba y otra abajo. Sin caja
 * ni franja de color. El de error va en tierra y lo anuncia el lector de pantalla.
 */
export function ANotice({ tone = 'info', icon: Icon = Info, live = false, className, children }: { tone?: 'info' | 'error'; icon?: LucideIcon; /** Que el lector de pantalla lo diga al aparecer, sin ser un error (role="status"). */ live?: boolean; className?: string; children: React.ReactNode }) {
  const error = tone === 'error';
  return (
    <div role={error ? 'alert' : live ? 'status' : undefined} className={cn('flex items-start gap-3 border-y py-3.5 text-sm leading-normal lg:items-center', error ? 'border-em/35 text-em' : 'border-(--a-hair) text-(--a-txt2)', className)}>
      <Icon aria-hidden className={cn('mt-px size-[18px] shrink-0 lg:mt-0', error ? 'text-em' : 'text-ink')} strokeWidth={1.6} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
