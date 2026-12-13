'use client';

import { useEffect, useRef } from 'react';
import { HojaReservar } from '@/components/panel/hoja-reservar';
import { useContextoDeClases, type PropsDeHoja } from './contexto';

/**
 * Reservar por una alumna desde Clases (bloque 1, p7 y p8; spec 6.2). La hoja es la de A8: desde una clase llega con ella y
 * su figura. Los permisos son los de quien la ve; el botón sale con `acceso.reservar` y el servidor lo vuelve a revisar
 * (`reservas.alumnas`).
 *
 * El foco, al cerrar, va al botón de la clase. Con la primera reserva la lista toma el lugar de «Nadie ha reservado esta
 * clase.» y el botón que abrió la hoja ya no existe: va al nuevo.
 */
export function HojaReservarClases({ hoja, open, onOpenChange }: PropsDeHoja<'reservar'>) {
  const { permisos, dia, cerrarClase, ir } = useContextoDeClases();
  // «Ver las clases de este día» (vender y reservar con la clase llena; lo apartado de Alumnas, parte 2): la clase se cierra
  // como con su ✕ (contrato de A5) y queda el día; si la clase era de otro día, se va a ese día.
  const verElDia = (d: string) => (d === dia ? cerrarClase() : ir({ dia: d }));
  const conFoco = useRef<HTMLElement | null>(null);
  const boton = () => document.querySelector<HTMLElement>(`[data-vista="clase"][data-clase="${hoja.clase?.id}"] [data-abre="reservar"]`);
  const alCerrar = () => {
    const foco = document.activeElement;
    // Ya se tocó otra cosa, o ya se abrió otra hoja, mientras esta bajaba.
    if (foco && foco !== document.body && !foco.closest('[role="dialog"][data-closed]')) return false;
    conFoco.current = boton();
    return conFoco.current ?? true;
  };
  // Si la lista llega después (se volvió a leer al regresar la red), el botón con el foco se va con «Nadie ha reservado…».
  // Sin dependencias: esta hoja se vuelve a pintar cuando llega la pantalla nueva.
  useEffect(() => {
    if (open || !conFoco.current || conFoco.current.isConnected) return;
    conFoco.current = boton();
    if (document.activeElement === document.body) conFoco.current?.focus({ preventScroll: true });
  });
  return <HojaReservar open={open} onOpenChange={onOpenChange} finalFocus={alCerrar} dia={hoja.dia} clase={hoja.clase} permisos={permisos} verElDia={verElDia} />;
}
