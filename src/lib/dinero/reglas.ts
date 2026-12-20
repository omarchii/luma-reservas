import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '@/db';
import { CAJA_METHODS, setting } from '@/db/schema';
import { deepFreeze } from '@/lib/booking/rules';
import { MODOS_IVA } from './iva';

/*
 * Los ajustes del dinero (spec del dinero §13): una fila propia en `setting`, como `reglasReservas`, con sus valores de
 * arranque. No va en SETTING_SCHEMAS: no es de «Datos del estudio» ni se publica (tests/pg/concurrency.pg.test.ts:66).
 * En el 3a solo se leen; su pantalla llega con el paquete que use cada uno. Agregar un ajuste = un campo aquí con su valor
 * de arranque: lo ya guardado lo toma sin migrar. Cambiar un ajuste nunca cambia un recibo ya emitido ni una venta ya
 * abierta: los dos guardan su copia.
 */

export const REGLAS_DINERO_KEY = 'reglasDinero';

const int = (min: number, max: number, start: number) => z.number().int().min(min).max(max).default(start);
/** Un número, o vacío (`null`) para «no aplica»; arranca vacío. */
const intOVacio = (min: number, max: number) => z.number().int().min(min).max(max).nullable().default(null);
/** Texto corto sin el carácter nulo (Postgres no lo acepta en jsonb). */
const texto = (min: number, max: number, start: string) =>
  z.string().trim().min(min).max(max).refine((v) => !v.includes('\u0000')).default(start);
/** El prefijo de un folio: 1 a 6 de letras sin acento, números y guion, con al menos una letra o cifra; se guarda en mayúsculas. */
const prefijo = (start: string) =>
  z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^(?=.*[A-Z0-9])[A-Z0-9-]{1,6}$/)
    .default(start);
const sinRepetir = (xs: readonly string[]) => new Set(xs).size === xs.length;
/** El RFC de una persona moral (12) o física (13); vacío si el estudio no lo pone en el recibo. */
const RFC = /^(?:[A-ZÑ&]{3,4}\d{6}[A-Z\d]{3})?$/;

/**
 * Las formas en línea que el 3b puede ofrecer si `capacidades()` del conductor las trae (spec §13). Propuesta del plan del
 * 3a: en el 3a nadie las lee y el 3b las fija.
 */
export const FORMAS_EN_LINEA = ['tarjeta', 'apple_pay', 'google_pay', 'spei'] as const;
export type FormaEnLinea = (typeof FORMAS_EN_LINEA)[number];

/* Los grupos, cada uno con sus campos. Aparte, para que `reglasDineroDe` pueda leerlos campo por campo. */

/** El IVA del recibo (spec §10, M2): solo se enseña; el precio no cambia. */
const ivaSchema = z.object({ modo: z.enum(MODOS_IVA).default('incluido'), tasa: int(0, 100, 16) });
const reciboSchema = z.object({
  /** «L-0042» los pagos, «D-0007» las devoluciones (spec §10). */
  prefijoPagos: prefijo('L-'),
  prefijoDevoluciones: prefijo('D-'),
  /** El nombre del estudio en el recibo: no hay otro ajuste con él (decisión 3 del plan del 3a). La dirección sale de «Dirección». */
  nombre: texto(1, 80, 'LÜMA Pilates'),
  razonSocial: texto(0, 150, ''),
  rfc: z.string().trim().toUpperCase().regex(RFC).default(''),
});
const cajaSchema = z.object({
  /** Las formas de caja que se ofrecen (3c). Una que se quita sigue saliendo en el corte si tiene movimientos (M10). */
  formas: z
    .array(z.enum(CAJA_METHODS))
    .min(1)
    .refine(sinRepetir)
    .transform((fs) => CAJA_METHODS.filter((m) => fs.includes(m)))
    .default(() => [...CAJA_METHODS]),
  /** Qué terminal (caja y corte, 3c y 3d). */
  nombreTerminal: texto(0, 40, ''),
});
const enLineaSchema = z.object({
  /**
   * «Cobrar en línea» (spec 3b §10): arranca apagado y no se enciende sin una pasarela con llaves reales
   * (`puedeEncenderCobros`). Apagado, nada de la compra se pinta y las compras abiertas terminan solas.
   */
  activo: z.boolean().default(false),
  formas: z.array(z.enum(FORMAS_EN_LINEA)).refine(sinRepetir).default(() => []),
  /** Cuánto espera una compra en línea; perder el lugar apartado no la cierra (spec 3b §5 y §10: de 15 a 60). */
  minutosCobro: int(15, 60, 30),
});
const GRUPOS: Record<string, z.ZodObject | undefined> = { iva: ivaSchema, recibo: reciboSchema, caja: cajaSchema, enLinea: enLineaSchema };

