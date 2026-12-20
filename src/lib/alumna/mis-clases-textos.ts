import { REASON_NOTE_MAX, faltanMenos } from '@/lib/booking/decide';
import { addDays, dayLabelShort, dayMonth, laHora, timeLabel, weekdayOf } from '@/lib/booking/time';
import { diaConNumero, diaDeMes, fechaLarga } from '@/lib/fechas-es';
import { capitalizar } from '@/lib/text';
import type { Pausa } from './congelar';
import { DIAS_TITULO } from './fechas';
import type { ReservaEnPausa } from './pausa';

/*
 * Los textos de Mis clases, Tu camino y congelar que dependen de datos. Puro: sin base ni servidor.
 * Salen del prototipo del 2d (`alumna-compartidas-2026-12-01\fuente\mas-2d.js`, H4 a H17).
 */

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

const deDia = (date: string, today: string) => (date === today ? 'de hoy' : date === addDays(today, 1) ? 'de mañana' : `del ${lower(dayLabelShort(date))}`);
const paraDia = (date: string, today: string) => (date === today ? 'para hoy' : date === addDays(today, 1) ? 'para mañana' : `para el ${lower(dayLabelShort(date))}`);

/** «Faltan menos de 6 horas» (con 1, «… 1 hora»). Vive con `cancelKind`: también lo dicen los errores del servidor. */
export { faltanMenos };

/** «hasta 6 horas antes» (con 1, «hasta 1 hora antes»; con 0, «hasta que empiece»: a tiempo hasta que empieza, `cancelKind`). */
export const hastaAntes = (cancelarHoras: number) => (cancelarHoras === 0 ? 'hasta que empiece' : `hasta ${cancelarHoras} ${cancelarHoras === 1 ? 'hora' : 'horas'} antes`);

/** La ventana de cancelar (H9): sin texto bajo el título; lo que pasa con la clase va en un solo renglón, con su ícono. */
export type CancelDialog = {
  /** Arriba del título; tarde no lleva. */
  eyebrow: string | null;
  title: string;
  renglon: string;
  icono: 'boleto' | 'cal' | 'reloj';
  /** `tierra`: el renglón va en tierra (se usa de su paquete o gasta el día). */
  tono: 'normal' | 'tierra';
  confirm: string;
  keep: string;
  /** Qué botón va primero: a tiempo, el que cancela; tarde, «Mejor sí voy». */
  primero: 'confirm' | 'keep';
};

/** `tardeGasta` es el ajuste `ilimitadoTardeGastaDia`; `date`, el día de la clase, y `today`, el de Cancún (del servidor). */
export function cancelDialog(kind: 'a_tiempo' | 'tarde', ilimitado: boolean, tardeGasta: boolean, cancelarHoras: number, date: string, today: string): CancelDialog {
  if (kind === 'a_tiempo') {
    return {
      eyebrow: 'Estás a tiempo',
      title: '¿Cancelar tu clase?',
      renglon: ilimitado ? 'Puedes reservar otra clase ese día.' : 'La clase regresa a tu paquete.',
      icono: ilimitado ? 'cal' : 'boleto',
      tono: 'normal',
      confirm: 'Sí, cancelar',
      keep: 'Mejor me quedo',
      primero: 'confirm',
    };
  }
  const base = { eyebrow: null, title: '¿Quieres cancelarla?', confirm: 'Sí, cancelarla', keep: 'Mejor sí voy', primero: 'keep' } as const;
  if (ilimitado && !tardeGasta) return { ...base, renglon: `Puedes reservar otra clase ${paraDia(date, today)}.`, icono: 'cal', tono: 'normal' };
  const faltan = faltanMenos(cancelarHoras);
  return {
    ...base,
    renglon: ilimitado ? `${faltan}: cuenta como tu clase ${deDia(date, today)}.` : `${faltan}: sí se usa de tu paquete.`,
    icono: 'reloj',
    tono: 'tierra',
  };
}

/** El renglón cuando se le preguntó «a tiempo» y al confirmar ya era tarde (`ya_es_tarde`, lectura 1): no se canceló. */
export const CANCEL_YA_TARDE = 'Mientras lo pensabas pasó la hora límite: sí se usa de tu paquete.';

/**
 * El aviso de después (H17); el de cancelar sale arriba de la pantalla. Tarde con paquete de clases, el corto de celular
 * también en computadora, en un renglón (4c, sexta página, grupo 10, `i-tar-*`): el largo iba en dos y pisaba el título.
 */
