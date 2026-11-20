import { cn } from '@/lib/utils';

const TONES = {
  ok: 'bg-ok-soft text-ok',
  warn: 'bg-warn-soft text-warn',
  accent: 'bg-accent text-accent-foreground',
} as const;

/**
 * Sello redondo de 72 px con un ícono (kit .seal): encabeza las pantallas de un solo mensaje,
 * como "Revisa tu correo" o "Este enlace ya no sirve". Decorativo: el título dice lo que pasa.
 */
export function Seal({ tone = 'ok', children, className }: { tone?: keyof typeof TONES; children: React.ReactNode; className?: string }) {
  return (
    <div aria-hidden className={cn('grid size-[72px] place-items-center rounded-full [&_svg]:size-[30px]', TONES[tone], className)}>
      {children}
    </div>
  );
}
