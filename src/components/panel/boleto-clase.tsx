import { CircleX, User } from 'lucide-react';
import type { ReactNode } from 'react';
import { fijaN } from '@/lib/alumna/fechas';
import type { CoachView } from '@/lib/alumna/horario';
import { timeLabel } from '@/lib/booking/time';
import { cn } from '@/lib/utils';
import { FotoDeCoach } from './foto-coach';

type Props = {
  /** Arriba de la hora: «Hoy, miércoles 9». */
  dia?: string;
  /** "08:00"; `null`: aún no se elige («Elige la hora», al agregar una clase). */
  hora: string | null;
  coach: CoachView | null;
  cancelada?: boolean;
  /** Abajo de la hora: la figura de lugares y «Quedan 2 lugares». Cancelada, no sale. */
  detalle?: ReactNode;
  /** Lo que dice cancelada (por omisión «Cancelada»; el Inicio: «Se canceló» o «Pasó de las … a las …»). */
  textoCancelada?: string;
  tamano?: 'hoja' | 'lista';
  /** `span`: dentro de un botón (la lista de clases de «Reservar por una alumna»), solo contenido de frase y sin `h3`. */
  como?: 'div' | 'span';
  /** Sin coach, la silueta en lugar del lugar vacío: solo donde el dibujo la pone («Agregar una clase», `c1a-sinc`, c1-a.js:269). */
  silueta?: boolean;
};

/**
 * El boleto de una clase (b1bol, p1-linea.js:25; p1-linea.css:29-35): la foto de la coach (o su inicial), la hora en
 * grande y lo de abajo. En blanco con sombra de tarjeta y la foto sobre arena (p6-linea.css:6-7, D-44). Cancelada: la
 * hora tachada, la foto en gris y «Cancelada» (p1-linea.css:136-140; libre-d.css:17,19).
 */
export function BoletoClase({ dia, hora, coach, cancelada = false, detalle, textoCancelada = 'Cancelada', tamano = 'hoja', como = 'div', silueta = false }: Props) {
  const lista = tamano === 'lista';
  const Caja = como;
  const Renglon = como === 'span' ? 'span' : 'p';
  const Hora = como === 'span' ? 'span' : 'h3';
  return (
    <Caja data-boleto="" className={cn('flex items-center gap-4 rounded-[1.5rem] bg-surface px-[1.125rem] py-3.5 text-ink shadow-card', lista && 'gap-3 px-3.5 py-3')}>
      <Foto coach={coach} cancelada={cancelada} lista={lista} silueta={silueta} />
      <Caja className="block min-w-0 flex-1 leading-[1.4]">
        {dia ? <Renglon className="block text-[0.875rem]">{dia}</Renglon> : null}
        <Hora
          className={cn(
            // Un solo tamaño y antes del leading: `cn` borra el leading que va antes de un tamaño de letra.
            'block font-heading',
            lista ? 'text-[1.5rem]' : 'text-[2rem]',
            'leading-[1.08] font-normal tracking-[-.02em]',
            // .55 y no el .5 del dibujo: con .5 el contraste es 2.95 y la letra grande pide 3:1.
            cancelada && 'line-through decoration-[1.5px] opacity-55',
          )}
        >
          {hora === null ? 'Elige la hora' : timeLabel(hora)}
          {coach ? <span className="sr-only">, con {coach.short}</span> : null}
        </Hora>
        {cancelada ? (
          <Renglon className="mt-[3px] flex items-center gap-[0.4375rem] text-[0.875rem] text-balance text-muted-ink">
            <CircleX className="size-[1.125rem] shrink-0" strokeWidth={1.8} aria-hidden />
            {fijaN(textoCancelada)}
          </Renglon>
        ) : detalle ? (
          // En un renglón, como el dibujo; si no cabe (letra «Más grande», un nombre largo), el texto baja debajo de la figura.
          <Caja className="mt-[3px] flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.9375rem]">{detalle}</Caja>
        ) : null}
      </Caja>
    </Caja>
  );
}

/**
 * La foto de la coach (.d-ft.gr a 54 × 72, p1-linea.css:35): esquinas en celular, arco en computadora (libre-d.css:9-16). `lista`: la de 48 × 64, también la de las clases del Inicio.
 * `silueta`: sin coach, el ícono de persona de 24 en gris sobre la misma arena (`.c1a-sinc`, c1-a.css:93-94).
 */
export function Foto({ coach, cancelada, lista, silueta = false }: { coach: CoachView | null; cancelada: boolean; lista: boolean; silueta?: boolean }) {
  const cls = cn(
    'grid shrink-0 place-items-center overflow-hidden bg-arena object-cover object-top',
    lista
      ? 'h-16 w-12 rounded-[0.75rem] lg:h-[2.625rem] lg:w-8 lg:rounded-[999px_999px_0.5rem_0.5rem]'
      : 'h-[4.5rem] w-[3.375rem] rounded-[1rem] lg:rounded-[999px_999px_0.75rem_0.75rem]',
    cancelada && 'opacity-70 grayscale',
  );
  if (!coach && silueta)
    return (
      <span aria-hidden className={cn(cls, 'text-muted-ink')}>
        <User className="size-6" strokeWidth={1.8} />
      </span>
    );
  return <FotoDeCoach coach={coach} className={cls} letra={cn('font-heading font-normal', lista ? 'text-[1.25rem] lg:text-base' : 'text-[1.625rem]')} lazy />;
}
