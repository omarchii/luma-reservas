import { MOTIVOS, diaMesLargo } from '@/lib/alumna/mis-clases-textos';
import { rangoCorto } from '@/lib/alumna/calendario-pausa';
import { addDays, laHora, studioDate } from '@/lib/booking/time';
import type { TipoAvisoClase } from '@/lib/equipo/entrega';
import { diaConNumero } from '@/lib/equipo/inicio/fechas';
import type { Tarjeta } from '@/lib/equipo/inicio/te-esperan';
import { plural } from '@/lib/equipo/inicio/textos';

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
function dePausa(desde: string, hasta: string, reason: string | null): string {
  const dias = desde === hasta ? `el ${diaMesLargo(desde)}` : rangoCorto(desde, hasta);
  const por = MOTIVOS.find((m) => m.value === reason)?.por;
  return `${dias.charAt(0).toUpperCase()}${dias.slice(1)}${por ? `, ${por}` : ''}`;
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

/** `que`: lo que espera respuesta. `renglon`: lo de abajo, solo en computadora y si cabe. `boton`: lo que se hace con ella. */
export type TextoDeTarjeta = { que: string; renglon: string; boton: string };

/** Dos alumnas con el mismo nombre en «Te esperan»: las suyas llevan apellido. Dos tarjetas de la misma alumna, no. */
export function seConfunde(t: Tarjeta, todas: readonly Tarjeta[]): boolean {
  if (!('alumna' in t)) return false;
  const { name, lastName } = t.alumna;
  return todas.some((x) => 'alumna' in x && x.alumna.name === name && x.alumna.lastName !== lastName);
}

export function textoDeTarjeta(t: Tarjeta, ahora: Date, conApellido = false): TextoDeTarjeta {
  const hoy = studioDate(ahora);
  const quien = (a: { name: string; lastName: string }) => (conApellido ? `${a.name} ${a.lastName}` : a.name);
  switch (t.tipo) {
    case 'pausa':
      return { que: `${quien(t.alumna)} pide congelar su paquete`, renglon: dePausa(t.desde, t.hasta, t.reason), boton: 'Revisar' };
    case 'perfil':
      return { que: `${t.nombre} propuso un cambio a su perfil`, renglon: dePerfil(t.changes), boton: 'Revisar' };
    case 'publicar':
      return { que: `Hay ${plural(t.cuantos, 'cambio', 'cambios')} sin publicar en tu página`, renglon: 'Estudio, Equipo o Galería', boton: 'Revisar' };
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
      return t.tipo;
    case 'no_se_entero':
      return `${t.tipo}:${t.avisoId}`;
    case 'pasa_lista':
      return `${t.tipo}:${t.classId}`;
    case 'su_clase':
      return `${t.tipo}:${t.notificationIds[0]}`;
  }
}
