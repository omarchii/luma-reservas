/**
 * Límite de consultas en memoria, por llave (por ejemplo la IP). Se reinicia en cada despliegue;
 * alcanza con una sola instancia (ver pendientes de 1D).
 */
export function createRateLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, { n: number; reset: number }>();
  return (key: string, now = Date.now()) => {
    const h = hits.get(key);
    if (!h || h.reset <= now) {
      // Que la tabla no crezca sin fin.
      if (hits.size > 5000) hits.clear();
      hits.set(key, { n: 1, reset: now + windowMs });
      return true;
    }
    h.n += 1;
    return h.n <= limit;
  };
}
