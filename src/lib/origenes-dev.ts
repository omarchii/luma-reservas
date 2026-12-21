/**
 * Las direcciones desde las que `next dev` deja pedir `/_next/…` (`allowedDevOrigins`): solo en desarrollo, para los
 * túneles de prueba de Conekta (plan del 3b, Q4a; respuesta del usuario a la pregunta 11, 2026-12-19). Salen de
 * `TUNELES_DEV` en el `.env` local, separadas por coma y sin `https://`; nunca se escriben en el repo. En producción, o
 * sin la variable, da `undefined` y `next.config.ts` no pone la llave: Next se queda como hoy.
 */
export function origenesDeDesarrollo(env: Record<string, string | undefined> = process.env): string[] | undefined {
  if (env.NODE_ENV === 'production') return undefined;
  const lista = (env.TUNELES_DEV ?? '')
    .split(',')
    .map((d) => d.trim())
    .filter((d) => d.length > 0);
  return lista.length > 0 ? lista : undefined;
}
