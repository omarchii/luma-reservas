import { diaMesLargo } from '@/lib/alumna/mis-clases-textos';
import { rangoCorto } from '@/lib/alumna/calendario-pausa';
import { addDays, laHora, studioDate } from '@/lib/booking/time';
import type { TipoAvisoClase } from '@/lib/equipo/entrega';
import { diaConNumero } from '@/lib/equipo/inicio/fechas';
import type { Tarjeta } from '@/lib/equipo/inicio/te-esperan';
import { plural } from '@/lib/equipo/inicio/textos';
import { NETWORK_ERROR } from '@/lib/messages';
import type { PublishView } from '@/lib/publish/view-types';
import { capitalizar } from '@/lib/text';

/*
 * Lo que dice cada tarjeta de «Te esperan» (spec del panel, parte 2, 5.2). Puro: llega al navegador, así que nada de aquí
 * lee la base. Las horas van completas («las 9:00 AM»), como en el resto del panel (decisión del 2026-12-07).
 */

/** De qué no se ha enterado, para «… no se ha enterado …». */
const DE_QUE: Record<TipoAvisoClase, string> = {
  clase_cancelada: 'de la cancelación',
  clase_movida: 'del cambio de hora',
  espera_movida: 'del cambio de hora',
  coach_cambiada: 'del cambio de coach',
  lugar_cambiado: 'del cambio de lugar',
  reserva_cancelada: 'de que se canceló su reserva',
};

/** «Del 14 al 21 de diciembre, por viaje»; sin motivo, solo las fechas. */
function dePausa(desde: string, hasta: string, reason: 'viaje' | null): string {
  const dias = desde === hasta ? `el ${diaMesLargo(desde)}` : rangoCorto(desde, hasta);
  return `${capitalizar(dias)}${reason === 'viaje' ? ', por viaje' : ''}`;
}

/** Qué cambió de su perfil, de las frases de `requestChanges`: la foto, el texto (presentación o certificación) o los dos. */
function dePerfil(changes: string[]): string {
  const foto = changes.includes('la foto');
  const texto = changes.some((c) => c !== 'la foto');
  return `${foto && texto ? 'Foto y texto nuevos' : foto ? 'Foto nueva' : 'Texto nuevo'} para tu página`;
}

/** «Clase de las 7:00 PM»; si no es de hoy, con su día. */
function laClase(c: { localDate: string; time: string }, hoy: string): string {
  if (c.localDate === hoy) return `Clase de ${laHora(c.time)}`;
  return `Clase ${c.localDate === addDays(hoy, 1) ? 'de mañana' : `del ${diaConNumero(c.localDate)}`} a ${laHora(c.time)}`;
}

/**
 * `que`: lo que espera respuesta. `renglon`: lo de abajo, solo en computadora y si cabe. `aviso`: lo que toma el lugar del
 * renglón, en todos los anchos (la publicación que falló). `boton`: lo que se hace con ella.
 */
export type TextoDeTarjeta = { que: string; renglon: string; aviso?: string; boton: string };

/** La falla al publicar, en «Te esperan» (elección 1 del bloque 9; js:126-128). */
export const NO_SE_PUDO_PUBLICAR = 'La última vez no se pudo publicar';

