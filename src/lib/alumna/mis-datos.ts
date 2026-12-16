/*
 * Mis datos y Tu salud (pantallas A, B y C del 2f): los textos del dibujo y lo que se arma con ellos. Sin base ni
 * servidor: lo usan las piezas de cliente, la página y su prueba (tests/alumna-mis-datos.test.ts).
 */

import type { Health } from '@/lib/alumna/health';

export type DatoId = 'nombre' | 'cel' | 'cumple' | 'contacto';

/** Cada dato que se cambia con su hoja: la etiqueta del renglón, el título de la hoja y el aviso al guardar. */
export const DATOS: Record<DatoId, { etiqueta: string; titulo: string; listo: string }> = {
  nombre: { etiqueta: 'Nombre y apellido', titulo: 'Tu nombre', listo: 'Listo: cambiamos tu nombre.' },
  cel: { etiqueta: 'Celular', titulo: 'Tu celular', listo: 'Listo: cambiamos tu celular.' },
  cumple: { etiqueta: 'Cumpleaños', titulo: 'Tu cumpleaños', listo: 'Listo: cambiamos tu cumpleaños.' },
  contacto: { etiqueta: 'Contacto de emergencia', titulo: 'Tu contacto de emergencia', listo: 'Listo: guardamos tu contacto.' },
};

/** La hoja del contacto: lo que se revisa aquí mismo, antes de mandarlo (`ctoL` de `mas-3e-l.js`). */
export const CONTACTO_CELULAR_CORTO = 'A su celular le faltan números: son 10.';
/**
 * Nombre y celular van juntos: de nada sirve uno sin el otro (usuario, 2026-12-16). Los dos vacíos quitan el contacto. El
 * dibujo no los trae: los aprobó el usuario por texto. Los usan la hoja y el servidor (`contactoSchema`).
 */
export const CONTACTO_FALTA_NOMBRE = 'Escribe su nombre.';
export const CONTACTO_FALTA_CELULAR = 'Escribe su celular.';

/** Qué le falta al contacto escrito: el nombre o el celular si solo trae uno; nada si trae los dos o ninguno (así se quita). */
export function faltaAlContacto(nombre: string, celular: string): 'emergencyName' | 'emergencyPhone' | null {
  const n = nombre.trim() !== '';
  const c = celular.trim() !== '';
  if (n === c) return null;
  return n ? 'emergencyPhone' : 'emergencyName';
}

/** Un celular de México sin lada al que le faltan números (con «+», el servidor revisa el de otro país). */
export function contactoCelularCorto(v: string): boolean {
  const t = v.trim();
  if (!t || t.startsWith('+')) return false;
  const n = t.replace(/\D/g, '').length;
  return n > 0 && n < 10;
}

/**
 * El aviso al cambiar el correo (`h-av-cor-*` de la 4c): en celular y tableta, corto; en computadora, el largo, con el correo
 * nuevo (cabe en un renglón).
 */
export const CORREO_LISTO = 'Listo: cambiamos tu correo.';
export const correoListoPc = (correo: string) => `Listo. Desde ahora entras con ${correo}.`;

/** «¿Quieres borrar tu cuenta? Escríbenos»: el mensaje ya escrito para el WhatsApp del estudio. */
export const mensajeBorrarCuenta = (nombre: string) => `Hola, soy ${nombre}. Quiero borrar mi cuenta de LÜMA.`;

/** Junto a «Ese correo ya tiene una cuenta en LÜMA…»: el mensaje ya escrito para el WhatsApp del estudio. */
export const mensajeCorreoTomado = (nombre: string) => `Hola, soy ${nombre}. Quiero cambiar mi correo de LÜMA y me dice que ya tiene una cuenta.`;

/**
 * Tu salud (pantalla C): los avisos de arriba y los errores. Sin la casilla, el aviso es el del alta (`i-sal-*`). Al
 * borrar (`h-av-sal-*` de la 4c): `borrada` en celular y tableta, `borradaPc` en computadora.
 */
export const SALUD_TEXTOS = {
  guardada: 'Listo: guardamos lo de tu salud.',
  borrada: 'Listo: borramos lo de tu salud.',
  borradaPc: 'Listo: borramos lo de tu salud.',
  noGuardo: 'No pudimos guardar. Inténtalo de nuevo.',
  noBorro: 'No pudimos borrarlos. Inténtalo de nuevo.',
} as const;

/** "1995-03-14" → { dia: '14', mes: '03', anio: '1995' }, para llenar los tres campos. Sin fecha, vacíos. */
export function partesDeFecha(iso: string | null): { dia: string; mes: string; anio: string } {
  if (!iso) return { dia: '', mes: '', anio: '' };
  const [anio, mes, dia] = iso.split('-');
  return { dia: String(Number(dia)), mes, anio };
}

/** Al revés, como Tus datos: incompleta va vacía y el servidor contesta «Escribe tu fecha de nacimiento.» o la revisa. */
export function fechaDePartes(dia: string, mes: string, anio: string): string {
  return dia && mes && anio.length === 4 ? `${anio}-${mes}-${dia.padStart(2, '0')}` : '';
}

/** Lo que la página de Mis datos le pasa a sus piezas de cliente, ya en palabras. */
export type MisDatos = {
  name: string;
  lastName: string;
  /** «Sofía Martínez». */
  nombreCompleto: string;
  /** Como está guardado ("+52 998 111 5530"), para llenar la hoja; null si no hay. */
  phone: string | null;
  /** Para leerlo en el renglón, con `phoneWithCode`: «+52 998 111 5530», siempre con la lada, como en Tu cuenta (D-60). */
  celular: string | null;
  /** "1995-03-14", para llenar la hoja. */
  birthDate: string | null;
  /** «14 de marzo». */
  cumple: string | null;
  /**
   * Su contacto de emergencia; null si no lo ha dado. `telefono` como está guardado ("+52 998 301 7722"), para llenar la
   * hoja; `celular`, como se lee en el renglón: sin lada si es de México («998 301 7722», `l-mis`), con la suya si no.
   */
  contacto: { nombre: string; telefono: string; celular: string } | null;
  correo: string;
  /** «12 de octubre de 2026»: el permiso de salud que sigue en pie; null si nunca lo dio o lo borró. */
  permisoEl: string | null;
  /** El WhatsApp del estudio con el mensaje ya escrito; null si «Datos del estudio» no trae WhatsApp. */
  waBorrarCuenta: string | null;
  waCorreoTomado: string | null;
};

/** Tu salud: lo guardado (solo de `getHealth`), el texto del permiso vigente y las dos fechas ya en palabras. */
export type SaludVista = {
  health: Health | null;
  /** `textosLegales.permisoSalud.texto`. */
  consentText: string;
  /** «12 de octubre de 2026»: el permiso que sigue en pie; null si nunca lo dio o lo borró. */
  permisoEl: string | null;
  /** «20 de noviembre» (con el año si es de otro): cuándo borró sus datos de salud; null si no los ha borrado. */
  borradoEl: string | null;
};
