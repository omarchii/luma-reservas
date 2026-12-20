import type { ClaseEquipo, ReservaEquipo } from '@/lib/equipo/dia';
import type { ClaseDeLaSemana } from '@/lib/equipo/semana';

/*
 * Los lugares de una clase como los pinta la figura (spec 6.1). Puro: lo usan el día, la semana, las hojas y las
 * pruebas. En una clase que ya terminó, «llegó» son todas las reservas menos las faltas (decisión 10): marcadas
 * «Llegó», cerradas por el reloj como tomadas o sin marcar. Solo en una clase de hoy a la que le falta la lista (`sinLista`)
 * cuentan nada más las marcadas (decisión del usuario, 2026-12-11). Las canceladas no están en `lugares`.
 */

/** `pago`: apartado mientras una alumna paga en línea (H8): cuenta como tomado, pero no es una reserva. */
export type EstadoLugar = 'libre' | 'ocupado' | 'elegido' | 'apartado' | 'pago' | 'llego' | 'falto';
export type Lugar = {
  numero: number;
  /** «Lugar 3»: lo que dice el lector antes del estado. */
  etiqueta: string;
  estado: EstadoLugar;
  reformerId: string | null;
  reservaId: string | null;
  /** El nombre de pila de quien lo tiene (la figura grande lo escribe abajo). */
  alumna: string | null;
};

export const TEXTO_LUGAR: Record<EstadoLugar, string> = {
  libre: 'libre',
  ocupado: 'ocupado',
  elegido: 'elegido',
  apartado: 'apartado para la lista de espera',
  pago: 'Apartado mientras paga',
  llego: 'llegó',
  falto: 'faltó',
};

/**
 * A una clase le falta la lista: alguna de sus reservas sigue sin marcar, aunque el reloj ya la haya cerrado. Sin reservas, no.
 * Es la regla de «Pasa lista de las 9:00 AM» en el Inicio.
 */
export const faltaLista = (c: Pick<ClaseEquipo, 'lugares'>) => c.lugares.some((l) => l.reserva !== null && l.reserva.attendance === null);

/** Una clase de hoy que ya terminó y aún no tiene su lista completa: no dice cuántas llegaron. La de un día pasado, sí. */
export const sinLista = (c: Pick<ClaseEquipo, 'lugares' | 'terminada'>, esHoy: boolean) => esHoy && c.terminada && faltaLista(c);

/** Los lugares apartados mientras alguien paga en línea (H8), sin reserva. */
export const enPagoDe = (c: Pick<ClaseEquipo, 'lugares'>) => c.lugares.filter((l) => l.enPago && !l.reserva).length;

/**
 * Los lugares tomados que se ven («4 de 5 lugares»): las reservas (`ocupados`) y los apartados mientras pagan, que cuentan
 * como ocupados en toda la pantalla (DIBUJO-q.md §4.12). No entran en las que vienen ni en la lógica de reservas: ahí va `ocupados`.
 */
export const tomadosDe = (c: Pick<ClaseEquipo, 'ocupados' | 'lugares'>) => c.ocupados + enPagoDe(c);

/** Lo mismo en la semana, que solo trae cuántos. */
export const tomadosDeSemana = (c: Pick<ClaseDeLaSemana, 'ocupados' | 'enPago'>) => c.ocupados + (c.enPago ?? 0);

const falto = (r: ReservaEquipo) => r.attendance === 'falta' || r.status === 'falta';

/** `esHoy`, donde se pinte una clase que pudo terminar hoy: sin su lista completa, quien no tiene marca va como ocupado. */
export function lugaresDeClase(clase: Pick<ClaseEquipo, 'lugares' | 'terminada'>, elegido: string | null = null, esHoy = false): Lugar[] {
  const todasLlegaron = clase.terminada && !sinLista(clase, esHoy);
  return [...clase.lugares]
    .sort((a, b) => a.reformer.number - b.reformer.number)
    .map((l) => {
      const r = l.reserva;
      const estado: EstadoLugar = r
        ? falto(r)
          ? 'falto'
          : r.attendance === 'llego' || todasLlegaron
            ? 'llego'
            : 'ocupado'
        : l.enPago
          ? 'pago'
          : l.apartado
            ? 'apartado'
            : l.reformer.id === elegido
              ? 'elegido'
              : 'libre';
      return { numero: l.reformer.number, etiqueta: `Lugar ${l.reformer.number}`, estado, reformerId: l.reformer.id, reservaId: r?.id ?? null, alumna: r?.alumna.name ?? null };
    });
}

/**
 * La semana no trae alumnas, solo cuántos: primero los que llegaron, luego los que siguen sin marca, los que faltaron, los
 * apartados mientras pagan y los libres.
 */
export function lugaresDeSemana(c: Pick<ClaseDeLaSemana, 'ocupados' | 'cupo' | 'faltaron' | 'terminada' | 'sinMarcar' | 'enPago'>): Lugar[] {
  const tomados = tomadosDeSemana(c);
  const total = Math.max(c.cupo, tomados);
  const faltas = c.terminada ? Math.min(c.faltaron ?? 0, c.ocupados) : 0;
  const vinieron = c.ocupados - faltas;
  const marcadas = c.terminada ? vinieron - (c.sinMarcar ?? 0) : 0;
  return Array.from({ length: total }, (_, i) => {
    const estado: EstadoLugar = i < marcadas ? 'llego' : i < vinieron ? 'ocupado' : i < c.ocupados ? 'falto' : i < tomados ? 'pago' : 'libre';
    return { numero: i + 1, etiqueta: `Lugar ${i + 1}`, estado, reformerId: null, reservaId: null, alumna: null };
  });
}

/** «Llegaron N» (decisión 10): las reservas de la clase menos las faltas. */
export function llegaron(clase: Pick<ClaseEquipo, 'lugares'>): number {
  return clase.lugares.filter((l) => l.reserva !== null && !falto(l.reserva)).length;
}

/** Se puede tocar: el libre y el que ya está elegido. */
export const elegible = (l: Lugar) => l.estado === 'libre' || l.estado === 'elegido';

/**
 * Para el lector. Con la lista empezada o la clase ya pasada: «2 llegaron · 1 faltó», y «· 2 sin marcar» si quedan. Si no:
 * «3 de 5 lugares ocupados», y aparte lo apartado para la espera, que no está ocupado (como en `ClaseEquipo.ocupados`). Lo
 * apartado mientras pagan sí cuenta como ocupado, y se dice aparte con el texto del dibujo: «· 1 apartado mientras paga».
 */
export function resumenLugares(ls: Lugar[]): string {
  const cuantos = (e: EstadoLugar) => ls.filter((l) => l.estado === e).length;
  const [vinieron, faltas, ocupados, apartados, pagando] = [cuantos('llego'), cuantos('falto'), cuantos('ocupado'), cuantos('apartado'), cuantos('pago')];
  const partes =
    vinieron + faltas > 0
      ? [
          vinieron === 1 ? '1 llegó' : `${vinieron} llegaron`,
          faltas > 0 && (faltas === 1 ? '1 faltó' : `${faltas} faltaron`),
          ocupados > 0 && `${ocupados} sin marcar`,
        ]
      : [`${ocupados + pagando} de ${ls.length} lugares ocupados`];
  return [
    ...partes,
    pagando > 0 && (pagando === 1 ? '1 apartado mientras paga' : `${pagando} apartados mientras pagan`),
    apartados > 0 && (apartados === 1 ? '1 apartado' : `${apartados} apartados`),
  ]
    .filter(Boolean)
    .join(' · ');
}
