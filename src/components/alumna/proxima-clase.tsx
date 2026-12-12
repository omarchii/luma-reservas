import Link from 'next/link';
import type { ReactNode } from 'react';
import { aButton } from '@/components/alumna/button';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ET } from '@/components/alumna/et';
import { Hora } from '@/components/alumna/hora';
import type { Proxima } from '@/lib/alumna/rail';
import { cn } from '@/lib/utils';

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
    <section aria-labelledby={idTitulo} className={cn('flex flex-col gap-3.5 rounded-[24px] border border-transparent bg-(--a-card) p-4 shadow-(--a-card-shadow)', className)}>
      <Titulo id={idTitulo} className={cn(ET, 'font-sans')}>
        Tu próxima clase
      </Titulo>
      {p ? (
        <>
          <div className={cn('flex items-center gap-4', compacta && 'lg:max-[1200px]:gap-3')}>
            {/* Con la letra al 150 %, si las filas del horario no caben se quitan sus fotos y esta también (4c, sexta página,
                grupo 8, `.gi-fil-foto .pc-rail .bol>.av`; `data-filas-sin-foto` lo pone la lista del día). */}
            <CoachAvatar coach={p.coach} size="l" className={cn(compacta && 'lg:max-[1200px]:h-[74px] lg:max-[1200px]:w-14', 'lg:[:root:has([data-filas-sin-foto])_&]:hidden')} />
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
          <Link href="/mis-clases" className={cn(aButton({ variant: 'outline', size: 'sm' }), 'self-start px-4')}>
            Ver mi reserva
          </Link>
        </>
      ) : (
        children
      )}
    </section>
  );
}
