import { z } from 'zod';
import type { Db } from '@/db';
import { CancelChangedError, cancelBooking, changeReformer } from '@/lib/booking/cancel';
import { PlaceTakenError } from '@/lib/booking/core';
import { parseInput } from '@/lib/validation';

const alumna = (id: string) => ({ kind: 'alumna', id }) as const;

// Todo con su mensaje en español: lo que diga zod le llega a la alumna tal cual (`parseInput`).
const cancelarSchema = z.object(
  {
    bookingId: z.string({ error: 'No encontramos esa reserva.' }).min(1, 'No encontramos esa reserva.'),
    expected: z.enum(['a_tiempo', 'tarde'], { error: 'Vuelve a intentarlo.' }),
  },
  { error: 'No encontramos esa reserva.' },
);
const lugarSchema = z.object(
  {
    bookingId: z.string({ error: 'No encontramos esa reserva.' }).min(1, 'No encontramos esa reserva.'),
    reformerId: z.string({ error: 'Elige un lugar.' }).min(1, 'Elige un lugar.'),
  },
  { error: 'Elige un lugar.' },
);

/** `ya_es_tarde`: se le preguntó «a tiempo» y ya no lo es; la pantalla le vuelve a preguntar (lectura 1). */
export type CancelarResult = { kind: 'a_tiempo' | 'tarde' } | { kind: 'ya_es_tarde' };

/** «Sí, cancelar» o «Sí, cancelarla». `expected` es lo que le preguntó la ventana. */
export async function cancelar(db: Db, studentId: string, raw: unknown, now: Date): Promise<CancelarResult> {
  const input = parseInput(cancelarSchema, raw);
  try {
    return await cancelBooking(db, alumna(studentId), { studentId, bookingId: input.bookingId, expected: input.expected }, now);
  } catch (err) {
    if (err instanceof CancelChangedError) return { kind: 'ya_es_tarde' };
    throw err;
  }
}

/** `tomado`: alguien le ganó ese reformer; se queda con el suyo y la pantalla trae el salón de nuevo. */
export type CambiarLugarResult = { kind: 'hecho'; reformerNumber: number } | { kind: 'tomado' };

/** «Cambiar al lugar N». Hasta que empieza la clase (regla 5), sin tocar el saldo. */
export async function cambiarLugar(db: Db, studentId: string, raw: unknown, now: Date): Promise<CambiarLugarResult> {
  const input = parseInput(lugarSchema, raw);
  try {
    const r = await changeReformer(db, alumna(studentId), { studentId, bookingId: input.bookingId, reformerId: input.reformerId }, now);
    return { kind: 'hecho', reformerNumber: r.reformerNumber };
  } catch (err) {
    if (err instanceof PlaceTakenError) return { kind: 'tomado' };
    throw err;
  }
}
