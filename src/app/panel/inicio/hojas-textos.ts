import { rangoCorto } from '@/lib/alumna/calendario-pausa';
import { fijaN } from '@/lib/alumna/fechas';
import { diaMesLargo } from '@/lib/alumna/mis-clases-textos';
import { addDays, dayMonth, laHora, studioDate, studioTime } from '@/lib/booking/time';
import type { NoSeEntero } from '@/lib/equipo/inicio/no-se-entero';
import type { PausaPorContestar } from '@/lib/equipo/pausas';

/* Lo que dicen las hojas de «Te esperan»: contestar una pausa y «no se ha enterado» (spec, sección 6). Puro: llega al navegador. */

/** Otra persona ya la contestó o ella la quitó: la hoja se cierra y la tarjeta se va. */
export const YA_NO_ESPERA = 'Esta pausa ya no espera respuesta.';

/** «Quiere congelar su paquete de 16 clases.»; con un nombre que no empieza en número, «su paquete Ilimitado». */
export function quePaquete(nombre: string): string {
  const n = nombre.trim().replace(/^(\d+) /, '$1\u00a0'); // «16 clases» no se parte
  if (/^\d/.test(n)) return `Quiere congelar su paquete de\u00a0${n}.`;
  return `Quiere congelar su ${/^paquete\b/i.test(n) ? `${n.charAt(0).toLowerCase()}${n.slice(1)}` : `paquete ${n}`}.`;
}

/** Con «Otro», lo que escribió, entre comillas; si no, el motivo que eligió. `escrito`: lo escribió ella. */
export function motivoDePausa(p: Pick<PausaPorContestar, 'reason' | 'reasonNote'>): { texto: string; escrito: boolean } {
  const nota = p.reasonNote?.trim();
  if (nota) return { texto: `«${nota}»`, escrito: true };
  return { texto: { viaje: 'Por viaje', enfermedad: 'Por enfermedad', otro: 'Por otro motivo' }[p.reason], escrito: false };
}

/** «Lo escribió ella ayer a las 9:40 PM»; si solo eligió el motivo, «La pidió …». */
export function cuandoLaPidio(createdAt: Date, ahora: Date, escrito: boolean): string {
  const dia = studioDate(createdAt);
  const hoy = studioDate(ahora);
  const cuando = dia === hoy ? 'hoy' : dia === addDays(hoy, -1) ? 'ayer' : `el ${diaMesLargo(dia)}`;
  return fijaN(`${escrito ? 'Lo escribió ella' : 'La pidió'} ${cuando} a ${laHora(studioTime(createdAt))}`);
}

/** Ya empezó: la pausa cuenta desde hoy, no desde el día que pidió (bloque 9, js:265). */
export const pidioDesde = (from: string) => `La pidió desde el ${diaMesLargo(from)}: cuenta desde hoy.`;

/** Con más de 90 letras, la nota de ella va más chica (15 px; bloque 9, js:243). */
export const notaLarga = (texto: string) => texto.length > 90;

/** «No se puede»: la nota para ella no cabe (bloque 9, js:252). */
export const notaNoCabe = (sobran: number) => `Te pasaste por ${sobran} ${sobran === 1 ? 'letra' : 'letras'}. Acórtalo para enviarlo.`;

/** Bajo la nota para ella: en celular, el único renglón de apoyo; en tableta y computadora, dónde lo lee (bloque 9, js:250). */
export const AYUDA_NOTA_CELULAR = 'Si quieres, dile por qué.';
export const AYUDA_NOTA_GRANDE = 'Lo lee en su app, en Mis clases.';

/** Bajo la fecha nueva: «vencería su paquete; hoy vence el 4», con el mes si es otro. */
export function venceHoy(venceria: string, expiresOn: string): string {
  return fijaN(`vencería su paquete; hoy vence el ${venceria.slice(0, 7) === expiresOn.slice(0, 7) ? Number(expiresOn.slice(8)) : diaMesLargo(expiresOn)}`);
}

export const clasesQueRegresan = (n: number) => (n === 1 ? 'clase reservada regresa a su paquete' : 'clases reservadas regresan a su paquete');

/** «8 días». */
export const diasDePausa = (n: number) => fijaN(`${n} ${n === 1 ? 'día' : 'días'}`);
export const fechaCorta = (date: string) => dayMonth(date);

