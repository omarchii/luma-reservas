'use client';

import { X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { estaEnSuCuenta } from '@/lib/panel/donde-estas';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { PublishReview } from '@/components/publish/publish-header';
import { CommandPalette } from './command-palette';
import { esPantallaHija, useHijaEnPantalla } from './hija-abierta';
import { esDelMenu } from './nav-items';
import { NotificationBell } from './notification-bell';
import { useRegresar } from './use-regresar';

/**
 * Arriba del contenido en computadora (D-46; p5-v2.css:6,80-84): el buscador al centro y, a la derecha, la campana,
 * a 24 px del borde de arriba y a 40 del derecho (p3-linea.css:9). Sin la pastilla de Publicar (respuesta 4): a Publicar
 * se llega por Ajustes, el «Listo» y el Inicio; aquí solo se monta su panel lateral. «Dónde estás» ya no va aquí: va
 * sobre el título (Shell). El buscador se monta solo aquí: su atajo (Ctrl K / ⌘ K) vale en todo el panel, una vez.
 */
export function DesktopTopBar({
  unreadCount,
  permissions,
  ref,
}: {
  unreadCount: number;
  permissions: ReadonlySet<PermissionKey>;
  /** El armazón la recorre junto con el contenido al abrir o cerrar el menú. */
  ref?: React.Ref<HTMLDivElement>;
}) {
  return (
    // Con nombre, para que el lector de pantalla la encuentre (un <header> sería otro "banner" junto al del celular).
    <div ref={ref} role="region" aria-label="Barra de arriba" className="mx-10 mt-6 hidden h-[2.875rem] grid-cols-[minmax(0,1fr)_auto_minmax(max-content,1fr)] items-center gap-3 lg:grid">
      <span aria-hidden />
      <CommandPalette permissions={permissions} />
      <div className="flex items-center gap-2.5 justify-self-end">
        {/* En computadora los avisos se despliegan bajo la campana (5.19); en el celular, la campana lleva a la pantalla. */}
        <NotificationBell count={unreadCount} modo="despliega" />
      </div>
      <PublishReview />
    </div>
  );
}

/**
 * Celular (D-45; libre-d.css:28): en las pantallas del menú, «LÜMA» y la campana (sin la pastilla de Publicar, respuesta 4:
 * se llega por Ajustes, el «Listo» y el Inicio). En las hijas (y en Avisos, p5-linea.js:263), «LÜMA» y una ✕ en el lugar
 * de la campana: regresa a donde venías o, si entraste directo, a la madre (D-56). En una del menú con una hija abierta
 * dentro (`useHijaAbierta`), la ✕ cierra la hija. En «sin acceso», la campana. Sin línea abajo.
 */
export function PhoneHeader({ unreadCount, permissions }: { unreadCount: number; permissions: ReadonlySet<PermissionKey> }) {
  const pathname = usePathname();
  const hija = esPantallaHija(esDelMenu(pathname), useHijaEnPantalla()) && estaEnSuCuenta(pathname, permissions);
  const regresar = useRegresar();
  // 24 px (libre-c.css:5, .c-mk). En px a propósito: la marca no crece con la letra grande (no es texto para leer)
  // y así la campana o la ✕ caben a 360 px con cualquier letra.
  const marca = 'font-heading text-[24px] leading-none tracking-[.02em]';
  return (
    <header className="flex min-h-[4.5rem] items-center gap-2.5 bg-background px-6 py-3 lg:hidden">
      <div className="flex min-w-0 flex-1 items-center">
        {hija ? (
          <span className={marca}>LÜMA</span>
        ) : (
          <Link href="/panel" aria-label="LÜMA, ir a Inicio" className={`inline-flex min-h-11 items-center rounded-md ${marca} focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink`}>
            LÜMA
          </Link>
        )}
      </div>
      {hija ? (
        // La ✕ de 44, blanca con la sombra de la tarjeta (libre-c.css:26; carbón, libre-d.css:254). Se hunde al tocarla
        // en 200 ms con la curva única (un toque: 250 ms o menos, DESIGN_RULES §6).
        <button
          type="button"
          onClick={regresar}
          aria-label="Cerrar y regresar a la pantalla anterior"
          className="grid size-11 shrink-0 place-items-center rounded-full bg-surface text-ink shadow-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-(--e-ui) motion-safe:active:scale-[.94]"
        >
          <X className="size-[1.375rem]" strokeWidth={1.8} aria-hidden />
        </button>
      ) : (
        <NotificationBell count={unreadCount} />
      )}
    </header>
  );
}
