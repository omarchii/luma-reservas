/** Mensajes que se repiten en varias pantallas. */
export const NETWORK_ERROR = 'No pudimos conectar. Revisa tu internet e intenta de nuevo.';
export const TOO_MANY_ATTEMPTS = 'Hiciste varios intentos. Espera un minuto y vuelve a intentar.';
/** Cuando el servidor falla por su lado (no por algo que escribió la persona). */
export const SERVER_ERROR = 'Algo falló de nuestro lado. Intenta de nuevo en un momento.';
export const GENERIC_ERROR = 'Algo salió mal. Intenta de nuevo en un momento.';
/** La app de la alumna sin sesión (`runAlumnaAction`). Aquí y no en `alumna/action.ts` para que lo lea el navegador. */
export const SESSION_CLOSED = 'Tu sesión se cerró. Entra de nuevo.';
/** Lo mismo, con sesión pero con un paso pendiente: sus datos o Conócete, o aceptar los textos que cambiaron. */
export const COMPLETA_TUS_DATOS = 'Primero completa tus datos.';
export const ACEPTA_LOS_TEXTOS = 'Primero acepta los textos que cambiaron.';
/** Con estos no sirve repetir: la página, cargada entera, la lleva a entrar, a sus datos o a los textos. */
export const LLEVAN_A_OTRA: readonly string[] = [SESSION_CLOSED, COMPLETA_TUS_DATOS, ACEPTA_LOS_TEXTOS];
export const SAVE_FAILED = 'No se pudo guardar. Tus cambios siguen aquí. Intenta de nuevo.';

/** Los correos no están saliendo: el código de la respuesta y la frase del aviso (acceso, página 3; `1798119952-cc4f`). Es general: no depende del correo escrito. */
export const CORREOS_NO_SALEN = 'CORREOS_NO_SALEN';
export const HOY_NO_SALEN = 'Hoy los correos no están saliendo.';
/** Ya se pidieron los enlaces que caben para ese correo (429 de «Olvidé mi contraseña» del equipo), tenga cuenta o no. Otro 429 es el de Better Auth, por IP. */
export const ENLACES_DEL_DIA = 'ENLACES_DEL_DIA';
