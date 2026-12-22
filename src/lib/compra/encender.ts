import { eq, sql } from 'drizzle-orm';
import type { Db, DbOrTx, Tx } from '@/db';
import { setting } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { inBookingTx } from '@/lib/booking/core';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES, reglasDe } from '@/lib/booking/rules';
import {
  DEFAULT_REGLAS_DINERO,
  FORMAS_EN_LINEA,
  REGLAS_DINERO_KEY,
  getReglasDinero,
  reglasDineroDe,
  reglasDineroSchema,
  type FormaEnLinea,
  type ReglasDinero,
} from '@/lib/dinero/reglas';
import { puede, type Equipo } from '@/lib/equipo/acceso';
import { UserFacingError } from '@/lib/errors';
import { conductorParaCobrar } from '@/lib/pagos/conductores';
import type { Capacidades, Conductor } from '@/lib/pagos/tipos';

/*
 * «Cobrar en línea» (spec 3b §10 y §2; decisiones 4 y 6 del plan del 3b): cuándo se puede encender, guardarlo y lo que
 * preguntan las pantallas. Los errores salen como clave (`MotivoNoEnciende`); su texto es del dibujo de los ajustes (H9 y
 * H10). No revisa el 3d: los reembolsos del 30 van por el panel de la pasarela (decisión 2, pregunta 1).
 */

type Env = Record<string, string | undefined>;

export type MotivoNoEnciende = 'sin_pasarela' | 'llaves_de_prueba' | 'sin_formas' | 'minutos';

/** Las formas que ofrece la pasarela: la tarjeta siempre; las demás, si `capacidades()` las trae. */
export function formasDe(c: Capacidades): FormaEnLinea[] {
  return FORMAS_EN_LINEA.filter((f) => f === 'tarjeta' || (f === 'apple_pay' && c.applePay) || (f === 'google_pay' && c.googlePay) || (f === 'spei' && c.spei));
}

/**
 * Lo que la pasarela sola deja o no deja (sin pasarela; llaves de prueba en producción). La usan `puedeEncenderCobros` al
 * encender y `cobrarEnLineaActivo` cada vez que se pregunta: la misma revisión en los dos.
 */
function motivoDePasarela(conductor: Conductor | null, produccion: boolean): 'sin_pasarela' | 'llaves_de_prueba' | null {
  if (!conductor) return 'sin_pasarela';
  if (produccion && conductor.capacidades().modo === 'prueba') return 'llaves_de_prueba';
  return null;
}

/**
 * Si se puede encender, null; si no, por qué, en este orden: sin pasarela, llaves de prueba en producción, sin formas (o
 * con una que la pasarela no ofrece), el lugar más largo que la compra.
 */
export function puedeEncenderCobros(input: {
  conductor: Conductor | null;
  produccion: boolean;
  formas: readonly string[];
  minutosApartado: number;
  minutosCobro: number;
}): MotivoNoEnciende | null {
  const pasarela = motivoDePasarela(input.conductor, input.produccion);
  if (pasarela || !input.conductor) return pasarela ?? 'sin_pasarela';
  const ofrece: readonly string[] = formasDe(input.conductor.capacidades());
  if (input.formas.length === 0 || input.formas.some((f) => !ofrece.includes(f))) return 'sin_formas';
  if (input.minutosApartado > input.minutosCobro) return 'minutos';
  return null;
}

/** El conductor de cobro, o null si no hay pasarela o sus variables están mal (eso ya lo dice `checkEnv` al arrancar). */
export function conductorSeguro(db: DbOrTx, env: Env): Conductor | null {
  try {
    return conductorParaCobrar(db, env);
  } catch (err) {
    console.error('[compra] la pasarela no se pudo armar', err instanceof Error ? err.message : err);
    return null;
  }
}

/** Pone la fila si no hay y la bloquea hasta el fin de la transacción (cada guardado escribe el objeto entero). También la usa Ajustes › Cobros y recibos (`caja/ajustes.ts`), que escribe la misma fila. */
export async function filaBloqueada(tx: Tx, key: string, arranque: unknown): Promise<unknown> {
  await tx.insert(setting).values({ key, value: arranque }).onConflictDoNothing({ target: setting.key });
  const [row] = await tx.select({ value: setting.value }).from(setting).where(eq(setting.key, key)).for('update');
  return row.value;
}

type EnLinea = ReglasDinero['enLinea'];

/** Lo mismo guardado: las formas son un juego, el orden no cuenta (otro orden no es un cambio ni deja renglón). */
function mismoEnLinea(a: EnLinea, b: EnLinea): boolean {
  const juego = (fs: readonly string[]) => [...fs].sort().join(',');
  return a.activo === b.activo && a.minutosCobro === b.minutosCobro && juego(a.formas) === juego(b.formas);
}

/** Frases de bitácora provisionales (decisión 4): las revisa Fable con su pantalla (H10). */
function resumen(antes: boolean, despues: boolean): string {
  if (!antes && despues) return 'Encendió el cobro en línea';
  if (antes && !despues) return 'Apagó el cobro en línea';
  return 'Cambió el cobro en línea';
}

