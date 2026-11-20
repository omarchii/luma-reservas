import Link from 'next/link';
import { cn } from '@/lib/utils';

const CHIP =
  'inline-flex min-h-11 items-center gap-2 rounded-full border px-4 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-[background-color,border-color,color,transform] motion-safe:duration-(--t-fast) motion-safe:active:scale-[.96]';

/** Chips "Todos" y "Sin leer N" (kit .chip). El elegido lleva aria-current; el filtro va en la dirección. */
export function FilterChips({ onlyUnread, unreadCount, className, style }: { onlyUnread: boolean; unreadCount: number; className?: string; style?: React.CSSProperties }) {
  const on = 'border-primary bg-primary text-primary-foreground';
  const off = 'border-field bg-surface hover:border-ink';
  return (
    <nav aria-label="Filtrar avisos" className={cn('flex flex-wrap gap-2.5', className)} style={style}>
      <Link href="/panel/avisos" scroll={false} aria-current={onlyUnread ? undefined : 'page'} className={cn(CHIP, onlyUnread ? off : on)}>
        Todos
      </Link>
      <Link href="/panel/avisos?ver=sin-leer" scroll={false} aria-current={onlyUnread ? 'page' : undefined} className={cn(CHIP, onlyUnread ? on : off)}>
        Sin leer
        <span className="tabular-nums">{unreadCount}</span>
      </Link>
    </nav>
  );
}
