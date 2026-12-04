import { REASON_NOTE_MAX, type CancelKind } from '@/lib/booking/decide';
import { addDays, dayLabelShort, dayMonth, timeLabel, weekdayOf } from '@/lib/booking/time';
import { DIAS, DIAS_TITULO, MESES } from './fechas';
import type { ReservaEnPausa } from './pausa';

/*
 * Los textos de Mis clases, Tu camino y congelar que dependen de datos. Puro: sin base ni servidor.
 * Salen de los prototipos del 24 de noviembre (`cel2` y `app`) hasta que Fable los redibuje.
 */

const HOUR = 3_600_000;
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export type CancelDialog = { eyebrow: string; title: string; body: string; confirm: string; keep: string };

/** La ventana de cancelar (`cancelar` de `cel2`): cambia si todavía regresa la clase o ya no. */
export function cancelDialog(kind: Exclude<CancelKind, 'ya_empezo'>, startsAt: Date, now: Date, cancelarHoras: number): CancelDialog {
  if (kind === 'a_tiempo') {
    return {
      eyebrow: 'Estás a tiempo',
      title: '¿Cancelar tu clase?',
      body: `Faltan más de ${cancelarHoras} horas, así que la clase regresa a tu paquete.`,
      confirm: 'Sí, cancelar',
      keep: 'Mejor me quedo',
    };
  }
  // Hacia abajo (lectura 19): con 5 h 31 min, «Faltan 5 h», que no choca con «menos de 6 horas».
  const h = Math.floor((startsAt.getTime() - now.getTime()) / HOUR);
  return {
    eyebrow: h < 1 ? 'Falta menos de 1 h para tu clase' : `${h === 1 ? 'Falta' : 'Faltan'} ${h} h para tu clase`,
    title: '¿Segura que quieres cancelarla?',
    body: `Ya faltan menos de ${cancelarHoras} horas, así que esta clase sí se usa de tu paquete. Si puedes venir, aquí te esperamos.`,
    confirm: 'Sí, cancelarla',
    keep: 'Mejor sí voy',
  };
}

/** El aviso de abajo al cancelar: «Cancelaste tu clase del jue 26 nov. La clase regresó a tu paquete.» */
export function cancelToast(kind: 'a_tiempo' | 'tarde', date: string): string {
  return `Cancelaste tu clase del ${lower(dayLabelShort(date))}.${kind === 'a_tiempo' ? ' La clase regresó a tu paquete.' : ''}`;
}

/** El aviso de abajo al cambiar de clase: «Listo: tu clase ahora es mañana a las 7:00 AM, lugar 2.» */
export function cambioToast(c: { date: string; time: string; reformer: number }, today: string): string {
  const cuando = c.date === today ? 'hoy' : c.date === addDays(today, 1) ? 'mañana' : `el ${lower(dayLabelShort(c.date))}`;
  return `Listo: tu clase ahora es ${cuando} a las ${timeLabel(c.time)}, lugar ${c.reformer}.`;
}

/** El aviso de abajo al cambiar de lugar. */
export function lugarToast(reformer: number): string {
  return `Listo: ahora tienes el lugar ${reformer}.`;
}

/** Los motivos de una pausa, en el orden del diseño, con cómo se dicen después («7 días · por viaje»). */
export const MOTIVOS = [
  { value: 'viaje', label: 'Viaje', por: 'por viaje' },
  { value: 'enfermedad', label: 'Enfermedad', por: 'por enfermedad' },
  { value: 'otro', label: 'Otro', por: 'por otro motivo' },
] as const;

/** El campo que sale al elegir «Otro» (lectura 16): lo que pide, la nota de abajo y el tope de letras. */
export const OTRO_TEXTO = { pide: 'Cuéntanos en pocas palabras', ayuda: 'No hace falta que nos des detalles de salud.', max: REASON_NOTE_MAX } as const;

