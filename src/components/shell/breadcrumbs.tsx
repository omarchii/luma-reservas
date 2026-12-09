'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, use, useLayoutEffect, useState } from 'react';
import { RENGLONES_AJUSTES } from '@/lib/panel/ajustes-registro';

/**
 * Migas de computadora: salen de la ruta (`/panel/equipo/…` → "Equipo › …").
 * Solo se muestran en páginas hijas; en una sección de primer nivel el menú ya dice dónde estás.
 *
 * El nombre de la última miga (la coach, la persona) lo pone la página con `<CrumbName name="Vero" />`.
 * Se guarda junto con la ruta en la que se puso: al cambiar de página, un nombre viejo no se muestra.
 * Mientras no llega (o si la página no lo pone), se ve un nombre genérico, por ejemplo "Ficha".
 * Al cargar la página de cero, el HTML del servidor trae el genérico y el nombre aparece al hidratarse;
 * al navegar dentro del panel no parpadea (se pone antes de pintar).
 */

type Named = { path: string; name: string } | null;
const CrumbContext = createContext<{ named: Named; setNamed: (n: Named) => void } | null>(null);

export function CrumbsProvider({ children }: { children: React.ReactNode }) {
  const [named, setNamed] = useState<Named>(null);
  return <CrumbContext value={{ named, setNamed }}>{children}</CrumbContext>;
}

/** La página dice cómo se llama lo que muestra. No pinta nada donde se pone. */
export function CrumbName({ name }: { name: string }) {
  const ctx = use(CrumbContext);
  const pathname = usePathname();
  const setNamed = ctx?.setNamed;
  // Antes de pintar: la miga no parpadea con el nombre genérico al navegar.
  useLayoutEffect(() => {
    if (!setNamed) return;
    setNamed({ path: pathname, name });
    return () => setNamed(null);
  }, [setNamed, pathname, name]);
  return null;
}

/** Nombre genérico de cada página hija, por si la página no pone el suyo. */
const CHILD_LABELS: Record<string, Record<string, string>> = {
  '/panel/equipo': { nueva: 'Agregar al equipo', solicitudes: 'Solicitud', '*': 'Ficha' },
  '/panel/usuarios': { nueva: 'Agregar persona', '*': 'Persona' },
};

export function crumbsFor(pathname: string, name: string | null): { label: string; href?: string }[] {
  const section = RENGLONES_AJUSTES.find((r) => pathname.startsWith(r.href + '/'));
  if (!section) return [];
  const rest = pathname.slice(section.href.length + 1).split('/').filter(Boolean);
  if (rest.length === 0) return [];
  const labels = CHILD_LABELS[section.href] ?? {};
  return [{ label: section.etiqueta, href: section.href }, { label: name ?? labels[rest[0]] ?? labels['*'] ?? section.etiqueta }];
}

export function Breadcrumbs() {
  const pathname = usePathname();
  const named = use(CrumbContext)?.named ?? null;
  const trail = crumbsFor(pathname, named?.path === pathname ? named.name : null);
  if (trail.length === 0) return null;
  return (
    <nav aria-label="Estás en" className="flex min-h-11 min-w-0 items-center gap-2 text-base text-muted-foreground">
      <ol className="flex min-w-0 items-center gap-2">
        {trail.map((c) =>
          c.href ? (
            <li key={c.href} className="flex shrink-0 items-center gap-2">
              <Link href={c.href} className="inline-flex min-h-11 items-center rounded-md underline-offset-4 hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">
                {c.label}
              </Link>
              <ChevronRight className="size-4" aria-hidden />
            </li>
          ) : (
            <li key="actual" aria-current="page" className="min-w-0 truncate font-medium text-ink">
              {c.label}
            </li>
          ),
        )}
      </ol>
    </nav>
  );
}

/**
 * Celular: en una página hija, arriba a la izquierda va la flecha con el nombre de la sección ("‹ Equipo").
 * En las demás páginas pinta `fallback` (la marca).
 */
export function BackLink({ fallback }: { fallback: React.ReactNode }) {
  const parent = crumbsFor(usePathname(), null)[0];
  if (!parent?.href) return fallback;
  return (
    <Link
      href={parent.href}
      aria-label={`Volver a ${parent.label}`}
      className="-ml-2 inline-flex min-h-11 min-w-0 items-center gap-1.5 rounded-full pr-2.5 pl-1.5 font-medium hover:bg-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
    >
      <ChevronLeft className="size-6 shrink-0" aria-hidden />
      <span className="truncate">{parent.label}</span>
    </Link>
  );
}
