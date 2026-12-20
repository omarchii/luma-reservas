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
    abiertaSola: false,
    cerrable: false,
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

/**
 * Los cinco casos del Inicio con algo cerrado (ELECCIONES-P9, 2B): la mañana cerrada (A), la tarde (B), el día (C), el día
 * cerrado a media mañana con la de las 8:00 ya empezada (D) y todas canceladas una por una (E). Las cerradas llevan su origen,
 * como las deja «Cerrar este día»; las de E, `clase`.
 */
export const CASOS_CIERRE = ['manana', 'tarde', 'dia', 'desde', 'canceladas'] as const;
/**
 * Los tres estados que faltaban (2B, 2026-12-12): `solatarde` (F, un día que solo tiene clases en la tarde y se cerró la tarde;
 * a Mary Tere, F es el caso B), `turnos` (H, la mañana cerrada a media mañana con la de las 8:00 ya empezada, y la tarde) y
 * `turnos2` (H, la mañana cerrada antes y la tarde a las 6:52 PM, con la de las 6:00 ya empezada: solo hay tarde y noche). G es
 * el caso D visto por Mary Tere. Y `dos` (grupo I, aprobado el 2026-12-12, versión `1797124780-78a9`): la mañana cerrada con la
 * de las 8:00 ya empezada y la tarde con la de las 6:00, cada una en pie (solo hay tarde y noche).
 */
export const CASOS_CIERRE_FGH = ['solatarde', 'turnos', 'turnos2', 'dos'] as const;
export type CasoCierre = (typeof CASOS_CIERRE)[number] | (typeof CASOS_CIERRE_FGH)[number];
/**
 * Las tres horas del dibujo del 2B («Qué hora es»: 8:52 AM, 6:52 PM y 9:30 PM). Aquí las clases duran 50 minutos y a las 8:52
 * la de las 8:00 ya habría terminado: como «normal», 8:48 y 6:48, con la de esa hora en curso, como en el dibujo.
 */
export const HORAS_CIERRE = { am: '08:48', pm: '18:48', noche: '21:30' } as const;
/** Las horas en que puede pasar cada caso: con la de las 6:00 PM en pie (`turnos2`, `dos`), la tarde aún no se cerraba en la mañana. */
export const horasDe = (que: CasoCierre) => (que === 'turnos2' || que === 'dos' ? (['pm', 'noche'] as const) : (['am', 'pm', 'noche'] as const));

type Origen = NonNullable<ClaseEquipo['cancelada']>['origen'];
/** Las seis del dibujo con ese caso: todas, también las de Mary Tere (la coach las filtra después, como la lectura). */
export function diaConCierre(que: CasoCierre, ahora: Date): ClaseEquipo[] {
  return DIA.filter(([hora]) => que !== 'solatarde' || hora >= '14:00').map(([hora, n, coach]) => {
    const manana = hora < '14:00';
    const turno: Origen = manana ? 'manana' : 'tarde';
    const origenes: Record<CasoCierre, Origen | null> = {
      manana: manana ? 'manana' : null,
      tarde: manana ? null : 'tarde',
      dia: 'dia',
      desde: hora === '08:00' ? null : 'dia',
      canceladas: 'clase',
      solatarde: 'tarde',
      turnos: hora === '08:00' ? null : turno,
      turnos2: hora === '18:00' ? null : turno,
      dos: hora === '08:00' || hora === '18:00' ? null : turno,
    };
    const origen = origenes[que];
    return claseDeHoy(hora, n, ahora, { coach, ...(origen ? { status: 'cancelada' as const, cancelada: { origen, por: null } } : {}) });
  });
}

/** La semana de la coach, de lunes a domingo: cuántas da en la mañana y en la tarde. */
export const semanaDe = (clases: readonly (readonly [manana: number, tarde: number])[]): DiaCoach[] =>
  clases.map(([manana, tarde], i) => ({ dia: addDays('2026-12-07', i), hoy: i === 2, manana, tarde }));
/** La del dibujo: tres el lunes en la tarde y tres hoy en la mañana. */
export const SEMANA = semanaDe([[0, 3], [0, 0], [3, 0], [0, 0], [0, 0], [0, 0], [0, 0]]);
/** La de Mary Tere, la coach de la tarde (2B, F a H): lunes y viernes en la mañana y hoy en la tarde. */
export const SEMANA_TARDE = semanaDe([[3, 0], [0, 0], [0, 3], [0, 0], [3, 0], [0, 0], [0, 0]]);
export const SEMANA_LLENA = semanaDe([[3, 3], [3, 0], [3, 3], [0, 3], [3, 2], [3, 0], [0, 0]]);
export const SEMANA_VACIA = semanaDe(Array.from({ length: 7 }, () => [0, 0] as const));
