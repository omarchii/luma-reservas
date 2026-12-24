import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '@/db';
import { student } from '@/db/schema';
import { CELULAR_CORTO, CELULAR_REVISA, MARCA_TERMINOS, MUY_LARGO } from '@/lib/alumna/tus-datos';
import { studioDate } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { DEFAULT_LEGAL_TEXTS, getLegalTexts, type LegalTexts } from '@/lib/legal/texts';
import { normalizePhone, splitPhone } from '@/lib/phone';
import { parseInput } from '@/lib/validation';

// Tus datos revisa lo mismo antes de mandar (`tus-datos.ts`): los textos viven allá y quien los importa de aquí sigue igual.
export { CELULAR_CORTO, MARCA_TERMINOS };

const text = (empty: string) => z.string({ error: 'Revisa los datos.' }).trim().min(1, empty).max(60, MUY_LARGO);

const faltanDeMexico = (v: string) => {
  const { country, national } = splitPhone(v);
  return country === 'MX' && national.length < 10;
};

export const profileSchema = z.object(
  {
    name: text('Escribe tu nombre.'),
    lastName: text('Escribe tu apellido.'),
    phone: z
      .string({ error: 'Revisa los datos.' })
      .trim()
      .min(1, 'Escribe tu celular.')
      .transform((v, ctx) => {
        const wrong = /[^+\d\s().-]/.test(v) || v.length > 40;
        const phone = wrong ? null : normalizePhone(v);
        if (!phone) {
          ctx.addIssue({ code: 'custom', message: !wrong && faltanDeMexico(v) ? CELULAR_CORTO : CELULAR_REVISA });
          return z.NEVER;
        }
        return phone.display;
      }),
    /** "1995-03-14". Que sea un día de verdad se revisa al guardar, con la fecha de hoy. */
    birthDate: z.string({ error: 'Revisa los datos.' }).regex(/^\d{4}-\d{2}-\d{2}$/, 'Escribe tu fecha de nacimiento.'),
  },
  { error: 'Revisa los datos.' },
);

export type ProfileInput = z.input<typeof profileSchema>;

/**
 * La versión de Términos y Privacidad que enseñó la pantalla (caso 6 de Fable de la 2b). Va aparte de `profileSchema`
 * para que Mis datos › «Cambiar» no la reciba. Aquí es opcional porque quien ya los aceptó no la necesita; la primera
 * aceptación sí la exige (`versionAceptada`, F10 de la revisión 5a): la pantalla siempre la manda.
 */
const versionVistaSchema = z.object({ versionVista: z.string().min(1).max(40).optional() });

/**
 * La casilla «Acepto los Términos y el Aviso de privacidad.» (D-62). Solo un `true` de verdad es aceptar: ni falta, ni
 * «true» de texto, ni 1.
 */
const aceptaTerminosSchema = z.object({ aceptaTerminos: z.literal(true) });

export const TEXTOS_CAMBIARON = 'Cambiamos los Términos o el Aviso de privacidad mientras llenabas tus datos. Vuelve a abrir la página para verlos.';

/**
 * Qué versión anota la primera aceptación: la que enseñó la pantalla. Si después hubo un cambio de fondo, queda la vieja
 * y la app le pide aceptar la nueva (`textos-pendientes`). Una versión que nunca existió (ni la de arranque ni la de un
 * cambio de fondo) no se anota: le pide volver a abrir la página.
 */
function versionAceptada(t: LegalTexts, vista: string | undefined): string {
  // Sin ella no se sabe qué leyó: anotar la vigente sería decir que aceptó algo que quizá no vio (F10 de la revisión 5a).
  // Sin campo, como cualquier petición mal armada.
  if (vista === undefined) throw new UserFacingError('Revisa los datos.');
  if (vista === t.version) return t.version;
  if (vista === DEFAULT_LEGAL_TEXTS.version || t.fondos.some((f) => f.version === vista)) return vista;
  throw new UserFacingError(TEXTOS_CAMBIARON);
}