export function cancelToast(kind: 'a_tiempo' | 'tarde', date: string, today: string, ilimitado: boolean, tardeGasta: boolean): string {
  if (kind === 'a_tiempo') return `Cancelaste tu clase del ${lower(dayLabelShort(date))}. ${ilimitado ? 'Puedes reservar otra ese día.' : 'La clase regresó a tu paquete.'}`;
  if (!ilimitado) return 'Cancelaste tarde. Sí se usó tu clase.';
  const luego = tardeGasta ? `Cuenta como tu clase ${deDia(date, today)}.` : `Puedes reservar otra ${paraDia(date, today)}.`;
  return `Cancelaste tu clase ${deDia(date, today)} y tu lugar quedó libre. ${luego}`;
}

/**
 * El mismo aviso en celular y tableta, corto y sin la fecha (4c, `e-av-mis-390` y la quinta página, grupo 5, `h-av-can-*`):
 * con ella necesitaba tres o cuatro renglones y tapaba el título. Los dos de tarde con Ilimitado dicen «hoy» si la clase es
 * de hoy; si es de otro día, «ese día», que sirve para cualquiera y cabe en dos renglones a 360 (4c, sexta página, grupo 12,
 * `i-otr-*`).
 */
export function cancelToastCelular(kind: 'a_tiempo' | 'tarde', date: string, today: string, ilimitado: boolean, tardeGasta: boolean): string {
  if (kind === 'a_tiempo') return ilimitado ? 'Cancelaste tu clase. Reserva otra ese día.' : 'Cancelaste tu clase. Regresó a tu paquete.';
  if (!ilimitado) return 'Cancelaste tarde. Sí se usó tu clase.';
  const hoy = date === today;
  return tardeGasta ? `Cancelaste tarde. ${hoy ? 'Cuenta como la de hoy.' : 'Cuenta para ese día.'}` : `Cancelaste tu clase. ${hoy ? 'Reserva otra para hoy.' : 'Reserva otra ese día.'}`;
}

/**
 * Cambiar de clase (regla 5, cambiada el 2026-12-04): si la nueva salió de otro paquete, lo dice. Null con el mismo.
 * `siguiente`: el de la fila; `otro`: uno que empezó antes que el de la clase que dejó.
 */
export function cambioPaqueteTexto(paquete: 'mismo' | 'siguiente' | 'otro'): string | null {
  return paquete === 'siguiente' ? 'Se toma de tu siguiente paquete.' : paquete === 'otro' ? 'Se toma de tu otro paquete.' : null;
}

/** El aviso de «listo» de cambiar de clase: «…ahora es el jueves 3 a las 6:00 PM, lugar 5.», como el dibujo. `today` es el día de Cancún, del servidor. */
export function cambioToast(c: { date: string; time: string; reformer: number }, today: string, paquete: 'mismo' | 'siguiente' | 'otro' = 'mismo'): string {
  const cuando = c.date === today ? 'hoy' : c.date === addDays(today, 1) ? 'mañana' : `el ${diaConNumero(c.date)}`;
  const otro = cambioPaqueteTexto(paquete);
  return `Listo: tu clase ahora es ${cuando} a ${laHora(c.time)}, lugar ${c.reformer}.${otro ? ` ${otro}` : ''}`;
}

/** El aviso de abajo al cambiar de lugar. */
export function lugarToast(reformer: number): string {
  return `Listo: ahora tienes el lugar ${reformer}.`;
}

/** Los motivos de una pausa, en el orden del diseño. */
export const MOTIVOS = [
  { value: 'viaje', label: 'Viaje' },
  { value: 'enfermedad', label: 'Enfermedad' },
  { value: 'otro', label: 'Otro' },
] as const;

/** El campo que sale al elegir «Otro» (lectura 16): lo que pide, la nota de abajo y el tope de letras. */
export const OTRO_TEXTO = { pide: 'Cuéntanos en pocas palabras', ayuda: 'No hace falta que nos des detalles de salud.', max: REASON_NOTE_MAX } as const;

