import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '@/db';
import { setting } from '@/db/schema';
import { deepFreeze } from '@/lib/booking/rules';
import { isRealDate } from '@/lib/booking/time';
import type { Ajustes } from './tipos';

/*
 * El día de inicio y los dos ajustes del pago (spec 4c §11): una fila propia en `setting`, como `reglasDinero`. No va en
 * SETTING_SCHEMAS: no es de «Datos del estudio» ni se publica.
 */
export const REGLAS_NOMINA_KEY = 'reglasNomina';
/** `inicio` null: todavía no se empieza. */
export type ReglasNomina = Ajustes & { inicio: string | null };

const campos = {
  inicio: z.string().refine(isRealDate).nullable().default(null),
  contarFaltas: z.boolean().default(false),
  pagarVacias: z.boolean().default(true),
};
export const DEFAULT_REGLAS_NOMINA: ReglasNomina = deepFreeze(z.object(campos).parse({}));

/** Lo guardado, campo por campo, como `reglasDineroDe`: el que no pasa toma su valor de arranque y los demás se quedan. */
export function reglasNominaDe(value: unknown): ReglasNomina {
  const esObjeto = !!value && typeof value === 'object' && !Array.isArray(value);
  const guardado = (esObjeto ? value : {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  const malos: string[] = esObjeto || value === undefined ? [] : ['no es un objeto'];
  for (const [k, campo] of Object.entries(campos)) {
    const r = campo.safeParse(guardado[k]);
    if (!r.success) malos.push(k);
    out[k] = r.success ? r.data : DEFAULT_REGLAS_NOMINA[k as keyof ReglasNomina];
  }
  if (malos.length > 0) console.error('[nomina] ajustes guardados que no pasan su esquema; esos toman su valor de arranque', malos);
  return out as ReglasNomina;
}

/** Los vigentes. Sin fila, los de arranque (una copia). */
export async function getReglasNomina(db: DbOrTx): Promise<ReglasNomina> {
  const [row] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, REGLAS_NOMINA_KEY));
  return reglasNominaDe(row?.value);
}
