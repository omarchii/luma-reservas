/*
 * Mis datos y Tu salud (pantallas A, B y C del 2f): los textos del dibujo y lo que se arma con ellos. Sin base ni
 * servidor: lo usan las piezas de cliente, la página y su prueba (tests/alumna-mis-datos.test.ts).
 */

import type { Health } from '@/lib/alumna/health';

export type DatoId = 'nombre' | 'cel' | 'cumple';

/** Cada dato que se cambia con su hoja: la etiqueta del renglón, el título de la hoja y el aviso al guardar. */
export const DATOS: Record<DatoId, { etiqueta: string; titulo: string; listo: string }> = {
  nombre: { etiqueta: 'Nombre y apellido', titulo: 'Tu nombre', listo: 'Listo: cambiamos tu nombre.' },
  cel: { etiqueta: 'Celular', titulo: 'Tu celular', listo: 'Listo: cambiamos tu celular.' },
  cumple: { etiqueta: 'Cumpleaños', titulo: 'Tu cumpleaños', listo: 'Listo: cambiamos tu cumpleaños.' },
};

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

/** «Ya no uso ese correo», en el código al correo de hoy (caso 15, ELECCIONES-ACCESO, 2026-12-16). */
export const mensajeCorreoViejo = (nombre: string) => `Hola, soy ${nombre}. Quiero cambiar mi correo de LÜMA y ya no uso el de antes.`;

/**
 * Tu salud (pantalla C): los avisos de arriba y los errores. Sin la casilla, el aviso es el del alta (`i-sal-*`). Al
 * borrar (`h-av-sal-*` de la 4c): `borrada` en celular y tableta, `borradaPc` en computadora.
 */
export const SALUD_TEXTOS = {
  guardada: 'Listo: guardamos lo de tu salud.',
  borrada: 'Listo: borramos lo de tu salud.',
  borradaPc: 'Borramos tus datos de salud. Tu contacto de emergencia se quedó.',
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
  correo: string;
  /** «12 de octubre de 2026»: el permiso de salud que sigue en pie; null si nunca lo dio o lo borró. */
  permisoEl: string | null;
  /** El WhatsApp del estudio con el mensaje ya escrito; null si «Datos del estudio» no trae WhatsApp. */
  waBorrarCuenta: string | null;
  waCorreoTomado: string | null;
  /** «Ya no uso ese correo» (caso 15): el paso del código al correo de hoy, cuando ya no puede abrirlo. */
  waCorreoViejo: string | null;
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
