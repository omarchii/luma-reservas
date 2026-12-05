import { freezeProblem, spanDays, type PackageView } from '@/lib/booking/decide';
import type { BookingRules } from '@/lib/booking/rules';
import { addDays } from '@/lib/booking/time';

/*
 * La vista previa de una pausa mientras elige fechas. Puro: lo usa el servidor y lo puede usar el calendario
 * en el navegador, con lo que le da `loadCongelar`. Al mandar la solicitud, el servidor revisa todo otra vez.
 */

/** Una clase reservada de ese paquete que regresaría si se acepta la pausa. */
export type ReservaEnPausa = { bookingId: string; date: string; time: string };

export type PausaPreview = { ok: true; dias: number; venceria: string; regresan: ReservaEnPausa[] } | { ok: false; problema: string };

export function pausaPreview(
  p: { pkg: Pick<PackageView, 'startsOn' | 'expiresOn' | 'pauses'>; from: string; to: string; today: string; usedDays: number; hasOpen: boolean; usada: boolean; enFila: boolean; reservas: ReservaEnPausa[] },
  rules: Pick<BookingRules, 'pausaDiasMax'>,
): PausaPreview {
  const problema = freezeProblem(p, rules);
  if (problema) return { ok: false, problema };
  const dias = spanDays(p.from, p.to);
  return { ok: true, dias, venceria: addDays(p.pkg.expiresOn, dias), regresan: p.reservas.filter((r) => p.from <= r.date && r.date <= p.to) };
}

/** El último día que puede tocar en el calendario si la pausa empieza en `from`. */
export function ultimoDiaPosible(from: string, diasQuedan: number): string {
  return addDays(from, Math.max(0, diasQuedan - 1));
}

/**
 * El último día en pausa a partir de una que termina en `to`, encadenando las que van pegadas: dos solicitudes aceptadas
 * por separado (del 8 al 10 y del 11 al 15) son, para la alumna, una sola pausa que sigue el 16. Las pausas de un paquete
 * no se cruzan (`freezeProblem`), pero se encadena también si alguna empezara antes, por si acaso.
 */
export function finDePausa(pausas: readonly { from: string; to: string }[], to: string): string {
  let fin = to;
  for (;;) {
    const dia = addDays(fin, 1);
    const sigue = pausas.find((x) => x.from <= dia && x.to > fin);
    if (!sigue) return fin;
    fin = sigue.to;
  }
}
