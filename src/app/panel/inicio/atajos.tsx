import { Clock, Plus, UserPlus } from 'lucide-react';
import Link from 'next/link';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { cn } from '@/lib/utils';
import { EYEBROW, order } from './estilos';

const SHORTCUTS: { href: string; label: string; icon: typeof Clock; perm: PermissionKey }[] = [
  { href: '/panel/estudio', label: 'Cambiar el horario', icon: Clock, perm: 'estudio.editar' },
  { href: '/panel/equipo/nueva', label: 'Agregar al equipo', icon: Plus, perm: 'equipo.editar' },
  { href: '/panel/usuarios/nueva', label: 'Invitar a alguien al panel', icon: UserPlus, perm: 'cuentas.gestionar' },
];

export function allowedShortcuts(perms: ReadonlySet<PermissionKey>) {
  return SHORTCUTS.filter((s) => perms.has(s.perm));
}

/** Atajos a lo que más se hace, según lo que la persona puede hacer. */
export function Atajos({ perms, className }: { perms: ReadonlySet<PermissionKey>; className?: string }) {
  const items = allowedShortcuts(perms);
  return (
    <section aria-labelledby="atajos-t" className={cn('rise flex flex-col items-start gap-2.5 rounded-[var(--r-l)] bg-sunk p-5 lg:p-6', className)} style={order(7)}>
      <h2 id="atajos-t" className={EYEBROW}>
        Atajos
      </h2>
      <ul className="flex flex-col items-start gap-2.5">
        {items.map(({ href, label, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--field)] bg-surface px-4 font-medium no-underline transition-[border-color,transform] duration-[var(--t-fast)] hover:border-ink active:scale-[.96] motion-reduce:transition-none motion-reduce:active:scale-100"
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-auto hidden pt-2 text-base text-muted-foreground lg:block">
        En computadora, <kbd className="font-sans font-medium text-ink">Ctrl K</kbd> te lleva a cualquier parte.
      </p>
    </section>
  );
}
