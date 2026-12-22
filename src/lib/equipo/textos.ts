import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx, Tx } from '@/db';
import { setting } from '@/db/schema';
import { CambioMientrasError, marcaDe } from '@/lib/ajustes/marca';
import { conPermisoDeSalud } from '@/lib/alumna/health';
import { logAudit } from '@/lib/audit';
import { kickDelivery } from '@/lib/avisos/empujon';
import { inBookingTx } from '@/lib/booking/core';
import { notices } from '@/lib/booking/notices';
import { studioDate } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { MAX_FONDOS, formaDelCambio, partesQueCambiaron, siguienteVersion } from '@/lib/legal/fondos';
import { DEFAULT_LEGAL_TEXTS, LEGAL_TEXTS_KEY, getLegalTexts, legalDocumentSchema, legalTextsSchema, terminosSchema, textosDe, type LegalDocument, type LegalTexts } from '@/lib/legal/texts';
import { puede, type Equipo } from './acceso';

/*
 * Ajustes › Textos legales (dibujo del bloque 3, p11 y p12; plan de la 2b, rama 2, decisión 6). Se guarda por documento
 * con su marca (la de su contenido). «Solo corregí algo» cambia el texto y su fecha; «Es un cambio de fondo» además sube
 * la versión. En Términos y Privacidad guarda qué partes cambiaron y desde cuándo, y la alumna lo acepta al entrar
 * (bloque 6, `src/lib/alumna/textos-pendientes.ts`); en el permiso de salud, deja `textos_cambiaron` en la campana de
 * quien lo dio. Leer y guardar piden `textos.editar`.
 */

export const DOCUMENTOS = ['terminos', 'privacidad', 'permisoSalud'] as const;
export type Documento = (typeof DOCUMENTOS)[number];
export const TITULO_DOCUMENTO: Readonly<Record<Documento, string>> = { terminos: 'Términos y condiciones', privacidad: 'Aviso de privacidad', permisoSalud: 'Permiso de salud' };
const CON_ARTICULO: Readonly<Record<Documento, string>> = { terminos: 'los Términos y condiciones', privacidad: 'el Aviso de privacidad', permisoSalud: 'el permiso de salud' };
const REVISA = 'Revisa los datos.';

export type TextoAjuste =
  | { documento: 'terminos' | 'privacidad'; titulo: string; version: string; actualizado: string; intro: string; secciones: LegalDocument['secciones']; marca: string }
  | { documento: 'permisoSalud'; titulo: string; version: string; texto: string; marca: string };
export type LecturaTextos = { documentos: TextoAjuste[] };
export type TextoGuardado = {
  texto: TextoAjuste;
  /** false: llegó el mismo texto que ya tenía; no se escribió nada. */
  cambio: boolean;
  /**
   * A cuántas alumnas les llegó el aviso en la campana (solo un cambio de fondo del permiso de salud; 0 si ya lo tenían
   * de hoy). Términos y Privacidad: siempre 0.
   */
  avisadas: number;
};

/** Lo que cuenta la marca y lo que compara «¿cambió algo?»: el contenido, sin fecha ni versión. */
const contenidoDe = (t: LegalTexts, d: Documento) => (d === 'permisoSalud' ? { texto: t.permisoSalud.texto } : { intro: t[d].intro, secciones: t[d].secciones });

function ajusteDe(t: LegalTexts, d: Documento): TextoAjuste {
  const marca = marcaDe(contenidoDe(t, d));
  if (d === 'permisoSalud') return { documento: d, titulo: TITULO_DOCUMENTO[d], version: t.permisoSalud.version, texto: t.permisoSalud.texto, marca };
  return { documento: d, titulo: TITULO_DOCUMENTO[d], version: t.version, actualizado: t[d].actualizado, intro: t[d].intro, secciones: t[d].secciones, marca };
}

export async function leerTextos(db: DbOrTx, e: Equipo): Promise<LecturaTextos> {
  puede(e, 'textos.editar');
  const t = await getLegalTexts(db);
  return { documentos: DOCUMENTOS.map((d) => ajusteDe(t, d)) };
}

const comun = { tipo: z.enum(['correccion', 'fondo']), marca: z.string().min(1).max(200) };
const documentoSinFecha = legalDocumentSchema.omit({ actualizado: true });
export const guardarTextoSchema = z.discriminatedUnion('documento', [
  z.object({ documento: z.literal('terminos'), contenido: terminosSchema.omit({ actualizado: true }), ...comun }),
  z.object({ documento: z.literal('privacidad'), contenido: documentoSinFecha, ...comun }),
  z.object({ documento: z.literal('permisoSalud'), contenido: legalTextsSchema.shape.permisoSalud.pick({ texto: true }), ...comun }),
]);
export type GuardarTexto = z.input<typeof guardarTextoSchema>;

