import { fijaN } from '@/lib/alumna/fechas';
import { timeLabel } from '@/lib/booking/time';
import type { Celebrar } from '@/lib/equipo/inicio/celebrar';

/*
 * Lo que dice «Para celebrar hoy» de cada alumna (spec del panel, parte 2, 5.4 y sección 6). Puro: llega al navegador.
 */

/** «9:00 AM» o «No viene hoy». */
export const cuandoViene = ({ clase }: Pick<Celebrar, 'clase'>) => (clase ? fijaN(timeLabel(clase.time)) : 'No viene hoy');

/** Su seña, bajo su nombre: «Primera clase», «Su clase 25», «Cumple años». */
export function senaEscrita({ sena, numero }: Celebrar): string {
  return sena === 'cumple' ? 'Cumple años' : sena === 'meta' ? fijaN(`Su clase ${numero}`) : 'Primera clase';
}

/** «Primera clase de Sofía», «Clase 25 de Sofía», «Cumpleaños de Sofía». */
export function tituloDeHoja({ sena, numero, alumna }: Celebrar): string {
  return `${sena === 'cumple' ? 'Cumpleaños' : sena === 'meta' ? fijaN(`Clase ${numero}`) : 'Primera clase'} de ${alumna.name}`;
}

const QUE_HACER = { primera: 'Recíbela y enséñale el reformer.', meta: 'Es una meta de Tu camino: felicítala.', cumple: 'Felicítala cuando llegue.' };

/**
 * Qué hacer con ella si viene (`CPIE`, p4-linea.js), un renglón por seña. Si cumple años y su clase es además la primera o una
 * meta, son dos. Todo es para cuando llegue: si su clase ya terminó, nada.
 */
export function queHacer({ sena, tambien, numero, clase }: Celebrar): { sena: Celebrar['sena']; texto: string }[] {
  if (!clase || clase.terminada) return [];
  const renglones = [{ sena, texto: QUE_HACER[sena] }];
  if (tambien) renglones.push({ sena: tambien, texto: tambien === 'primera' ? 'También es su primera clase: enséñale el reformer.' : fijaN(`También es su clase ${numero}, una meta de Tu camino.`) });
  return renglones;
}
