import { dayLabel } from './dates';

export type ActivityRow = { id: string; action?: string; summary: string; actorName: string | null; actorPhotoUrl?: string | null; createdAt: Date };
export type ActivityItem = { id: string; action: string | null; summary: string; actorName: string; actorPhotoUrl: string | null; createdAt: Date; times: number };

/** Lo que no le dice nada a la dueña en "Lo último que pasó" (frases reales de "Ver como"). */
const HIDDEN = [/ver el (?:sistema|panel) como/i, /modo Ver como/i];

/**
 * Agrupa por día de Cancún. Espera los renglones de más nuevo a más viejo.
 * Solo junta renglones iguales (mismo texto y misma persona) que quedan seguidos;
 * si otro renglón se interpone, no se juntan. En un renglón junto, `createdAt` es el más nuevo.
 */
export function groupActivity(rows: ActivityRow[], now: Date): { label: string; items: ActivityItem[] }[] {
  const days: { label: string; items: ActivityItem[] }[] = [];
  for (const r of rows) {
    if (HIDDEN.some((re) => re.test(r.summary))) continue;
    const label = dayLabel(r.createdAt, now);
    let day = days.at(-1);
    if (!day || day.label !== label) days.push((day = { label, items: [] }));
    const actorName = r.actorName ?? 'LÜMA';
    const last = day.items.at(-1);
    if (last && last.summary === r.summary && last.actorName === actorName) last.times += 1;
    else day.items.push({ id: r.id, action: r.action ?? null, summary: r.summary, actorName, actorPhotoUrl: r.actorPhotoUrl ?? null, createdAt: r.createdAt, times: 1 });
  }
  return days;
}
