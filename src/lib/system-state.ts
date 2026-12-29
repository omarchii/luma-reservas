import { eq, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { systemState } from '@/db/schema';

/** Claves conocidas. Agregar aquí cada clave nueva, con lo que guarda. */
export type StateKey =
  | 'limpieza.ultima' // fecha ISO de la última limpieza diaria
  | 'github.token_vence' // fecha ISO en que vence el token de publicar, según GitHub
  | 'permisos.roles_iniciados' // roles cuya plantilla ya se llenó una vez (string[])
  | 'permisos.reparto.reservas-panel' // cuándo se repartieron los permisos del panel de reservas a las cuentas que ya existían
  | 'permisos.reparto.alumnas-panel' // cuándo se repartieron los permisos de Alumnas del panel a las cuentas que ya existían
  | 'permisos.reparto.ajustes-panel' // cuándo se repartieron los permisos de la semana y de Ajustes del panel a las cuentas que ya existían
  | 'permisos.reparto.caja' // cuándo se repartieron los permisos de Caja (dinero, 3a) a las cuentas que ya existían: { at, dados }
  | 'permisos.reparto.reportes' // cuándo se repartieron los permisos de Reportes (4b) a las cuentas que ya existían: { at, dados }
  | 'permisos.reparto.nota-todas' // cuándo se repartió «Escribir la nota en todas las clases» a Gerencia y Recepción que ya tenían la nota, y a Soporte: { at, dados }
  | 'reservas.reloj' // fecha ISO del último paso del reloj de reservas
  | 'pagos.reloj' // fecha ISO del último paso del reloj de pagos (3a)
  | 'reservas.clases_hasta' // hasta qué día (de Cancún) ya se crearon las clases desde el horario semanal
  | 'web.horario_revisado' // último día (de Cancún) en que el reloj revisó si un cambio del horario entraba a los próximos 7 días (para reconstruir la web)
  | 'web.reconstruir_pendiente' // fecha ISO del último intento de reconstruir la web que no salió, o la que hace que el reloj pida al cerrar el minuto de juntar guardadas (la fila se borra cuando sale)
  | 'web.reconstruida' // fecha ISO del último pedido de reconstruir la web que salió (para juntar guardadas seguidas)
  | 'web.reconstruir_revisar' // el último pedido de reconstruir que salió y falta revisar cómo terminó: { numero, pedidaEn, runId, intentos, cambio, incierto? } (se borra al revisarlo)
  | 'web.reconstruir_reintentos' // el cambio de ahora y cuántas veces se volvió a pedir porque su corrida falló o no apareció: { cambio, intentos } (cada cambio nuevo lo empieza en 0, con otra marca)
  | 'alertas.errores' // los avisos de errores por correo: cuántos van hoy (UTC), lo ya avisado, lo que espera y el correo en camino (src/lib/alertas/cuenta.ts; sin datos de nadie)
  | 'correo.salida' // cuántos correos van hoy (día UTC) y si están saliendo, según Resend: { a, dia, usados, falla } (src/lib/email/cupo.ts; sin datos de nadie)
  | 'avisos.reloj' // fecha ISO de la última vuelta de envíos de avisos que terminó bien
  | 'muestra.borradas' // quién ya tomó la clase muestra y pidió que la borraran: marcas que no dicen quién es (src/lib/booking/muestra-marcas.ts)
  | 'apertura.base_limpia' // ya se corrió `base:limpia`: { en (fecha ISO), codigo }; con ella, repetirla con alguien nuevo pide --otra-vez
  | 'web.reconstruccion_revisada'; // cómo terminó la última corrida revisada: { ok, en, detalle } (lo lee `estadoWeb` para el aviso del panel)

export async function readState<T>(db: DbOrTx, key: StateKey): Promise<T | null> {
  const [row] = await db.select({ value: systemState.value }).from(systemState).where(eq(systemState.key, key));
  return row ? (row.value as T) : null;
}

export async function writeState(db: DbOrTx, key: StateKey, value: unknown) {
  await db
    .insert(systemState)
    .values({ key, value })
    .onConflictDoUpdate({ target: systemState.key, set: { value, updatedAt: sql`now()` } });
}
