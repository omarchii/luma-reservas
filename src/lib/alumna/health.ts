import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { student, studentHealth } from '@/db/schema';
import { HEALTH_CONSENT_VERSION } from '@/lib/alumna/legal';
import { normalizePhone } from '@/lib/phone';
import { parseInput } from '@/lib/validation';

/*
 * Lo de salud de la alumna. Nada de aquí se escribe en la bitácora ni en el registro
 * del servidor (ni la consola), tampoco dentro de un error.
 */

export const healthSchema = z
  .object({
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
  })
  // Con «Sí», el cuál es obligatorio (la pantalla lo pide antes; esto cuida al servidor). Solo corre si los campos
  // pasaron: si faltan el permiso y el cuál, el error que sale es el del permiso.
  .refine((v) => v.hasInjury !== true || v.injury !== '', { path: ['injury'], message: 'Cuéntanos cuál, en pocas palabras.' })
  .transform((v) => ({ ...v, injury: v.hasInjury === true ? v.injury : '' }));

export type HealthInput = z.input<typeof healthSchema>;

export type Health = {
  /** Sí, No o null (no contestó). */
  hasInjury: boolean | null;
  injury: string;
  pregnant: boolean | null;
  emergencyName: string;
  emergencyPhone: string;
  /** Cuándo dio el permiso que sigue en pie. Vacío si lo retiró. */
  consentAt: Date | null;
};

export async function getHealth(db: DbOrTx, studentId: string): Promise<Health | null> {
  const [row] = await db.select().from(studentHealth).where(eq(studentHealth.studentId, studentId));
  if (!row) return null;
  return {
    hasInjury: row.hasInjury,
    injury: row.injury,
    pregnant: row.pregnant,
    emergencyName: row.emergencyName,
    emergencyPhone: row.emergencyPhone,
    consentAt: row.consentWithdrawnAt ? null : row.consentAt,
  };
}

/** Ya se le pidió (la llenó o la saltó): no se le vuelve a pedir. */
async function markAsked(db: DbOrTx, studentId: string, now: Date) {
  await db
    .update(student)
    .set({ healthAskedAt: now, updatedAt: now })
    .where(and(eq(student.id, studentId), isNull(student.healthAskedAt)));
}

/** Guarda lo de salud. Exige el permiso; si ya lo había dado con esta versión del texto, conserva su fecha. */
export async function saveHealth(db: Db, studentId: string, raw: unknown, now: Date): Promise<void> {
  const input = parseInput(healthSchema, raw);
  const data = { hasInjury: input.hasInjury, injury: input.injury, pregnant: input.pregnant, emergencyName: input.emergencyName, emergencyPhone: input.emergencyPhone };
  await db.transaction(async (tx) => {
    const [current] = await tx.select().from(studentHealth).where(eq(studentHealth.studentId, studentId)).for('update');
    if (!current) {
      await tx.insert(studentHealth).values({ studentId, ...data, consentAt: now, consentVersion: HEALTH_CONSENT_VERSION });
    } else {
      const standing = !!current.consentAt && !current.consentWithdrawnAt && current.consentVersion === HEALTH_CONSENT_VERSION;
      await tx
        .update(studentHealth)
        .set({ ...data, ...(standing ? {} : { consentAt: now, consentVersion: HEALTH_CONSENT_VERSION, consentWithdrawnAt: null }), updatedAt: now })
        .where(eq(studentHealth.studentId, studentId));
    }
    await markAsked(tx, studentId, now);
  });
}

/** «Ahora no, se lo digo a mi coach»: no guarda nada. */
export async function skipHealth(db: DbOrTx, studentId: string, now: Date): Promise<void> {
  await markAsked(db, studentId, now);
}

/** ¿Falta Conócete? Es el último paso de la primera vez (src/lib/alumna/first-time.ts mira lo mismo). */
export const needsHealthPrompt = (alumna: { healthAskedAt: Date | null }): boolean => alumna.healthAskedAt === null;
