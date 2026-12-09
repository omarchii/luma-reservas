import { count, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { student } from '@/db/schema';
import { puede, type Equipo } from './acceso';

/**
 * Las alumnas que usan la app: activas y con Términos y Privacidad aceptados (ya pasaron «¿Cómo te llamas?»). Les llega
 * el aviso de una regla que cambia (tarea 2b) y son las que vuelven a aceptar un cambio de fondo de Términos o
 * Privacidad (bloque 6: `textosPendientes` pide `terms_accepted_at`, y una cuenta desactivada no entra).
 */
export const usanLaApp = sql`${student.active} and ${student.termsAcceptedAt} is not null`;

/** Cuántas usan la app. */
export async function cuantasUsanLaApp(db: DbOrTx): Promise<number> {
  const [r] = await db.select({ n: count() }).from(student).where(usanLaApp);
  return r.n;
}

/**
 * La hoja de «Es un cambio de fondo» de Términos o Privacidad (Ajustes › Textos): «Se les pedirá aceptarlo a N
 * alumnas.». La lee quien guarda los textos. Es solo una cuenta: no toca los textos (tarea 3).
 */
export async function cuantasAceptaran(db: DbOrTx, e: Equipo): Promise<{ alumnas: number }> {
  puede(e, 'textos.editar');
  return { alumnas: await cuantasUsanLaApp(db) };
}
