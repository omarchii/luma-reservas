/** Mensajes que se repiten en varias pantallas. */
export const NETWORK_ERROR = 'No pudimos conectar. Revisa tu internet e intenta de nuevo.';
export const TOO_MANY_ATTEMPTS = 'Hiciste varios intentos. Espera un minuto y vuelve a intentar.';
/** Cuando el servidor falla por su lado (no por algo que escribió la persona). */
export const SERVER_ERROR = 'Algo falló de nuestro lado. Intenta de nuevo en un momento.';
export const GENERIC_ERROR = 'Algo salió mal. Intenta de nuevo en un momento.';
/** La app de la alumna sin sesión (`runAlumnaAction`). Aquí y no en `alumna/action.ts` para que lo lea el navegador. */
export const SESSION_CLOSED = 'Tu sesión se cerró. Entra de nuevo.';
export const SAVE_FAILED = 'No se pudo guardar. Tus cambios siguen aquí. Intenta de nuevo.';
export const UNSAVED_LEAVE = 'Tienes cambios sin guardar. ¿Salir de todos modos?';
/** Lo que dice el aviso al guardar algo que sale en la página. */
export const SAVED_FOR_PUBLISH = 'Listo. Saldrá en tu página cuando publiques.';
