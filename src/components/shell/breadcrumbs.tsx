'use client';

import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, use, useLayoutEffect, useState } from 'react';
import { ANCHO_PAGINA } from '@/components/kit/ancho-pagina';
import { estaEnSuCuenta, migasDe } from '@/lib/panel/donde-estas';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { cn } from '@/lib/utils';
import { alTocarMiga, migasEnPantalla, useHijaEnPantalla } from './hija-abierta';

/**
 * «Dónde estás» (D-55): sale de la ruta con `migasDe` (`/panel/equipo/…` → «Ajustes › Equipo › …»).
 * Va en toda pantalla que no se abre desde el menú: las hijas de una parte y los renglones de Ajustes y sus hijas
 * (Estudio, Equipo, Galería, Publicar y Permisos ya no están en el menú; van bajo Ajustes). Las del menú y Avisos no llevan,
 * salvo mientras una del menú tiene una hija abierta dentro (`useHijaAbierta`): ahí van las migas de esa hija.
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

/** «Dónde estás» (D-55), en computadora arriba del título. En celular no va: ahí la ✕ regresa. Tampoco en «sin acceso». */
export function Breadcrumbs({ permissions }: { permissions: ReadonlySet<PermissionKey> }) {
  const pathname = usePathname();
  const named = use(CrumbContext)?.named ?? null;
  const hija = useHijaEnPantalla();
  const migas = migasEnPantalla(migasDe(pathname, named?.path === pathname ? named.name : undefined), hija);
  if (migas.length === 0 || !estaEnSuCuenta(pathname, permissions)) return null;
  // El renglón mide 18 (12 × 1.5) y queda a 4 del título, como el dibujo (bloque 11, punto 10; `.k-mig-pro .mig`). La liga
  // conserva su área de 24 con un ::before que sobresale 3 arriba y 3 abajo, sin empujar el renglón.
  // Con el tope de la página (`ANCHO_PAGINA`, crítica 1, F4): en el dibujo va dentro de `.d-pg` (libre-d.js:76), así que pasado
  // el tope se centra con el título; antes de él no cambia nada.
  return (
    <nav aria-label="Dónde estás" className={cn(ANCHO_PAGINA, 'mb-1 hidden text-xs leading-normal font-semibold tracking-[.2em] text-muted-ink uppercase lg:block')}>
      <ol className="flex flex-wrap items-center gap-1.5">
        {migas.map((m, i) =>
          m.href ? (
            <li key={m.href} className="flex items-center gap-1.5">
              <Link href={m.href} onClickCapture={alTocarMiga(hija, i)} className="relative inline-flex items-center rounded-sm before:absolute before:inset-x-0 before:-inset-y-[3px] before:content-[''] hover:text-hi focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-colors">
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

