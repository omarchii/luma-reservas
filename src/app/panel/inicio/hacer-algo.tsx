'use client';

import { CalendarDays, Check, CircleX, Plus, Ticket, User, UserPlus, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { HojaD33 } from '@/components/panel/hoja-d33';
import { HojaReservar } from '@/components/panel/hoja-reservar';
import { avisarListo } from '@/components/panel/listo';
import { NAV_ICONS } from '@/components/shell/nav-icons';
import { Button, buttonVariants } from '@/components/ui/button';
import { ENTRADAS_ALUMNAS } from '@/lib/panel/entradas-alumnas';
import { sinClasesNiAlumnas } from '@/lib/panel/inicio-puesto';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { cn } from '@/lib/utils';
import type { Circulo, ClaveCirculo } from './circulos';
import { HojaCancelar } from './hoja-cancelar';
import { Marco } from './marco';

const ICONO: Record<ClaveCirculo, LucideIcon> = {
  reservar: CalendarDays,
  nueva: Plus,
  cancelar: CircleX,
  vender: Ticket,
  lista: Check,
  semana: CalendarDays,
  perfil: User,
  // Los del menú (D-68), para que la misma pantalla lleve el mismo ícono en todo el panel.
  galeria: NAV_ICONS.galeria,
  equipo: NAV_ICONS.equipo,
  estudio: NAV_ICONS.estudio,
};

/**
 * El Inicio de un puesto sin clases ni alumnas (dibujo `iniciop`, `.b5-haz`, p5-linea.css:256-260): círculos de 64 con el
 * nombre abajo, 8 entre los dos y 84 de ancho como mínimo. En celular, repartidos (`space-around`) y blancos con sombra; en
 * tableta, juntos y al centro, 104 por atajo (`.p13-tab .p13-haz`, p13-faltantes.css:53-54); en computadora, a la izquierda
 * y en varios renglones (12 y 16), en marfil con línea fina, a 14 del título (la tarjeta de `Marco` deja 16); si la tarjeta
 * mide menos de 284 por dentro (1024 con el menú abierto), a 4 entre sí antes que bajar de renglón (p13-faltantes.css:56-57).
 * El ícono de 20 con trazo 1.8 (`.d-ci svg.i`, libre-d.css:21; libre-linea.css:29). Al tocar, el círculo se aprieta y se
 * pinta de arena, como los del Inicio de hoy (libre-d.css:537-538); en computadora, también al pasar el ratón (:51).
 */
const LISTA_PUESTO =
  'flex justify-around gap-2 min-[600px]:max-lg:justify-center min-[600px]:max-lg:gap-0 lg:-mt-0.5 lg:flex-wrap lg:justify-start lg:gap-x-4 lg:gap-y-3 lg:@max-[284px]:gap-x-1';
const BOTON_PUESTO =
  'group flex min-w-[5.25rem] min-[600px]:max-lg:w-full min-[600px]:max-lg:min-w-0 flex-col items-center gap-2 rounded-[1rem] text-[0.875rem] font-medium text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';
const CIRCULO_PUESTO =
  'grid size-16 place-items-center rounded-full bg-surface shadow-card transition-[scale,background-color] duration-[160ms] ease-ui group-active:scale-[.92] group-active:bg-arena motion-reduce:transition-none motion-reduce:group-active:scale-100 lg:bg-background lg:shadow-[inset_0_0_0_1px_var(--line)] lg:group-hover:bg-arena lg:group-active:bg-arena [&_svg]:size-5 [&_svg]:stroke-[1.8]';

/**
 * En celular, un círculo de 70 con el nombre abajo (`.d-cir.gr`, libre-d.css:287-290, 444-447); en computadora, un botón con
 * ícono (`.d-haz .c-bt.sec`, libre-d.css:125-126). Es el mismo botón, con otra forma debajo de 1024.
 */
const FORMA =
  'group max-lg:h-auto max-lg:min-h-28 max-lg:w-full max-lg:flex-col max-lg:justify-start max-lg:rounded-[1rem] max-lg:px-0 max-lg:py-0.5 max-lg:text-center max-lg:leading-tight max-lg:whitespace-normal max-lg:shadow-none max-lg:not-disabled:not-aria-busy:hover:shadow-none max-lg:active:not-aria-[haspopup]:scale-100 text-[0.875rem] lg:px-3';
/** El primero va en carbón en computadora (`i ? 'sec' : 'pri'`, libre-d.js:207); en celular es un círculo como los demás. */
const PRIMERO = 'max-lg:bg-transparent max-lg:text-ink max-lg:not-disabled:not-aria-busy:hover:bg-transparent max-lg:not-disabled:not-aria-busy:hover:text-em';
/** Se aprieta el círculo, no el nombre (libre-d.css:537-538). */
const DIBUJO =
  'grid place-items-center max-lg:aspect-square max-lg:w-full max-lg:max-w-[4.375rem] max-lg:rounded-full max-lg:bg-surface max-lg:shadow-card max-lg:transition-[scale,background-color] max-lg:duration-[160ms] max-lg:ease-ui max-lg:group-active:scale-[.92] max-lg:group-active:bg-arena motion-reduce:transition-none motion-reduce:group-active:scale-100 [&_svg]:stroke-[1.8] max-lg:[&_svg]:size-[1.6875rem]! lg:[&_svg]:size-[1.125rem]!';

/** «Hacer algo» (spec 5.3): lo que más se usa, a un toque. Qué sale lo decide `circulosDe` (circulos.ts). */
export function HacerAlgo({ circulos, hoy, dias, permisos }: { circulos: Circulo[]; hoy: string; /** Los días en que se puede reservar por una alumna. */ dias: string[]; permisos: PermissionKey[] }) {
  const router = useRouter();
  const [hoja, setHoja] = useState<'reservar' | 'nueva' | 'cancelar' | null>(null);
  // Cada vez que se abre «Cancelar», su hoja nace de nuevo (hoy y el paso 1).
  const [vez, setVez] = useState(0);
  const cerrar = (abierta: boolean) => void (abierta || setHoja(null));
  const { AlumnaNueva, suFicha } = ENTRADAS_ALUMNAS;
  const perms = new Set(permisos);
  const tiene = (clave: ClaveCirculo) => circulos.some((c) => c.clave === clave);
  const abrir = (clave: ClaveCirculo) => {
    if (clave === 'cancelar') {
      setVez((v) => v + 1);
      return setHoja('cancelar');
    }
    setHoja(clave === 'nueva' ? 'nueva' : 'reservar');
  };
  return (
    <Marco id="hacer-algo" titulo="Hacer algo">
      {sinClasesNiAlumnas(perms) ? (
        // La tarjeta mide el lugar de los atajos (`container-type`, p13-faltantes.css:56).
        <div className="@container">
        <ul className={LISTA_PUESTO}>
          {circulos.map(({ clave, nombre, href }) => {
            const Icono = ICONO[clave];
            const dentro = (
              <>
                <span aria-hidden className={CIRCULO_PUESTO}>
                  <Icono />
                </span>
                {nombre}
              </>
            );
            return (
              <li key={clave} className="min-w-0 min-[600px]:max-lg:w-[6.5rem] min-[600px]:max-lg:flex-none">
                {href ? (
                  <Link href={href} className={BOTON_PUESTO}>
                    {dentro}
                  </Link>
                ) : (
                  <button type="button" aria-haspopup="dialog" onClick={() => abrir(clave)} className={BOTON_PUESTO}>
                    {dentro}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        </div>
      ) : (
      // Celular: cuatro columnas de margen a margen; menos de cuatro, al centro (`.pocos`, libre-d.css:442-443); con la letra
      // grande se angostan, no bajan de renglón. Tableta: juntos al centro, 104 cada uno y nada entre uno y otro, el paso de
      // «Para celebrar hoy» (`.p9-tab .d-cir.gr`, p9-inicio.css:113-114): el grupo mide 416 con cuatro y 312 con tres.
      <ul
        className={cn(
          'min-[600px]:max-lg:flex min-[600px]:max-lg:justify-center min-[600px]:max-lg:gap-0 lg:grid lg:grid-cols-2 lg:gap-2.5',
          circulos.length < 4 ? 'max-[600px]:grid max-[600px]:auto-cols-[minmax(0,4.75rem)] max-[600px]:grid-flow-col max-[600px]:justify-center max-[600px]:gap-x-7' : 'max-[600px]:grid max-[600px]:grid-cols-4 max-[600px]:gap-1',
        )}
      >
        {circulos.map(({ clave, nombre, href }, i) => {
          const Icono = ICONO[clave];
          const variant = i ? 'outline' : 'default';
          const forma = cn(FORMA, !i && PRIMERO, 'lg:w-full');
          const dentro = (
            <>
              <span aria-hidden className={DIBUJO}>
                <Icono />
              </span>
              {nombre}
            </>
          );
          return (
            <li key={clave} className="min-w-0 min-[600px]:max-lg:w-[104px] min-[600px]:max-lg:flex-none">
              {href ? (
                <Link href={href} className={cn(buttonVariants({ variant }), forma)}>
                  {dentro}
                </Link>
              ) : (
                <Button variant={variant} aria-haspopup="dialog" onClick={() => abrir(clave)} className={forma}>
                  {dentro}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      )}
      {tiene('reservar') && <HojaReservar open={hoja === 'reservar'} onOpenChange={cerrar} dia={hoy} dias={dias} permisos={perms} sinIcono />}
      {tiene('cancelar') && <HojaCancelar key={vez} open={hoja === 'cancelar'} onOpenChange={cerrar} hoy={hoy} dias={dias} permisos={perms} />}
      {tiene('nueva') && AlumnaNueva && (
        <HojaD33 open={hoja === 'nueva'} onOpenChange={cerrar} icono={<UserPlus />} titulo="Alumna nueva" botones={null}>
          <AlumnaNueva
            volver={() => setHoja(null)}
            alCrear={(a) => {
              setHoja(null);
              avisarListo(`Listo. ${a.name} ya es alumna.`);
              if (suFicha && perms.has('alumnas.ver')) router.push(suFicha(a.id));
            }}
          />
        </HojaD33>
      )}
    </Marco>
  );
}
