'use client';

import { Eye } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';
import { stopViewAsAction } from '@/app/panel/ver-como/actions';
import { SaveBar, SaveBarGuard } from '@/components/kit/save-bar';
import { PublishFloat, useFloatCard } from '@/components/publish/publish-float';
import { prefersReducedMotion } from '@/lib/breakpoints';
import { CURVA_UI_CSS } from '@/lib/curva';
import { cookieDelMenu } from '@/lib/panel/menu-cookie';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { useDesktop } from '@/lib/use-desktop';
import { useRegresarDeslizando } from '@/lib/use-regresar-deslizando';
import { cn } from '@/lib/utils';
import { Breadcrumbs, CrumbsProvider } from './breadcrumbs';
import { esDelMenu } from './nav-items';
import { PhoneBottom } from './phone-bottom';
import { SaveBarProvider, useSaveBarSlot } from './save-bar-context';
import { SideNav, type SidePerson } from './side-nav';
import { DesktopTopBar, PhoneHeader } from './top-bars';
import { useCampanita } from './use-campanita';
import { usePilaDeRutas, useRegresar } from './use-regresar';
import { useUnreadCount, type UnreadStamp } from './use-unread-count';

export function Shell(props: React.ComponentProps<typeof ShellFrame>) {
  return (
    <SaveBarProvider>
      <ShellFrame {...props} />
    </SaveBarProvider>
  );
}

