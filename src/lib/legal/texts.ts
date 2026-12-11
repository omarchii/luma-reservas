import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '@/db';
import { setting } from '@/db/schema';
import { MAX_FONDOS, fondoSchema } from './fondos';
import { LEGAL_TEXTS_START } from './seed';

/*
 * Términos y condiciones, Aviso de privacidad y el permiso de salud: un ajuste que el estudio edita desde su panel
 * (la pantalla llega con el panel). Sigue el patrón de `reglasReservas` (src/lib/booking/rules.ts): fila propia en
 * `setting`, fuera de SETTING_SCHEMAS (no es de «Datos del estudio» ni se publica en la web).
 */

const line = (max: number) => z.string().trim().min(1).max(max);

export const legalBlockSchema = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('parrafo'), texto: line(2000) }),
  z.object({ tipo: z.literal('lista'), titulo: z.string().trim().max(120).default(''), items: z.array(line(400)).min(1).max(30) }),
  /** Aquí la página pone «LÜMA Pilates», el correo, el WhatsApp y la ciudad de «Datos del estudio». */
  z.object({ tipo: z.literal('contacto') }),
]);

export const legalDocumentSchema = z.object({
  /** Día de Cancún de la última versión ("2026-10-31"): sale como «Última actualización». */
  actualizado: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  intro: line(2000),
  secciones: z.array(z.object({ titulo: line(120), bloques: z.array(legalBlockSchema).min(1).max(20) })).min(1).max(30),
});

/** Términos puede ir sin párrafo de entrada (D-62): vacío, la página y la web no lo pintan. Privacidad siempre lleva el suyo. */
export const terminosSchema = legalDocumentSchema.extend({ intro: z.string().trim().max(2000) });

export const legalTextsSchema = z.object({
  /**
   * La versión de Términos y Privacidad que la alumna acepta junta en Tus datos (`student.terms_version`). Quien
   * edite cualquiera de los dos textos la cambia.
   */
  version: line(40),
  terminos: terminosSchema,
  privacidad: legalDocumentSchema,
  /**
   * El permiso de Conócete y Tu salud. Su versión se guarda con el permiso de Tu salud y cambia cuando cambia el
   * texto. **Provisional: falta que lo revise un abogado** (spec, sección 11).
   */
  permisoSalud: z.object({ version: line(40), texto: line(600) }),
  /** Los cambios de fondo de Términos y Privacidad, del más viejo al más nuevo (bloque 6). Hasta `MAX_FONDOS`. */
  fondos: z.array(fondoSchema).max(MAX_FONDOS).default([]),
  /**
   * El contenido de cada documento en su último cambio de fondo (o antes de su primer guardado): contra esto se cuentan
   * las partes que cambiaron. No sale de Ajustes ni de la web.
   */
  bases: z
    .object({ terminos: terminosSchema.pick({ intro: true, secciones: true }).optional(), privacidad: legalDocumentSchema.pick({ intro: true, secciones: true }).optional() })
    .default({}),
});

export type LegalBlock = z.output<typeof legalBlockSchema>;
export type LegalDocument = z.output<typeof legalDocumentSchema>;
export type LegalTexts = z.output<typeof legalTextsSchema>;

export const LEGAL_TEXTS_KEY = 'textosLegales';

/** Los de arranque: los de la web y el permiso de hoy. */
export const DEFAULT_LEGAL_TEXTS: LegalTexts = legalTextsSchema.parse(LEGAL_TEXTS_START);

/** Lo guardado en `textosLegales`, ya leído. Si no pasa el esquema, valen los de arranque (una copia). */
export function textosDe(value: unknown): LegalTexts {
  const parsed = legalTextsSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  // Solo dónde falla, no el texto.
  console.error('[textos legales] lo guardado no pasa su esquema; se usan los de arranque', parsed.error.issues.map((i) => i.path.join('.')));
  return structuredClone(DEFAULT_LEGAL_TEXTS);
}

/** Los vigentes. Sin fila, o con una que no pasa el esquema, valen los de arranque (una copia). */
export async function getLegalTexts(db: DbOrTx): Promise<LegalTexts> {
  const [row] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, LEGAL_TEXTS_KEY));
  if (!row) return structuredClone(DEFAULT_LEGAL_TEXTS);
  return textosDe(row.value);
}

/** Guarda los de arranque si todavía no hay. Devuelve true si los puso. */
export async function seedLegalTexts(db: DbOrTx): Promise<boolean> {
  const rows = await db.insert(setting).values({ key: LEGAL_TEXTS_KEY, value: DEFAULT_LEGAL_TEXTS }).onConflictDoNothing().returning({ key: setting.key });
  return rows.length > 0;
}
