import Link from 'next/link';
import type { ReactNode } from 'react';
import { aButton } from '@/components/alumna/button';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ET } from '@/components/alumna/et';
import { Hora } from '@/components/alumna/hora';
import type { Proxima } from '@/lib/alumna/rail';
import { cn } from '@/lib/utils';

/**
 * La tarjeta entera mide menos de 10 rem (la columna derecha a 1024 con la letra al 150 %, 8.67; a 1280 y 1440, 11.5): sin
 * la foto de la coach, y «Ver mi reserva» a lo ancho con 8 px a los lados (`.gg-150.lado-mini .pc-rail .tj .btn`), para
 * que la hora, la clase y el botón quepan dentro (lo pidió el usuario el 2026-12-12, tras comparar la tanda 5 de la 4c). La
 * consulta es de la tarjeta (`@container`) y mide su contenido: 10 rem menos el relleno (2 rem) y la orilla (2 px).
 */
const ANGOSTA_SIN_FOTO = 'lg:@max-[calc(8rem-2px)]:hidden';
const ANGOSTA_BOTON = 'lg:@max-[calc(8rem-2px)]:self-stretch lg:@max-[calc(8rem-2px)]:px-2';

/**
 * «Tu próxima clase»: la tarjeta blanca con su coach, la hora y «Ver mi reserva». La usan la columna derecha del
 * horario y Tu cuenta en computadora. Sin clase reservada (`proxima` nulo) pinta la misma tarjeta con `children`
 * como texto; si no hay nada que decir, quien la usa no la pone.
 */
export function ProximaClase({
  proxima: p,
  idTitulo,
  nivel: Titulo = 'h3',
  className,
  compacta = false,
  children,
}: {
  proxima: Proxima | null;
  idTitulo: string;
  /** El nivel del título: h3 en la columna del horario, h2 en Tu cuenta. */
  nivel?: 'h2' | 'h3';
  className?: string;
  /** En la columna de 280 px, la del menú angosto (menos de 1200): foto y hora más chicas, coach y reformer en dos renglones (D-63). */
  compacta?: boolean;
  /** Lo que dice la tarjeta cuando no hay clase reservada. */
  children?: ReactNode;
}) {
  return (
    <section aria-labelledby={idTitulo} className={cn('@container flex flex-col gap-3.5 rounded-[24px] border border-transparent bg-(--a-card) p-4 shadow-(--a-card-shadow)', className)}>
      <Titulo id={idTitulo} className={cn(ET, 'font-sans')}>
        Tu próxima clase
      </Titulo>
      {p ? (
        <>
          <div className={cn('flex items-center gap-4', compacta && 'lg:max-[1200px]:gap-3')}>
            {/* Con la letra al 150 %, si las filas del horario no caben se quitan sus fotos y esta también (4c, sexta página,
                grupo 8, `.gi-fil-foto .pc-rail .bol>.av`; `data-filas-sin-foto` lo pone la lista del día). Y, con filas o sin
                ellas (la vista Semana), si la tarjeta es angosta (`ANGOSTA_SIN_FOTO`). */}
            <CoachAvatar
              coach={p.coach}
              size="l"
              className={cn(compacta && 'lg:max-[1200px]:h-[74px] lg:max-[1200px]:w-14', 'lg:[:root:has([data-filas-sin-foto])_&]:hidden', ANGOSTA_SIN_FOTO)}
            />
            <span className="flex min-w-0 flex-col gap-[3px]">
              <Hora time={p.time} className={cn(compacta && 'lg:max-[1200px]:text-[26px]')} />
              <b className={cn('font-medium', compacta && 'lg:max-[1200px]:text-base')}>{p.day.title}</b>
              <span className="text-sm text-(--a-txt2)">
                Con {p.coach.short}
                <span className={cn(compacta && 'lg:max-[1200px]:hidden')}> · reformer {p.reformer}</span>
              </span>
              {compacta ? <span className="hidden text-sm text-(--a-txt2) lg:max-[1200px]:block">Reformer {p.reformer}</span> : null}
            </span>
          </div>
          <Link href="/mis-clases" className={cn(aButton({ variant: 'outline', size: 'sm' }), 'self-start px-4', ANGOSTA_BOTON)}>
            Ver mi reserva
          </Link>
        </>
      ) : (
        children
      )}
    </section>
  );
}
