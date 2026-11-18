/** Next.js la llama una vez al arrancar el servidor. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  // Durante `next build` no hay servidor ni variables de producción: se revisan al arrancar.
  if (process.env.NEXT_PHASE === 'phase-production-build') return;
  const { checkEnvOrExit } = await import('@/lib/env-check');
  checkEnvOrExit();
}
