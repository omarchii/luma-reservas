import { studioInstant } from '@/lib/booking/time';
import type { Acceso } from '@/lib/equipo/acceso';
import type { ClaseEquipo, LugarEquipo, ReservaEquipo } from '@/lib/equipo/dia';
import type { PermissionKey } from '@/lib/permissions/catalog';

/*
 * La escena del dibujo de H8 (`p16sal`, DIBUJO-q.md §4.12; p16.js:106-139), armada a mano para el muestrario y las pruebas: el
 * miércoles 9 de diciembre de 2026 a las 8:52 AM, la clase de las 9:00 de José vista por Gerencia, con su nota, y Sofía Martínez
 * apartada mientras paga hasta las 9:02 AM. Las alumnas y sus señas son las de la fuente del panel (libre-base.js:55-58).
 * Las demás clases del día (las de la tarjeta de la izquierda en computadora) solo cuentan lugares.
 */

export const HOY = '2026-12-09';
export const a = (hora: string) => studioInstant(HOY, hora);
export const AHORA = a('08:52');

/**
 * Los tres estados del control «Cómo está la clase» del dibujo y `solo`: nadie ha reservado y el único lugar tomado es el de
 * Sofía (comparación de Fable del panel, decisión del usuario del 2026-12-20: va su renglón, no «Nadie ha reservado esta clase.»).
 */
export const ESTADOS_SALON = ['libre', 'ultimo', 'sin', 'solo'] as const;
export type EstadoSalon = (typeof ESTADOS_SALON)[number];
export const TITULO_ESTADO: Record<EstadoSalon, string> = {
  libre: 'Con un lugar apartado y otro libre',
  ultimo: 'El apartado era el último: la clase está llena',
  sin: 'Sin lugar apartado',
  solo: 'Solo el lugar apartado, sin reservas',
};

/**
 * Las hojas que se abren encima (T7): cancelar la clase y moverla. Aquí y no en `muestra.tsx`: la página de servidor las lee
 * y de un archivo `'use client'` solo recibiría una referencia de cliente.
 */
export const HOJAS_SALON = ['cancelar', 'mover'] as const;
export type HojaSalon = (typeof HOJAS_SALON)[number];

/** Lo que Gerencia tiene en Clases (los que mira la vista de la clase y el día). */
export const PERMISOS_GERENCIA: PermissionKey[] = ['clases.ver_todas', 'clases.nota_todas', 'clases.cancelar', 'clases.mover', 'clases.coach', 'reservas.alumnas', 'salud.ver_todas'];

const JOSE: ClaseEquipo['coach'] = { id: 'jose', name: 'José', short: 'José', first: 'José', photo: null };
const MARY_TERE: ClaseEquipo['coach'] = { id: 'mary-tere', name: 'Mary Tere', short: 'Mary Tere', first: 'Mary Tere', photo: '/entrar/estudio-800.webp' };

/** Gerencia antes de la clase (`acceso`, lib/equipo/acceso.ts): reserva, escribe la nota y mueve, cambia o cancela. */
const GERENCIA: Acceso = { ver: true, esSuya: false, pasarLista: false, corregirLista: false, salud: true, nota: true, cancelar: true, mover: true, cambiarCoach: true, reservar: true, entrega: true };
const SOLO_VER: Acceso = { ...GERENCIA, salud: false, nota: false, cancelar: false, mover: false, cambiarCoach: false, reservar: false };

type Alumna = { nombre: string; apellido: string; salud?: ReservaEquipo['salud']; vence?: boolean; ultima?: boolean };
const MARIANA: Alumna = { nombre: 'Mariana', apellido: 'Ortiz', salud: { lesion: 'Rodilla derecha operada en marzo. Sin saltos ni carga profunda.', embarazo: false, emergencia: null } };
const KARLA: Alumna = { nombre: 'Karla', apellido: 'Sosa', vence: true };
const LUCIA: Alumna = { nombre: 'Lucía', apellido: 'Peraza', salud: { lesion: null, embarazo: true, emergencia: null } };
const REGINA: Alumna = { nombre: 'Regina', apellido: 'Canul', ultima: true };