/**
 * Pide `politicas.editar`. Guarda `enLinea` entero. Encender pasa por `puedeEncenderCobros`. Apagar es el interruptor de
 * emergencia (spec 3b §10: quita los botones al momento): siempre se puede y los minutos se revisan solo si `minutosCobro`
 * cambia (como `guardarReglasTx`), para que lo ya guardado al revés no impida apagar. Bloquea primero `reglasReservas` y luego
 * `reglasDinero`, el mismo orden que `guardarReglasTx`: dos guardados a la vez se esperan y no se cruzan. Guardar lo mismo
 * no escribe. Lanza UserFacingError con la clave como mensaje provisional (decisión 4).
 */
export async function guardarCobroEnLinea(
  db: Db,
  e: Equipo,
  input: { activo: boolean; formas: FormaEnLinea[]; minutosCobro: number },
  now: Date,
  opts: { env?: Env } = {},
): Promise<void> {
  puede(e, 'politicas.editar');
  const parsed = reglasDineroSchema.shape.enLinea.safeParse(input);
  if (!parsed.success || typeof input?.activo !== 'boolean') throw new UserFacingError('Revisa los datos.');
  const nuevo = parsed.data;
  await inBookingTx(db, (tx) => guardarCobroEnLineaTx(tx, e, () => nuevo, now, opts.env ?? process.env));
}

/**
 * Lo mismo que `guardarCobroEnLinea`, dentro de una transacción: `cambiar` recibe lo guardado ya bajo el candado de la fila
 * y devuelve lo que se guarda. Así quien cambia un campo (las formas, los minutos) lo mezcla con lo de ahora y no con lo que
 * leyó antes: no vuelve a encender lo que otra persona apagó mientras tanto (revisión de H9). La bitácora sale de comparar
 * lo de antes y lo nuevo bajo el candado: dice «Encendió» o «Apagó» solo si el interruptor cambió.
 */
export async function guardarCobroEnLineaTx(
  tx: Tx,
  e: Equipo,
  cambiar: (antes: EnLinea) => EnLinea,
  now: Date,
  env: Env,
): Promise<{ antes: EnLinea; despues: EnLinea; cambio: boolean }> {
  puede(e, 'politicas.editar');
  const reservas = reglasDe(await filaBloqueada(tx, BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES));
  const antes = reglasDineroDe(await filaBloqueada(tx, REGLAS_DINERO_KEY, DEFAULT_REGLAS_DINERO));
  const parsed = reglasDineroSchema.shape.enLinea.safeParse(cambiar(structuredClone(antes.enLinea)));
  if (!parsed.success) throw new UserFacingError('Revisa los datos.');
  const nuevo = parsed.data;
  if (nuevo.activo) {
    const motivo = puedeEncenderCobros({
      conductor: conductorSeguro(tx, env),
      produccion: env.NODE_ENV === 'production',
      formas: nuevo.formas,
      minutosApartado: reservas.minutosApartado,
      minutosCobro: nuevo.minutosCobro,
    });
    if (motivo) throw new UserFacingError(motivo, motivo === 'minutos' ? 'minutosCobro' : undefined);
  } else if (nuevo.minutosCobro !== antes.enLinea.minutosCobro && reservas.minutosApartado > nuevo.minutosCobro) {
    throw new UserFacingError('minutos', 'minutosCobro');
  }
  if (mismoEnLinea(antes.enLinea, nuevo)) return { antes: antes.enLinea, despues: antes.enLinea, cambio: false };
  const despues: ReglasDinero = { ...antes, enLinea: nuevo };
  await tx.update(setting).set({ value: despues, version: sql`${setting.version} + 1`, updatedBy: e.id, updatedAt: now }).where(eq(setting.key, REGLAS_DINERO_KEY));
  await logAudit(tx, { actorId: e.id, action: 'politicas.cobro_en_linea', entity: 'politica', entityId: 'cobroEnLinea', summary: resumen(antes.enLinea.activo, nuevo.activo) });
  return { antes: antes.enLinea, despues: nuevo, cambio: true };
}

/**
 * Lo que las pantallas (y `empezarCompra`) preguntan: encendido y con una pasarela que hoy pasaría al encender. Apagado,
 * nada de la compra se pinta (spec 3b §2). Se revisa la pasarela otra vez, con `motivoDePasarela`, porque las variables
 * pueden cambiar después de encender (decisión 6 y «Dinero: nunca suponer»): si en producción quedan llaves de prueba
 * (`CONEKTA_MODO=prueba`, o el simulado con su permiso), los cobros serían de mentira y se deja de vender. Nunca lanza por
 * la pasarela: mal configurada, da false.
 */
export async function cobrarEnLineaActivo(db: DbOrTx, opts: { env?: Env } = {}): Promise<boolean> {
  const { enLinea } = await getReglasDinero(db);
  if (!enLinea.activo) return false;
  const env = opts.env ?? process.env;
  return motivoDePasarela(conductorSeguro(db, env), env.NODE_ENV === 'production') === null;
}
