import type { ComponentType } from 'react';
import { AlumnaNueva } from '@/components/panel/alumnas/alumna-nueva';
import { LlegoSinReserva } from '@/components/panel/alumnas/llego-sin-reserva';
import { Cambiarla } from '@/components/panel/alumnas/pasos-cambiarla';
import { VenderYReservar } from '@/components/panel/alumnas/vender-y-reservar';
import type { AlumnaDeLaClase } from '@/lib/equipo/alumna-clase';
import type { ClaseEquipo, ReservaEquipo } from '@/lib/equipo/dia';
import { hrefDeAlumna } from '@/lib/panel/alumnas/direccion';
import type { AlumnaElegida } from '@/lib/panel/ultimas-alumnas';

/*
 * Los lugares de Clases donde Alumnas pone sus botones (spec 6.1). Este plan los deja en null; el plan de Alumnas
 * cambia solo estas líneas. Un lugar vacío no pinta su botón.
 *
 * Contenido (`Cambiarla`, `VenderYReservar`, `AlumnaNueva`): va dentro de la hoja abierta (cambia su título con
 * `CambiaEncabezado`, pone su cuerpo con `CuerpoHojaD33`); «Regresar» llama `volver`; al terminar avisa «Listo» y llama
 * `cerrar`. `AlumnaNueva` no cierra ni avisa: llama `alCrear` y reservar sigue con ella. Hoja propia (`LlegoSinReserva`):
 * la abre «Reservar por una alumna» en una clase de hoy que no ha terminado.
 * Vender y reservar: `recibirAlumnaAction` (app/panel/alumnas/actions.ts) con lo que pide su zod (`recibirSchema`):
 * `{ classId, reformerId?, alumna, paquete?, llegada }`, con `alumna: { tipo: 'existe', studentId } | { tipo: 'nueva', datos }`
 * (el zod la pasa a la forma de `Recibir`, lib/equipo/llegada.ts). `VenderYReservar` manda `llegada: false`;
 * `LlegoSinReserva`, `llegada: true` solo si la clase ya empezó o su reserva ya cerró, y si no, `llegada: false` (reserva
 * normal, con aviso a la alumna; lo decide la tarea 13 de Alumnas).
 */

/** «Cambiarla» desde la hoja de la alumna (bloque 1, p5 y p6): moverla a otra clase u otro lugar. */
export type CambiarlaProps = { clase: ClaseEquipo; reserva: ReservaEquipo; alumna: AlumnaDeLaClase; volver: () => void; cerrar: () => void };
/**
 * «Venderle un paquete» dentro de reservar (bloque 6, `vender6`): paquete, lugar y cómo paga; `reformerId` el que ya eligió, si
 * eligió. `verClases`: con la clase llena, «Ver las clases de este día»: cierra la hoja y deja ese día a la vista en Clases
 * (lo apartado de Alumnas, parte 2, `vyr-llena`; 2026-12-12).
 */
export type VenderYReservarProps = { alumna: AlumnaElegida; clase: ClaseEquipo; reformerId: string | null; volver: () => void; verClases: () => void; cerrar: () => void };
/** «Es una alumna nueva» dentro de reservar: el alta (sección 7); al crearla, reservar sigue con ella elegida. */
export type AlumnaNuevaProps = { volver: () => void; alCrear: (a: AlumnaElegida) => void };
/** «Llegó sin reserva» desde una clase de hoy (bloque 2, p9): su propia hoja. */
export type LlegoSinReservaProps = { open: boolean; onOpenChange: (open: boolean) => void; clase: ClaseEquipo; alTerminar?: () => void };

export type EntradasDeAlumnas = {
  /** A dónde lleva «Su ficha». */
  suFicha: ((alumnaId: string) => string) | null;
  Cambiarla: ComponentType<CambiarlaProps> | null;
  VenderYReservar: ComponentType<VenderYReservarProps> | null;
  AlumnaNueva: ComponentType<AlumnaNuevaProps> | null;
  LlegoSinReserva: ComponentType<LlegoSinReservaProps> | null;
};

/*
 * Encendidas por el plan de Alumnas (tarea 15). Los cuatro componentes son `export function`: con el ciclo
 * hoja-reservar → entradas-alumnas → pasos-cambiarla → hoja-reservar, una `const` llegaría vacía según quién cargue primero.
 */
export const ENTRADAS_ALUMNAS: EntradasDeAlumnas = {
  suFicha: hrefDeAlumna,
  Cambiarla,
  VenderYReservar,
  AlumnaNueva,
  LlegoSinReserva,
};
