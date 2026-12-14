/* eslint-disable @next/next/no-img-element -- las fotos ya salen recortadas y comprimidas del almacén, como en el resto del panel */
import { inicial } from '@/lib/text';

/**
 * La foto de una coach en el panel; sin foto, su inicial en serif sobre el fondo que traiga `className`. Cada lugar arma sus
 * clases (tamaño, esquinas o arco, gris si está cancelada) y las pasa ya hechas: la pieza solo pone el HTML, igual en todos.
 * La usan el boleto (`boleto-clase.tsx`, también las clases del Inicio), elegir coach (`elegir.tsx`, también mover), la
 * clase (`vista-clase.tsx`) y el día (`vista-dia.tsx`). La cabeza de grupo de la semana (`vista-semana.tsx`) tiene otro
 * HTML (sin `<b>`) y se queda con el suyo.
 *
 * `coach` null: el lugar vacío, sin letra (el boleto sin coach). `letra`: las clases de la inicial. `lazy`: la foto se carga
 * al acercarse (las listas largas). `marca`: `data-foto-coach`, con el que el día esconde las fotos cuando no caben.
 */
export function FotoDeCoach({
  coach,
  className,
  letra,
  lazy = false,
  marca = false,
}: {
  coach: { first: string; photo: string | null } | null;
  className: string;
  letra: string;
  lazy?: boolean;
  marca?: boolean;
}) {
  if (coach?.photo)
    return <img data-foto-coach={marca || undefined} src={coach.photo} alt="" loading={lazy ? 'lazy' : undefined} decoding="async" className={className} />;
  return (
    <span data-foto-coach={marca || undefined} aria-hidden className={className}>
      {coach ? <b className={letra}>{inicial(coach.first)}</b> : null}
    </span>
  );
}