function ShellFrame({
  member,
  unread,
  viewAs,
  menuCerrado,
  children,
}: {
  member: { name: string; permissions: PermissionKey[] } & Omit<SidePerson, 'name'>;
  /** Avisos sin leer según el servidor y cuándo se calculó; el armazón lo mantiene al día. */
  unread: UnreadStamp;
  /** "Ver como": a quién se ve, o que terminó solo (venció o ya no vale) y hay que volver a la cuenta propia. */
  viewAs: { name: string } | { ended: true } | null;
  /** El menú de computadora cerrado a íconos (cookie `luma_menu`, la lee el layout). */
  menuCerrado: boolean;
  children: React.ReactNode;
}) {
  // Estable mientras no cambien los permisos: el buscador arma su lista con esto.
  const permsKey = member.permissions.join();
  const perms = useMemo(() => new Set(permsKey.split(',').filter(Boolean) as PermissionKey[]), [permsKey]);
  const { count: unreadCount, message: unreadMessage } = useUnreadCount(unread);
  // La campanita: al entrar al panel (una vez por sesión) y cuando sube la cuenta (D-48); no al entrar o salir de «Ver como».
  useCampanita(unreadCount, viewAs && 'name' in viewAs ? viewAs.name : null);
  const person = { name: member.name, role: member.role, photoUrl: member.photoUrl };
  // Con la tarjeta flotante del teléfono, el contenido y los avisos dejan también su espacio (--float-h).
  const floating = useFloatCard() !== null;
  // Con cambios sin guardar, en computadora el final de la pantalla deja lugar a la barra de guardar.
  const dirty = !!useSaveBarSlot().state?.dirty;
  const [cerrado, setCerrado] = useState(menuCerrado);
  const contenido = useRef<HTMLElement>(null);
  const barraArriba = useRef<HTMLDivElement>(null);
  // La ✕ y el gesto saben si hay pantalla anterior (D-56). Deslizar regresa solo en celular y en las hijas (DESIGN_RULES §6).
  usePilaDeRutas();
  const pathname = usePathname();
  const regresar = useRegresar();
  useRegresarDeslizando(regresar, { activo: useDesktop() === false && !esDelMenu(pathname) });

  const alternarMenu = () => {
    const nuevo = !cerrado;
    setCerrado(nuevo);
    document.cookie = cookieDelMenu(nuevo);
    // El contenido se recorre 18 px con el menú y aparece (b5x-der / b5x-izq, p5-v2.css:234-235,271-272), y la barra de
    // arriba (buscador y campana) con él, para que no salte de golpe a su nuevo centro. Solo esos dos nodos: un transform
    // en la columna entera movería con ella la barra de guardar, que es fixed.
    if (prefersReducedMotion()) return;
    for (const el of [contenido.current, barraArriba.current]) {
      el?.animate([{ transform: `translateX(${nuevo ? 18 : -18}px)`, opacity: 0.3 }, { transform: 'none', opacity: 1 }], {
        duration: 250,
        // La curva única (técnica 8): la de la alumna, la misma de --e-ui, desde src/lib/curva.ts; no se escribe a mano.
        easing: CURVA_UI_CSS,
      });
    }
  };

  return (
    <CrumbsProvider>
      {/* En computadora, sin marco ni hoja (D-29): el menú con su línea fina y el contenido sobre el mismo fondo. */}
      {/* data-shell y data-float fijan --bottom-h y --float-h (globals.css): el espacio que se deja abajo en el celular. */}
      {/* --menu-w: lo que mide el menú (14.5rem abierto, 6rem cerrado, en rem como su columna); la barra de guardar del paso 4 se centra con él. */}
      <div
        data-shell=""
        data-float={floating ? '' : undefined}
        style={{ '--menu-w': cerrado ? '6rem' : '14.5rem' } as React.CSSProperties}
        className={cn('min-h-dvh bg-background lg:grid', cerrado ? 'lg:grid-cols-[6rem_minmax(0,1fr)]' : 'lg:grid-cols-[14.5rem_minmax(0,1fr)]')}
      >
        <a
          href="#contenido"
          className="sr-only z-50 rounded-full bg-ink px-5 py-3 font-medium text-background focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Saltar al contenido
        </a>
        <p aria-live="polite" className="sr-only">
          {unreadMessage}
        </p>
        <SideNav permissions={perms} person={person} cerrado={cerrado} alAlternar={alternarMenu} />

        <div className="flex min-h-dvh min-w-0 flex-col">
          {viewAs && (
            <div role="region" aria-label="Ver como" className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 bg-foreground px-4 py-3 text-background lg:px-10">
              {'name' in viewAs ? (
                <p className="flex items-start gap-2.5">
                  <Eye className="mt-1 size-5 shrink-0" aria-hidden />
                  <span>
                    <strong className="font-semibold">Estás viendo el panel como {viewAs.name}.</strong> Solo puedes mirar; nada de lo que toques se guarda.
                  </span>
                </p>
              ) : (
                <p>&quot;Ver como&quot; terminó. Toca «Salir de esta vista» para seguir.</p>
              )}
              <form action={stopViewAsAction}>
                <button type="submit" className="min-h-12 rounded-full bg-background px-5 font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-background">
                  Salir de esta vista
                </button>
              </form>
            </div>
          )}
          <DesktopTopBar ref={barraArriba} unreadCount={unreadCount} permissions={perms} />
          <PhoneHeader unreadCount={unreadCount} />

          {/* En computadora, 24 + 46 de la barra + 38 = 108 hasta «dónde estás» o el título (p5-v2.css:6).
              En celular, 4 arriba y 24 de lado bajo la cabecera de 72 (libre-d.css:30, .d-cu). */}
          <main
            ref={contenido}
            id="contenido"
            tabIndex={-1}
            className={cn(
              'flex-1 px-6 pt-1 outline-none lg:px-10 lg:pt-[2.375rem] lg:pb-10',
              dirty && 'lg:pb-32',
              floating ? 'pb-[calc(var(--bottom-h)+var(--float-h)+2.75rem)]' : 'pb-[calc(var(--bottom-h)+2.75rem)]',
            )}
          >
            <Breadcrumbs />
            {children}
          </main>
          <PublishFloat />
          <SaveBar />
          <SaveBarGuard />

          <PhoneBottom permissions={perms} person={person} />
        </div>
      </div>
    </CrumbsProvider>
  );
}
