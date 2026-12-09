import { ArrowUpRight, MapPin, Phone, type LucideIcon } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';
import { aButton } from '@/components/alumna/button';
import { ET } from '@/components/alumna/et';
import { APARTE, OTRA_PESTANA } from '@/components/alumna/se-abre';
import { Whats } from '@/components/alumna/whats';
import type { Escribenos } from '@/lib/alumna/escribenos';
import { cn } from '@/lib/utils';

type Contacto = Pick<Escribenos, 'whatsapp' | 'telefono' | 'donde'>;

/** ¿Hay algo del estudio que enseñar? Sin nada, la página va sin columna. */
export const hayEstudio = (c: Contacto) => Boolean(c.whatsapp || c.telefono || c.donde);

/**
 * La columna del estudio en computadora (`pgEsc` con `ladoEsc: 'acciones'`, mas-comp2.js): la foto, «El estudio» /
 * «Aquí estamos.» y tres renglones que se tocan (`.es-a`), con el dato siempre escrito y su ícono en tierra
 * (`.ico-tierra`). Lo que falta en «Datos del estudio» no sale.
 * La foto es la fija de la vitrina. **Deuda:** cuando la app lea la galería, sale de ahí.
 */
export function EstudioColumna({ whatsapp, telefono, donde }: Contacto) {
  return (
    <>
      {/* `.es-f`: 16:10, radio 24. Con `<img>`, como la vitrina y `not-found.tsx`: es una sola foto fija de `public/`. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/reservas/estudio-arcos.webp" alt="El salón del estudio, con sus espejos de arco" className="aspect-[16/10] w-full rounded-[24px] object-cover" />
      <div className="flex flex-col gap-2">
        <p className={ET}>El estudio</p>
        <h2 className="text-[28px] leading-[1.1] tracking-normal">Aquí estamos.</h2>
      </div>
      {/* `.es-al`: la línea fina arriba; cada renglón trae la suya abajo. */}
      <ul className="flex flex-col border-t border-(--a-hair)">
        {whatsapp ? <Renglon href={whatsapp.url} fuera="whatsapp" icono={Whats} titulo="WhatsApp" dato={whatsapp.texto} accion="Abrir el chat" /> : null}
        {telefono ? <Renglon href={telefono.url} icono={Phone} titulo="Teléfono" dato={telefono.texto} accion="Llamar" /> : null}
        {donde ? (
          <Renglon
            href={donde.mapa}
            fuera="pestana"
            icono={MapPin}
            titulo="Dónde"
            // Un renglón por parte; el espacio antes del salto es para el lector de pantalla (en pantalla no se ve).
            dato={donde.lineas.map((l, i) => (
              <Fragment key={i}>
                {i > 0 ? <br /> : null}
                {l}
                {i < donde.lineas.length - 1 ? ' ' : null}
              </Fragment>
            ))}
            accion="Abrir en Maps"
          />
        ) : null}
      </ul>
    </>
  );
}

/** `fuera`: sale de la app (WhatsApp, que ya se nombra, o otra pestaña); el lector lo oye (A1 del C8). */
function Renglon({ href, fuera, icono: Icono, titulo, dato, accion }: { href: string; fuera?: 'whatsapp' | 'pestana'; icono: LucideIcon; titulo: string; dato: ReactNode; accion: string }) {
  return (
    <li>
      {/* `.es-a`: 14 arriba y abajo y entre piezas; al pasar el cursor, la acción pasa a tierra. */}
      <a
        href={href}
        {...(fuera ? { target: '_blank', rel: 'noreferrer' } : {})}
        className="group flex w-full items-center gap-3.5 border-b border-(--a-hair) py-3.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ink"
      >
        {/* `.circ.s` blanco (`.pc-rail .es-a .circ`) con el ícono en tierra. */}
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-(--a-card) text-em">
          <Icono className="size-4" strokeWidth={2} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-px">
          <span className="font-medium">{titulo}</span>
          <span className="text-sm leading-[1.45] text-(--a-txt2)">{dato}</span>
        </span>
        {/* `.es-aq`: 500, sin partirse, con la flecha de 16. */}
        <span className="inline-flex items-center gap-1 text-sm leading-[1.45] font-medium whitespace-nowrap text-ink transition-colors duration-300 group-hover:text-em motion-reduce:transition-none">
          {accion}
          <ArrowUpRight aria-hidden className="size-4" strokeWidth={2} />
          {fuera === 'whatsapp' ? APARTE : fuera ? OTRA_PESTANA : null}
        </span>
      </a>
    </li>
  );
}

/**
 * «¿Prefieres llamar?» del celular (`telBloque('boton')`, mas-comp2.js): la línea fina arriba, el texto al centro y
 * el botón de contorno con el número. Sin teléfono en Datos del estudio, no sale.
 */
export function LlamarCel({ telefono }: Pick<Escribenos, 'telefono'>) {
  if (!telefono) return null;
  return (
    <div className="flex flex-col gap-2.5 border-t border-(--a-hair) pt-[18px] text-center lg:hidden">
      <p className="text-sm leading-[1.45] text-(--a-txt2)">¿Prefieres llamar?</p>
      <a href={telefono.url} className={cn(aButton({ variant: 'outline', block: true }), '[&_svg]:size-4')}>
        <Phone aria-hidden strokeWidth={2} />
        Llamar al {telefono.texto}
      </a>
    </div>
  );
}
