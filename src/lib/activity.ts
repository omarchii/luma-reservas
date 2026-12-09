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

const TIME = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Cancun', hour: 'numeric', minute: '2-digit', hourCycle: 'h23' });

/** "3:20 p. m." (hora de Cancún). */
export function timeLabel(date: Date): string {
  const p = Object.fromEntries(TIME.formatToParts(date).map((x) => [x.type, x.value]));
  const h = Number(p.hour) % 24;
  return `${h % 12 || 12}:${p.minute} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}

/**
 * Acciones cuya frase ya trae quién lo hizo, con el nombre de su ficha ("Gaby pidió cambiar la presentación"),
 * que puede no ser el de su cuenta ("Gaby Coach"): no se les antepone nada.
 */
const WITH_SUBJECT = new Set(['perfil.solicitar', 'perfil.corregir']);

/** Frases completas que escribe LÜMA sola al terminar una publicación (publish/service): van tal cual. */
const AS_IS = new Set(['web.publicada', 'web.publicar_fallo']);

/** Empieza con "se", artículo o "no": ya es una frase completa y no lleva "LÜMA" adelante. */
const NOT_A_VERB = /^(se|la|el|los|las|no)\s/i;

/**
 * La frase de "Lo último que pasó". La bitácora guarda el verbo sin quién ("Cambió el teléfono…"):
 * se antepone el nombre de pila ("Ximena cambió el teléfono…"). Lo que hizo LÜMA sola (sin cuenta)
 * lleva "LÜMA" si empieza con verbo ("LÜMA trajo la foto…"); si ya es una frase completa
 * ("Se cargó…", "La página quedó publicada"), va tal cual.
 */
export function activityText(item: { actorName: string | null; summary: string; action?: string | null }): string {
  const { summary } = item;
  if (item.action && (WITH_SUBJECT.has(item.action) || AS_IS.has(item.action))) return summary;
  const lower = `${summary.charAt(0).toLowerCase()}${summary.slice(1)}`;
  if (item.actorName === null || item.actorName === 'LÜMA') return NOT_A_VERB.test(summary) ? summary : `LÜMA ${lower}`;
  const first = item.actorName.trim().split(/\s+/)[0];
  if (summary.startsWith(`${first} `)) return summary;
  return `${first} ${lower}`;
}
