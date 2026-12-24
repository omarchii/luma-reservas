'use client';

import Link from 'next/link';
import { enCompra } from '@/components/alumna/compra/ir-a-compra';
import { useMarcaReservar } from '@/components/alumna/compra/menu-reservar';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { PuntoMisClases } from '@/components/alumna/espera/punto';
import { Marca } from '@/components/alumna/marca';
import { MAIN_NAV, isCurrent } from '@/lib/alumna/menu';

/**
 * Un renglón del menú (`.lado nav button`): 44 px, en pastilla; el abierto en arena y en negrita.
 * De 1024 a 1199 px es una pastilla con solo el ícono (el nombre queda en su aria-label y su title).
 */
const ROW =
  'relative flex min-h-11 items-center gap-3 rounded-full px-3.5 text-[15px] text-(--a-txt2) outline-none transition-colors duration-300 hover:text-ink focus-visible:ring-2 focus-visible:ring-ink aria-[current=page]:bg-(--a-sand) aria-[current=page]:font-semibold aria-[current=page]:text-ink motion-reduce:transition-none max-[1200px]:w-[52px] max-[1200px]:justify-center max-[1200px]:px-0';

/**
 * De 1024 a 1199 px el saldo queda en su número (el texto sigue para el lector de pantalla): la tarjeta de 52 × 46, con
 * 10 × 6 de relleno y el número de 26 en un renglón de 26 (`h-sal-1024` de la 4c; antes el renglón se quedaba en 38).
 */
const SALDO_ANGOSTO =
  'max-[1200px]:[&>div]:justify-center max-[1200px]:[&>div]:w-[52px] max-[1200px]:[&>div]:px-1.5 max-[1200px]:[&>div]:py-2.5 max-[1200px]:[&_[data-saldo-num]]:h-[26px] max-[1200px]:[&_[data-saldo-num]]:text-[26px] max-[1200px]:[&_[data-saldo-texto]]:sr-only';

type Props = {
  alumna: { name: string; lastName: string };
  /** El saldo en su tarjeta blanca (lo pone el 2c). */
  pass?: ReactNode;
};

/**
 * El menú de computadora (renglón 9 del diseño, `menuLadoPc`, cuarta vuelta): «LÜMA», las mismas cuatro del celular
 * (Reservar, Mis clases, Paquetes y Cuenta), y abajo el saldo y su nombre. El nombre solo dice quién eres: no es botón
 * ni liga; «Cerrar sesión» vive en Tu cuenta. De 1024 a 1199 px el menú mide 76 y trae puros íconos.
 */
export function SideMenu({ alumna, pass }: Props) {
  const pathname = usePathname();
  // En la compra (`/compra/*`) se sale con carga completa (spec 3b §3, R2 del plan de las pantallas): ligas normales, y
  // Paquetes marcada como en el dibujo (`o-pago-1280`); detrás de la Reserva hecha, Reservar (`o-hecha-1280`).
  const compra = enCompra(pathname);
  const enReservar = useMarcaReservar();
  const deLaCompra = enReservar ? '/' : '/paquetes';
  const Liga = compra ? 'a' : Link;
  const inicial = (Array.from(alumna.name)[0] ?? '').toUpperCase();

  return (
    <aside aria-label="Menú" className="sticky top-0 hidden h-(--a-alto) flex-col gap-6 overflow-y-auto bg-background px-4 py-6 shadow-[1px_0_0_var(--a-hair)] max-[1200px]:items-center max-[1200px]:px-3 lg:flex">
      {/* «LÜMA» en un renglón de 44 a 28 de arriba (`.lado-m` de la línea): el primer botón queda a 96. Con el menú
          angosto, también a 96 (`e-sal-1024`, `c-mis-1024`): la marca se queda donde está y los íconos bajan 6. Abajo, la
          tarjeta del saldo a 24 del renglón de tu nombre, que mide 52 (`.lado` y `.lado-yo` de `a-cta-1280`). */}
      <Marca className="mx-3 mt-1 py-1.5 max-[1200px]:mx-0 max-[1200px]:mt-2.5 max-[1200px]:py-0 max-[1200px]:self-center max-[1200px]:text-[17px]" />
      <nav aria-label="Secciones" className="flex flex-col gap-1 max-[1200px]:mt-1.5 max-[1200px]:items-center">
        {MAIN_NAV.map(({ href, label, icon: Icon, also }) => (
          <Liga key={href} href={href} aria-label={label} title={label} aria-current={isCurrent(pathname, { href, also }) || (compra && href === deLaCompra) ? 'page' : undefined} className={ROW}>
            <Icon aria-hidden className="size-5 shrink-0" strokeWidth={1.6} />
            <span aria-hidden className="max-[1200px]:hidden">
              {label}
            </span>
            {href === '/mis-clases' ? <PuntoMisClases donde="menu" /> : null}
          </Liga>
        ))}
      </nav>
      <div className="mt-auto flex flex-col gap-6 max-[1200px]:items-center">
        <div className={SALDO_ANGOSTO}>{pass}</div>
        <div className="flex min-h-[52px] items-center gap-3 pl-2 max-[1200px]:justify-center max-[1200px]:pl-0">
          <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-ink font-heading text-[17px] leading-none text-background">
            {inicial}
          </span>
          <span className="min-w-0 flex-1 truncate text-[15px] max-[1200px]:sr-only">
            {alumna.name} {alumna.lastName}
          </span>
        </div>
      </div>
    </aside>
  );
}
