import { CircleAlert, CircleCheck, Clock, Info, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

const TONES = {
  err: { box: 'bg-err-soft text-err-ink', icon: CircleAlert },
  warn: { box: 'bg-warn-soft text-warn', icon: Clock },
  ok: { box: 'bg-ok-soft text-ok', icon: CircleCheck },
  info: { box: 'bg-tint text-ink', icon: Info },
} satisfies Record<string, { box: string; icon: LucideIcon }>;

/**
 * Aviso dentro de la pantalla (kit .alert): ícono y texto sobre un fondo suave del tono.
 * err para lo que salió mal, warn para esperar (reloj), ok para lo que salió bien, info para notas.
 * No se anuncia solo: quien lo usa lo pone dentro de una región role="alert" o role="status".
 */
export function Notice({
  tone,
  icon,
  children,
  className,
}: {
  tone: keyof typeof TONES;
  icon?: LucideIcon;
  children: React.ReactNode;
  className?: string;
}) {
  const Icon = icon ?? TONES[tone].icon;
  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-[var(--r-m)] px-4 py-3.5 text-base leading-[1.45] motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1',
        TONES[tone].box,
        className,
      )}
    >
      <Icon aria-hidden className="mt-0.5 size-5 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
