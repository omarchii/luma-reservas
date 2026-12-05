import { z } from 'zod';
import type { Db } from '@/db';
import { book } from '@/lib/booking/book';
import { ClassFullError, NoCreditError, PlaceTakenError } from '@/lib/booking/core';
import { parseInput } from '@/lib/validation';
import { loadClase, type Seat } from './clase';

// Todo con su mensaje en español: lo que diga zod le llega a la alumna tal cual (`parseInput`).
const reservarSchema = z.object(
  {
    classId: z.string({ error: 'Elige una clase.' }).min(1, 'Elige una clase.'),
    reformerId: z.string({ error: 'Elige un lugar.' }).min(1, 'Elige un lugar.').optional(),
  },
  { error: 'Elige una clase.' },
);

export type ReservarResult =
  | { kind: 'hecha'; classId: string; reformerNumber: number }
  /**
   * Alguien le ganó el lugar mientras confirmaba: el salón de nuevo, con otro sugerido (lectura 10).
   * `llena`: era el último; el salón se queda con todo ocupado y el aviso dice que la clase se llenó (lectura 22).
   */
  | { kind: 'tomado'; seats: Seat[]; suggestedId: string | null; llena: boolean };

/**
 * Reservar desde la app, siempre por la alumna de la sesión (`studentId` sale de `runAlumnaAction`, nunca del navegador).
 * Las reglas, el candado de la clase y el índice único del reformer son los del 2a (`book`): aquí solo se traduce
 * su respuesta a lo que pinta Elegir lugar. Los demás errores de `book` (sin clases, ya cerró, ya tiene lugar…)
 * siguen como `UserFacingError` y `runAlumnaAction` los dice tal cual.
 */
export async function reservar(db: Db, studentId: string, raw: unknown, now: Date): Promise<ReservarResult> {
  const input = parseInput(reservarSchema, raw);
  try {
    const r = await book(db, { kind: 'alumna', id: studentId }, { studentId, classId: input.classId, reformerId: input.reformerId }, now);
    return { kind: 'hecha', classId: input.classId, reformerNumber: r.reformerNumber };
  } catch (err) {
    // Sin clase porque ese día su paquete está en pausa (con la página abierta de antes): la frase de Elegir lugar,
    // con la pausa, no «No te quedan clases para este día.» (duda 2, decidido por el usuario el 2026-12-04).
    if (err instanceof NoCreditError) {
      const credit = (await loadClase(db, input.classId, studentId, now))?.credit;
      if (credit?.kind === 'sin' && credit.reason === 'pausa') throw new NoCreditError(credit.frase);
      throw err;
    }
    // Con el reformer que eligió ocupado, `book` lanza PlaceTakenError; si ya no queda ninguno libre, ClassFullError.
    if (!(err instanceof PlaceTakenError) && !(err instanceof ClassFullError)) throw err;
    const clase = await loadClase(db, input.classId, studentId, now);
    const seats = clase?.seats ?? [];
    // `book` manda: si dijo «llena», la clase está llena aunque al releer se vea un lugar que se acaba de soltar
    // (otra canceló justo después). Una oferta vencida con alguien en la fila no llega aquí como lugar libre:
    // `settleDueOffers` guarda la oferta nueva antes de la transacción de `book`. Si al releer no queda ninguno, también.
    const llena = err instanceof ClassFullError || !seats.some((s) => s.free);
    return { kind: 'tomado', seats, suggestedId: llena ? null : (clase?.suggestedId ?? null), llena };
  }
}
