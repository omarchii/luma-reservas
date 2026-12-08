import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '@/db';
import { setting } from '@/db/schema';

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
  /** Días de pausa por paquete. */
  pausaDiasMax: int(1, 90, 15),
  /** El recordatorio de la clase sale estas horas antes. */
  recordatorioHoras: int(1, 48, 3),
  /** «Tu paquete vence» sale estos días antes. */
  venceAvisoDias: int(1, 30, 5),
  /** «Te quedan pocas clases» sale al llegar a este saldo. */
  pocasClases: int(1, 10, 2),
  /** Metas de Tu camino. Se guardan de menor a mayor y sin repetir. */
  metas: z
    .array(z.number().int().positive())
    .min(1)
    .max(12)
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
});

export type BookingRules = z.output<typeof bookingRulesSchema>;

export const BOOKING_RULES_KEY = 'reglasReservas';

function deepFreeze<T extends object>(o: T): T {
  for (const v of Object.values(o)) if (v && typeof v === 'object') deepFreeze(v);
  Object.freeze(o);
  return o;
}

/** Las reglas de arranque. Congeladas: nadie las puede cambiar por accidente; `getBookingRules` entrega una copia. */
export const DEFAULT_BOOKING_RULES: BookingRules = deepFreeze(bookingRulesSchema.parse({}));

/**
 * Las reglas vigentes. Sin fila, valen las de arranque (una copia). Si un campo guardado no pasa el esquema, solo ese
 * toma su valor de arranque y los demás se quedan como los dejó el estudio (casos de Fable del panel, 21: una ventana de
 * salud en 0 no se abre a 2 porque otra regla venga rota). Lo guardado que ni siquiera es un objeto: todas las de arranque.
 */
export async function getBookingRules(db: DbOrTx): Promise<BookingRules> {
  const [row] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, BOOKING_RULES_KEY));
  if (!row) return structuredClone(DEFAULT_BOOKING_RULES);
  const parsed = bookingRulesSchema.safeParse(row.value);
  if (parsed.success) return parsed.data;
  const v = row.value;
  const guardado = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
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

/** Guarda las reglas de arranque si todavía no hay ninguna. Devuelve true si las puso. */
export async function seedBookingRules(db: DbOrTx): Promise<boolean> {
  const rows = await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: DEFAULT_BOOKING_RULES }).onConflictDoNothing().returning({ key: setting.key });
  return rows.length > 0;
}
