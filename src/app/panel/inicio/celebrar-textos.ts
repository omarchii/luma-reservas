import { fijaN } from '@/lib/alumna/fechas';
import { laHora } from '@/lib/booking/time';
import type { Celebrar } from '@/lib/equipo/inicio/celebrar';

/*
 * Lo que dice «Para celebrar hoy» de cada alumna (spec del panel, parte 2, 5.4 y sección 6). Puro: llega al navegador. Las
 * horas van completas («A las 9:00 AM»), como en «Te esperan».
 */

/** «A las 9:00 AM» o «No viene hoy». */
export const cuandoViene = ({ clase }: Pick<Celebrar, 'clase'>) => (clase ? fijaN(`A ${laHora(clase.time)}`) : 'No viene hoy');

/** Su seña en palabras: en la tira solo se ve el ícono; esto lo oye el lector. */
export function senaEscrita({ sena, numero }: Celebrar): string {
  return sena === 'cumple' ? 'cumple años' : sena === 'meta' ? `su clase ${numero}` : 'primera clase';
}

/** «Primera clase de Sofía», «Clase 25 de Sofía», «Cumpleaños de Sofía». */
export function tituloDeHoja({ sena, numero, alumna }: Celebrar): string {
  return `${sena === 'cumple' ? 'Cumpleaños' : sena === 'meta' ? fijaN(`Clase ${numero}`) : 'Primera clase'} de ${alumna.name}`;
}

/** Hay otra con su mismo nombre en la tira: las dos llevan apellido. */
export const seConfunde = (x: Celebrar, todas: readonly Celebrar[]) => todas.some((y) => y.alumna.name === x.alumna.name && y.alumna.id !== x.alumna.id);
