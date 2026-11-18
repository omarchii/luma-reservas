/**
 * Límite de consultas en memoria, por llave (por ejemplo la IP). Se reinicia en cada despliegue;
 * alcanza con una sola instancia (ver pendientes de 1D).
 */
const MAX_KEYS = 5000;

/** Quita las entradas vencidas; si aun así sigue arriba del tope, quita las más viejas. */
function prune(hits: Map<string, { n: number; reset: number }>, now: number) {
  for (const [k, h] of hits) if (h.reset <= now) hits.delete(k);
  if (hits.size <= MAX_KEYS) return;
  const oldest = [...hits.entries()].sort((a, b) => a[1].reset - b[1].reset).slice(0, hits.size - MAX_KEYS);
  for (const [k] of oldest) hits.delete(k);
}

export function createRateLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, { n: number; reset: number }>();
  return (key: string, now = Date.now()) => {
    const h = hits.get(key);
    if (!h || h.reset <= now) {
      // Que la tabla no crezca sin fin.
      if (hits.size > MAX_KEYS) prune(hits, now);
      hits.set(key, { n: 1, reset: now + windowMs });
      return true;
    }
    h.n += 1;
    return h.n <= limit;
  };
}
