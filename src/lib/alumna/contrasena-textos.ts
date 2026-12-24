/*
 * Los textos de la contraseña de la alumna, tal cual los dibujos aprobados (acceso, 2026-12-15: página 1 en
 * 1797334543-26db, con «Faltaban» y los últimos estados; página 2 en 1797328445-6973). Los de src/lib/password-rules.ts son
 * del panel y no se tocan. Se reusan, de otros módulos: CORREO_INCOMPLETO, ALUMNA_NETWORK_ERROR, ACCOUNT_PAUSED,
 * GOOGLE_FAILED, SERVER_ERROR y los de auth-messages.ts para el código.
 */
export const SIN_CONTRASENA = 'Escribe tu contraseña o entra con un código.';
export const SIN_CORREO_PARA_CODIGO = 'Escribe tu correo y te mandamos el código.';
export const NO_COINCIDEN = 'Mmm, no coinciden. ¿Revisas tu correo y tu contraseña?';
/** Entrar: fallos de contraseña o el límite por minuto (Decidido 10). */
export const VARIOS_INTENTOS = 'Van varios intentos. Espera 15 minutos o entra con un código.';
/** Sin la parte del código: Crea tu cuenta, paso 1, con el límite agotado (Decidido 4, `j-lim-*`), y Entrar si hoy los correos no están saliendo (`q-e1-*`). */
export const LIMITE_CREAR = 'Van varios intentos. Espera 15 minutos.';
/** Entrar, hoja «Ya entraste»: el pase venció (`j-ven`). Bajo el botón, que se apaga; la ✕ es la salida. */
export const PASO_TIEMPO_CREAR = 'Pasó mucho tiempo. Créala desde Tu cuenta.';
export const PASO_TIEMPO_CAMBIAR = 'Pasó mucho tiempo. Cámbiala desde Tu cuenta.';
export const MUY_CORTA = 'Muy corta: pon 8 caracteres o más.';
export const FILTRADA = 'Esa es muy conocida y fácil de adivinar. Elige otra.';
export const NO_SON_IGUALES = 'No son iguales. Revísalas.';
export const NO_SE_GUARDO = 'No pudimos guardarla. Intenta de nuevo.';
/** Va seguido de la liga «Entrar» (paso 1 de Crea tu cuenta). */
export const YA_TIENE_CUENTA = 'Ese correo ya tiene cuenta.';
export const SE_CIERRAN_OTRAS = 'Se cerrará tu sesión en tus otros aparatos.';
export const LISTO_CREADA = 'Listo: ya tienes contraseña.';
export const LISTO_CAMBIADA = 'Listo: contraseña cambiada.';
export const EJEMPLO_CONTRASENA = '8 caracteres o más';
export const ENVIANDO_CODIGO = 'Enviando tu código…';
export const VER_CONTRASENA = 'Ver la contraseña';
export const OCULTAR_CONTRASENA = 'Ocultar la contraseña';
/** El campo del error de pase vencido o perdido (Decidido 7): la pantalla no enseña ese texto, actúa. */
export const PASE = 'pase';
/** La llave del aviso «Listo» que pasa de Entrar a la página siguiente (Decidido en el plan 12). */
export const AVISO_CONTRASENA = 'luma:aviso-contrasena';
