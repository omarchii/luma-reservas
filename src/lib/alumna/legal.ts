/**
 * Versiones de arranque de Términos y Privacidad y del permiso de salud. Las vigentes salen del ajuste
 * `textosLegales` (src/lib/legal/texts.ts): Tus datos guarda la suya y Conócete y Tu salud la del permiso.
 * Cambiar un texto desde el panel cambia su versión. A quien ya lo aceptó no se le vuelve a pedir (decidido por el
 * usuario el 2026-12-01): conserva la versión que aceptó.
 */
// 2026-12: Privacidad suma lo de las copias de seguridad al borrar los datos de salud (2026-12-05).
export const TERMS_VERSION = '2026-12';
/** Términos y privacidad en la app (`/cuenta/politicas`), que abre también sin cuenta (tarea 14 del 2f). */
export const TERMS_URL = '/cuenta/politicas';
export const PRIVACY_URL = '/cuenta/politicas?ver=privacidad';

/** Versión de arranque del permiso de salud (su texto está en `textosLegales`). */
export const HEALTH_CONSENT_VERSION = '2026-12';
