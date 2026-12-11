'use client';

import { HojaReservar } from '@/components/panel/hoja-reservar';
import { useContextoDeClases, type PropsDeHoja } from './contexto';

/**
 * A dónde va el foco al cerrar: al botón de la clase. Con la primera reserva, la lista toma el lugar de «Nadie ha reservado
 * esta clase.» y el botón que abrió la hoja ya no existe: va al nuevo. `false` si ya se tocó otra cosa mientras la hoja bajaba.
 */
function alBoton() {
  const foco = document.activeElement;
  if (foco && foco !== document.body && !foco.closest('[role="dialog"]')) return false;
  const botones = document.querySelectorAll<HTMLButtonElement>('[data-vista="clase"] button');
  return [...botones].find((b) => b.textContent?.trim() === 'Reservar por una alumna') ?? true;
}

/**
 * Reservar por una alumna desde Clases (bloque 1, p7 y p8; spec 6.2). La hoja es la de A8: desde una clase llega con ella y
 * su figura. Los permisos son los de quien la ve; el botón sale con `acceso.reservar` y el servidor lo vuelve a revisar
 * (`reservas.alumnas`).
 */
export function HojaReservarClases({ hoja, open, onOpenChange }: PropsDeHoja<'reservar'>) {
  const { permisos } = useContextoDeClases();
  return <HojaReservar open={open} onOpenChange={onOpenChange} finalFocus={alBoton} dia={hoja.dia} clase={hoja.clase} permisos={permisos} />;
}