/**
 * «Listo. El paquete de Mariana queda en pausa del 14 al 21 de diciembre.» Cuántas clases regresaron ya lo decía la hoja:
 * solo se repite si al guardar fueron otras.
 */
export function listoAceptada(nombre: string, a: { from: string; to: string; regresan: number }, regresaron: number): string {
  const otras = regresaron === a.regresan ? '' : regresaron === 0 ? ' No regresó ninguna clase.' : regresaron === 1 ? ' Regresó 1 clase.' : ` Regresaron ${regresaron} clases.`;
  return `Listo. El paquete de ${nombre} queda en pausa ${a.from === a.to ? `el ${diaMesLargo(a.from)}` : rangoCorto(a.from, a.to)}.${otras}`;
}
export const listoNoSePudo = (nombre: string) => `Listo. Le avisamos a ${nombre} que esta vez no se pudo.`;

/** La hoja se cerró mientras guardaba y no salió: se dice en un aviso, con su nombre. */
export const noSeContesto = (nombre: string, mensaje: string) => `No se pudo contestar la pausa de ${nombre}. ${mensaje}`;
export const noSeGuardo = (nombre: string, mensaje: string) => `No se pudo guardar lo de ${nombre}. ${mensaje}`;

/** Se cerró y no llegó respuesta: pudo guardarse o no. Al abrirla otra vez se lee, y si ya se guardó lo dice. */
export const noSupimos = (nombre: string) => `No supimos si se guardó lo de ${nombre}. Ábrela otra vez para ver.`;

/**
 * Lo que pasó con su clase, en su boleto. `cancelada`: la hora va tachada (para ella esa clase ya no es). Con quién va en el
 * mismo renglón tras « · » cuando se canceló o cambió su lugar (`ademas`, aparte); si cambió la hora, `con` va debajo. El «·»
 * viaja con lo que sigue: « · con Mary Tere» no se parte, y si el renglón no cabe se corta antes del punto (bloque 9,
 * diferencia 9; js:220 y 223). Si ni en un renglón para él solo cabe (320 con la letra «Más grande»), se quita
 * (`conLoQueCabe`): la coach ya sale en el boleto.
 */
export function loQuePaso(que: NoSeEntero['que'], c: Pick<NoSeEntero['clase'], 'time' | 'movidaDe' | 'coach'>): { cancelada: boolean; texto: string; ademas?: string; con?: string } {
  const con = c.coach ? `con ${c.coach.short}` : undefined;
  const ademas = con ? { ademas: ` ·\u00a0${con.replaceAll(' ', '\u00a0')}` } : {};
  switch (que) {
    case 'clase_cancelada':
      return { cancelada: true, texto: 'Se canceló', ...ademas };
    case 'reserva_cancelada':
      // Sin «con …»: con la letra «Más grande» eran tres renglones y los botones quedaban en la orilla. La coach ya sale en el boleto.
      return { cancelada: true, texto: 'Se canceló su reserva' };
    case 'clase_movida':
    case 'espera_movida':
      // Sin `movidaDe`: la movieron y la regresaron a su hora de siempre.
      return { cancelada: false, texto: fijaN(c.movidaDe ? `Pasó de ${laHora(c.movidaDe)} a ${laHora(c.time)}` : `Quedó a ${laHora(c.time)}`), con };
    case 'coach_cambiada':
      return { cancelada: false, texto: c.coach ? `Ahora la da ${c.coach.short}` : 'Cambió de coach' };
    case 'lugar_cambiado':
      return { cancelada: false, texto: 'Cambió su lugar', ...ademas };
  }
}

/** El renglón con « · con Mary Tere» si cabe; si no, solo lo que pasó (DESIGN_RULES §6: se quita antes que salirse). */
export const conLoQueCabe = (p: { texto: string; ademas?: string }, cabe: boolean) => (p.ademas && cabe ? `${p.texto}${p.ademas}` : p.texto);

/** `mide`: « · con Mary Tere» sin partir; `renglon`: lo ancho que tiene el texto. En píxeles de CSS, con decimales. */
export const cabeEnElRenglon = (mide: number, renglon: number) => mide <= renglon;

/** «Ya se enteró» y no llegó respuesta (bloque 9, js:228). Si el servidor dice por qué, va lo que dice. */
export const NO_SE_GUARDO_SIN_RED = 'No se guardó. Revisa tu internet e intenta de nuevo.';