/** Los esquemas de `texts.ts` no traen mensajes: aquí, el de la hoja según dónde falla. */
function mensajeDe(p: z.core.$ZodIssue): string {
  const camino = p.path.map(String);
  const ultimo = camino.at(-1);
  if (p.code === 'too_small' && p.origin === 'string') {
    if (ultimo === 'intro') return 'Escribe la introducción.';
    if (ultimo === 'titulo') return 'Cada sección lleva su título.';
    if (camino.includes('items')) return 'Hay un punto de la lista vacío.';
    if (camino.join('.') === 'contenido.texto') return 'Escribe el texto del permiso.';
    if (ultimo === 'texto') return 'Hay un párrafo vacío.';
  }
  if (p.code === 'too_big' && p.origin === 'string') return `Es muy largo: van hasta ${p.maximum} letras.`;
  if (p.code === 'too_small' && p.origin === 'array') {
    if (ultimo === 'secciones') return 'Lleva al menos una sección.';
    if (ultimo === 'bloques') return 'Cada sección lleva al menos un párrafo o una lista.';
    if (ultimo === 'items') return 'Cada lista lleva al menos un punto.';
  }
  if (p.code === 'too_big' && p.origin === 'array') {
    if (ultimo === 'secciones') return 'Van hasta 30 secciones.';
    if (ultimo === 'bloques') return 'Una sección lleva hasta 20 párrafos o listas.';
    if (ultimo === 'items') return 'Una lista lleva hasta 30 puntos.';
  }
  return REVISA;
}

/** Postgres no guarda el carácter nulo en un jsonb: saldría «Algo salió mal» en vez de «Revisa los datos.». */
const tieneNulo = (v: unknown): boolean =>
  typeof v === 'string' ? v.includes('\u0000') : Array.isArray(v) ? v.some(tieneNulo) : v !== null && typeof v === 'object' ? Object.values(v).some(tieneNulo) : false;

function entrada(raw: unknown): z.output<typeof guardarTextoSchema> {
  const r = guardarTextoSchema.safeParse(raw);
  if (!r.success) {
    const p = r.error.issues[0];
    throw new UserFacingError(p ? mensajeDe(p) : REVISA, p && p.path.length ? p.path.map(String).join('.') : undefined);
  }
  if (tieneNulo(r.data.contenido)) throw new UserFacingError(REVISA, 'contenido');
  return r.data;
}

/**
 * El aviso de un cambio de fondo del permiso de salud en la campana, a las activas con el permiso dado y sin retirar,
 * en una sola consulta. Entra sin entregar (R23): la vuelta de envíos lo manda al celular, sin correo. Devuelve a cuántas
 * les llegó (0 si ya lo tenían). Términos y Privacidad no avisan: se aceptan al entrar (bloque 6).
 */
async function avisarEnLaCampana(tx: Tx, version: string, now: Date): Promise<number> {
  const n = notices.textosCambiaron(version);
  const quienes = conPermisoDeSalud(sql`s.id`);
  const hora = now.toISOString();
  const r = await tx.execute(sql`
    insert into student_notification (student_id, kind, title, body, href, dedupe_key, created_at)
    select s.id, ${n.kind}::text, ${n.title}::text, ${n.body}::text, ${n.href}::text, ${n.dedupeKey}::text, ${hora}::timestamptz
    from student s
    where s.active and ${quienes}
    on conflict (student_id, dedupe_key) do nothing
    returning student_id`);
  if (r.rows.length > 0) kickDelivery();
  return r.rows.length;
}

/**
 * Guarda un documento. `correccion`: el texto y su fecha. `fondo`: además la versión. Términos y Privacidad comparten la
 * suya (el día de Cancún, o `AAAA-MM-DD.2`, `.3`… si ya hubo otro ese día) y guardan el cambio en `fondos` con sus partes;
 * el permiso de salud, la suya (una por día) y el aviso en la campana. El mismo contenido que ya tenía no escribe nada,
 * salvo «de fondo» cuando hubo una corrección desde el último cambio de fondo (revisión P3-M3: se guardó como corrección
 * y era de fondo), y así se puede subir la versión sin tocar el texto. En Términos y Privacidad, «de fondo» no escribe si
 * el texto es igual a la base de su último cambio de fondo (o, si nunca tuvo uno, al de arranque sin tocar); en el
 * permiso de salud, si su versión ya es de hoy.
 */
