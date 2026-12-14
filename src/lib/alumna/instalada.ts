/** La app abierta desde el inicio del teléfono o de la computadora (instalada). */
export const INSTALADA_MQ = '(display-mode: standalone)';

/** ¿Ya la abrió desde su inicio? (`display-mode: standalone`, o `navigator.standalone` en iPhone.) Solo en el navegador. */
export const estaInstalada = () => window.matchMedia(INSTALADA_MQ).matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
