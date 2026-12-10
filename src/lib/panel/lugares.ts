import type { ClaseEquipo, ReservaEquipo } from '@/lib/equipo/dia';
import type { ClaseDeLaSemana } from '@/lib/equipo/semana';

/*
 * Los lugares de una clase como los pinta la figura (spec 6.1). Puro: lo usan el día, la semana, las hojas y las
 * pruebas. En una clase que ya terminó, «llegó» son todas las reservas menos las faltas (decisión 10): marcadas
 * «Llegó», cerradas por el reloj como tomadas o sin marcar. Las canceladas no están en `lugares`.
 */

export type EstadoLugar = 'libre' | 'ocupado' | 'elegido' | 'apartado' | 'llego' | 'falto';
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
  llego: 'llegó',
  falto: 'faltó',
};

const falto = (r: ReservaEquipo) => r.attendance === 'falta' || r.status === 'falta';

export function lugaresDeClase(clase: Pick<ClaseEquipo, 'lugares' | 'terminada'>, elegido: string | null = null): Lugar[] {
  return [...clase.lugares]
    .sort((a, b) => a.reformer.number - b.reformer.number)
    .map((l) => {
      const r = l.reserva;
      const estado: EstadoLugar = r
        ? falto(r)
          ? 'falto'
          : r.attendance === 'llego' || clase.terminada
            ? 'llego'
            : 'ocupado'
        : l.apartado
          ? 'apartado'
          : l.reformer.id === elegido
            ? 'elegido'
            : 'libre';
      return { numero: l.reformer.number, etiqueta: `Lugar ${l.reformer.number}`, estado, reformerId: l.reformer.id, reservaId: r?.id ?? null, alumna: r?.alumna.name ?? null };
    });
}

/** La semana no trae alumnas, solo cuántos: primero los que llegaron, luego los que faltaron, luego los libres. */
export function lugaresDeSemana(c: Pick<ClaseDeLaSemana, 'ocupados' | 'cupo' | 'faltaron' | 'terminada'>): Lugar[] {
  const total = Math.max(c.cupo, c.ocupados);
  const faltas = c.terminada ? Math.min(c.faltaron ?? 0, c.ocupados) : 0;
  const vinieron = c.ocupados - faltas;
  return Array.from({ length: total }, (_, i) => {
    const estado: EstadoLugar = i < vinieron ? (c.terminada ? 'llego' : 'ocupado') : i < c.ocupados ? 'falto' : 'libre';
    return { numero: i + 1, etiqueta: `Lugar ${i + 1}`, estado, reformerId: null, reservaId: null, alumna: null };
  });
}

/** «Llegaron N» (decisión 10): las reservas de la clase menos las faltas. */
export function llegaron(clase: Pick<ClaseEquipo, 'lugares'>): number {
  return clase.lugares.filter((l) => l.reserva !== null && !falto(l.reserva)).length;
}

/** Se puede tocar: el libre y el que ya está elegido. */
export const elegible = (l: Lugar) => l.estado === 'libre' || l.estado === 'elegido';

/** Para el lector: «2 llegaron · 1 faltó» en una clase pasada; si no, «3 de 5 lugares ocupados». */
export function resumenLugares(ls: Lugar[]): string {
  const vinieron = ls.filter((l) => l.estado === 'llego').length;
  const faltas = ls.filter((l) => l.estado === 'falto').length;
  if (vinieron + faltas > 0) {
    const a = vinieron === 1 ? '1 llegó' : `${vinieron} llegaron`;
    return faltas > 0 ? `${a} · ${faltas === 1 ? '1 faltó' : `${faltas} faltaron`}` : a;
  }
  const ocupados = ls.filter((l) => l.estado === 'ocupado' || l.estado === 'apartado').length;
  return `${ocupados} de ${ls.length} lugares ocupados`;
}
