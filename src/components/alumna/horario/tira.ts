/*
 * La tira de días con más de 7 (spec, sección 10; D-53; dibujo: bloque 6, `cal6`, `mes6` de p6-linea.js). Puro: lo usa
 * `DayStrip` con lo que mide en la pantalla, y se prueba sin navegador.
 */

/**
 * Con más de estos botones, la tira se desliza con su mes, «Hoy» y, en computadora, flechas. Con 7 se ve igual que hoy
 * (`cal6`, «Con 7 días se ve igual que hoy»): la ventana de siempre, hoy y los 7 que siguen sin el domingo, son 7 botones.
 * Es la misma cuenta que la tira de tableta (D-58): 7 caben, con más van 7 y medio.
 */
export const TIRA_LARGA = 7;
export const esTiraLarga = (dias: number) => dias > TIRA_LARGA;

/** Cuánto se deslizó para que «Hoy» aparezca aunque el elegido sea el primero (`x > 24`, mes6). */
export const LEJOS_PX = 24;
export const estaLejos = (izquierda: number) => izquierda > LEJOS_PX;

/** El mes de lo que se ve: el del primer día cuyo centro pasó la orilla; si ninguno, el del último. */
export function mesVisible(botones: readonly { centro: number; mes: string }[], orilla: number): string | null {
  if (botones.length === 0) return null;
  return (botones.find((b) => b.centro > orilla) ?? botones[botones.length - 1]).mes;
}

/** «Hoy» se ve si el elegido no es el primer día o si la tira ya se deslizó lejos del principio. */
export const verHoy = ({ elegidoEsElPrimero, lejos }: { elegidoEsElPrimero: boolean; lejos: boolean }) => !elegidoEsElPrimero || lejos;

/** Qué flecha se puede tocar (`true`: encendida), con 4 px de holgura como el dibujo. */
export function flechas({ izquierda, ancho, total }: { izquierda: number; ancho: number; total: number }): { atras: boolean; adelante: boolean } {
  return { atras: izquierda >= 4, adelante: izquierda + ancho <= total - 4 };
}

/** Lo que mueve una flecha: 60 % de lo que se ve. */
export const pasoDeFlecha = (ancho: number) => Math.round(ancho * 0.6);
