import Link from 'next/link';
import { NavBadge } from '@/components/shell/nav-badge';
import { PISTA, PISTA_ELEGIDA_LIGA, PISTA_OPCION, PISTA_OPCION_OFF } from '@/components/kit/pista-estilos';
import { cn } from '@/lib/utils';

/** Filtro "Todos" / "Sin leer N" con la ropa de la pista (D-49). El elegido lleva aria-current; el filtro va en la dirección. */
export function FilterChips({ onlyUnread, unreadCount, order, className }: { onlyUnread: boolean; unreadCount: number; order?: number; className?: string }) {
  return (
    <nav aria-label="Filtrar avisos" className={cn(PISTA, 'self-start', className)} style={order === undefined ? undefined : ({ '--i': order } as React.CSSProperties)}>
      <Link href="/panel/avisos" scroll={false} aria-current={onlyUnread ? undefined : 'page'} className={cn(PISTA_OPCION, onlyUnread ? PISTA_OPCION_OFF : PISTA_ELEGIDA_LIGA)}>
        Todos
      </Link>
      <Link href="/panel/avisos?ver=sin-leer" scroll={false} aria-current={onlyUnread ? 'page' : undefined} className={cn(PISTA_OPCION, 'gap-2', onlyUnread ? PISTA_ELEGIDA_LIGA : PISTA_OPCION_OFF)}>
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
