import type { MotivoNoEnciende } from '@/lib/compra/encender';
import type { FormaEnLinea } from '@/lib/dinero/reglas';
import { joinEs } from '@/lib/text';

/*
 * «Cobro en línea» en Ajustes › Políticas (H9; dibujo aprobado el 2026-12-20, versión 1797790293-4a3b: `DIBUJO-s.md` §4 y
 * `p16b.js`, `p16cob`). Los textos y las cuentas de la pantalla, letra por letra del dibujo. Puro: lo usan el navegador y el
 * servidor (que vuelve sus claves de error estas frases). Los `\u00a0` son los `&nbsp;` del dibujo: la última palabra no
 * se queda sola en su renglón.
 */

export const TITULO_GRUPO = 'Cobro en línea';
export const RENGLON_COBRAR = 'Cobrar en línea';
export const RENGLON_FORMAS = 'Formas de pago';
export const RENGLON_COBRO = 'Tiempo para pagar';
export const RENGLON_LUGAR = 'Tiempo del lugar apartado';

/** El nombre de cada forma (`P16FORMAS`). */
export const NOMBRE_FORMA: Readonly<Record<FormaEnLinea, string>> = { tarjeta: 'Tarjeta', apple_pay: 'Apple Pay', google_pay: 'Google Pay', spei: 'SPEI' };

/** Por qué no se puede encender (`P16MOT`), en el orden en que se revisa (`puedeEncenderCobros`). */
export const MOTIVO_TEXTO: Readonly<Record<MotivoNoEnciende, string>> = {
  sin_pasarela: 'Falta conectar la cuenta de Conekta. Avísale a Soporte.',
  llaves_de_prueba: 'Conekta está en modo de prueba. Avísale a Soporte.',
  sin_formas: 'Elige primero una forma de pago.',
  minutos: 'El lugar apartado no puede durar más que el pago.',
};
export const esMotivo = (k: string | undefined): k is MotivoNoEnciende => !!k && Object.hasOwn(MOTIVO_TEXTO, k);

export const minTexto = (n: number) => `${n} min`;

/**
 * El orden de siempre, el de `FORMAS_EN_LINEA` (la prueba lo compara): aquí copiado porque ese archivo lee la base y esto
 * va al navegador.
 */
export const ORDEN_FORMAS: readonly FormaEnLinea[] = ['tarjeta', 'apple_pay', 'google_pay', 'spei'];
/** Las formas en el orden de siempre, sin repetir. */
export const ordenFormas = (fs: readonly string[]): FormaEnLinea[] => ORDEN_FORMAS.filter((f) => fs.includes(f));

/** El valor del renglón (`p16fj`): «Ninguna», «Tarjeta», «Tarjeta y Apple Pay», «Tarjeta y 2 más». */
export function formasTexto(fs: readonly FormaEnLinea[]): string {
  const n = ordenFormas(fs).map((f) => NOMBRE_FORMA[f]);
  if (n.length === 0) return 'Ninguna';
  if (n.length <= 2) return joinEs(n);
  return `${n[0]} y ${n.length - 1} más`;
}

/**
 * «Formas de pago» se toca si Conekta ofrece más de una o si no hay ninguna elegida (`tocaF`). El dibujo siempre tiene la
 * tarjeta; sin pasarela no hay nada que elegir y no se abre una hoja vacía. Con una elegida que Conekta ya no ofrece, sí se
 * toca, para quitarla (el error de la hoja lo pide).
 */
export const tocanLasFormas = (ofrece: readonly string[], elegidas: readonly string[]) =>
  ofrece.length > 1 || (ofrece.length > 0 && (elegidas.length === 0 || elegidas.some((f) => !ofrece.includes(f))));

/* ---------- Las preguntas del interruptor (D-67: le llega a las alumnas; sin ✕) ---------- */