export const reglasDineroSchema = z.object({
  iva: ivaSchema.prefault({}),
  recibo: reciboSchema.prefault({}),
  caja: cajaSchema.prefault({}),
  enLinea: enLineaSchema.prefault({}),
  /** Cuánto dura un link de pago (3f). */
  linkHoras: int(1, 720, 48),
  /** Cuánto aparta el lugar un SPEI (3f); vacío = no aparta. */
  speiApartaMinutos: intOVacio(1, 1440),
  /** Plazo para activar un regalo (3e); vacío = sin plazo. */
  regaloDiasParaActivar: intOVacio(1, 3650),
});

export type ReglasDinero = z.output<typeof reglasDineroSchema>;

/** Las de arranque. Congeladas: nadie las cambia por accidente; `getReglasDinero` entrega una copia. */
export const DEFAULT_REGLAS_DINERO: ReglasDinero = deepFreeze(reglasDineroSchema.parse({}));

/**
 * Lo guardado en `reglasDinero`, ya leído. Si un campo no pasa su esquema, solo ese toma su valor de arranque y los demás
 * se quedan como los dejó el estudio (como `reglasDe`); dentro de un grupo, también campo por campo: un RFC roto no borra
 * el nombre ni la razón social. Lo guardado que ni siquiera es un objeto: las de arranque.
 */
export function reglasDineroDe(value: unknown): ReglasDinero {
  const parsed = reglasDineroSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  const guardado = esObjeto(value) ? value : {};
  const out: Record<string, unknown> = {};
  const malos: string[] = [];
  const arranque = DEFAULT_REGLAS_DINERO as unknown as Record<string, unknown>;
  for (const [k, campo] of Object.entries(reglasDineroSchema.shape)) {
    const r = campo.safeParse(guardado[k]);
    if (r.success) out[k] = r.data;
    else if (GRUPOS[k] && esObjeto(guardado[k])) out[k] = grupoDe(GRUPOS[k], guardado[k], arranque[k] as Record<string, unknown>, k, malos);
    else {
      malos.push(k);
      out[k] = structuredClone(arranque[k]);
    }
  }
  console.error('[dinero] ajustes guardados que no pasan su esquema; esos toman su valor de arranque', malos.length > 0 ? malos : 'no es un objeto');
  return out as ReglasDinero;
}

const esObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Un grupo guardado, campo por campo: el que no pasa toma su valor de arranque y se anota en `malos`. */
function grupoDe(grupo: z.ZodObject, guardado: Record<string, unknown>, arranque: Record<string, unknown>, nombre: string, malos: string[]) {
  const out: Record<string, unknown> = {};
  for (const [k, campo] of Object.entries(grupo.shape)) {
    const r = (campo as z.ZodType).safeParse(guardado[k]);
    if (r.success) out[k] = r.data;
    else {
      malos.push(`${nombre}.${k}`);
      out[k] = structuredClone(arranque[k]);
    }
  }
  return out;
}

/** Los ajustes vigentes. Sin fila, los de arranque (una copia). */
export async function getReglasDinero(db: DbOrTx): Promise<ReglasDinero> {
  const [row] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, REGLAS_DINERO_KEY));
  if (!row) return structuredClone(DEFAULT_REGLAS_DINERO);
  return reglasDineroDe(row.value);
}
