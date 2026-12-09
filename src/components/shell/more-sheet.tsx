'use client';

import { ChevronRight, ExternalLink, Globe, LogOut } from 'lucide-react';
import Link from 'next/link';
import { Sheet } from '@/components/kit/sheet';
import { useSignOut } from '@/lib/hooks/use-sign-out';
import { SITE_HOST, SITE_URL } from '@/lib/site-url';
import { cn } from '@/lib/utils';
import { NAV_ICONS } from './nav-icons';
import { parteDe, type ParteDef } from './nav-items';
import { PersonAvatar } from './person-avatar';
import type { SidePerson } from './side-nav';

const ROW =
  'flex min-h-16 items-center gap-4 rounded-[var(--r-m)] px-3 py-2.5 text-ink hover:bg-ink/6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-[background-color,scale] motion-safe:duration-(--t-fast) motion-safe:active:scale-[.98]';

/**
 * «Más» del celular (bloque 5, `mas-cel`; p5-v2.js:17-23): lo que `barraDe` deja fuera de la barra.
 * Tu cuenta va arriba con tu foto y tu nombre; abajo, lo demás (Ajustes; Reportes cuando exista), «Ver mi página» y «Cerrar sesión».
 * Quien tiene cuatro partes o menos (la coach) no la tiene: cierra sesión desde Cuenta.
 */
export function MoreSheet({
  open,
  onOpenChange,
  items,
  pathname,
  person,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: ParteDef[];
  pathname: string;
  person: SidePerson;
}) {
  const activa = parteDe(pathname);
  const account = items.find((i) => i.parte === 'cuenta');
  const rest = items.filter((i) => i.parte !== 'cuenta');
  const close = () => onOpenChange(false);
  const { signOut, leaving } = useSignOut();

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Más">
      <nav aria-label="Más secciones">
        {account && (
          <Link
            href={account.href}
            onClick={close}
            aria-label={`${person.name}, tu cuenta`}
            aria-current={activa === 'cuenta' ? 'page' : undefined}
            className={cn(ROW, 'mb-3', activa === 'cuenta' && 'bg-tint')}
          >
            <PersonAvatar person={person} className="w-12 text-lg" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[1.0625rem] leading-tight font-medium">{person.name}</span>
              <span className="block text-base text-muted-ink">{person.role ? `${person.role} · Tu cuenta` : 'Tu cuenta'}</span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-muted-ink" aria-hidden />
          </Link>
        )}
        <ul className="flex flex-col gap-1 rounded-[var(--r-l)] bg-surface p-1.5 shadow-line-ring">
          {rest.map((p) => {
            const Icon = NAV_ICONS[p.icono];
            const active = activa === p.parte;
            return (
              <li key={p.parte}>
                <Link href={p.href} onClick={close} aria-current={active ? 'page' : undefined} className={cn(ROW, active && 'bg-tint')}>
                  <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-tint">
                    <Icon className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1 text-[1.0625rem] leading-tight font-medium">{p.etiqueta}</span>
                  <ChevronRight className="size-5 shrink-0 text-muted-ink" aria-hidden />
                </Link>
              </li>
            );
          })}
          <li>
            <a href={SITE_URL} target="_blank" rel="noopener" onClick={close} className={ROW}>
              <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-tint">
                <Globe className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[1.0625rem] leading-tight font-medium">Ver mi página</span>
                <span className="block text-base text-muted-ink">{SITE_HOST}</span>
              </span>
              <span className="sr-only">(se abre en otra pestaña)</span>
              <ExternalLink className="size-5 shrink-0 text-muted-ink" aria-hidden />
            </a>
          </li>
          <li>
            <button type="button" onClick={signOut} disabled={leaving} className={cn(ROW, 'w-full text-left disabled:opacity-60')}>
              <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-tint">
                <LogOut className="size-5" />
              </span>
              <span className="min-w-0 flex-1 text-[1.0625rem] leading-tight font-medium">{leaving ? 'Cerrando sesión…' : 'Cerrar sesión'}</span>
            </button>
          </li>
        </ul>
      </nav>
    </Sheet>
  );
}
