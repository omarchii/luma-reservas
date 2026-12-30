/**
 * Límite de consultas en memoria, por llave (la IP o la persona). Se reinicia en cada despliegue y
 * alcanza con una sola instancia. Al llegar a MAX_KEYS se quitan las vencidas y, si no basta, las más
 * viejas hasta quedar en KEEP_KEYS, de un solo golpe: así no se ordena la tabla en cada llave nueva.
 */
const MAX_KEYS = 5000;
const KEEP_KEYS = 4000;

type Hit = { n: number; reset: number };
/** `devolver`: el lugar apartado no se usó. `libre`: el instante (ms) en que vuelve a haber lugar. */
export type Lugar = { ok: true; devolver: () => void } | { ok: false; libre: number };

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
  /** La cuenta en curso de esa llave, o undefined si no tiene o ya venció. */
  const enCurso = (key: string, now: number) => {
    const h = hits.get(key);
    return h && h.reset > now ? h : undefined;
  };
  const empezar = (key: string, now: number): Hit => {
    if (hits.size >= MAX_KEYS) prune(hits, now);
    // Se borra y se vuelve a poner para que quede al final (la más nueva).
    hits.delete(key);
    const h = { n: 1, reset: now + windowMs };
    hits.set(key, h);
    return h;
  };
  const allow = (key: string, now = Date.now()) => {
    const h = enCurso(key, now);
    if (!h) {
      empezar(key, now);
      return true;
    }
    h.n += 1;
    return h.n <= limit;
  };
  /**
   * Para lo que solo cuenta si se logra: aparta un lugar antes de empezar (así dos a la vez no se pasan del límite) y lo
   * devuelve si falla. Una llave usa `apartar` o la función de arriba, no las dos.
   */
  const apartar = (key: string, now = Date.now()): Lugar => {
    let h = enCurso(key, now);
    if (h && h.n >= limit) return { ok: false, libre: h.reset };
    if (h) h.n += 1;
    else h = empezar(key, now);
    const suya = h;
    let devuelto = false;
    return {
      ok: true,
      devolver: () => {
        if (devuelto) return;
        devuelto = true;
        // Se resta de la cuenta donde se apartó: si ya empezó otra, esa no se toca.
        suya.n -= 1;
        if (suya.n === 0 && hits.get(key) === suya) hits.delete(key);
      },
    };
  };
  return Object.assign(allow, { apartar, size: () => hits.size });
}
