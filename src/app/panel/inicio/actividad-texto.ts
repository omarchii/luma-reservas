const TIME = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Cancun', hour: 'numeric', minute: '2-digit', hourCycle: 'h23' });

/** "3:20 p. m." (hora de Cancún). */
export function timeLabel(date: Date): string {
  const p = Object.fromEntries(TIME.formatToParts(date).map((x) => [x.type, x.value]));
  const h = Number(p.hour) % 24;
  return `${h % 12 || 12}:${p.minute} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}

/**
 * Acciones cuya frase ya trae quién lo hizo, con el nombre de su ficha ("Gaby pidió cambiar la bio"),
 * que puede no ser el de su cuenta ("Gaby Coach"): no se les antepone nada.
 */
const WITH_SUBJECT = new Set(['perfil.solicitar', 'perfil.corregir']);

/**
 * La frase de "Lo último que pasó". La bitácora guarda el verbo sin quién ("Cambió el teléfono…"):
 * se antepone el nombre de pila ("Ximena cambió el teléfono…"). Lo que hizo LÜMA sola (sin cuenta)
 * lleva "LÜMA" si empieza con verbo ("LÜMA trajo la foto…"); si es impersonal ("Se cargó…"), va tal cual.
 */
export function activityText(item: { actorName: string | null; summary: string; action?: string | null }): string {
  const { summary } = item;
  if (item.action && WITH_SUBJECT.has(item.action)) return summary;
  const lower = `${summary.charAt(0).toLowerCase()}${summary.slice(1)}`;
  if (item.actorName === null || item.actorName === 'LÜMA') return /^se\s/i.test(summary) ? summary : `LÜMA ${lower}`;
  const first = item.actorName.trim().split(/\s+/)[0];
  if (summary.startsWith(`${first} `)) return summary;
  return `${first} ${lower}`;
}
