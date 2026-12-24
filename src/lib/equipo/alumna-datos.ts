import { randomInt } from 'node:crypto';
import { and, eq, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx, Tx } from '@/db';
import { student } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { inBookingTx } from '@/lib/booking/core';
import { sendEmail } from '@/lib/email';
import { emailChangedEmail } from '@/lib/email/templates';
import { UserFacingError, isUniqueViolation } from '@/lib/errors';
import { normalizePhone } from '@/lib/phone';
import { isStudentId } from '@/lib/validation';
import { puede, type Equipo } from './acceso';
import { errorSummary } from '@/lib/alumna/safe-log';
import { emailAssetsBase } from '@/lib/email/assets';
import { loadEmailFooter } from '@/lib/email/footer';

/*
 * Alta por el equipo y corregir los datos de una alumna (D-36, 5; D-38, 4 y 5). Mismo formato que la app de la alumna:
 * nombre y apellido de 1 a 60 letras, el celular con su lada ("+52 998 111 5530", `normalizePhone`) y el correo en
 * minúsculas (Better Auth la busca así al entrar con su código). Fecha de nacimiento, términos y salud los contesta ella.
 */

const sinNulo = (v: string) => !v.includes('\u0000');
const nombre = (vacio: string) =>
  z.string({ error: 'Revisa los datos.' }).refine(sinNulo, 'Revisa los datos.').trim().min(1, vacio).max(60, 'Es muy largo. Usa hasta 60 letras.');
const celular = z
  .string({ error: 'Revisa los datos.' })
  .trim()
  .min(1, 'Escribe su celular.')
  .transform((v, ctx) => {
    const phone = /[^+\d\s().-]/.test(v) || v.length > 40 ? null : normalizePhone(v);
    if (!phone) {
      ctx.addIssue({ code: 'custom', message: 'Revisa el celular: le faltan o le sobran números.' });
      return z.NEVER;
    }
    return phone.display;
  });
const correo = z
  .string({ error: 'Revisa los datos.' })
  .trim()
  .toLowerCase()
  .min(1, 'Escribe su correo.')
  .max(254, 'Revisa el correo.')
  .pipe(z.email('Revisa el correo.'));

export const datosSchema = z.object({ name: nombre('Escribe su nombre.'), lastName: nombre('Escribe su apellido.'), phone: celular, email: correo });
export type DatosAlumna = z.output<typeof datosSchema>;
export const datosCambioSchema = datosSchema.partial();

export const CORREO_EXISTE = 'Ese correo ya es de otra alumna.';
export const NO_ALUMNA = 'No encontramos a esa alumna.';

/** «Ese correo ya es de otra alumna.»: la pantalla ofrece abrir su ficha (`alumnaPorCorreo`) y no deja seguir. */
export class CorreoExisteError extends UserFacingError {
  readonly code = 'correo_existe' as const;
  constructor() {
    super(CORREO_EXISTE, 'email');
  }
}

/** Un id como los de Better Auth: 32 letras y números (`STUDENT_ID`). */
const LETRAS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
export const nuevoIdAlumna = () => Array.from({ length: 32 }, () => LETRAS[randomInt(LETRAS.length)]).join('');
/**
 * El id de la alumna que se da de alta sin paquete sale del `altaId` (uuid) que manda la pantalla, sin guiones: 32 letras y
 * números, como los de Better Auth. Así, si el mismo alta llega dos veces (doble clic), la segunda encuentra a la alumna por
 * su id y la devuelve, sin columna nueva en `student` (C3).
 */
export const idDeAlta = (altaId: string) => altaId.replaceAll('-', '').toLowerCase();

const nombreCompleto = (d: { name: string; lastName: string }) => `${d.name} ${d.lastName}`.trim();

/**
 * El mismo correo sin importar mayúsculas: Better Auth guarda los suyos en minúsculas, pero una fila vieja o cargada a
 * mano podría no estarlo, y el índice único distingue mayúsculas. `email` ya viene en minúsculas.
 */
const mismoCorreo = (email: string) => sql`lower(${student.email}) = ${email}`;

/**
 * Crea a la alumna dentro de una transacción ya abierta (alta, alta con paquete y «Llegó sin reserva»). Sin verificar
 * su correo: lo verifica ella al entrar con su código. Exige «Dar de alta».
 */
export async function crearAlumnaEnTx(tx: Tx, e: Equipo, datos: DatosAlumna, now: Date, id: string = nuevoIdAlumna()): Promise<string> {
  puede(e, 'alumnas.alta');
  // El esquema ya lo limpia; el servicio también, por si lo llaman sin pasar por él (C5).
  const email = datos.email.trim().toLowerCase();
  const [ya] = await tx.select({ id: student.id }).from(student).where(mismoCorreo(email));
  if (ya) throw new CorreoExisteError();
  try {
    // La hora del servicio, no la de la base: el filtro «Nuevas» y `test:e2e:hora` leen `createdAt` (C2).
    await tx.insert(student).values({ id, ...datos, email, emailVerified: false, createdAt: now, updatedAt: now });
  } catch (err) {
    // Dos altas con el mismo correo a la vez: la segunda choca con el índice único.
    if (isUniqueViolation(err)) throw new CorreoExisteError();
    throw err;
  }
  await logAudit(tx, { actorId: e.id, action: 'alumna.alta', entity: 'alumna', entityId: id, summary: `Dio de alta a ${nombreCompleto(datos)}` });
  return id;
}

