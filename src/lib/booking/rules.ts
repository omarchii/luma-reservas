import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx, Tx } from '@/db';
import { setting } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { isRealDate, studioDate } from './time';

/** El tope de una meta de Tu camino: más ya no es una meta que se alcance. */
export const META_MAX = 10000;

const int = (min: number, max: number, start: number) => z.number().int().min(min).max(max).default(start);

/** Lo más que se puede abrir una clase antes (`abreDias`). Ningún aviso de una clase que no ha empezado es más viejo. */
export const ABRE_DIAS_MAX = 60;

/**
 * Las reglas de reservas, un campo por regla, con su valor de arranque. Las edita el estudio desde su panel (2B).
 * Agregar una regla = agregar un campo aquí con su .default(): lo ya guardado la toma sin migrar.
 */
export const bookingRulesSchema = z.object({
  /** Reservar se abre estos días antes de la clase. */
  abreDias: int(1, ABRE_DIAS_MAX, 7),
  /** Reservar se cierra estos minutos antes de que empiece (0 = hasta que empieza). */
  cierraMinutos: int(0, 240, 0),
  /** Cancelar hasta estas horas antes regresa la clase al paquete. */
  cancelarHoras: int(0, 72, 6),
  /** Clases por día con el Ilimitado. */
  ilimitadoPorDia: int(1, 5, 1),
  /**
   * Con Ilimitado, cancelar tarde gasta la clase del día (H9): ese día ya no reserva otra. Encendido de inicio;
   * lo cambia el estudio en su panel (2B). Lo ya guardado sin este campo lo lee encendido.
   */
  ilimitadoTardeGastaDia: z.boolean().default(true),
  /** Minutos para tomar un lugar que se liberó. */
  esperaMinutosOferta: int(5, 240, 30),
  /**
   * Por turnos (el lugar que se libera se aparta a la primera de la fila) hasta estos minutos antes de la clase;
   * después, el lugar es para todas, de quien lo reserve primero (2e-espera, lectura 17). Lo cambia el estudio en el panel.
   */
  esperaDejaDeOfrecerMinutos: int(0, 720, 60),
  /** Sin turnos: desde que alguien cancela, el lugar es para todas (2e-espera, lectura 17). */
  esperaSinTurnos: z.boolean().default(false),
  /** Enseñarle a la alumna su lugar en la fila. */
  esperaEnsenaLugar: z.boolean().default(false),
  /**
   * Minutos que se le aparta el lugar a quien toca una clase sin clases y va a pagar en línea (spec del dinero §8, regla
   * 14 de la 2A). Lo usa el 3b. Su renglón en Políticas llega con el dibujo del 3b: hasta entonces no se cambia desde el panel.
   * Límites de la spec 3b §10.
   */
  // Nunca más que `reglasDinero.enLinea.minutosCobro` (spec 3b §10): cruza dos ajustes y lo revisa quien los guarde (3b).
  minutosApartado: int(5, 20, 10),
  /** Días de pausa por paquete. */
  pausaDiasMax: int(1, 90, 15),
  /** El recordatorio de la clase sale estas horas antes. */
  recordatorioHoras: int(1, 48, 3),
  /** «Tu paquete vence» sale estos días antes. */
  venceAvisoDias: int(1, 30, 5),
  /** «Te quedan pocas clases» sale al llegar a este saldo. */
  pocasClases: int(1, 10, 2),
  /** Metas de Tu camino, de 1 a 12 sin contar las repetidas, cada una hasta META_MAX. Se guardan de menor a mayor y sin repetir. */
  metas: z
    .array(z.number().int().positive().max(META_MAX))
    .min(1)
    .refine((m) => new Set(m).size <= 12)
    .transform((m) => [...new Set(m)].sort((a, b) => a - b))
    .default(() => [1, 10, 25, 50, 75, 100]),
  /** «Llega N minutos antes». */
  llegaMinutosAntes: int(0, 60, 10),
  /** La coach puede pasar lista desde estos minutos antes de que empiece la clase (plan del panel, 2026-12-06). */
  listaAbreMinutos: int(0, 240, 30),
  /**
   * La coach ve lo de salud de sus clases de hoy en adelante y de las de estos días atrás (decisión del usuario,
   * 2026-12-06). «Ver lo de salud en todas las clases» no tiene ventana.
   */
  saludDiasAtras: int(0, 30, 2),
  /** «Sin venir» en Alumnas y en el Inicio: días sin clase (spec del panel, parte 2, sección 4). */
  sinVenirDias: int(7, 180, 30),
  /** «Nuevas» y «Solo su muestra» en Alumnas y en el Inicio: días que una alumna cuenta como nueva (parte 2, sección 4). */
  nuevaDias: int(1, 90, 30),
  /**
   * Reportes: días para contar que una alumna renovó, desde que se le acabó su paquete (spec 4b §7.4). Su renglón en
   * Políticas › Para seguimiento espera a su dibujo (R2): hasta entonces no se enseña ni se cambia desde el panel.
   */
  renuevaDias: int(7, 90, 30),
  /**
   * Un cambio de regla que vale desde un día (tarea 2b de venta; decisión del usuario del 2026-12-08). Hoy solo
   * «Cancela sin perder su clase»: `cancelarHoras` ya trae las horas nuevas, y aquí quedan las de antes (`antes`) y el
   * día de Cancún desde cuyas 00:00 valen las nuevas (`dia`). Antes de ese día valen las de antes, para todas. Se lee
   * por la fecha (`cancelarHorasEn`, decide.ts): nada corre a medianoche. `guardarReglasTx` quita el que ya llegó.
   */
  valeDesde: z
    .object({ cancelarHoras: z.object({ dia: z.string().refine(isRealDate), antes: z.number().int().min(0).max(72) }).optional() })
    .default(() => ({})),
});

