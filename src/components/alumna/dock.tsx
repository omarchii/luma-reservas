'use client';

import Link from 'next/link';
import { enCompra } from '@/components/alumna/compra/ir-a-compra';
import { usePathname } from 'next/navigation';
import { PUNTO_LLEGA, PuntoMisClases } from '@/components/alumna/espera/punto';
import { MAIN_NAV, conBarra, isCurrent } from '@/lib/alumna/menu';
import { useEsconderAlBajar } from '@/lib/use-esconder-al-bajar';
import { cn } from '@/lib/utils';

/**
 * La barra de abajo de la app: cuatro secciones; la abierta en arena y en negrita. El espacio que ocupa lo deja el
 * contenido con --a-bottom (src/app/alumna/alumna.css), que solo vale mientras la barra está (`data-alumna-dock`).
 * Una tarea con su propia salida (Congelar, cambiar de clase) no la lleva, como el dibujo (`conBarra`, 2026-12-05).
 *
 * - **Celular (menos de 600)**, como la del panel (`components/shell/dock.tsx`, D-29 y D-30; `e-bar-*` de la 4c): flota a
 *   12 de las orillas y de abajo (abajo, `--dock-b`: el mayor de 12 y la zona segura − 12), 68 de alto con 6 de relleno,
 *   redonda, blanca al 86 % con desenfoque de 14, su línea de 1 px y su sombra. Se esconde al bajar 8 px y regresa al
 *   subir 8 px, arriba de todo, hasta abajo (4c, `h-fin-*`) o con el foco dentro; se va bajando su alto + 28 px en
 *   420 ms con la curva pareja (`--e-barra`, crítica 1, C3) (lo que se va entero dura lo del dibujo, DESIGN_RULES §6).
 *   Con «reducir movimiento», no se esconde (`useEsconderAlBajar`). Si estaba escondida
 *   cuando el aviso del lugar liberado se va hacia «Mis clases», regresa para recibir el punto (`PUNTO_LLEGA`, 6b de la 4c).
 * - **Tableta (600 a 1023)**, sin cambio (D-58): pegada abajo, de orilla a orilla, con su línea y los botones en 544.
 */
export function Dock() {
  const pathname = usePathname();
  const escondida = useEsconderAlBajar({ regresaCon: PUNTO_LLEGA, regresaAlFondo: true });
  // La compra (`/compra/*`) lleva su botón pegado abajo y su propia salida, como el dibujo (`o-pago-390`): sin barra.
  if (!conBarra(pathname) || enCompra(pathname)) return null;
  return (
    <nav
      data-alumna-dock
      aria-label="Secciones"
      className={cn(
        'fixed inset-x-0 bottom-0 z-30 border-t border-(--a-hair) bg-background px-2 pt-2 pb-[calc(env(safe-area-inset-bottom)+0.875rem)] lg:hidden',
        'max-[600px]:inset-x-3 max-[600px]:bottom-(--dock-b) max-[600px]:h-[4.25rem] max-[600px]:rounded-full max-[600px]:border-t-0 max-[600px]:bg-white/86 max-[600px]:p-1.5 max-[600px]:shadow-[0_0_0_1px_var(--a-hair),0_12px_30px_-14px_rgba(70,48,24,.3)] max-[600px]:backdrop-blur-[14px]',
        'max-[600px]:focus-within:translate-y-0 max-[600px]:motion-safe:transition-[translate] max-[600px]:motion-safe:duration-[420ms] max-[600px]:motion-safe:ease-(--e-barra)',
        // Solo en celular: en tableta la barra no se esconde (D-58).
        escondida && 'max-[600px]:translate-y-[calc(100%+1.75rem)]',
      )}
    >
      {/* Tableta: la línea y el fondo de orilla a orilla; los botones en 544 al centro (D-58: 560 de la columna menos los 8 por
          lado), de 133 cada uno con 4 entre ellos, juntos al centro (bloque 14, B1: `.a6-dock a{flex:0 1 133px}`). */}
      <div className="mx-auto grid max-w-[34rem] grid-cols-[repeat(4,minmax(0,8.3125rem))] justify-center gap-1 max-[600px]:h-full max-[600px]:max-w-none max-[600px]:grid-cols-4 max-[600px]:gap-0">
        {MAIN_NAV.map(({ href, label, icon: Icon, also }) => {
          const on = isCurrent(pathname, { href, also });
          return (
            <Link
              key={href}
              href={href}
              aria-current={on ? 'page' : undefined}
              className={cn(
                // `relative`: aquí se sienta el punto de «Mis clases» (lugar liberado, 3a), como pieza propia.
                'relative flex min-h-[3.25rem] min-w-0 flex-col items-center justify-center gap-[0.1875rem] rounded-full text-xs font-medium text-(--a-txt2) outline-none',
                // Celular (`.dock button` de mas-3e-e.css): 56 de alto, 4 entre el ícono y el nombre, renglón de 1.
                'max-[600px]:min-h-14 max-[600px]:gap-1 max-[600px]:leading-none',
                'transition-colors duration-300 hover:text-ink focus-visible:ring-2 focus-visible:ring-ink motion-reduce:transition-none',
                on && 'bg-(--a-sand) font-semibold text-ink',
              )}
            >
              <Icon aria-hidden className="size-[22px] shrink-0 min-[600px]:size-[1.375rem]" strokeWidth={on ? 2 : 1.6} />
              {label}
              {href === '/mis-clases' ? <PuntoMisClases donde="barra" /> : null}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
