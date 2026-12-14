/*
 * La tira de días con más de 7 (spec, sección 10; D-53; dibujo: bloque 6, `cal6`, `mes6` de p6-linea.js). Puro: lo usa
 * `DayStrip` con lo que mide en la pantalla, y se prueba sin navegador.
 */

/**
 * Con más de estos botones (no días), la tira se desliza con su mes, «Hoy» y, en computadora, flechas: más de 6 en celular y
 * computadora, como `cal6` y el dibujo B del bloque 14 (decidido por el usuario el 2026-12-13). En tableta caben 7 (D-58):
 * ahí es larga con más de 7 (`soloSiete`: con 7 justos, en tableta se ve como la de siempre). Con 6 o menos, en computadora
 * va el rango de fechas y no el mes.
 */
export const TIRA_LARGA = 6;
export const TIRA_LARGA_TABLETA = 7;
export const esTiraLarga = (botones: number) => botones > TIRA_LARGA;
/** Larga en celular y computadora, pero no en tableta (7 botones justos). */
export const soloSiete = (botones: number) => esTiraLarga(botones) && botones <= TIRA_LARGA_TABLETA;

/** Cuánto se deslizó para que «Hoy» aparezca aunque el elegido sea el primero (`x > 24`, mes6). */
export const LEJOS_PX = 24;
export const estaLejos = (izquierda: number) => izquierda > LEJOS_PX;

type Caja = { izq: number; der: number };

/**
 * El mes de arriba (bloque 14, B, aprobado el 2026-12-13, versión 1797213017-de82): el del día elegido mientras se vea en
 * la tira (más de 4 px dentro de su caja); si la tira se deslizó y ya no se ve, el del primer día cuya orilla izquierda ya
 * está dentro de la tira. Al tocar un día vuelve a ser el de ese día (ya se ve). En todos los anchos.
 */
export function mesVisible({ elegido, botones, tira }: { elegido: (Caja & { mes: string }) | null; botones: readonly (Caja & { mes: string })[]; tira: Caja }): string | null {
  if (elegido && elegido.der > tira.izq + 4 && elegido.izq < tira.der - 4) return elegido.mes;
  if (botones.length === 0) return elegido?.mes ?? null;
  return (botones.find((b) => b.izq >= tira.izq - 1) ?? botones[botones.length - 1]).mes;
}

/** El día que asoma (B6, «medio día»): el elegido queda después de medio día del anterior y su espacio de 8. */
export const asomaMedio = (ancho: number) => ancho / 2 + 8;

/**
 * A dónde va la tira al elegir un día (B6): si ya se ve entero, se queda (null); si no, lo trae con `asoma` px antes de él
 * (medio día y 8 en celular y tableta; el relleno de la tira en computadora), acotado al principio y al final. Medidas
 * desde la orilla izquierda de la caja de la tira, en el sistema del deslizado (`izq` ya suma lo deslizado).
 */
export function destinoDeLaTira({ izq, ancho, x, vista, rellenoIzq, rellenoDer, asoma, max }: { izq: number; ancho: number; x: number; vista: number; rellenoIzq: number; rellenoDer: number; asoma: number; max: number }): number | null {
  // Al principio, lo que tapa es el relleno; deslizada, el medio día que asoma.
  const tapaIzq = x < 4 ? rellenoIzq : asoma;
  if (izq >= x + tapaIzq - 1 && izq + ancho <= x + vista - rellenoDer + 1) return null;
  return Math.max(0, Math.min(max, izq - asoma));
}

/** ¿Un día queda rebanado en la orilla izquierda? (el desvanecido de la izquierda en computadora, B5). */
export function cortadoALaIzquierda(botones: readonly Caja[], orilla: number, deslizado: number): boolean {
  if (deslizado <= 4) return false;
  const b = botones.find((q) => q.der > orilla + 1);
  return !!b && b.izq < orilla - 1;
}

/** «Hoy» se ve si el elegido no es el primer día o si la tira ya se deslizó lejos del principio. */
export const verHoy = ({ elegidoEsElPrimero, lejos }: { elegidoEsElPrimero: boolean; lejos: boolean }) => !elegidoEsElPrimero || lejos;

/** Qué flecha se puede tocar (`true`: encendida), con 4 px de holgura como el dibujo. */
export function flechas({ izquierda, ancho, total }: { izquierda: number; ancho: number; total: number }): { atras: boolean; adelante: boolean } {
  return { atras: izquierda >= 4, adelante: izquierda + ancho <= total - 4 };
}

/** Lo que mueve una flecha: 60 % de lo que se ve. */
export const pasoDeFlecha = (ancho: number) => Math.round(ancho * 0.6);
