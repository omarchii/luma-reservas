import Link from 'next/link';
import { MENU, desktopMenu, mosaicoFilas, type MenuItem } from '@/lib/alumna/menu';
import { cn } from '@/lib/utils';

/** El renglón de Mis datos, si el menú ya lo trae (llega con el 2f). Sin él, la tarjeta «tú» no lleva a ningún lado. */
export const datosItem = (items: MenuItem[] = MENU) => items.find((i) => i.id === 'datos');

const COLUMNAS: Record<number, string> = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4' };

/**
 * Las tarjetas del medio del mosaico de Tu cuenta (computadora): una por renglón del menú, menos Mis datos, que es
 * la tarjeta «tú» de arriba. Sin renglones no pinta nada.
 */
export function MosaicoMenu({ items = MENU }: { items?: MenuItem[] }) {
  const tarjetas = desktopMenu(items).filter((i) => i.id !== 'datos');
  const filas = mosaicoFilas(tarjetas);
  if (filas.length === 0) return null;
  return (
    <div className="hidden flex-col gap-4 lg:flex">
      {filas.map((fila) => (
        <ul key={fila[0].id} className={cn('grid gap-4', COLUMNAS[Math.min(fila.length, 4)])}>
          {fila.map((item) => (
            <li key={item.id} className="contents">
              <Link href={item.href} className="flex min-h-[76px] items-center gap-3 rounded-[20px] bg-(--a-card) px-4 py-3.5 shadow-(--a-card-shadow) outline-none focus-visible:ring-2 focus-visible:ring-ink">
                <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-background">
                  <item.icon className="size-[18px]" strokeWidth={1.6} />
                </span>
                <span className="flex min-w-0 flex-col">
                  <b className="font-medium">{item.title}</b>
                  <span className="text-sm text-(--a-txt2)">{item.detail}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}
