import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { setting, student } from '@/db/schema';
import { inBookingTx } from '@/lib/booking/core';
import { UserFacingError } from '@/lib/errors';
import { INTRODUCCION, fondosTras } from '@/lib/legal/fondos';
import { DEFAULT_LEGAL_TEXTS, LEGAL_TEXTS_KEY, getLegalTexts, textosDe, type LegalDocument, type LegalTexts } from '@/lib/legal/texts';

/*
 * Lo que la alumna tiene que aceptar cuando Términos o Privacidad cambiaron de fondo (bloque 6, pantalla `textos6`; spec
 * del panel, sección 11). Mientras tenga algo pendiente, la app solo le enseña esa pantalla (`TEXTOS_PATH`): «Acepto» o
 * «Acepto los dos»; «Ahora no» cierra su sesión y sus clases reservadas siguen en pie. Aceptar guarda la versión vigente
 * y cuándo (`student.terms_version`, `terms_accepted_at`). Quien aún no acepta nada (le falta «¿Cómo te llamas?») no
 * tiene pendientes: Tus datos se los pide.
 */

export const TEXTOS_PATH = '/textos';
export const MIENTRAS_LO_LEIAS = 'Mientras lo leías cambiamos algo más. Vuelve a leerlo.';
const TITULO = { terminos: 'Términos y condiciones', privacidad: 'Aviso de privacidad' } as const;

export type TextoPendiente = {
  documento: 'terminos' | 'privacidad';
  titulo: string;
  /** Desde cuándo vale (su último cambio de fondo): «Vale desde el 8 de diciembre». */
  desde: string;
  /**
   * Los nombres de las partes que cambiaron (de todos sus cambios de fondo pendientes, sin repetir), solo las que siguen
   * en el texto de hoy. Puede ir vacío: un cambio de fondo que solo quitó secciones igual se acepta, y la tarjeta no
   * lista partes.
   */
  partes: string[];
  /** El texto completo de hoy, para leerlo ahí mismo. */
  texto: LegalDocument;
};
export type Pendientes = { version: string; pendientes: TextoPendiente[] };

function pendientesDe(t: LegalTexts, aceptada: string | null): TextoPendiente[] {
  if (aceptada === null) return [];
  const tras = fondosTras(t.fondos, aceptada, t.version);
  return (['terminos', 'privacidad'] as const).flatMap((documento) => {
    const suyos = tras.filter((f) => f.documento === documento);
    if (suyos.length === 0) return [];
    // Una parte que un cambio posterior quitó ya no se nombra: solo lo que puede leer (decisión b del 2026-12-08).
    const hay = new Set([...(t[documento].intro ? [INTRODUCCION] : []), ...t[documento].secciones.map((s) => s.titulo)]);
    const partes = [...new Set(suyos.flatMap((f) => f.cambiaron))].filter((p) => hay.has(p));
    return [{ documento, titulo: TITULO[documento], desde: suyos.at(-1)!.desde, partes, texto: t[documento] }];
  });
}

/** Para cada carga de la app: si la versión que aceptó no es la vigente, mira si hay algo que aceptar. */
export async function hayTextosPendientes(db: DbOrTx, aceptada: string | null): Promise<boolean> {
  if (aceptada === null) return false;
  const [row] = await db.select({ version: sql<string | null>`${setting.value}->>'version'` }).from(setting).where(eq(setting.key, LEGAL_TEXTS_KEY));
  if ((row?.version ?? DEFAULT_LEGAL_TEXTS.version) === aceptada) return false;
  return pendientesDe(await getLegalTexts(db), aceptada).length > 0;
}

export async function textosPendientes(db: DbOrTx, studentId: string): Promise<Pendientes> {
  const [s] = await db.select({ aceptoEn: student.termsAcceptedAt, version: student.termsVersion }).from(student).where(eq(student.id, studentId));
  const t = await getLegalTexts(db);
  return { version: t.version, pendientes: s?.aceptoEn ? pendientesDe(t, s.version) : [] };
}

const aceptarSchema = z.object({ version: z.string().min(1).max(40), documentos: z.array(z.enum(['terminos', 'privacidad'])).min(1).max(2) });

/**
 * «Acepto» o «Acepto los dos». Llega la versión que leyó y qué documentos vio: si mientras tanto cambió algo más, no se
 * acepta (`MIENTRAS_LO_LEIAS`) y la pantalla vuelve a leer. Sin nada pendiente (doble toque), no hace nada.
 */
export async function aceptarTextos(db: Db, studentId: string, raw: unknown, now: Date): Promise<{ aceptados: ('terminos' | 'privacidad')[] }> {
  const r = aceptarSchema.safeParse(raw);
  if (!r.success) throw new UserFacingError('Revisa los datos.');
  return inBookingTx(db, async (tx) => {
    // Quien guarda un cambio de fondo bloquea la fila (`for update`): aquí se espera a que termine y se lee lo nuevo.
    // Primero la fila del ajuste y luego la alumna; `guardarTexto` no bloquea alumnas.
    // La alumna, en `no key update` como en `core.ts`: no frena lo que solo apunta a ella, como los avisos del reloj.
    const [row] = await tx.select({ value: setting.value }).from(setting).where(eq(setting.key, LEGAL_TEXTS_KEY)).for('share');
    const t = row ? textosDe(row.value) : DEFAULT_LEGAL_TEXTS;
    const [s] = await tx.select({ aceptoEn: student.termsAcceptedAt, version: student.termsVersion }).from(student).where(eq(student.id, studentId)).for('no key update');
    const pendientes = s?.aceptoEn ? pendientesDe(t, s.version) : [];
    if (pendientes.length === 0) return { aceptados: [] };
    const vio = new Set(r.data.documentos);
    if (r.data.version !== t.version || pendientes.some((p) => !vio.has(p.documento))) throw new UserFacingError(MIENTRAS_LO_LEIAS);
    await tx.update(student).set({ termsVersion: t.version, termsAcceptedAt: now }).where(eq(student.id, studentId));
    return { aceptados: pendientes.map((p) => p.documento) };
  });
}