export async function guardarTexto(db: Db, e: Equipo, raw: GuardarTexto, now: Date): Promise<TextoGuardado> {
  puede(e, 'textos.editar');
  const d = entrada(raw);
  return inBookingTx(db, async (tx) => {
    await tx.insert(setting).values({ key: LEGAL_TEXTS_KEY, value: DEFAULT_LEGAL_TEXTS }).onConflictDoNothing({ target: setting.key });
    const [row] = await tx.select({ value: setting.value }).from(setting).where(eq(setting.key, LEGAL_TEXTS_KEY)).for('update');
    const antes = textosDe(row.value);
    const marcaAntes = marcaDe(contenidoDe(antes, d.documento));
    if (marcaAntes !== d.marca) throw new CambioMientrasError(ajusteDe(antes, d.documento));
    const hoy = studioDate(now);
    const fondo = d.tipo === 'fondo';
    // La base de las partes (Términos y Privacidad): lo que tenía en su último cambio de fondo; si aún no tiene, lo de antes.
    const base =
      d.documento === 'permisoSalud' ? null : (antes.bases[d.documento] ?? { intro: antes[d.documento].intro, secciones: antes[d.documento].secciones });
    // «El mismo texto de fondo» (revisión P3-M3): no escribe nada si ya es el de su último cambio de fondo (Términos y
    // Privacidad; una corrección en medio sí cuenta, aunque el cambio de fondo de antes sea de hoy) o, en el permiso de
    // salud, si su versión ya es de hoy.
    const yaEsDeFondo = d.documento === 'permisoSalud' ? antes.permisoSalud.version === hoy : marcaDe(base) === marcaDe(d.contenido);
    if (marcaAntes === marcaDe(d.contenido) && (!fondo || yaEsDeFondo)) return { texto: ajusteDe(antes, d.documento), cambio: false, avisadas: 0 };
    const despues: LegalTexts = structuredClone(antes);
    let partes: string[] = [];
    if (d.documento === 'permisoSalud') {
      despues.permisoSalud = { version: fondo ? hoy : antes.permisoSalud.version, texto: d.contenido.texto };
    } else if (base) {
      despues[d.documento] = { actualizado: hoy, ...d.contenido };
      despues.bases[d.documento] = base;
      if (fondo) {
        partes = partesQueCambiaron(base, d.contenido);
        despues.version = siguienteVersion(antes.version, hoy);
        // Qué más hizo (quitó partes o solo cambió su orden): la tarjeta de la alumna lo dice si no hay partes que nombrar.
        const forma = formaDelCambio(base, d.contenido);
        despues.fondos = [...antes.fondos, { documento: d.documento, version: despues.version, desde: hoy, cambiaron: partes, ...(forma ? { forma } : {}) }].slice(-MAX_FONDOS);
        despues.bases[d.documento] = { intro: d.contenido.intro, secciones: d.contenido.secciones };
      }
    }
    const ok = legalTextsSchema.safeParse(despues);
    if (!ok.success) throw new UserFacingError(REVISA);
    await tx
      .update(setting)
      .set({ value: ok.data, version: sql`${setting.version} + 1`, updatedBy: e.id, updatedAt: now })
      .where(eq(setting.key, LEGAL_TEXTS_KEY));
    const version = d.documento === 'permisoSalud' ? ok.data.permisoSalud.version : ok.data.version;
    const avisadas = fondo && d.documento === 'permisoSalud' ? await avisarEnLaCampana(tx, version, now) : 0;
    const resumen = !fondo
      ? `Corrigió ${CON_ARTICULO[d.documento]}`
      : d.documento === 'permisoSalud'
        ? `Cambió de fondo ${CON_ARTICULO[d.documento]} (versión ${version})${avisadas > 0 ? ` · se avisó a ${avisadas} ${avisadas === 1 ? 'alumna' : 'alumnas'}` : ''}`
        : `Cambió de fondo ${CON_ARTICULO[d.documento]} (versión ${version})${partes.length ? `: ${partes.join(', ')}` : ''}. Las alumnas lo aceptan al entrar.`;
    await logAudit(tx, { actorId: e.id, action: fondo ? 'textos.fondo' : 'textos.corregir', entity: 'textos', entityId: d.documento, summary: resumen.slice(0, 500) });
    return { texto: ajusteDe(ok.data, d.documento), cambio: true, avisadas };
  });
}
