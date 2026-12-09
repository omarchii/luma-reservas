import { CircleAlert, CircleCheck, Clock, Info, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Cada tono con su ícono; todos los íconos en tierra, como en el dibujo (c-err, c-aldia y b1-pie). */
const TONES = {
  err: { box: 'mece font-medium text-em', icon: CircleAlert },
  warn: { box: 'text-muted-ink [&>svg]:text-em', icon: Clock },
  ok: { box: 'font-medium text-ink [&>svg]:text-em', icon: CircleCheck },
  info: { box: 'text-muted-ink [&>svg]:text-em', icon: Info },
} satisfies Record<string, { box: string; icon: LucideIcon }>;

/**
 * Aviso dentro de la pantalla, sin caja (veto de cajas de color; decisión 3): ícono y letra.
 * err para lo que salió mal (tierra, se mece una vez al aparecer), warn para esperar, ok para lo que salió bien, info para notas.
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
    <div className={cn('flex items-start gap-2 text-[0.875rem] leading-[1.35]', TONES[tone].box, className)}>
      <Icon aria-hidden className="size-5 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
