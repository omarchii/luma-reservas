import { addDays, dayMonth, studioDate } from '@/lib/booking/time';
import type { Ficha } from '@/lib/equipo/ficha';
import type { TipoRenglon } from '@/lib/equipo/historial';
import { digitsOf } from '@/lib/phone';

/*
 * Lo puro de «Lo que ha pasado», la nota del equipo y «Sus datos» en la ficha de una alumna (spec del panel, parte 1,
 * sección 7). Lo usa el navegador: solo tipos de `@/lib/equipo`; valores de `@/lib/booking/time` y `@/lib/phone`
 * (puros).
 */

/** Lo más largo de la nota. Copia de `NOTA_ALUMNA_MAX` (`src/lib/equipo/nota-alumna.ts`, que lee la base); la prueba las compara. */
export const NOTA_MAX_LETRAS = 280;

/** Cuántos renglones de «Lo que ha pasado» se ven antes de «Ver los N» (`secMovs` con `max` 4, p2-linea.js:189). */
export const HISTORIAL_A_LA_VISTA = 4;

/** Las letras de la nota como las cuenta el servidor (`[...text].length` después de `trim`): un emoji es una letra. */
export const letrasDeNota = (texto: string) => [...texto.trim()].length;

/** El contador bajo el campo: «142 de 280»; pasada, «Te pasaste por 3 letras» (y no se deja guardar). */
export function contadorDeNota(texto: string): { texto: string; pasada: boolean } {
  const n = letrasDeNota(texto);
  const sobra = n - NOTA_MAX_LETRAS;
  if (sobra > 0) return { texto: `Te pasaste por ${sobra} ${sobra === 1 ? 'letra' : 'letras'}`, pasada: true };
  return { texto: `${n} de ${NOTA_MAX_LETRAS}`, pasada: false };
}

/** ¿Cambió lo que se guardaría? El servidor recorta la nota; vacía, la borra. */
export const notaCambio = (antes: string | null, ahora: string) => (antes ?? '').trim() !== ahora.trim();

export type IconoDeRenglon = 'paquete' | 'devolver' | 'ajuste' | 'deshecho' | 'alta' | 'cambio' | 'cancelada' | 'clase';

/**
 * El ícono de cada renglón de «Lo que ha pasado», por su `tipo` (`RenglonHistorial.tipo`, tarea 1: lo dice quien arma
 * el texto). Los íconos del dibujo: boleto, la flecha que regresa, lápiz, deshacer, persona, cambio, ✕ y calendario.
 */
export const ICONO_DE_RENGLON: Record<TipoRenglon, IconoDeRenglon> = {
  venta: 'paquete',
  cortesia: 'paquete',
  paquete: 'paquete',
  reserva: 'clase',
  cambio: 'cambio',
  cancelacion: 'cancelada',
  cancelacion_tarde: 'cancelada',
  clase_cancelada: 'cancelada',
  pausa: 'devolver',
  devolucion: 'devolver',
  ajuste: 'ajuste',
  deshecho: 'deshecho',
  alta: 'alta',
};

/**
 * Cuándo pasó (día de Cancún): «hoy», «ayer», «3 dic» o, de otro año, «3 dic 2025». `hoy` es el día con que se leyó la
 * ficha (`Ficha.hoy`), no el reloj del navegador: el servidor y el navegador pintan lo mismo cerca de medianoche.
 */
export function cuandoPaso(at: Date, hoy: string): string {
  const dia = studioDate(at);
  if (dia === hoy) return 'hoy';
  if (dia === addDays(hoy, -1)) return 'ayer';
  return dia.slice(0, 4) === hoy.slice(0, 4) ? dayMonth(dia) : `${dayMonth(dia)} ${dia.slice(0, 4)}`;
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** «1995-05-03» → «3 de mayo» (sin el año, como el dibujo, p2-linea.js:25). */
export function cumpleanos(fecha: string): string {
  const [, m, d] = fecha.split('-').map(Number);
  return `${d} de ${MESES[m - 1]}`;
}

/** Lo que se escribe en «Corregir sus datos» (las claves de `datosCambioSchema`, alumna-datos.ts:48). */
export type DatosACorregir = { name: string; lastName: string; phone: string; email: string };
const CAMPOS = ['name', 'lastName', 'phone', 'email'] as const;

/** Con qué abre la hoja. Sin celular, vacío. */
export function datosDeLaFicha(a: Ficha['alumna']): DatosACorregir {
  return { name: a.name, lastName: a.lastName, phone: a.phone ?? '', email: a.email };
}

/**
 * Solo lo que cambió, como lo escribió la persona (el servidor recorta y pasa el correo a minúsculas). El celular se
 * compara por sus dígitos («+52 9982145530» es el mismo); el correo, sin mayúsculas ni espacios.
 */
export function cambiosDeDatos(antes: DatosACorregir, ahora: DatosACorregir): Partial<DatosACorregir> {
  const out: Partial<DatosACorregir> = {};
  if (ahora.name.trim() !== antes.name.trim()) out.name = ahora.name;
  if (ahora.lastName.trim() !== antes.lastName.trim()) out.lastName = ahora.lastName;
  if (digitsOf(ahora.phone) !== digitsOf(antes.phone)) out.phone = ahora.phone;
  if (ahora.email.trim().toLowerCase() !== antes.email.trim().toLowerCase()) out.email = ahora.email;
  return out;
}

/** El campo de la hoja al que va un error del servidor (`field` de `ActionResult`), o null si va solo (D-54). */
export function campoDelError(field: string | undefined): keyof DatosACorregir | null {
  return (CAMPOS as readonly string[]).includes(field ?? '') ? (field as keyof DatosACorregir) : null;
}

/**
 * Lo que cambia en la ficha cuando pasa algo que sale en «Lo que ha pasado» (vender, devolver, ajustar, reservar,
 * cancelar, cambiar): con la sección abierta, la lectura se vuelve a pedir. La nota y los datos no cuentan.
 */
export function huellaDeFicha(f: Pick<Ficha, 'paquete' | 'enFila' | 'porEmpezar' | 'clases'>): string {
  return JSON.stringify([f.paquete, f.enFila, f.porEmpezar, f.clases]);
}