export function textoDeTarjeta(t: Tarjeta, ahora: Date, conApellido = false): TextoDeTarjeta {
  const hoy = studioDate(ahora);
  const quien = (a: { name: string; lastName: string }) => (conApellido ? `${a.name} ${a.lastName}` : a.name);
  switch (t.tipo) {
    case 'pagos':
      // DIBUJO-q §4.1 (p16.js:98): «pagos», la palabra del equipo; cubre también devoluciones.
      return { que: `Hay ${plural(t.cuantas, 'pago', 'pagos')} por revisar`, renglon: 'Llegaron de la app y no cuadran', boton: 'Revisar' };
    case 'pausa':
      return { que: `${quien(t.alumna)} pide congelar su paquete`, renglon: dePausa(t.desde, t.hasta, t.reason), boton: 'Revisar' };
    case 'perfil':
      return { que: `${t.nombre} propuso un cambio a su perfil`, renglon: dePerfil(t.changes), boton: 'Revisar' };
    case 'publicar':
      // Si la última falló, la falla toma el lugar del renglón.
      return {
        que: `Hay ${plural(t.cuantos, 'cambio', 'cambios')} sin publicar en tu página`,
        renglon: 'Estudio, Equipo o Galería',
        ...(t.fallo && { aviso: NO_SE_PUDO_PUBLICAR }),
        boton: 'Revisar',
      };
    case 'no_se_entero':
      return { que: `${quien(t.alumna)} no se ha enterado ${DE_QUE[t.que]}`, renglon: `${laClase(t.clase, hoy)} · llámale o escríbele`, boton: 'Llamarle' };
    case 'pasa_lista':
      return { que: `Pasa lista de ${laHora(t.time)}`, renglon: `${t.vienen === 1 ? 'Viene' : 'Vienen'} ${plural(t.vienen, 'alumna', 'alumnas')}`, boton: 'Pasar lista' };
    case 'su_clase':
      // El aviso es una frase con su punto; aquí es el título de la tarjeta. Trae el día: en celular el renglón no sale.
      return { que: t.message.replace(/\.$/, ''), renglon: t.localDate === hoy ? 'Hoy' : `Mañana, ${diaConNumero(t.localDate)}`, boton: 'Ya lo vi' };
  }
}

/** La clave de una tarjeta. La de «Su clase cambió» lleva su último aviso: si llega otro de la misma clase, es otra tarjeta. */
export function claveDe(t: Tarjeta): string {
  switch (t.tipo) {
    case 'pausa':
    case 'perfil':
      return `${t.tipo}:${t.id}`;
    case 'publicar':
    case 'pagos':
      return t.tipo;
    case 'no_se_entero':
      return `${t.tipo}:${t.avisoId}`;
    case 'pasa_lista':
      return `${t.tipo}:${t.classId}`;
    case 'su_clase':
      return `${t.tipo}:${t.notificationIds[0]}`;
  }
}

/**
 * La tarjeta de publicar, de lo que sabe el armazón (`usePublish().view`), o ninguna. Solo a quien publica (`web.publicar`).
 * Con cambios pendientes, «Hay N cambios…», y si la última falló lo dice. Si falló y ya no queda nada que publicar (se
 * regresaron todos los cambios), ninguna: la falla no se enseña, porque «Revisar» llevaría a «Tu página está al día» sin
 * nada que reintentar (decisión del usuario en el J3, ELECCIONES-P9). La falla se va cuando una publicación sale bien
 * (`lastFailed` solo cuenta si es más nueva que la última buena) y no se dice mientras se publica otra vez, como en la revisión.
 */
export function deLaPublicacion(view: Pick<PublishView, 'canPublish' | 'count' | 'lastFailed' | 'running'>): Extract<Tarjeta, { tipo: 'publicar' }> | null {
  if (!view.canPublish) return null;
  if (view.count === 0) return null;
  const fallo = !!view.lastFailed && !view.running;
  return { tipo: 'publicar', cuantos: view.count, ...(fallo && { fallo: true as const }), createdAt: null };
}

/** Por qué no se guardó lo de una tarjeta: sin red, o lo que dijo el servidor (como en «Ver como»). */
export type FalloDeTarjeta = { de: 'red' } | { de: 'servidor'; mensaje: string };

/**
 * Lo que dice el error dentro de una tarjeta. Sin red, en celular y tableta va corto, porque la tarjeta es angosta y el botón
 * se queda debajo (js:120); en computadora, el de siempre. El que manda el servidor dice por qué, y se queda en todos los anchos.
 */
export function errorDeTarjeta(f: FalloDeTarjeta, computadora: boolean): string {
  if (f.de === 'servidor') return f.mensaje;
  return computadora ? NETWORK_ERROR : 'No se guardó. Intenta de nuevo.';
}
