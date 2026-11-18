/** Respuestas que no se guardan en caché (datos de la persona o del momento). */
export const NO_STORE = { 'Cache-Control': 'no-store' } as const;
/** La puerta pública: se puede guardar, pero siempre se revisa con el servidor. */
export const NO_CACHE = { 'Cache-Control': 'no-cache' } as const;