/**
 * «Alumna nueva» sin paquete («Sin paquete por ahora»). Con paquete, la llama `darDeAltaConPaquete` (tarea 5). El mismo
 * `altaId` dos veces devuelve la alumna ya creada, sin volver a escribir (C3). Solo cuenta como el mismo envío si la
 * alumna con ese id tiene **el mismo correo** (decidido por el usuario el 2026-12-07): si no, `ALTA_REPETIDA` y no se
 * devuelve nada de ella, para que un id ajeno nunca abra los datos de otra alumna.
 */
export const ALTA_REPETIDA = 'No pudimos dar de alta a esta alumna. Vuelve a abrir «Alumna nueva».';

export async function darDeAlta(db: Db, e: Equipo, input: { altaId: string; datos: DatosAlumna }, now: Date): Promise<{ studentId: string }> {
  puede(e, 'alumnas.alta');
  const id = idDeAlta(input.altaId);
  if (!isStudentId(id)) throw new UserFacingError('Revisa los datos.');
  const email = input.datos.email.trim().toLowerCase();
  /** `true` si ya existe con ese correo (mismo envío); lanza si existe con otro correo; `false` si no existe. */
  const yaCreada = async () => {
    const [s] = await db.select({ email: student.email }).from(student).where(eq(student.id, id));
    if (!s) return false;
    if (s.email !== email) throw new UserFacingError(ALTA_REPETIDA);
    return true;
  };
  if (await yaCreada()) return { studentId: id };
  try {
    return await inBookingTx(db, async (tx) => ({ studentId: await crearAlumnaEnTx(tx, e, input.datos, now, id) }));
  } catch (err) {
    // Las dos llegaron a la vez: la segunda choca con el correo (o con el id) de la primera.
    if (err instanceof CorreoExisteError && (await yaCreada())) return { studentId: id };
    throw err;
  }
}

/** Para «Abrir su ficha» cuando el correo ya existe. Solo alumnas activas; solo con «Ver las alumnas». */
export async function alumnaPorCorreo(db: DbOrTx, e: Equipo, email: string) {
  puede(e, 'alumnas.ver');
  const [s] = await db
    .select({ id: student.id, name: student.name, lastName: student.lastName })
    .from(student)
    .where(and(mismoCorreo(email.trim().toLowerCase()), eq(student.active, true)));
  return s ?? null;
}

const CAMPOS = { name: 'nombre', lastName: 'apellido', phone: 'celular', email: 'correo' } as const;
const lista = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`);

/**
 * Corrige nombre, apellido, celular o correo (`alumnas.datos`). Si cambia el correo, cambia con qué correo entra ella y se
 * le avisa al de antes, como cuando lo cambia ella (decisión 5). El correo sale después de guardar.
 */
export async function corregirDatos(db: Db, e: Equipo, input: { studentId: string } & Partial<DatosAlumna>, now: Date): Promise<void> {
  puede(e, 'alumnas.datos');
  if (!isStudentId(input.studentId)) throw new UserFacingError(NO_ALUMNA);
  const { studentId, ...cambios } = input;
  // El esquema ya lo limpia; el servicio también (C5).
  if (cambios.email !== undefined) cambios.email = cambios.email.trim().toLowerCase();
  const avisar = await inBookingTx(db, async (tx) => {
    const [s] = await tx.select().from(student).where(and(eq(student.id, studentId), eq(student.active, true))).for('no key update');
    if (!s) throw new UserFacingError(NO_ALUMNA);
    const cambia = (Object.keys(CAMPOS) as (keyof typeof CAMPOS)[]).filter((k) => cambios[k] !== undefined && cambios[k] !== s[k]);
    if (cambia.length === 0) throw new UserFacingError('No cambiaste nada.');
    if (cambia.includes('email')) {
      const [otra] = await tx.select({ id: student.id }).from(student).where(and(mismoCorreo(cambios.email!), ne(student.id, studentId)));
      if (otra) throw new CorreoExisteError();
    }
    const set = Object.fromEntries(cambia.map((k) => [k, cambios[k]]));
    // Correo nuevo, sin verificar: lo verifica ella al entrar con su código (C5). La hora es la del servicio (C2).
    if (cambia.includes('email')) Object.assign(set, { emailVerified: false });
    try {
      await tx.update(student).set({ ...set, updatedAt: now }).where(eq(student.id, studentId));
    } catch (err) {
      if (isUniqueViolation(err)) throw new CorreoExisteError();
      throw err;
    }
    const despues = { name: cambios.name ?? s.name, lastName: cambios.lastName ?? s.lastName };
    await logAudit(tx, {
      actorId: e.id, action: 'alumna.datos', entity: 'alumna', entityId: studentId,
      summary: `Corrigió los datos de ${nombreCompleto(despues)}: ${lista(cambia.map((k) => CAMPOS[k]))}`,
    });
    // Si solo se le quitaron las mayúsculas, es el mismo buzón: no hay a quién avisarle que cambió.
    return cambia.includes('email') && s.email.toLowerCase() !== cambios.email ? { email: s.email, name: despues.name } : null;
  });
  if (avisar) await avisarCorreoAnterior(db, avisar);
}

/** Igual que `tellOldEmail` (email-change.ts): si el correo no sale, no se deshace el cambio; se anota sin el correo. */
async function avisarCorreoAnterior(db: Db, who: { email: string; name: string }) {
  try {
    const footer = await loadEmailFooter(db);
    await sendEmail({ to: who.email, ...emailChangedEmail({ name: who.name, donde: 'app', footer, assetsBase: emailAssetsBase() }) });
  } catch (err) {
    console.error('[correo] no salió el aviso de correo cambiado de una alumna (panel)', errorSummary(err));
  }
}
