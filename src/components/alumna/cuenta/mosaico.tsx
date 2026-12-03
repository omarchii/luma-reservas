import Link from 'next/link';
import { DATOS_ID, MENU, desktopMenu, mosaicoFilas, type MenuItem } from '@/lib/alumna/menu';

/** 60 se parte justo entre 1, 2, 3, 4 y 5: así cada fila reparte su ancho en partes iguales dentro de una sola lista. */
const PARTES = 60;

/**
 * Las tarjetas del medio del mosaico de Tu cuenta (computadora): una por renglón del menú, menos Mis datos, que es
 * la tarjeta «tú» de arriba. Es una sola lista; cada fila (`mosaicoFilas`) ocupa el ancho completo repartido en partes
 * iguales. Sin renglones no pinta nada.
 */
export function MosaicoMenu({ items = MENU }: { items?: MenuItem[] }) {
  const filas = mosaicoFilas(desktopMenu(items).filter((i) => i.id !== DATOS_ID));
  if (filas.length === 0) return null;
  return (
    <ul className="hidden gap-4 lg:grid" style={{ gridTemplateColumns: `repeat(${PARTES}, minmax(0, 1fr))` }}>
      {filas.flatMap((fila) =>
        fila.map((item) => (
          <li key={item.id} style={{ gridColumn: `span ${PARTES / fila.length}` }} className="flex">
            <Link href={item.href} className="flex min-h-[76px] flex-1 items-center gap-3 rounded-[20px] bg-(--a-card) px-4 py-3.5 shadow-(--a-card-shadow) outline-none focus-visible:ring-2 focus-visible:ring-ink">
              <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-background">
                <item.icon className="size-[18px]" strokeWidth={1.6} />
              </span>
              <span className="flex min-w-0 flex-col">
                <b className="font-medium">{item.title}</b>
                <span className="text-sm text-(--a-txt2)">{item.detail}</span>
              </span>
            </Link>
          </li>
        )),
      )}
    </ul>
  );
}
