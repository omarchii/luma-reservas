import { and, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { student, studentHealth } from '@/db/schema';
import { getLegalTexts } from '@/lib/legal/texts';
import { normalizePhone } from '@/lib/phone';
import { parseInput } from '@/lib/validation';

/*
 * Lo de salud de la alumna. Nada de aquí se escribe en la bitácora ni en el registro
 * del servidor (ni la consola), tampoco dentro de un error.
 */

export const healthSchema = z
  .object(
    {
      /** ¿Tiene alguna lesión o molestia? null = no contestó (distinto de «No»). */
      hasInjury: z.boolean({ error: 'Revisa los datos.' }).nullable(),
      /** Cuál. Solo cuenta con «Sí»; con «No» o sin contestar se guarda vacío. */
      injury: z.string({ error: 'Revisa los datos.' }).trim().max(500, 'Es muy largo. Usa hasta 500 letras.'),
      /** null = no contestó. */
      pregnant: z.boolean({ error: 'Revisa los datos.' }).nullable(),
      emergencyName: z.string({ error: 'Revisa los datos.' }).trim().max(80, 'Es muy largo. Usa hasta 80 letras.'),
      emergencyPhone: z
        .string({ error: 'Revisa los datos.' })
        .trim()
        .transform((v, ctx) => {
          if (!v) return '';
          const phone = /[^+\d\s().-]/.test(v) || v.length > 40 ? null : normalizePhone(v);
          if (!phone) {
            ctx.addIssue({ code: 'custom', message: 'Revisa el celular de tu contacto: le faltan o le sobran números.' });
            return z.NEVER;
          }
          return phone.display;
        }),
      /** El permiso: sin marcarlo no se guarda nada. */
      consent: z.literal(true, { error: 'Marca la casilla para guardar tus datos de salud.' }),
    },
    // Si no llega un objeto (null, un texto…), el error también va en español.
    { error: 'Revisa los datos.' },
  )
  // Con «Sí», el cuál es obligatorio (la pantalla lo pide antes; esto cuida al servidor). Corre si ningún campo tuvo
  // un error que corte (un tipo equivocado, el celular a medias o el permiso sin marcar); con uno que no corta,
  // como un texto muy largo, corre también y su error sale después del de ese campo.
  .refine((v) => v.hasInjury !== true || v.injury !== '', { path: ['injury'], message: 'Cuéntanos cuál, en pocas palabras.' })
  .transform((v) => ({ ...v, injury: v.hasInjury === true ? v.injury : '' }));

/**
 * En el alta (Conócete) lo de salud es obligatorio: lesión y embarazo se contestan siempre («No» o «Sí»), además de la
 * casilla; el contacto de emergencia puede ir vacío. La pantalla no deja seguir sin contestar; esto cuida al servidor.
 * Ya pasada el alta, Tu salud de la cuenta sigue aceptando «no contestó» (`healthSchema`).
 */
const altaHealthSchema = healthSchema
  .refine((v) => v.hasInjury !== null, { path: ['hasInjury'], message: 'Revisa los datos.' })
  .refine((v) => v.pregnant !== null, { path: ['pregnant'], message: 'Revisa los datos.' });

export type HealthInput = z.input<typeof healthSchema>;

export type Health = {
  /** Sí, No o null (no contestó). */
  hasInjury: boolean | null;
  injury: string;
  pregnant: boolean | null;
  emergencyName: string;
  emergencyPhone: string;
  /** Cuándo dio el permiso que sigue en pie. Vacío si lo retiró (y entonces lesión y embarazo también salen vacíos). */
  consentAt: Date | null;
  /**
   * Cuándo borró sus datos de salud: Tu salud dice «Borraste tus datos de salud el 20 de noviembre.» (I13). Vacío si
   * nunca los borró o si después los volvió a guardar (`saveHealth` lo deja en null). Si borró dos veces, la primera.
   */
  withdrawnAt: Date | null;
};

/**
 * Lo de salud de una alumna. **La única lectura de `student_health`**: el panel también pasa por aquí.
 * Con el permiso retirado nadie lee lesión ni embarazo, aunque quedara algo en la base (decidido por el usuario el
 * 2026-12-01); el contacto de emergencia sí se queda.
 */
export async function getHealth(db: DbOrTx, studentId: string): Promise<Health | null> {
  const [row] = await db.select().from(studentHealth).where(eq(studentHealth.studentId, studentId));
  return row ? toHealth(row) : null;
}

/** Lo mismo que `getHealth`, de varias alumnas (la lista de una clase en el panel). Las que no tienen fila no vienen. */
export async function getHealthMany(db: DbOrTx, studentIds: string[]): Promise<Map<string, Health>> {
  if (studentIds.length === 0) return new Map();
  const rows = await db.select().from(studentHealth).where(inArray(studentHealth.studentId, [...new Set(studentIds)]));
  return new Map(rows.map((r) => [r.studentId, toHealth(r)]));
}

type HealthRow = typeof studentHealth.$inferSelect;

/** Con el permiso retirado nadie lee lesión ni embarazo; el contacto de emergencia se queda (2026-12-01). */
function toHealth(row: HealthRow): Health {
  const withdrawn = row.consentWithdrawnAt !== null;
  return {
    hasInjury: withdrawn ? null : row.hasInjury,
    injury: withdrawn ? '' : row.injury,
    pregnant: withdrawn ? null : row.pregnant,
    emergencyName: row.emergencyName,
    emergencyPhone: row.emergencyPhone,
    consentAt: withdrawn ? null : row.consentAt,
    withdrawnAt: row.consentWithdrawnAt,
  };
}

/** Ya la llenó: no se le vuelve a pedir. */
async function markAsked(db: DbOrTx, studentId: string, now: Date) {
  await db
    .update(student)
    .set({ healthAskedAt: now, updatedAt: now })
    .where(and(eq(student.id, studentId), isNull(student.healthAskedAt)));
}

/**
 * Guarda lo de salud. Exige el permiso; en el alta (aún sin `healthAskedAt`), también lesión y embarazo contestados: es
 * la única manera de terminar Conócete. Si ya lo había dado con esta versión del texto y no lo retiró, conserva su
 * fecha; si no, lo da de nuevo con fecha y versión de hoy. Es un solo insert con «on conflict»: si toca «Guardar»
 * dos veces a la vez y aún no tiene fila, la segunda actualiza la de la primera en vez de chocar con la llave.
 */
export async function saveHealth(db: Db, studentId: string, raw: unknown, now: Date): Promise<void> {
  const [alumna] = await db.select({ askedAt: student.healthAskedAt }).from(student).where(eq(student.id, studentId));
  const enElAlta = !alumna || alumna.askedAt === null;
  const input = parseInput(enElAlta ? altaHealthSchema : healthSchema, raw);
  // La versión del permiso vigente (textosLegales): si el texto cambió, el permiso de antes se renueva con fecha de hoy.
  const consentVersion = (await getLegalTexts(db)).permisoSalud.version;
  const data = { hasInjury: input.hasInjury, injury: input.injury, pregnant: input.pregnant, emergencyName: input.emergencyName, emergencyPhone: input.emergencyPhone };
  // ¿El permiso guardado sigue en pie? Se lee de la fila que ya está (no de `excluded`, que es lo que llega).
  const standing = sql`${studentHealth.consentAt} is not null and ${studentHealth.consentWithdrawnAt} is null and ${studentHealth.consentVersion} = ${consentVersion}`;
  await db.transaction(async (tx) => {
    await tx
      .insert(studentHealth)
      .values({ studentId, ...data, consentAt: now, consentVersion, updatedAt: now })
      .onConflictDoUpdate({
        target: studentHealth.studentId,
        set: {
          ...data,
          consentAt: sql`case when ${standing} then ${studentHealth.consentAt} else excluded.consent_at end`,
          consentVersion,
          consentWithdrawnAt: null,
          updatedAt: now,
        },
      });
    await markAsked(tx, studentId, now);
  });
}

/**
 * Tu salud › «Borrar mis datos de salud»: lesión y embarazo quedan como «no contestó», el permiso queda retirado con
 * su fecha y el contacto de emergencia se queda. No toca `healthAskedAt`: no se le vuelve a pedir Conócete.
 * Borra siempre, aunque el permiso ya estuviera retirado; si ya lo estaba, conserva la primera fecha.
 * Devuelve false si no había fila (nunca guardó nada).
 */
export async function withdrawHealth(db: DbOrTx, studentId: string, now: Date): Promise<boolean> {
  const rows = await db
    .update(studentHealth)
    .set({
      hasInjury: null,
      injury: '',
      pregnant: null,
      consentWithdrawnAt: sql`coalesce(${studentHealth.consentWithdrawnAt}, ${now.toISOString()}::timestamptz)`,
      updatedAt: now,
    })
    .where(eq(studentHealth.studentId, studentId))
    .returning({ studentId: studentHealth.studentId });
  return rows.length > 0;
}

/**
 * Para una consulta de otro módulo (el aviso del permiso de salud, `src/lib/equipo/textos.ts`): la alumna de `studentId`
 * dio el permiso y no lo retiró. Vive aquí para que solo este archivo toque la tabla de salud.
 */
export const conPermisoDeSalud = (studentId: SQL): SQL =>
  sql`exists (select 1 from ${studentHealth} h where h.student_id = ${studentId} and h.consent_at is not null and h.consent_withdrawn_at is null)`;

/** ¿Falta Conócete? Es el último paso de la primera vez (src/lib/alumna/first-time.ts mira lo mismo). */
export const needsHealthPrompt = (alumna: { healthAskedAt: Date | null }): boolean => alumna.healthAskedAt === null;
