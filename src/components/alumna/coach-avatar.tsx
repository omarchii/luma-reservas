/* eslint-disable @next/next/no-img-element -- las fotos de las coaches ya salen recortadas de su ficha (/fotos o R2) */
import type { ComponentProps } from 'react';
import type { CoachView } from '@/lib/alumna/horario';
import { cn } from '@/lib/utils';

const SIZE = {
  /** Las caritas del filtro: un círculo de 36 px. */
  xs: 'size-9 rounded-full text-[14px]',
  /** Un renglón del horario en computadora y el cuadro de la semana: 30 × 40; en computadora, en arco. */
  s: 'h-10 w-[30px] rounded-[8px] text-[13px] lg:rounded-t-full lg:rounded-b-[8px]',
  /** Una tarjeta del horario en celular: 48 × 64. */
  m: 'h-16 w-12 rounded-[12px] text-[18px]',
  /** Tu próxima clase, Tu reserva y el boleto: 76 × 101; en computadora, en arco. */
  l: 'h-[101px] w-[76px] rounded-[16px] text-[26px] lg:rounded-t-full lg:rounded-b-[8px]',
} as const;

/** La foto de la coach, de su ficha del equipo (spec, sección 6). Sin foto, su inicial sobre arena. */
export function CoachAvatar({ coach, size, className, ...rest }: { coach: Pick<CoachView, 'short' | 'photo'>; size: keyof typeof SIZE; className?: string } & Omit<ComponentProps<'span'>, 'children'>) {
  return (
    <span aria-hidden {...rest} className={cn('relative grid shrink-0 place-items-center overflow-hidden bg-(--a-sand) font-heading text-ink', SIZE[size], className)}>
      {coach.photo ? <img src={coach.photo} alt="" loading="lazy" className="absolute inset-0 size-full object-cover object-[50%_15%]" /> : coach.short.slice(0, 1)}
    </span>
  );
}
