/**
 * Límite de consultas en memoria, por llave (la IP o la persona). Se reinicia en cada despliegue y
 * alcanza con una sola instancia. Al llegar a MAX_KEYS se quitan las vencidas y, si no basta, las más
 * viejas hasta quedar en KEEP_KEYS, de un solo golpe: así no se ordena la tabla en cada llave nueva.
 */
const MAX_KEYS = 5000;
const KEEP_KEYS = 4000;

type Hit = { n: number; reset: number };

function prune(hits: Map<string, Hit>, now: number) {
  for (const [k, h] of hits) if (h.reset <= now) hits.delete(k);
  // Map guarda el orden de entrada: las primeras son las más viejas.
  let extra = hits.size - KEEP_KEYS;
  for (const k of hits.keys()) {
    if (extra-- <= 0) break;
    hits.delete(k);
  }
}

export function createRateLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, Hit>();
  const allow = (key: string, now = Date.now()) => {
    const h = hits.get(key);
    if (!h || h.reset <= now) {
      if (hits.size >= MAX_KEYS) prune(hits, now);
      // Se borra y se vuelve a poner para que quede al final (la más nueva).
      hits.delete(key);
      hits.set(key, { n: 1, reset: now + windowMs });
      return true;
    }
    h.n += 1;
    return h.n <= limit;
  };
  return Object.assign(allow, { size: () => hits.size });
}
