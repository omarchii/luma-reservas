'use client';

import { PasosAlta } from '@/components/panel/alumnas/pasos-alta';
import type { AlumnaNuevaProps } from '@/lib/panel/entradas-alumnas';

/**
 * «Es una alumna nueva» dentro de reservar (spec 6.2 → 7): el alta en la misma hoja; al crearla, reservar sigue con ella.
 * `AlumnaNuevaProps` (A6) solo trae `volver` y `alCrear`, sin `cerrar`: `PasosAlta` lo pide y recibe `volver`. Con
 * `volver`, su primer paso dice «Regresar» (nunca «Cancelar») y lleva a buscar; `cerrar` lo usa el alta o la venta que ya
 * había quedado (`YA_QUEDO`, `ALTA_YA_QUEDO`): de vuelta a buscar, donde ya sale ella. Sin `alAbrirFicha`: «Abrir su
 * ficha» del correo de otra es la liga a Alumnas (la hoja se va con la página).
 *
 * Los ids van por celular dentro de esta apertura (`Apertura` de `alta.ts`, dentro de `PasosAlta`, como la 9).
 * `PasosAlta` da `AlumnaDeAlta` (id, nombre y apellido), sin `quedan`: `PasosReservar` lo pide al servidor para la fecha
 * de la clase (`trasAlumna`, `loQueSeSabe`). Así, con paquete entra con sus clases y, con «Sin paquete por ahora»,
 * reservar dice «A … no le quedan clases».
 */
export function AlumnaNueva({ volver, alCrear }: AlumnaNuevaProps) {
  return <PasosAlta conReservar volver={volver} cerrar={volver} alCrear={alCrear} />;
}
