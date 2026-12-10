/** El muestrario de las piezas (plan de Hoy y Clases) solo existe con `E2E=1` (lo pone playwright.config.ts) y nunca en producción. */
export function existeElMuestrario(env: Record<string, string | undefined>): boolean {
  return env.E2E === '1' && env.NODE_ENV !== 'production';
}
