import { SITE_URL } from '@/lib/site-url';

const web = SITE_URL.replace(/\/$/, '');

/**
 * La versión de Términos y Privacidad que acepta la alumna al completar sus datos. Se cambia cuando cambien los textos.
 * Por ahora cambiarla no vuelve a pedir los términos a quien ya los aceptó: queda anotada la versión que aceptó. Si se
 * quiere volver a pedirlos, se compara `termsVersion` con esta en `isProfileComplete` (src/lib/alumna/profile.ts).
 */
export const TERMS_VERSION = '2026-11';
/** Los textos están en la web del estudio. El 2f los trae a una página propia de la app. */
export const TERMS_URL = `${web}/terminos`;
export const PRIVACY_URL = `${web}/privacidad`;

/** El permiso para guardar lo de salud: su texto y su versión. Si el texto cambia, cambia la versión y se vuelve a pedir. */
export const HEALTH_CONSENT_VERSION = '2026-11';
export const HEALTH_CONSENT_TEXT = 'Acepto que LÜMA guarde estos datos de salud para cuidar mi clase. Solo los ven mi coach y la gerencia, y puedo borrarlos cuando quiera.';
