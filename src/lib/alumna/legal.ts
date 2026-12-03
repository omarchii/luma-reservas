import { SITE_URL } from '@/lib/site-url';

const web = SITE_URL.replace(/\/$/, '');

/**
 * Versiones de arranque de Términos y Privacidad y del permiso de salud. Las vigentes salen del ajuste
 * `textosLegales` (src/lib/legal/texts.ts): Tus datos guarda la suya y Conócete y Tu salud la del permiso.
 * Cambiar un texto desde el panel cambia su versión. A quien ya lo aceptó no se le vuelve a pedir (decidido por el
 * usuario el 2026-12-01): conserva la versión que aceptó.
 */
export const TERMS_VERSION = '2026-11';
/** Los textos están en la web del estudio. El 2f los trae a una página propia de la app. */
export const TERMS_URL = `${web}/terminos`;
export const PRIVACY_URL = `${web}/privacidad`;

/** Versión de arranque del permiso de salud (su texto está en `textosLegales`). */
export const HEALTH_CONSENT_VERSION = '2026-12';
