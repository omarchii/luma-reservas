'use client';

import { ArrowUpRight, ChevronRight, Globe, LogOut } from 'lucide-react';
import Link from 'next/link';
import { RENGLONES, RenglonDato } from '@/components/kit/renglon-dato';
import { Sheet } from '@/components/kit/sheet';
import { Card } from '@/components/ui/card';
import { useSignOut } from '@/lib/hooks/use-sign-out';
import { SITE_HOST, SITE_URL } from '@/lib/site-url';
import { cn } from '@/lib/utils';
import { NAV_ICONS } from './nav-icons';
import { isActive, type ParteDef } from './nav-items';
import { PersonAvatar } from './person-avatar';
import type { SidePerson } from './side-nav';

const CUENTA_HREF = '/panel/cuenta';

/** Lo que se toca dentro de «Más»: se hunde un poco al apretar (p5-v2.css:276). Con menos movimiento, quieto. */
const TOQUE =
  'group relative block rounded-[1.125rem] text-ink outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-transform motion-safe:duration-150 motion-safe:ease-ui motion-safe:active:scale-[.98]';

/**
 * Lo que pinta el renglón de la tarjeta, como `RenglonLiga` (p5-v2.css:28-29): al pasar el ratón, marfil; si es la
 * parte en la que estás, arena. 3 px arriba y abajo, 12 de lado, radio 16.
 */
function Pintura({ elegido }: { elegido?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'absolute -inset-x-3 inset-y-[3px] rounded-[1rem] motion-safe:transition-opacity motion-safe:duration-250 motion-safe:ease-ui',
        elegido ? 'bg-arena' : 'bg-background opacity-0 group-hover:opacity-100 group-disabled:hidden',
      )}
    />
  );
}

/** La flecha avanza 4 px y se pone carbón al pasar el ratón (p5-v2.css:285). */
const Flecha = () => (
  <ChevronRight
    aria-hidden
    className="size-[1.375rem] flex-none text-muted-ink group-hover:translate-x-1 group-hover:text-ink motion-safe:transition-[translate,color] motion-safe:duration-250 motion-safe:ease-ui"
  />
);

/** Lo de adentro de «Más» (bloque 5, `mas-cel`), sin la hoja: así se prueba solo. */
export function MasContenido({
  partes,
  pathname,
  person,
  alElegir,
  alCerrarSesion,
  saliendo,
}: {
  partes: ParteDef[];
  pathname: string;
  person: SidePerson;
  alElegir: () => void;
  alCerrarSesion: () => void;
  saliendo: boolean;
}) {
  const resto = partes.filter((p) => p.href !== CUENTA_HREF);
  const enCuenta = isActive(pathname, CUENTA_HREF);
  return (
    <nav aria-label="Más secciones" className="flex flex-col gap-3">
      {/* Tu cuenta (`.b5v-mas-yo`, p5-v2.css:11-13): 64 de alto, `4 8 4 4`, radio 18, foto de 48. Va sobre el marfil de la hoja: al pasar el ratón, hueso. */}
      <Link
        href={CUENTA_HREF}
        onClick={alElegir}
        aria-label={`${person.name}, Tu cuenta`}
        aria-current={enCuenta ? 'page' : undefined}
        className={cn(
          TOQUE,
          'flex min-h-16 items-center gap-3 py-1 pr-2 pl-1 motion-safe:transition-[scale,translate,background-color]',
          enCuenta ? 'bg-arena' : 'hover:bg-hueso',
        )}
      >
        {/* En arena, el círculo de la inicial va en blanco para que no se pierda. */}
        <PersonAvatar person={person} className={cn('w-12 flex-none text-lg', enCuenta && 'bg-surface')} />
        <span className="flex min-w-0 flex-1 flex-col gap-px">
          <span className="truncate text-base leading-[1.3] font-medium">{person.name}</span>
          <span className="text-sm leading-[1.35] text-muted-ink">{person.role ? `${person.role} · Tu cuenta` : 'Tu cuenta'}</span>
        </span>
        <Flecha />
      </Link>
      {/* La tarjeta (`.d-tj.b3-tj`, p3-linea.css:41): `8 20`, renglones `.b3-r` con la línea fina entre uno y otro. Cada uno va en
          su `div`: la línea es del `div` y queda recta; en lo que se toca seguiría sus esquinas redondas. */}
      <Card className={cn(RENGLONES, 'gap-0 px-5 py-2')}>
        {resto.map((p) => {
          const Icono = NAV_ICONS[p.icono];
          const elegido = isActive(pathname, p.href);
          return (
            <div key={p.href}>
              <Link href={p.href} onClick={alElegir} aria-current={elegido ? 'page' : undefined} className={TOQUE}>
                <Pintura elegido={elegido} />
                <RenglonDato className="relative" icono={<Icono />} titulo={p.etiqueta} accion={<Flecha />} />
              </Link>
            </div>
          );
        })}
        <div>
          <a href={SITE_URL} target="_blank" rel="noopener" onClick={alElegir} className={TOQUE}>
            <Pintura />
            <RenglonDato
              className="relative"
              icono={<Globe />}
              titulo="Ver mi página"
              apoyo={SITE_HOST}
              accion={
                <>
                  <span className="sr-only">(se abre en otra pestaña)</span>
                  {/* La flecha de afuera (p5-v2.css:14): sube un poco hacia afuera al pasar el ratón (p5-v2.css:289). */}
                  <ArrowUpRight
                    aria-hidden
                    className="size-[1.375rem] flex-none text-muted-ink group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-ink motion-safe:transition-[translate,color] motion-safe:duration-250 motion-safe:ease-ui"
                  />
                </>
              }
            />
          </a>
        </div>
        <div>
          <button type="button" onClick={alCerrarSesion} disabled={saliendo} className={cn(TOQUE, 'w-full disabled:cursor-default disabled:opacity-60')}>
            <Pintura />
            <RenglonDato className="relative" icono={<LogOut />} titulo={saliendo ? 'Cerrando sesión…' : 'Cerrar sesión'} />
          </button>
        </div>
      </Card>
    </nav>
  );
}

/**
 * «Más» del celular (bloque 5, `mas-cel`): la hoja del kit con tu cuenta arriba, lo que no cabe en la barra, «Ver mi
 * página» y «Cerrar sesión». Solo sale si la persona tiene más de cuatro partes (`barraDe`).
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
  const { signOut, leaving } = useSignOut();
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Más" sinSalida>
      <MasContenido
        partes={items}
        pathname={pathname}
        person={person}
        alElegir={() => onOpenChange(false)}
        alCerrarSesion={signOut}
        saliendo={leaving}
      />
    </Sheet>
  );
}
