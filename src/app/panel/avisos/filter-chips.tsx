import Link from 'next/link';
import { NavBadge } from '@/components/shell/nav-badge';
import { SEG_PILL, SEG_PILL_OFF, SEG_PILL_ON, SEG_TRACK } from '@/components/kit/segmented-styles';
import { cn } from '@/lib/utils';

/** Filtro "Todos" / "Sin leer N" con la apariencia del selector del kit (.seg). El elegido lleva aria-current; el filtro va en la dirección. */
export function FilterChips({ onlyUnread, unreadCount, order, className }: { onlyUnread: boolean; unreadCount: number; order?: number; className?: string }) {
  return (
    <nav aria-label="Filtrar avisos" className={cn(SEG_TRACK, 'self-start', className)} style={order === undefined ? undefined : ({ '--i': order } as React.CSSProperties)}>
      <Link href="/panel/avisos" scroll={false} aria-current={onlyUnread ? undefined : 'page'} className={cn(SEG_PILL, 'inline-flex items-center', onlyUnread ? SEG_PILL_OFF : SEG_PILL_ON)}>
        Todos
      </Link>
      <Link href="/panel/avisos?ver=sin-leer" scroll={false} aria-current={onlyUnread ? 'page' : undefined} className={cn(SEG_PILL, 'inline-flex items-center gap-2', onlyUnread ? SEG_PILL_ON : SEG_PILL_OFF)}>
        Sin leer
        {unreadCount > 0 && (
          <>
            <span className="sr-only">{unreadCount}</span>
            <NavBadge n={unreadCount} />
          </>
        )}
      </Link>
    </nav>
  );
}
