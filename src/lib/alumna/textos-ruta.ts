import { safeReturn } from '@/lib/alumna/safe-return';
import { studioInstant } from '@/lib/booking/time';
import { longDate } from '@/lib/dates';
import { bajoRuta } from '@/lib/rutas';

/*
 * La ruta de «Aceptar los textos» (bloque 6, `textos6`) y sus palabras. Puro: lo usan el servidor (el desvío de la app y
 * `requireAlumna`) y el navegador (la pantalla). `textos-pendientes.ts` lee la base: por eso las dos constantes viven aquí.
 */

export const TEXTOS_PATH = '/textos';
/** Al aceptar, si mientras leía cambió algo más (bloque 14, C4). Con dos textos la pantalla dice `MIENTRAS_LOS_LEIAS`. */
export const MIENTRAS_LO_LEIAS = 'Mientras lo leías cambiamos algo más. Revísalo otra vez.';
export const MIENTRAS_LOS_LEIAS = 'Mientras los leías cambiamos algo más. Revísalos otra vez.';
/** «¿Salir por ahora?» cuando no se pudo cerrar la sesión (bloque 14, C5): toma el lugar de los renglones de apoyo. */
export const NO_PUDIMOS_SALIR = 'No pudimos cerrar tu sesión. Revisa tu internet y vuelve a intentar.';
/** El error de «Acepto» sin respuesta (spec 10: toma el lugar de «Tus clases reservadas siguen en pie.»). */
export const NO_SE_PUDO_GUARDAR = 'No se pudo guardar. Revisa tu internet y vuelve a intentar.';
/** La llave del «Gracias, Sofía. Ya puedes seguir.» que se enseña en la pantalla a la que regresa. */
export const AVISO_TEXTOS = 'luma:aviso-textos';

type Doc = 'terminos' | 'privacidad';
const BASE = 'http://x';

const esTextos = (ruta: string) => {
  const p = new URL(ruta, BASE).pathname;
  return bajoRuta(p, TEXTOS_PATH);
};

/** A dónde regresa al aceptar: una ruta de la app (`safeReturn`), sin el `_rsc` de Next y nunca /textos (sin bucle). */
export function destinoTrasTextos(volver: unknown): string {
  const d = safeReturn(volver);
  if (d === '/') return '/';
  const u = new URL(d, BASE);
  u.searchParams.delete('_rsc');
  const limpio = u.pathname + u.search + u.hash;
  return esTextos(limpio) ? '/' : limpio;
}

/** El desvío: `/textos`, con `?volver=` si iba a otra pantalla que el horario. `pedida` es `x-alumna-ruta`. */
export function rutaATextos(pedida: string | null | undefined): string {
  const volver = destinoTrasTextos(pedida);
  return volver === '/' ? TEXTOS_PATH : `${TEXTOS_PATH}?volver=${encodeURIComponent(volver)}`;
}

/** Sin sesión (vencida mientras leía): a Entrar, y de ahí de regreso a donde iba (el armazón la vuelve a traer si falta aceptar). */
export function entrarDesdeTextos(volver: unknown): string {
  const d = destinoTrasTextos(volver);
  return d === '/' ? '/entrar' : `/entrar?volver=${encodeURIComponent(d)}`;
}

/**
 * El desvío a Entrar de las pantallas con cuenta (`requireAlumna`), sin sesión o con la primera vez a medias: al terminar
 * regresa a donde iba (F7 de la revisión 5a; la liga del correo a Mis clases). Mismo filtro que el regreso de /textos:
 * solo rutas de la app, sin el `_rsc` de Next. `pedida` es `x-alumna-ruta`.
 */
export const rutaAEntrar = (pedida: string | null | undefined): string => entrarDesdeTextos(pedida);

/**
 * El título (spec 10: «Cambiamos nuestros términos», o el texto que cambió; con dos, «Cambiamos dos de nuestros textos»).
 * Solo Privacidad: «Cambiamos nuestro aviso de privacidad» (bloque 14, C2).
 */
export function tituloDeTextos(docs: readonly Doc[]): string {
  if (docs.length > 1) return 'Cambiamos dos de nuestros textos';
  return docs[0] === 'privacidad' ? 'Cambiamos nuestro aviso de privacidad' : 'Cambiamos nuestros términos';
}

export const textoAcepto = (n: number) => (n > 1 ? 'Acepto los dos' : 'Acepto');

/** Bajo el título, solo en computadora (spec 3, tabla de «poco texto»). */
export function saludoTextos(nombre: string, n: number): string {
  const hola = nombre.trim() ? `Hola, ${nombre.trim()}. ` : '';
  return `${hola}Antes de seguir, ${n > 1 ? 'léelos' : 'léelo'} y dinos si estás de acuerdo.`;
}

export function graciasTextos(nombre: string): string {
  return nombre.trim() ? `Gracias, ${nombre.trim()}. Ya puedes seguir.` : 'Gracias. Ya puedes seguir.';
}

/** «Vale desde el 9 de diciembre de 2026» (al mediodía de Cancún: la fecha no se corre de día). */
export const valeDesde = (dia: string) => `Vale desde el ${longDate(studioInstant(dia, '12:00'))}`;
