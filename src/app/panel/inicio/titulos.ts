import type { Quien } from '@/lib/equipo/inicio/saludo';

/** El título de las clases (spec 5.5): en celular salen solo las que faltan; a la coach, las suyas. Para el `Marco` de la vista y el de su error. */
export const titulosDeClases = (quien: Quien) => (quien === 'coach' ? { titulo: 'Tus clases de hoy' } : { titulo: 'Las clases de hoy', tituloCel: 'Las clases que siguen' });