export const PREGUNTA_ENCENDER = '¿Encender el cobro en línea?';
export const PREGUNTA_APAGAR = '¿Apagar el cobro en línea?';
export const APOYO_ENCENDER = 'Las alumnas van a poder comprar desde su\u00a0app.';
export const APOYO_APAGAR = 'Ya no van a poder comprar desde su app. Las compras que ya empezaron sí\u00a0terminan.';
export const SI_ENCENDER = 'Sí, encender';
export const SI_APAGAR = 'Sí, apagar';
export const NO_ENCENDER = 'No, dejarlo apagado';
export const NO_APAGAR = 'No, dejarlo encendido';
export const ENCENDIENDO = 'Encendiendo…';
export const APAGANDO = 'Apagando…';
export const PARA_PAGAR = 'para pagar';
export const SU_LUGAR = 'su lugar apartado';

/* ---------- Las hojas de los números (formularios: ✕, sin negación) ---------- */

export const PREGUNTA_COBRO = '¿Cuánto tiene para pagar?';
export const PREGUNTA_LUGAR = '¿Cuánto se le guarda su lugar?';
export const APOYO_COBRO = 'Vale para las compras nuevas.';
export const APOYO_LUGAR = 'Mientras paga, nadie más lo puede reservar.';
/** Los dos van de 5 en 5 (`DIBUJO-s.md` §6.6). */
export const PASO_MINUTOS = 5;
export const COBRO_MIN = 15;
export const COBRO_MAX = 60;
export const LUGAR_MIN = 5;
export const LUGAR_MAX = 20;

export type CualNumero = 'cobro' | 'lugar';
/** Los límites de cada número: el pago nunca baja del lugar apartado y el lugar nunca sube del pago. */
export function limites(cual: CualNumero, otro: number): { min: number; max: number } {
  return cual === 'cobro' ? { min: Math.max(COBRO_MIN, otro), max: COBRO_MAX } : { min: LUGAR_MIN, max: Math.min(LUGAR_MAX, otro) };
}
/** El valor al tocar «−» o «+», de 5 en 5; null en su tope (el botón va apagado). */
export function pasoMinutos(cual: CualNumero, v: number, otro: number, dir: 1 | -1): number | null {
  const { min, max } = limites(cual, otro);
  const n = v + dir * PASO_MINUTOS;
  return n < min || n > max ? null : n;
}
/**
 * El renglón que dice por qué ya no baja o no sube, cuando el tope lo pone el otro número (no el suyo de siempre); toma el
 * lugar del de apoyo. null si no está en ese tope.
 */
export function topeTexto(cual: CualNumero, v: number, otro: number): string | null {
  if (cual === 'cobro') {
    const loPoneElOtro = pasoMinutos('cobro', v, otro, -1) === null && v - PASO_MINUTOS >= COBRO_MIN;
    return loPoneElOtro ? `No puede ser menos que el lugar apartado: ${otro}\u00a0min.` : null;
  }
  const loPoneElOtro = pasoMinutos('lugar', v, otro, 1) === null && v + PASO_MINUTOS <= LUGAR_MAX;
  return loPoneElOtro ? `No puede pasar del tiempo para pagar: ${otro}\u00a0min.` : null;
}
export const CAMBIA_EL_NUMERO = 'Cambia el número primero';
/** El botón: «Dejarlo en 45 min»; null si es lo de hoy (va apagado con `CAMBIA_EL_NUMERO`). */
export const botonMinutos = (v: number, hoy: number) => (v === hoy ? null : `Dejarlo en ${v} min`);
/**
 * Los «−», «+» y el botón de la hoja de los minutos (null: apagado). Tras un choque (alguien cambió el otro número mientras
 * tanto) y hasta que cambie el número, el paso hacia el otro va apagado y el botón dice «Cambia el número primero»
 * (`p16cob`, hp «choque»), haya llegado ya el otro número nuevo o no; cuando llega, su tope manda como siempre.
 */
