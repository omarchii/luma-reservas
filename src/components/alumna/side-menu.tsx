'use client';

import { LogOut } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { Marca } from '@/components/alumna/marca';
import { useAlumnaSignOut } from '@/components/alumna/use-sign-out';
import { NAV, desktopMenu, isCurrent } from '@/lib/alumna/menu';

/** Un renglón del menú (`.lado nav button`): 44 px, en pastilla; el abierto en arena y en negrita. */
const ROW =
  'flex min-h-11 items-center gap-3 rounded-full px-3.5 text-[15px] text-(--a-txt2) outline-none transition-colors duration-300 hover:text-ink focus-visible:ring-2 focus-visible:ring-ink aria-[current=page]:bg-(--a-sand) aria-[current=page]:font-semibold aria-[current=page]:text-ink motion-reduce:transition-none';

type Props = {
  alumna: { name: string; lastName: string };
  /** El saldo en su tarjeta blanca (lo pone el 2c). */
  pass?: ReactNode;
};

/**
 * El menú de computadora (renglón 9 del diseño, `menuLadoPc`): «LÜMA», las tres secciones, «Tu cuenta» con los
 * renglones de MENU, y abajo el saldo y su nombre. «Cerrar sesión» va junto a su nombre (no está dibujado).
 */
export function SideMenu({ alumna, pass }: Props) {
  const pathname = usePathname();
  const { signOut, leaving } = useAlumnaSignOut();
  const account = desktopMenu();

  return (
    <aside aria-label="Menú" className="sticky top-0 hidden h-dvh flex-col gap-6 overflow-y-auto bg-background px-4 py-6 shadow-[1px_0_0_var(--a-hair)] lg:flex">
      <Marca className="mx-3 mt-2" />
      <nav aria-label="Secciones" className="flex flex-col gap-0.5">
        {NAV.map(({ href, label, icon: Icon, also }) => (
          <Link key={href} href={href} aria-current={isCurrent(pathname, { href, also }) ? 'page' : undefined} className={ROW}>
            <Icon aria-hidden className="size-5 shrink-0" strokeWidth={1.6} />
            {label}
          </Link>
        ))}
        {account.length > 0 ? (
          <>
            <p className="mx-3.5 mt-5 mb-2 text-xs leading-[18px] font-semibold tracking-[.2em] text-(--a-txt2) uppercase">Tu cuenta</p>
            {account.map(({ id, href, title, icon: Icon }) => (
              <Link key={id} href={href} aria-current={isCurrent(pathname, { href }) ? 'page' : undefined} className={ROW}>
                <Icon aria-hidden className="size-5 shrink-0" strokeWidth={1.6} />
                {title}
              </Link>
            ))}
          </>
        ) : null}
      </nav>
      <div className="mt-auto flex flex-col gap-3">
        {pass}
        <div className="flex items-center gap-3 pl-2">
          <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-ink font-heading text-[17px] leading-none text-background">
            {(Array.from(alumna.name)[0] ?? '').toUpperCase()}
          </span>
          <span className="min-w-0 flex-1 truncate text-[15px]">
            {alumna.name} {alumna.lastName}
          </span>
          <button
            type="button"
            onClick={signOut}
            aria-disabled={leaving || undefined}
            aria-busy={leaving || undefined}
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
            className="grid size-11 shrink-0 place-items-center rounded-full text-(--a-txt2) outline-none transition-colors duration-300 not-aria-disabled:hover:bg-(--a-sand) not-aria-disabled:hover:text-ink focus-visible:ring-2 focus-visible:ring-ink aria-disabled:cursor-not-allowed aria-disabled:opacity-50 motion-reduce:transition-none"
          >
            <LogOut aria-hidden className="size-[19px]" strokeWidth={1.6} />
          </button>
        </div>
      </div>
    </aside>
  );
}