/** "2026-11-26" → "jueves 26". */
const diaYNumero = (date: string) => `${DIAS[weekdayOf(date)]} ${Number(date.slice(8))}`;
/** ["a"] → "a"; ["a", "b", "c"] → "a, b y c". */
const enLista = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`);

/** El resumen de abajo del calendario (`congelar` de `cel2`, versión final): «7 días. Vencería el 30 dic y tu clase del jueves 26 regresa.» */
export function pausaResumen(p: { dias: number; venceria: string; regresan: ReservaEnPausa[] }): string {
  const base = `${p.dias} ${p.dias === 1 ? 'día' : 'días'}. Vencería el ${dayMonth(p.venceria)}`;
  if (p.regresan.length === 0) return `${base}.`;
  const fechas = enLista([...new Set(p.regresan.map((r) => diaYNumero(r.date)))]);
  return p.regresan.length === 1 ? `${base} y tu clase del ${fechas} regresa.` : `${base} y tus clases del ${fechas} regresan.`;
}


/** «Tu horario» del tablero: «Martes y jueves, 7:00 PM», o solo la hora. */
export function horarioTexto(h: { time: string; dias: number[] }): string {
  const dias = h.dias.map((d, i) => (i === 0 ? DIAS_TITULO[d] : DIAS_TITULO[d].toLowerCase()));
  return [dias.join(' y '), timeLabel(h.time)].filter(Boolean).join(', ');
}


/** "2026-08-20" → "20 de agosto". */
export function diaMesLargo(date: string): string {
  return `${Number(date.slice(8))} de ${MESES[Number(date.slice(5, 7)) - 1]}`;
}

const UNIDADES = ['cero', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuna', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
const DECENAS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];

/** Un número en letra, en femenino («veintiuna veces»), del 0 al 100. Más allá, en número. */
export function enLetras(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 100) return String(n);
  if (n === 100) return 'cien';
  if (n < 30) return UNIDADES[n];
  const u = n % 10;
  return u ? `${DECENAS[Math.floor(n / 10)]} y ${UNIDADES[u]}` : DECENAS[n / 10];
}

/**
 * La meta lograda (H12): «Llegaste a 25 clases, Sofía.» y «Desde el 20 de agosto, veinticinco veces en el reformer. La
 * que sigue: 50.». La primera: «Aquí empieza tu camino.». La última (sin siguiente) da las gracias. El año de «desde» va
 * solo si no es el de la clase con la que llegó.
 */
export function celebracionTexto(c: { n: number; siguiente: number | null; desde: string | null; nombre: string; clase: { date: string } | null }): {
  big: string;
  eyebrow: string;
  title: string;
  body: string;
} {
  const sigue = c.siguiente ? `La que sigue: ${c.siguiente}.` : '';
  if (c.n === 1) return { big: '1', eyebrow: 'Meta lograda', title: `Tomaste tu primera clase, ${c.nombre}.`, body: ['Aquí empieza tu camino.', sigue].filter(Boolean).join(' ') };
  const desde = c.desde ? `el ${diaMesLargo(c.desde)}${c.clase && c.clase.date.slice(0, 4) !== c.desde.slice(0, 4) ? ` de ${c.desde.slice(0, 4)}` : ''}` : null;
  const veces = `${enLetras(c.n)} veces en el reformer`;
  const title = `Llegaste a ${c.n} clases, ${c.nombre}.`;
  if (c.siguiente === null) {
    const frase = desde ? `${veces} desde ${desde}.` : `${veces}.`;
    return { big: String(c.n), eyebrow: 'Meta lograda', title, body: `${frase.charAt(0).toUpperCase()}${frase.slice(1)} Gracias por hacerlo aquí.` };
  }
  const frase = desde ? `Desde ${desde}, ${veces}.` : `${veces.charAt(0).toUpperCase()}${veces.slice(1)}.`;
  return { big: String(c.n), eyebrow: 'Meta lograda', title, body: `${frase} ${sigue}` };
}

/** «Tu sello guarda esta clase»: «Sábado 28 de noviembre · con Valeria». La coach, con el nombre corto de `coachViews`. */
export function selloTexto(date: string, coach: string): string {
  return `${DIAS_TITULO[weekdayOf(date)]} ${diaMesLargo(date)} · con ${coach}`;
}
