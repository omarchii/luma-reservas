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
 * meta, son dos; en celular va uno solo, el segundo, que es el que pide hacer algo (`enCelular`; ELECCIONES-P9, decidido por el
 * usuario el 2026-12-11; p9-inicio.js:191). Todo es para cuando llegue: si su clase ya terminó, nada.
 */
export function queHacer({ sena, tambien, numero, clase }: Celebrar): { sena: Celebrar['sena']; texto: string; enCelular: boolean }[] {
  if (!clase || clase.terminada) return [];
  if (!tambien) return [{ sena, texto: QUE_HACER[sena], enCelular: true }];
  return [
    { sena, texto: QUE_HACER[sena], enCelular: false },
    { sena: tambien, texto: tambien === 'primera' ? 'También es su primera clase: enséñale el reformer.' : fijaN(`También es su clase ${numero}, una meta de Tu camino.`), enCelular: true },
  ];
}

/** Lo que dice el boleto de su clase cuando ya terminó, después de «con José» o «Tu clase» (p9-inicio.js:191). */
export const YA_TERMINO = ' · ya terminó';

/**
 * Si hoy no viene (p9-inicio.js:192-193). Con un número que se marca: un renglón para felicitarla (sin WhatsApp, llamarle).
 * Sin él: en celular, uno solo («Hoy no tiene clase y no tenemos su celular.»); en tableta y computadora, los dos de antes.
 */
export const NO_VIENE = {
  porMensaje: 'Hoy no tiene clase: felicítala por mensaje.',
  llamale: 'Hoy no tiene clase: llámale para felicitarla.',
  sinCelularEnCelular: 'Hoy no tiene clase y no tenemos su celular.',
  sinCelular: 'No tenemos su celular.',
  sinClase: 'Hoy no tiene clase.',
} as const;