function isRealDate(iso: string): boolean {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Un día de verdad, no del futuro (día de Cancún) ni de antes de 1900. */
function assertBirthDate(iso: string, now: Date): void {
  if (!isRealDate(iso) || iso > studioDate(now) || iso < '1900-01-01') {
    throw new UserFacingError('Revisa tu fecha de nacimiento.', 'birthDate');
  }
}

/**
 * Su fila, solo si la cuenta sigue activa. Un «Guardar» que esperaba a que terminara `alumna:borrar` no vuelve a escribir
 * sus datos en la fila que ya se vació.
 */
const suCuentaActiva = (studentId: string) => and(eq(student.id, studentId), eq(student.active, true));
const NO_ESTA_SU_CUENTA = 'No encontramos tu cuenta. Entra de nuevo.';

/**
 * Guarda los datos de «¿Cómo te llamas?». La primera vez pide la casilla de Términos y Privacidad (`aceptaTerminos`): sin
 * ella no guarda nada. Anota cuándo aceptó, qué versión (la que enseñó la pantalla, `versionVista`) y desde cuándo es alumna.
 */
export async function saveProfile(db: DbOrTx, studentId: string, raw: unknown, now: Date): Promise<void> {
  const input = parseInput(profileSchema, raw);
  // Sin campo: no es algo que ella escribió, el aviso sale arriba del botón.
  const vista = versionVistaSchema.safeParse(raw);
  if (!vista.success) throw new UserFacingError('Revisa los datos.');
  const { versionVista } = vista.data;
  const today = studioDate(now);
  assertBirthDate(input.birthDate, now);
  const [current] = await db.select({ termsAcceptedAt: student.termsAcceptedAt, memberSince: student.memberSince }).from(student).where(suCuentaActiva(studentId));
  if (!current) throw new UserFacingError(NO_ESTA_SU_CUENTA);
  if (!current.termsAcceptedAt && !aceptaTerminosSchema.safeParse(raw).success) throw new UserFacingError(MARCA_TERMINOS, 'aceptaTerminos');
  // Los términos se aceptan una vez, con la versión que enseñó la pantalla (sin ella no se guarda). Cambiar un dato
  // después no la mueve.
  const terms = current.termsAcceptedAt ? {} : { termsAcceptedAt: now, termsVersion: versionAceptada(await getLegalTexts(db), versionVista) };
  const rows = await db
    .update(student)
    .set({ ...input, ...terms, memberSince: current.memberSince ?? today, updatedAt: now })
    .where(suCuentaActiva(studentId))
    .returning({ id: student.id });
  if (rows.length === 0) throw new UserFacingError(NO_ESTA_SU_CUENTA);
}

type ProfileFields = Pick<typeof student.$inferSelect, 'name' | 'lastName' | 'phone' | 'birthDate' | 'termsAcceptedAt'>;

/** Sin sus datos completos y los términos aceptados no puede usar la app: se le pide «¿Cómo te llamas?». */
export function isProfileComplete(s: ProfileFields): boolean {
  return !!s.name.trim() && !!s.lastName.trim() && !!s.phone && !!s.birthDate && !!s.termsAcceptedAt;
}

/** Google da el nombre completo: la primera palabra va a «Nombre» y el resto a «Apellido», para que ella lo corrija. */
export function splitName(full: string): { name: string; lastName: string } {
  const [name = '', ...rest] = full.trim().split(/\s+/).filter(Boolean);
  return { name, lastName: rest.join(' ') };
}

/** Mis datos › «Cambiar»: uno o varios de sus datos. Lo que no llega no se toca; lo que no es un dato suyo se ignora. */
// Se arma de nuevo con `z.object` para que «no llegó un formulario» también diga «Revisa los datos.».
export const profileChangeSchema = z
  .object(profileSchema.partial().shape, { error: 'Revisa los datos.' })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Revisa los datos.' });

/**
 * Cambia sus datos desde Mis datos. No toca los términos aceptados ni «alumna desde» (eso pasa una vez, en Tus datos).
 */
export async function updateProfile(db: DbOrTx, studentId: string, raw: unknown, now: Date): Promise<void> {
  const input = parseInput(profileChangeSchema, raw);
  if (input.birthDate !== undefined) assertBirthDate(input.birthDate, now);
  // Drizzle no toca las columnas que llegan como undefined: solo cambia lo que mandó.
  const rows = await db
    .update(student)
    .set({ ...input, updatedAt: now })
    .where(suCuentaActiva(studentId))
    .returning({ id: student.id });
  if (rows.length === 0) throw new UserFacingError(NO_ESTA_SU_CUENTA);
}
