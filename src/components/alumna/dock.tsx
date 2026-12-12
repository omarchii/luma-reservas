'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { PuntoMisClases } from '@/components/alumna/espera/punto';
import { MAIN_NAV, conBarra, isCurrent } from '@/lib/alumna/menu';
import { cn } from '@/lib/utils';

/**
 * La barra de abajo del celular, como se cerró (`.dock` de linea.css con fondo igual a la pantalla, orilla en línea
 * y la sección abierta marcada): cuatro secciones; la abierta en arena y en negrita. El espacio que ocupa lo deja el
 * contenido con --a-bottom (src/app/alumna/alumna.css), que solo vale mientras la barra está (`data-alumna-dock`).
 * Una tarea con su propia salida (Congelar, cambiar de clase) no la lleva, como el dibujo (`conBarra`, 2026-12-05).
 */
export function Dock() {
  const pathname = usePathname();
  if (!conBarra(pathname)) return null;
  return (
    <nav data-alumna-dock aria-label="Secciones" className="fixed inset-x-0 bottom-0 z-30 border-t border-(--a-hair) bg-background px-2 pt-2 pb-[calc(env(safe-area-inset-bottom)+14px)] lg:hidden">
      {/* La línea y el fondo de orilla a orilla; los botones en 544 al centro (D-58: 560 de la columna menos los 8 por lado). */}
      <div className="mx-auto grid max-w-[544px] grid-cols-4">
        {MAIN_NAV.map(({ href, label, icon: Icon, also }) => {
          const on = isCurrent(pathname, { href, also });
          return (
            <Link
              key={href}
              href={href}
              aria-current={on ? 'page' : undefined}
              className={cn(
                'relative flex min-h-[52px] flex-col items-center justify-center gap-[3px] rounded-full text-xs font-medium text-(--a-txt2) outline-none',
                'transition-colors duration-300 hover:text-ink focus-visible:ring-2 focus-visible:ring-ink motion-reduce:transition-none',
                on && 'bg-(--a-sand) font-semibold text-ink',
              )}
            >
              <Icon aria-hidden className="size-[22px]" strokeWidth={on ? 2 : 1.6} />
              {label}
              {href === '/mis-clases' ? <PuntoMisClases donde="barra" /> : null}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
