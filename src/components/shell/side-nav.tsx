'use client';

import { PanelLeft } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef } from 'react';
import { prefersReducedMotion } from '@/lib/breakpoints';
import { CURVA_UI_CSS } from '@/lib/curva';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { cn } from '@/lib/utils';
import { NAV_ICONS } from './nav-icons';
import { menuDe, parteDe, partesDe, type Parte, type ParteDef } from './nav-items';
import { PersonAvatar } from './person-avatar';

export type SidePerson = { name: string; role: string | null; photoUrl: string | null };

const FOCO = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

/**
 * Menú de computadora (bloque 5; spec §4; D-46): nace completo (232) en cualquier ancho y el botón junto a «LÜMA» lo
 * cierra a íconos con su nombre (96); la preferencia la guarda el armazón (cookie `luma_menu`). Arriba lo del trabajo;
 * abajo, tras la línea, Reportes y Ajustes; al fondo, quien tiene la sesión: su foto lleva a Mi cuenta, sin renglón «Cuenta» aparte
 * (crítica 1, 2026-12-15; en el celular sigue en la barra o en «Más»).
 * «Ver mi página» y «Cerrar sesión» no van aquí: están en Ajustes y en Cuenta (respuesta 3 de las dudas de la 3d).
 */
export function SideNav({
  permissions,
  person,
  cerrado,
  alAlternar,
}: {
  permissions: ReadonlySet<PermissionKey>;
  person: SidePerson;
  cerrado: boolean;
  alAlternar: () => void;
}) {
  const pathname = usePathname();
  const activa = parteDe(pathname);
  const { arriba, abajo } = menuDe(partesDe(permissions));
  const nav = useRef<HTMLElement>(null);
  const yo = useRef<HTMLAnchorElement>(null);

  const alternar = () => {
    alAlternar();
    // Al cerrar o abrir, lo de abajo de «LÜMA» aparece de nuevo (b5x-apa, p5-v2.css:225,273), con la curva única.
    if (prefersReducedMotion()) return;
    for (const el of [nav.current, yo.current]) el?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, easing: CURVA_UI_CSS });
  };

  return (
    // Un <div>: el punto de referencia para el lector de pantalla ya es el <nav> de adentro.
    // Abierto: 36 16 24 de aire y 32 entre partes (libre-d.css:48); cerrado: 10 a los lados y 24 (p5-linea.css:159; p5-v2.css:73).
    <div
      className={cn(
        'hidden border-r border-border text-ink lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:overflow-y-auto lg:pt-9 lg:pb-6',
        cerrado ? 'lg:gap-6 lg:px-2.5' : 'lg:gap-8 lg:px-4',
      )}
    >
      {/* «LÜMA» y el botón (p5-v2.css:63-73): en renglón abierto; cerrado, «LÜMA» chico arriba y el botón debajo. */}
      <div className={cn('flex min-h-9 items-center gap-2', cerrado ? 'flex-col' : 'justify-between')}>
        <Link
          href="/panel"
          aria-label="LÜMA, ir a Inicio"
          className={cn('rounded-md font-heading tracking-[.02em]', FOCO, cerrado ? 'text-lg/none' : 'pl-4 text-[1.625rem]/none')}
        >
          LÜMA
        </Link>
        <button
          type="button"
          onClick={alternar}
          aria-expanded={!cerrado}
          aria-label={cerrado ? 'Abrir el menú' : 'Cerrar el menú'}
          title={cerrado ? 'Abrir el menú' : 'Cerrar el menú'}
          className={cn(
            // 32 de botón y 44 al tocar (::after de -6, p5-v2.css:65-66); al pasar el ratón, hueso y carbón (p5-v2.css:68).
            'group relative grid size-8 shrink-0 place-items-center rounded-[0.625rem] text-muted-ink after:absolute after:-inset-1.5 hover:bg-hueso hover:text-ink motion-safe:transition-[background-color,color,scale] motion-safe:duration-(--t-fast) motion-safe:ease-ui motion-safe:active:scale-[.94]',
            FOCO,
          )}
        >
          <PanelLeft
            className="size-[1.125rem] motion-safe:transition-transform motion-safe:duration-(--t-fast) motion-safe:ease-ui motion-safe:group-hover:scale-[1.08]"
            strokeWidth={1.8}
            aria-hidden
          />
        </button>
      </div>
      <nav ref={nav} aria-label="Menú principal" className="flex flex-1 flex-col">
        <Grupo partes={arriba} activa={activa} cerrado={cerrado} />
        {abajo.length > 0 && (
          // Tras la línea fina, 14 de aire (libre-d.css:43).
          <div className="mt-auto border-t border-border pt-3.5">
            <Grupo partes={abajo} activa={activa} cerrado={cerrado} />
          </div>
        )}
      </nav>
      {/* Quien tiene la sesión (libre-c.css:65-69): foto de 40, nombre 14 y puesto 13; cerrado, solo la foto. */}
      <Link
        ref={yo}
        href="/panel/cuenta"
        aria-label={`${person.name}, tu cuenta`}
        className={cn(
          'flex items-center gap-2.5 rounded-full hover:bg-ink/5 motion-safe:transition-colors motion-safe:duration-(--t-fast) motion-safe:ease-ui',
          FOCO,
          cerrado ? 'justify-center' : 'px-1.5',
        )}
      >
        <PersonAvatar person={person} tono="carbon" className="w-10" />
        {!cerrado && (
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-sm font-medium">{person.name}</span>
            {person.role && <span className="block truncate text-[0.8125rem] text-muted-ink">{person.role}</span>}
          </span>
        )}
      </Link>
    </div>
  );
}

/**
 * Un grupo de renglones. Abierto (libre-d.css:42-46): 48 de alto, píldora, letra 16 secundaria, ícono 22, 14 entre ícono
 * y nombre; encendido en arena, carbón y 600. Cerrado (p5-linea.css:162): columna de 62 con letra 12 al centro.
 */
function Grupo({ partes, activa, cerrado }: { partes: ParteDef[]; activa: Parte | null; cerrado: boolean }) {
  return (
    <ul className="flex flex-col gap-1">
      {partes.map((p) => {
        const Icon = NAV_ICONS[p.icono];
        const on = activa === p.parte;
        return (
          <li key={p.parte}>
            <Link
              href={p.href}
              aria-current={on ? 'page' : undefined}
              className={cn(
                'flex items-center text-muted-ink hover:text-ink motion-safe:transition-[background-color,color,scale] motion-safe:duration-250 motion-safe:ease-ui motion-safe:active:scale-[.98]',
                FOCO,
                cerrado
                  ? 'min-h-[3.875rem] flex-col justify-center gap-[5px] rounded-[1.125rem] px-0.5 py-2 text-center text-xs leading-[1.1]'
                  : 'min-h-12 gap-3.5 rounded-full px-4 text-base',
                on && 'bg-arena font-semibold text-ink',
              )}
            >
              <Icon className="size-[1.375rem] shrink-0" strokeWidth={1.8} aria-hidden />
              <span>{p.etiqueta}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
