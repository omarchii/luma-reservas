import { coachFirstName, coachShortName } from '@/lib/booking/coach-name';
import { addDays, studioInstant } from '@/lib/booking/time';
import type { ClaseEquipo, LugarEquipo } from '@/lib/equipo/dia';
import type { DiaCoach } from '@/lib/equipo/inicio/textos';

/*
 * El día del dibujo (miércoles 9 de diciembre de 2026), armado a mano: los estados de «Las clases de hoy» y de «Tu
 * semana» que dependen de la hora salen iguales a cualquier hora. Lo usan el muestrario y las pruebas de las dos piezas.
 */
export const HOY = '2026-12-09';
export const a = (hora: string) => studioInstant(HOY, hora);

const NADA = { ver: true, esSuya: false, pasarLista: false, corregirLista: false, salud: false, nota: false, cancelar: false, mover: false, cambiarCoach: false, reservar: false, entrega: false };
const coach = (name: string, photo: string | null = null): ClaseEquipo['coach'] => ({ id: name, name, short: coachShortName(name), first: coachFirstName(name), photo });
export const JOSE = coach('José');
export const MARY_TERE = coach('Mary Tere', '/entrar/estudio-800.webp');
/** De los más largos que salen: con tres palabras o más, `coachShortName` deja solo la primera. */
export const NOMBRE_LARGO = coach('Guadalupe Montserrat');

type Mas = Partial<Omit<ClaseEquipo, 'lugares'>> & { /** Cuántas de las que reservaron ya tienen su falta. */ faltaron?: number; /** Ya terminada, a cuántas les falta marca: las demás llegaron. */ sinMarcar?: number; /** Cuántos lugares libres aparta una oferta. */ apartados?: number };

/** Una clase de hoy con `n` de sus cinco lugares reservados. `terminada` sale de `ahora`, como en el servidor. */
export function claseDeHoy(hora: string, n: number, ahora: Date, { faltaron = 0, sinMarcar = 0, apartados = 0, ...mas }: Mas = {}): ClaseEquipo {
  const startsAt = a(hora);
  const terminada = ahora.getTime() >= startsAt.getTime() + 50 * 60_000;
  return {
    id: `c-${hora}`,
    localDate: HOY,
    time: hora,
    startsAt,
    durationMinutes: 50,
    status: 'programada',
    terminada,
    cancelReason: null,
    movidaDe: null,
    coach: JOSE,
    ocupados: n,
    lugares: Array.from({ length: 5 }, (_, i): LugarEquipo => ({
      reformer: { id: `r${i + 1}`, number: i + 1, label: `Reformer ${i + 1}` },
      apartado: i >= n && i < n + apartados,
      reserva:
        i < n
          ? { id: `${hora}-${i}`, alumna: { id: `a${i}`, name: 'Alumna', lastName: 'Prueba' }, status: i < faltaron ? 'falta' : 'reservada', attendance: i < faltaron ? 'falta' : terminada && i < n - sinMarcar ? 'llego' : null, marcas: { sinClases: false, venceEseDia: false }, salud: null, notaAlumna: null }
          : null,
    })),
    nota: null,
    fila: [],
    acceso: NADA,
    // Lo que Clases sumó a la clase: la de muestra cancelada lo fue sola (por la clase), no al cerrar el día.
    cancelada: mas.status === 'cancelada' ? { origen: 'clase', por: null } : null,
    ofreceLugar: false,
    siSeCancela: null,
    ...mas,
  };
}

/** Las seis del dibujo: tres de José en la mañana y tres de Mary Tere en la tarde. */
export const DIA = [
  ['08:00', 4, JOSE],
  ['09:00', 5, JOSE],
  ['10:00', 3, JOSE],
  ['18:00', 5, MARY_TERE],
  ['19:00', 4, MARY_TERE],
  ['20:00', 1, MARY_TERE],
] as const;

/** La semana de la coach, de lunes a domingo: cuántas da en la mañana y en la tarde. */
export const semanaDe = (clases: readonly (readonly [manana: number, tarde: number])[]): DiaCoach[] =>
  clases.map(([manana, tarde], i) => ({ dia: addDays('2026-12-07', i), hoy: i === 2, manana, tarde }));
/** La del dibujo: tres el lunes en la tarde y tres hoy en la mañana. */
export const SEMANA = semanaDe([[0, 3], [0, 0], [3, 0], [0, 0], [0, 0], [0, 0], [0, 0]]);
export const SEMANA_LLENA = semanaDe([[3, 3], [3, 0], [3, 3], [0, 3], [3, 2], [3, 0], [0, 0]]);
export const SEMANA_VACIA = semanaDe(Array.from({ length: 7 }, () => [0, 0] as const));
