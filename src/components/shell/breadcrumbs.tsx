'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, use, useLayoutEffect, useState } from 'react';
import { migasDe } from '@/lib/panel/donde-estas';

/**
 * «Dónde estás» (D-55): sale de la ruta con `migasDe` (`/panel/equipo/…` → «Ajustes › Equipo › …»).
 * Va en toda pantalla que no se abre desde el menú: las hijas de una parte y los renglones de Ajustes y sus hijas
 * (Estudio, Equipo, Galería, Publicar y Permisos ya no están en el menú; van bajo Ajustes). Las del menú y Avisos no llevan.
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

/** «Dónde estás» (D-55), en computadora arriba del título. En celular no va: ahí la ✕ regresa. */
export function Breadcrumbs() {
  const pathname = usePathname();
  const named = use(CrumbContext)?.named ?? null;
  const migas = migasDe(pathname, named?.path === pathname ? named.name : undefined);
  if (migas.length === 0) return null;
  return (
    <nav aria-label="Dónde estás" className="mb-3 hidden text-xs leading-normal font-semibold tracking-[.2em] text-muted-ink uppercase lg:block">
      <ol className="flex flex-wrap items-center gap-1.5">
        {migas.map((m) =>
          m.href ? (
            <li key={m.href} className="flex items-center gap-1.5">
              <Link href={m.href} className="inline-flex min-h-6 items-center rounded-sm hover:text-hi focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-colors">
                {m.etiqueta}
              </Link>
              {/* La flecha del dibujo, de 18 y en letra secundaria (ic('der','ch'), p3-linea.js:41; svg.i.ch, libre-d.css); solo lo actual va en carbón. */}
              <ChevronRight className="size-[1.125rem] shrink-0 text-muted-ink" strokeWidth={1.8} aria-hidden />
            </li>
          ) : (
            <li key="actual" aria-current="page" className="min-w-0 truncate text-ink">
              {m.etiqueta}
            </li>
          ),
        )}
      </ol>
    </nav>
  );
}

/**
 * Celular: fuera de las pantallas del menú, arriba a la izquierda va la flecha con el nombre de la madre («‹ Ajustes», «‹ Equipo»).
 * En las demás pinta `fallback` (la marca). Se queda hasta la 3.6, que pone la ✕.
 */
export function BackLink({ fallback }: { fallback: React.ReactNode }) {
  const madre = migasDe(usePathname()).at(-2);
  if (!madre?.href) return fallback;
  return (
    <Link
      href={madre.href}
      aria-label={`Volver a ${madre.etiqueta}`}
      className="-ml-2 inline-flex min-h-11 min-w-0 items-center gap-1.5 rounded-full pr-2.5 pl-1.5 font-medium hover:bg-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
    >
      <ChevronLeft className="size-6 shrink-0" aria-hidden />
      <span className="truncate">{madre.etiqueta}</span>
    </Link>
  );
}
