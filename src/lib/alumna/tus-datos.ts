import { avisoDeFecha, faltaDeFecha, type Parte, type PartesFecha } from '@/lib/alumna/fecha-nacimiento';
import { normalizePhone, splitPhone } from '@/lib/phone';

/*
 * Tus datos (primera crítica de la alumna, PC4; `l-err`): al tocar «Continuar» se revisa todo a la vez y cada aviso va bajo lo
 * suyo. Con los mismos textos que el servidor (`src/lib/alumna/profile.ts` los toma de aquí), que sigue revisando todo.
 */

/** El celular de México al que le faltan números (el campo no deja escribir más de 10). */
export const CELULAR_CORTO = 'A tu celular le faltan números: son 10.';
export const CELULAR_REVISA = 'Revisa tu celular: le faltan o le sobran números.';
export const MARCA_TERMINOS = 'Marca la casilla para crear tu cuenta.';
/** Nombre y apellido: hasta 60 letras (los de Google pueden traer más; el campo no deja escribirlas). */
export const MUY_LARGO = 'Es muy largo. Usa hasta 60 letras.';

export type ErroresTusDatos = {
  name?: string;
  lastName?: string;
  phone?: string;
  fecha?: { partes: Parte[]; texto: string };
  aceptaTerminos?: string;
};

/** ¿El nombre o el apellido no se pueden guardar? Su texto, el mismo del servidor (`profileSchema`); null si está bien. */
function errorDeTexto(v: string, vacio: string): string | null {
  const t = v.trim();
  if (!t) return vacio;
  return t.length > 60 ? MUY_LARGO : null;
}

/** ¿El celular no se puede guardar? Su texto, el mismo del servidor (`profileSchema`, en el mismo orden); null si está bien. */
export function errorDeCelular(v: string): string | null {
  const t = v.trim();
  if (!t) return 'Escribe tu celular.';
  const raro = /[^+\d\s().-]/.test(t) || t.length > 40;
  if (!raro && normalizePhone(t)) return null;
  if (raro) return CELULAR_REVISA;
  const { country, national } = splitPhone(t);
  return country === 'MX' && national.length < 10 ? CELULAR_CORTO : CELULAR_REVISA;
}

export function revisarTusDatos(
  d: { name: string; lastName: string; phone: string; fecha: PartesFecha; terminos: boolean; pideTerminos: boolean },
  hoy: string,
): ErroresTusDatos {
  const e: ErroresTusDatos = {};
  const nombre = errorDeTexto(d.name, 'Escribe tu nombre.');
  if (nombre) e.name = nombre;
  const apellido = errorDeTexto(d.lastName, 'Escribe tu apellido.');
  if (apellido) e.lastName = apellido;
  const cel = errorDeCelular(d.phone);
  if (cel) e.phone = cel;
  const falta = faltaDeFecha(d.fecha);
  const aviso = falta ? null : avisoDeFecha(d.fecha, hoy);
  if (falta) e.fecha = falta;
  else if (aviso) e.fecha = { partes: [aviso.campo], texto: aviso.texto };
  if (d.pideTerminos && !d.terminos) e.aceptaTerminos = MARCA_TERMINOS;
  return e;
}

/** «Todo vacío» (`gl-err-todo`): cada cosa que se ve tiene su aviso (la casilla, solo si se pide). */
export function todoVacio(e: ErroresTusDatos, pideTerminos: boolean): boolean {
  return !!(e.name && e.lastName && e.phone && e.fecha && (!pideTerminos || e.aceptaTerminos));
}

/** El id de lo primero que falta, en el orden de la pantalla (el foco va ahí); null si nada. */
export function primeroQueFalta(e: ErroresTusDatos): string | null {
  if (e.name) return 'nombre';
  if (e.lastName) return 'apellido';
  if (e.phone) return 'celular';
  if (e.fecha) return `nacimiento-${e.fecha.partes[0]}`;
  if (e.aceptaTerminos) return 'terminos';
  return null;
}