export type BookingRules = z.output<typeof bookingRulesSchema>;

export const BOOKING_RULES_KEY = 'reglasReservas';

export function deepFreeze<T extends object>(o: T): T {
  for (const v of Object.values(o)) if (v && typeof v === 'object') deepFreeze(v);
  Object.freeze(o);
  return o;
}

/** Las reglas de arranque. Congeladas: nadie las puede cambiar por accidente; `getBookingRules` entrega una copia. */
export const DEFAULT_BOOKING_RULES: BookingRules = deepFreeze(bookingRulesSchema.parse({}));

/**
 * Lo guardado en `reglasReservas`, ya leído. Si un campo no pasa el esquema, solo ese toma su valor de arranque y los
 * demás se quedan como los dejó el estudio (casos de Fable del panel, 21: una ventana de salud en 0 no se abre a 2
 * porque otra regla venga rota). Lo guardado que ni siquiera es un objeto: todas las de arranque.
 */
export function reglasDe(value: unknown): BookingRules {
  const parsed = bookingRulesSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  const guardado = value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const out: Record<string, unknown> = {};
  const malos: string[] = [];
  for (const [k, campo] of Object.entries(bookingRulesSchema.shape)) {
    const r = campo.safeParse(guardado[k]);
    if (r.success) out[k] = r.data;
    else {
      malos.push(k);
      out[k] = structuredClone(DEFAULT_BOOKING_RULES[k as keyof BookingRules]);
    }
  }
  console.error('[reservas] reglas guardadas que no pasan su esquema; esas toman su valor de arranque', malos.length > 0 ? malos : 'no es un objeto');
  return out as BookingRules;
}

/** Las reglas vigentes. Sin fila, valen las de arranque (una copia). */
export async function getBookingRules(db: DbOrTx): Promise<BookingRules> {
  const [row] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, BOOKING_RULES_KEY));
  if (!row) return structuredClone(DEFAULT_BOOKING_RULES);
  return reglasDe(row.value);
}

/**
 * Lo guardado sin el cambio programado que ya llegó (su día es hoy o ya pasó): desde ese día, la regla de arriba es la
 * que vale para todas. Solo en memoria; se escribe con el siguiente cambio (sin cambio no se escribe nada).
 */