const reserva = (hora: string, i: number, x: Alumna): ReservaEquipo => ({
  id: `${hora}-b${i + 1}`,
  alumna: { id: `${hora}-a${i + 1}`, name: x.nombre, lastName: x.apellido },
  status: 'reservada',
  attendance: null,
  marcas: { sinClases: !!x.ultima, venceEseDia: !!x.vence },
  salud: x.salud ?? null,
  notaAlumna: null,
});

/** Una clase de hoy con sus alumnas en los primeros lugares y, si se da, el lugar en pago después de ellas. */
function clase(hora: string, coach: ClaseEquipo['coach'], alumnas: Alumna[], o: { enPago?: LugarEquipo['enPago']; acceso?: Acceso; nota?: string } = {}): ClaseEquipo {
  const startsAt = a(hora);
  const terminada = AHORA.getTime() >= startsAt.getTime() + 50 * 60_000;
  return {
    id: `c-${hora}`,
    localDate: HOY,
    time: hora,
    startsAt,
    durationMinutes: 50,
    status: 'programada',
    terminada,
    cancelReason: null,
    cancelada: null,
    ofreceLugar: false,
    siSeCancela: null,
    abiertaSola: false,
    cerrable: false,
    movidaDe: null,
    coach,
    ocupados: alumnas.length,
    lugares: Array.from({ length: 5 }, (_, i): LugarEquipo => ({
      reformer: { id: `r${i + 1}`, number: i + 1, label: `Reformer ${i + 1}` },
      apartado: false,
      reserva: i < alumnas.length ? { ...reserva(hora, i, alumnas[i]), attendance: terminada ? 'llego' : null } : null,
      ...(o.enPago && i === alumnas.length ? { enPago: o.enPago } : {}),
    })),
    nota: o.nota ?? null,
    fila: [],
    acceso: o.acceso ?? SOLO_VER,
  };
}

/** Sofía Martínez, apartada mientras paga hasta las 9:02 AM (p16.js:113). */
export const SOFIA: NonNullable<LugarEquipo['enPago']> = { alumna: { id: 'sofia', nombre: 'Sofía Martínez' }, hasta: a('09:02') };

/**
 * La clase de las 9:00 en ese estado: «libre», con otro lugar libre; «ultimo», Regina toma el cuarto y Sofía el último; «sin»,
 * sin apartado; «solo», sin alumnas y con Sofía en el primer lugar (sin la nota de Regina, que no reservó).
 */
export function claseDeLasNueve(estado: EstadoSalon): ClaseEquipo {
  const alumnas = estado === 'ultimo' ? [MARIANA, KARLA, LUCIA, REGINA] : estado === 'solo' ? [] : [MARIANA, KARLA, LUCIA];
  return clase('09:00', JOSE, alumnas, { enPago: estado === 'sin' ? undefined : SOFIA, acceso: GERENCIA, nota: estado === 'solo' ? undefined : 'Regina viene por primera vez; llega 10 minutos antes.' });
}

/** Una alumna de relleno para las demás clases del día: solo cuentan sus lugares. */
const otra = (n: number): Alumna[] => Array.from({ length: n }, (_, i) => ({ nombre: ['Valeria', 'Paola', 'Daniela', 'Fernanda', 'Elena'][i], apellido: 'Cruz' }));

/** El día del dibujo (libre-base.js:48): tres de José en la mañana y tres de Mary Tere en la tarde, con la de las 9:00 en ese estado. */
export function diaDelSalon(estado: EstadoSalon): ClaseEquipo[] {
  return [
    clase('08:00', JOSE, otra(4)),
    claseDeLasNueve(estado),
    clase('10:00', JOSE, otra(3)),
    clase('18:00', MARY_TERE, otra(5)),
    clase('19:00', MARY_TERE, otra(4)),
    clase('20:00', MARY_TERE, otra(1)),
  ];
}
