import Link from 'next/link';
import { ContrasenaRenglon } from '@/components/alumna/cuenta/contrasena';
import { CONTRASENA_ID, DATOS_ID, MENU, desktopMenu, mosaicoFilas, type MenuItem } from '@/lib/alumna/menu';

/**
 * Una tarjeta del mosaico (`.tj.cu-mc.fl` de mas-comp.css): 20 de radio, su borde de 1 px transparente (`--l-borde`, como las
 * de la lista), 16 × 14 de aire, 14 entre el ícono (en su círculo de 36) y el texto, y lo de abajo con renglón de 1.35
 * (`.cu-mc .ch`), 2 entre el título y lo de abajo. Medido contra `k-cta-*` del acceso: 208 × 121 a 1024, 233 × 102 a 1280 y 273 × 95 a 1440.
 */
const TARJETA =
  'flex min-h-[76px] flex-1 items-center gap-3.5 rounded-[20px] border border-transparent bg-(--a-card) px-4 py-3.5 shadow-(--a-card-shadow) outline-none focus-visible:ring-2 focus-visible:ring-ink';
/** Lo de abajo del título en la tarjeta (`.cu-mc .ch`). */
const DETALLE_TARJETA = 'text-sm leading-[1.35] text-(--a-txt2)';

/**
 * Las tarjetas del medio del mosaico de Tu cuenta (computadora): una por renglón del menú, menos Mis datos, que es
 * la tarjeta «tú» de arriba. Es una sola lista; cada fila (`mosaicoFilas`) ocupa el ancho completo repartido en partes
 * iguales: cada tarjeta parte de lo que queda de la fila sin sus espacios de 12 px (`.cu2-m`, `gap:12px`), entre las que
 * van, menos 1 px que recupera al crecer (para que el redondeo no la mande a la fila de abajo).
 * Así ninguna fila puede medir más que la página (antes, 60 columnas con espacio pedían 944 px aunque hubiera 868).
 * Sin renglones no pinta nada.
 */
export function MosaicoMenu({ items = MENU }: { items?: MenuItem[] }) {
  const filas = mosaicoFilas(desktopMenu(items).filter((i) => i.id !== DATOS_ID));
  if (filas.length === 0) return null;
  return (
    <ul className="hidden flex-wrap gap-3 lg:flex">
      {filas.flatMap((fila) =>
        fila.map((item) => (
          <li key={item.id} style={{ flex: `1 1 calc((100% - ${fila.length - 1} * 0.75rem) / ${fila.length} - 1px)` }} className="flex min-w-0">
            {item.id === CONTRASENA_ID || !item.href ? (
              // Contraseña (`k-cta-*`): la primera tarjeta, que abre su hoja (va dentro de `ContrasenaCuenta`, en Tu cuenta).
              <ContrasenaRenglon como="tarjeta" className={TARJETA} />
            ) : (
              <Link href={item.href} className={TARJETA}>
                <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-background">
                  <item.icon className="size-[18px]" strokeWidth={1.6} />
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <b className="font-medium">{item.title}</b>
                  <span className={DETALLE_TARJETA}>{item.detail}</span>
                </span>
              </Link>
            )}
          </li>
        )),
      )}
    </ul>
  );
}