function sinLoQueYaVale(reglas: BookingRules, hoy: string): BookingRules {
  const c = reglas.valeDesde.cancelarHoras;
  if (!c || c.dia > hoy) return reglas;
  const valeDesde = { ...reglas.valeDesde };
  delete valeDesde.cancelarHoras;
  return { ...reglas, valeDesde };
}

/**
 * Los minutos que espera una compra en línea, con la fila de `reglasDinero` bloqueada para compartir (spec 3b §10: el
 * lugar apartado nunca dura más que la compra). El orden es el de `guardarCobroEnLinea`: primero `reglasReservas`, luego
 * `reglasDinero`. Import tardío: `@/lib/dinero/reglas` importa `deepFreeze` de este archivo.
 */
async function minutosCobroVigentes(tx: Tx): Promise<number> {
  const { DEFAULT_REGLAS_DINERO, REGLAS_DINERO_KEY, reglasDineroDe } = await import('@/lib/dinero/reglas');
  const [row] = await tx.select({ value: setting.value }).from(setting).where(eq(setting.key, REGLAS_DINERO_KEY)).for('share');
  return (row ? reglasDineroDe(row.value) : DEFAULT_REGLAS_DINERO).enLinea.minutosCobro;
}

/**
 * El único que escribe `reglasReservas` (Políticas y «cuántos días ven» del horario). Pone la fila si no hay, la
 * bloquea hasta el fin de la transacción (cada guardado escribe el objeto entero: sin el candado, dos a la vez se
 * borrarían su cambio), le pasa a `cambiar` lo guardado y escribe lo que devuelve sobre eso, validado todo junto.
 * `cambiar` revisa la marca (puede lanzar) y devuelve null si no hay nada que cambiar. Lo roto de la fila se arregla
 * con el valor de arranque que ya se estaba usando. Un cambio programado que ya llegó se quita (`sinLoQueYaVale`).
 */
export async function guardarReglasTx(
  tx: Tx,
  por: string | null,
  now: Date,
  cambiar: (antes: BookingRules) => Partial<BookingRules> | null | Promise<Partial<BookingRules> | null>,
): Promise<{ antes: BookingRules; despues: BookingRules; cambio: boolean }> {
  await tx.insert(setting).values({ key: BOOKING_RULES_KEY, value: DEFAULT_BOOKING_RULES }).onConflictDoNothing({ target: setting.key });
  const [row] = await tx.select({ value: setting.value }).from(setting).where(eq(setting.key, BOOKING_RULES_KEY)).for('update');
  const antes = sinLoQueYaVale(reglasDe(row.value), studioDate(now));
  const parte = await cambiar(structuredClone(antes));
  // Sin fila y sin cambio, la fila queda puesta con las de arranque (el insert de arriba) aunque diga `cambio: false`.
  // No importa: son los mismos valores que ya se leían sin fila, y así el candado siempre tiene qué bloquear.
  if (!parte) return { antes, despues: antes, cambio: false };
  const r = bookingRulesSchema.safeParse({ ...antes, ...parte });
  if (!r.success) throw new UserFacingError('Revisa los datos.');
  // Spec 3b §10: el lugar apartado nunca dura más que la compra. Solo si cambia: otra regla no choca con lo ya guardado.
  // La clave es provisional hasta el dibujo de los ajustes (decisión 4, huecos H9 y H10).
  if (r.data.minutosApartado !== antes.minutosApartado && r.data.minutosApartado > (await minutosCobroVigentes(tx))) {
    throw new UserFacingError('minutos', 'minutosApartado');
  }
  await tx
    .update(setting)
    .set({ value: r.data, version: sql`${setting.version} + 1`, updatedBy: por, updatedAt: now })
    .where(eq(setting.key, BOOKING_RULES_KEY));
  return { antes, despues: r.data, cambio: true };
}

/** Guarda las reglas de arranque si todavía no hay ninguna. Devuelve true si las puso. */
export async function seedBookingRules(db: DbOrTx): Promise<boolean> {
  const rows = await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: DEFAULT_BOOKING_RULES }).onConflictDoNothing().returning({ key: setting.key });
  return rows.length > 0;
}