export function controlesMinutos(cual: CualNumero, v: number, hoy: number, otro: number, choque: boolean): { menos: number | null; mas: number | null; boton: string | null } {
  const { min, max } = limites(cual, otro);
  const menos = choque && cual === 'cobro' ? null : pasoMinutos(cual, v, otro, -1);
  const mas = choque && cual === 'lugar' ? null : pasoMinutos(cual, v, otro, 1);
  const boton = !choque && v >= min && v <= max ? botonMinutos(v, hoy) : null;
  return { menos, mas, boton };
}
/** Lo que recuerda la hoja de los minutos: el número y si chocó con el otro. */
export type EstadoMinutos = { valor: number; choque: boolean };
export type AccionMinutos = { tipo: 'cambia'; valor: number } | { tipo: 'choque' };
/** El choque apaga sin mover el número; cambiar el número lo suelta. */
export function minutosReductor(s: EstadoMinutos, a: AccionMinutos): EstadoMinutos {
  return a.tipo === 'choque' ? { ...s, choque: true } : { valor: a.valor, choque: false };
}
export const bajoMinutos = (v: number, hoy: number) => (v === hoy ? 'Como está hoy' : `Hoy: ${minTexto(hoy)}`);
/** Alguien cambió el otro número mientras tanto. */
export const choqueCobro = (lugar: number) => `El lugar apartado ya dura ${lugar} min. El pago no puede durar\u00a0menos.`;
export const choqueLugar = (cobro: number) => `El tiempo para pagar ya es de ${cobro} min. Su lugar no puede durar\u00a0más.`;

/* ---------- La hoja de las formas ---------- */

export const PREGUNTA_FORMAS = '¿Con qué pueden pagar?';
export const APOYO_FORMAS = 'Solo salen las que ofrece tu cuenta de\u00a0Conekta.';
export const yaNoOfrece = (f: FormaEnLinea) => `Tu cuenta de Conekta ya no ofrece ${NOMBRE_FORMA[f]}. Quítalo para\u00a0guardar.`;
/** Las pastillas: las que ofrece Conekta y, al final, una elegida que ya no ofrece (para poder quitarla). */
export const pastillasFormas = (ofrece: readonly FormaEnLinea[], elegidas: readonly FormaEnLinea[]): FormaEnLinea[] => [
  ...ordenFormas(ofrece),
  ...ordenFormas(elegidas).filter((f) => !ofrece.includes(f)),
];
/** La primera elegida que Conekta ya no ofrece, o null. */
export const noOfrecida = (ofrece: readonly FormaEnLinea[], elegidas: readonly FormaEnLinea[]) => ordenFormas(elegidas).find((f) => !ofrece.includes(f)) ?? null;
const mismas = (a: readonly string[], b: readonly string[]) => ordenFormas(a).join() === ordenFormas(b).join();
/**
 * El botón de la hoja: su texto y si se puede tocar. En el orden de `p16b.js`: como abre (sin cambios, también sin ninguna
 * elegida), sin ninguna, con una que Conekta ya no ofrece.
 */
export function botonFormas(hoy: readonly FormaEnLinea[], sel: readonly FormaEnLinea[], ofrece: readonly FormaEnLinea[]): { texto: string; puede: boolean } {
  if (mismas(hoy, sel)) return { texto: 'Cambia alguna primero', puede: false };
  if (sel.length === 0) return { texto: 'Deja al menos una', puede: false };
  if (noOfrecida(ofrece, sel)) return { texto: 'Guardar', puede: false };
  return { texto: sel.length === 1 ? 'Guardar' : `Guardar ${sel.length} formas`, puede: true };
}

/* ---------- Los avisos de «Listo» ---------- */

export const LISTO_ENCENDIDO = 'Listo. Ya se cobra en línea.';
export const LISTO_APAGADO = 'Listo. Ya no se cobra en línea.';
export const listoCobro = (n: number) => `Listo. Tiempo para pagar: ${n} min.`;
export const listoLugar = (n: number) => `Listo. Tiempo del lugar apartado: ${n} min.`;
export const listoFormas = (fs: readonly FormaEnLinea[]) =>
  `Listo. Ya se puede pagar con ${joinEs(ordenFormas(fs).map((f) => (f === 'tarjeta' ? 'tarjeta' : NOMBRE_FORMA[f])))}.`;