/** ["a"] → "a"; ["a", "b", "c"] → "a, b y c". */
const enLista = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`);

/** El resumen de abajo del calendario (`congelar` de `cel2`, versión final): «7 días. Vencería el 30 dic y tu clase del jueves 26 regresa.» */
export function pausaResumen(p: { dias: number; venceria: string; regresan: ReservaEnPausa[] }): string {
  const base = `${p.dias} ${p.dias === 1 ? 'día' : 'días'}. Vencería el ${dayMonth(p.venceria)}`;
  if (p.regresan.length === 0) return `${base}.`;
  const fechas = enLista([...new Set(p.regresan.map((r) => diaConNumero(r.date)))]);
  return p.regresan.length === 1 ? `${base} y tu clase del ${fechas} regresa.` : `${base} y tus clases del ${fechas} regresan.`;
}


/** «Tu horario» del tablero: «Martes y jueves, 7:00 PM», o solo la hora. */
export function horarioTexto(h: { time: string; dias: number[] }): string {
  const dias = h.dias.map((d, i) => (i === 0 ? DIAS_TITULO[d] : DIAS_TITULO[d].toLowerCase()));
  return [dias.join(' y '), timeLabel(h.time)].filter(Boolean).join(', ');
}


/** "2026-08-20" → "20 de agosto". */
export const diaMesLargo = diaDeMes;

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
    return { big: String(c.n), eyebrow: 'Meta lograda', title, body: `${capitalizar(frase)} Gracias por hacerlo aquí.` };
  }
  const frase = desde ? `Desde ${desde}, ${veces}.` : `${capitalizar(veces)}.`;
  return { big: String(c.n), eyebrow: 'Meta lograda', title, body: `${frase} ${sigue}` };
}

/** «Tu sello guarda esta clase»: «Sábado 28 de noviembre · con Valeria». La coach, con el nombre corto de `coachViews`. */
export function selloTexto(date: string, coach: string): string {
  return `${DIAS_TITULO[weekdayOf(date)]} ${diaMesLargo(date)} · con ${coach}`;
}

/** "2026-12-06" → "domingo 6 de diciembre". */
const diaLargo = fechaLarga;

/** "del 2 al 8 de diciembre", "del 28 de noviembre al 3 de diciembre" o "el 2 de diciembre". */
function rangoCorto(from: string, to: string): string {
  if (from === to) return `el ${diaMesLargo(from)}`;
  return from.slice(0, 7) === to.slice(0, 7) ? `del ${Number(from.slice(8))} al ${diaMesLargo(to)}` : `del ${diaMesLargo(from)} al ${diaMesLargo(to)}`;
}

/** Las fechas de una pausa aceptada que todavía no empieza: «Del 14 al 18 de diciembre.» (Mis clases). */
const pausaFechas = (from: string, to: string) => `${capitalizar(rangoCorto(from, to))}.`;

/** Del 21 al 25 dic, el 21 dic, o del 30 dic al 3 ene: las fechas cortas del renglón de la pausa (crítica 1, C9). */
function rangoDiaMes(from: string, to: string): string {
  if (from === to) return `el ${dayMonth(from)}`;
  return from.slice(0, 7) === to.slice(0, 7) ? `del ${Number(from.slice(8))} al ${dayMonth(to)}` : `del ${dayMonth(from)} al ${dayMonth(to)}`;
}

/**
 * La pausa aceptada en un solo renglón de celular y tableta (crítica 1, C9; `.gm-pz` de mas-3e-m.css). `fechas` va en
 * negritas. Todavía no empieza: «Pausa del 21 al 25 dic»; ya corre: «En pausa. Sigue el 19 dic». Un solo día y el cruce
 * de mes, sin dibujo, con el mismo estilo (aprobado por texto el 2026-12-15).
 */
export function pausaRenglon(p: { from: string; to: string; sigue: string }, today: string): { antes: string; fechas: string } {
  if (p.from > today) return { antes: 'Pausa ', fechas: rangoDiaMes(p.from, p.to) };
  return { antes: 'En pausa. ', fechas: `Sigue el ${dayMonth(p.sigue)}` };
}

/**
 * Una pausa aceptada que todavía no empieza (decidido por el usuario el 2026-12-04, revisión C3): hoy sus días sí corren
 * y sí puede reservar, así que no se dice «En pausa». En Congelar, en el boleto de Paquetes y en Mis clases van solo las
 * fechas (aprobado por el usuario el 2026-12-11).
 */
export function pausaAceptadaTexto(from: string, to: string): string {
  return pausaFechas(from, to);
}

/** Lo que dice la tarjeta del paquete en Mis clases en el lugar de «Vence el…», con el copo (D-63). */
export const EN_PAUSA = 'En pausa';
export const EN_REVISION = 'En revisión';

/**
 * Los estados de la pausa en Mis clases (H5, D-63). `fecha`: en pausa y en revisión, lo que va donde iba «Vence el…»; abajo
 * queda solo «Sigue el…» o nada (el detalle de la solicitud está en «Ver mi solicitud»). `estado`: la línea que abre el
 * bloque de abajo (la pausa que todavía no empieza, en la que sus días sí corren, o «No se pudo»); null: solo el texto.
 * `today` es el día de Cancún (del servidor).
 */
export function pausaTextos(p: Pausa, today: string): { fecha: string | null; estado: string | null; texto: string | null } {
  switch (p.estado) {
    case 'revision':
      return { fecha: EN_REVISION, estado: null, texto: null };
    case 'pausa':
      if (p.from > today) return { fecha: null, estado: 'Pausa aceptada', texto: pausaFechas(p.from, p.to) };
      return { fecha: EN_PAUSA, estado: null, texto: `Sigue el ${diaLargo(p.sigue)}.` };
    case 'no':
      return { fecha: null, estado: 'No se pudo congelar tu paquete', texto: p.nota ? `El equipo te escribió: «${p.nota}»` : 'El equipo no pudo aceptar tu solicitud. Tu paquete sigue igual.' };
    case 'usada':
      return { fecha: null, estado: null, texto: 'Ya usaste la pausa de este paquete.' };
  }
}

/**
 * Congelar con la pausa del paquete ya usada (H1, H14). Si la quitó antes de que empezara, nunca estuvo congelado:
 * no se dicen fechas (decidido por el usuario el 2026-12-04, revisión C10).
 */
export function usadaTexto(p: { from: string; to: string; quitada: boolean }): string {
  return `Cada paquete se congela una sola vez. ${p.quitada ? 'Quitaste su pausa antes de que empezara.' : `Este lo congelaste ${rangoCorto(p.from, p.to)}.`}`;
}

/**
 * La ventana de «Quitar la pausa» (H6). `venceSiQuita` lo da el servidor antes de confirmar. En todos los anchos (4c,
 * quinta página, grupos 16 a 18): la fecha nueva en la etiqueta y abajo, con su copo, solo lo que no se deshace, en un
 * renglón. Si todavía no empieza (`empieza`, su primer día; crítica 1, aprobado el 2026-12-15), la etiqueta dice cuándo
 * se pausa y una tarjeta dice cuándo vencerá («Tu paquete vencerá el…», pedido por el usuario el 2026-12-15), sin
 * renglón de apoyo. Las dos con «No, dejarla» (crítica 1, respuesta al choque 4).
 */
export function quitarTextos(venceSiQuita: string, empieza: string | null = null) {
  const comun = { title: '¿Quitamos la pausa?', confirm: 'Quitar la pausa', ocupado: 'Quitando la pausa…', keep: 'No, dejarla', error: 'No pudimos quitar la pausa. Inténtalo de nuevo.' };
  // Crítica 1 (`m-pau-q`): la pausa todavía no empieza. Sin renglón de apoyo; lo que pasa va en su tarjeta.
  if (empieza) {
    return { eyebrow: `Se pausa el ${dayMonth(empieza)}`, ...comun, nota: null, tarjeta: { antes: 'Tu paquete vencerá el ', fecha: diaMesLargo(venceSiQuita) } };
  }
  return { eyebrow: `Vencerá el ${diaMesLargo(venceSiQuita)}`, ...comun, nota: 'Ya no podrás congelarlo otra vez.', tarjeta: null };
}

/**
 * La fecha cambió desde que abrió la ventana de «Quitar la pausa» (reservó en otra pestaña): no se quitó y la ventana
 * sigue abierta con la fecha nueva, para que confirme otra vez (`fecha_cambio`, decidido por el usuario el 2026-12-04).
 */
export function quitarFechaCambio(newExpiry: string): string {
  return `La fecha cambió: tu paquete vencerá el ${diaMesLargo(newExpiry)}.`;
}

/** El aviso de después de quitar la pausa (H6, H17), con el vencimiento que devolvió `quitarPausa`. */
export function quitarToast(newExpiry: string): string {
  return `Listo: quitaste la pausa. Tu paquete vence el ${diaMesLargo(newExpiry)}.`;
}

/** El aviso de después de retirar una solicitud (H5, H17). */
export const RETIRADA_TOAST = 'Retiraste tu solicitud. Tu paquete sigue igual.';

/** Congelar (H14): al tocar un día después del tope. `desde` es el primer día elegido. */
export function topePausaTexto(desde: string, pausaDiasMax: number): string {
  return `Una pausa dura ${pausaDiasMax} días como máximo. Puedes elegir hasta el ${diaLargo(addDays(desde, pausaDiasMax - 1))}.`;
}

/** Congelar (H14): al tocar como primer día uno después del vencimiento (lectura 17). */
export function vencePausaTexto(expiresOn: string): string {
  return `Tu paquete vence el ${diaLargo(expiresOn)}. La pausa tiene que empezar ese día o antes.`;
}

/** Congelar (H14): lo que va junto al número grande de días. */
export function diasPausaTexto(dias: number, pausaDiasMax: number): string {
  return `${dias === 1 ? 'día' : 'días'}${dias === pausaDiasMax ? ' · el máximo' : ''}`;
}

/** Congelar (H14): el renglón del vencimiento en el resumen. */
export function venceriaTexto(venceria: string): string {
  return `Tu paquete vencería el ${diaMesLargo(venceria)}.`;
}

/**
 * Congelar (H14): las clases que regresarían; null si no hay. Como el dibujo: «Tu clase de hoy regresa…», «Tus clases de
 * hoy y del miércoles 2 regresan…». Cuenta clases, no días: dos el mismo día son «Tus clases de hoy regresan…».
 */
export function regresanTexto(regresan: ReservaEnPausa[], today: string): string | null {
  if (regresan.length === 0) return null;
  const dias = [...new Set(regresan.map((r) => r.date))].sort().map((d) => (d === today ? 'de hoy' : `del ${diaConNumero(d)}`));
  return regresan.length === 1 ? `Tu clase ${dias[0]} regresa a tu paquete.` : `Tus clases ${enLista(dias)} regresan a tu paquete.`;
}

/**
 * Cambiar a otra clase (H10): le ganaron el lugar y el cambio se hizo con otro. El aviso cabe en un renglón (los libres ya
 * dicen «Libre»); `falla`, si después no pudo cambiar a otro lugar de esa clase.
 */
export function cambioGanadoTexto(pedido: number, nuevo: number): { aviso: string; boton: string; falla: string } {
  return { aviso: `Alguien tomó el lugar ${pedido}. Te pasamos al ${nuevo}.`, boton: `Me quedo con el ${nuevo}`, falla: `No pudimos cambiar tu lugar. Sigues en el ${nuevo}.` };
}

/** Cambiar a otra clase (H10): se llenó (lo dice el título, «Se llenó la clase.»); sigue en la que tenía (`desde` es su día). */
export function cambioLlenaTexto(desde: string): string {
  return `Sigues en tu clase del ${diaConNumero(desde)}.`;
}

/** Cambiar a otra clase (H10): falló. */
export function cambioErrorTexto(desde: string): string {
  return `No pudimos cambiar tu clase. Sigues en la del ${diaConNumero(desde)}. Inténtalo de nuevo.`;
}

/** Mis clases (H4): el paquete que espera en fila. «12 clases» se dice «Paquete 12 clases», como en el dibujo. */
export function filaTexto(name: string): { titulo: string; detalle: string } {
  return { titulo: `Después: ${nombrePaquete(name)}`, detalle: 'Empieza cuando se acabe este. Sus días cuentan desde entonces.' };
}

/** El nombre de un paquete dicho solo: «12 clases» es «Paquete 12 clases» («Después: …», la columna de Mis clases y Ver movimientos). */
export function nombrePaquete(name: string): string {
  return /^\d/.test(name) ? `Paquete ${name}` : name;
}

/** Mis clases (H4): con `MiPaquete.porVencer`. */
export function porVencerTexto(dias: number): string {
  return dias === 0 ? 'Vence hoy' : dias === 1 ? 'Vence mañana' : `Vence en ${dias} días`;
}

/** Mis clases sin paquete (H4): con `MisClases.vencio`. */
export function vencioTexto(date: string): string {
  return `Tu paquete venció el ${diaMesLargo(date)}.`;
}

/** Tu camino en Mis clases (H7). `ultima` es la meta más alta (para cuando ya las logró todas). */
export function caminoFaltaTexto(faltan: number, siguiente: number | null, ultima: number): string {
  if (siguiente === null) return `Más de ${ultima} clases. ¡Qué constancia!`;
  const te = faltan === 1 ? 'Te falta' : 'Te faltan';
  return faltan === siguiente ? `${te} ${faltan} para llegar a tu primera meta.` : `${te} ${faltan} para llegar a ${siguiente}.`;
}
