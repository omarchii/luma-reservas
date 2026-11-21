// Sin sharp ni nada de servidor: lo usan el selector de fotos (navegador) y la ruta de subida.

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
/** Tope al leer un archivo del almacén: solo evita cargar en memoria algo raro. */
export const MAX_STORED_BYTES = 32 * 1024 * 1024;
export const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export const UPLOAD_FAILED = 'No se pudo subir la foto. Tu foto anterior sigue igual. Intenta de nuevo.';
export const RECROP_FAILED = 'No se pudo acomodar la foto. Tu foto sigue igual. Intenta de nuevo.';
export const TOO_BIG = 'La foto pesa más de 15 MB. Elige otra o mándatela por WhatsApp para que se haga más ligera.';
export const NOT_A_PHOTO = 'Ese archivo no es una foto que podamos abrir. Usa una foto JPG, PNG o WebP.';
export const TOO_MANY_UPLOADS = 'Subiste muchas fotos seguidas. Espera un rato y vuelve a intentar.';
