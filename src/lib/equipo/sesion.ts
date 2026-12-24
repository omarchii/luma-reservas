import { z } from 'zod';
import { db } from '@/db';
import { toActionError, type ActionResult } from '@/lib/action-result';
import { UserFacingError } from '@/lib/errors';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { SALUD } from '@/lib/permissions/reparto';
import { requirePanelSession } from '@/lib/session';
import { medir } from '@/lib/tiempos';
import { STUDENT_ID } from '@/lib/validation';
import { assertWritable, type PanelSession } from '@/lib/view-as';
import { comoEquipo, type Equipo } from './acceso';

/**
 * Con qué permisos se lee el panel. En «Ver como» son los de la persona vista (para ver lo que ella ve), salvo lo de
 * salud: solo sale si la cuenta que entró tiene «Ver lo de salud en todas las clases» (decisión 7). Así nadie ve lo de
 * salud con permisos ajenos (revisión, bloquea 3), y nunca más de lo que la persona vista vería. Con `salud.ver_todas` y
 * sin `clases.ver_todas` en la cuenta real, ve lo de salud de las clases de la persona vista: cumple la decisión 7 tal
 * como está escrita (2.ª revisión, menor 2).
 */
export function permisosParaLeer(s: PanelSession): ReadonlySet<PermissionKey> {
  if (!s.viewed) return s.real.permissions;
  if (s.real.permissions.has('salud.ver_todas')) return s.viewed.permissions;
  return new Set([...s.viewed.permissions].filter((k) => !SALUD.includes(k)));
}

/** Para las acciones del panel que solo leen: la persona que se ve, con `permisosParaLeer`. Nunca guardar desde aquí. */
export async function runEquipoRead<T>(fn: (e: Equipo) => Promise<T>, nombre: string): Promise<ActionResult<T>> {
  return medir(nombre, () => leerEquipo(fn));
}

async function leerEquipo<T>(fn: (e: Equipo) => Promise<T>): Promise<ActionResult<T>> {
  // Fuera del try a propósito: redirect() lanza un error especial de Next que no se debe atrapar (como `runAction`).
  const s = await requirePanelSession();
  try {
    const quien = s.viewed ?? s.real;
    return { ok: true, data: await fn(await comoEquipo(db, { id: quien.id, name: quien.name, permissions: permisosParaLeer(s), role: quien.role })) };
  } catch (err) {
    return toActionError(err);
  }
}

/** Para las que guardan: la cuenta real, nunca en «Ver como» (`assertWritable`), como `runAction`. */
// La guardia va en el cuerpo de runEquipoAction, no en una auxiliar: tests/write-guard.test.ts la busca ahí.
export async function runEquipoAction<T>(fn: (e: Equipo) => Promise<T>, nombre: string): Promise<ActionResult<T>> {
  return medir(nombre, async (): Promise<ActionResult<T>> => {
    // Fuera del try a propósito: redirect() lanza un error especial de Next que no se debe atrapar (como `runAction`).
    const s = await requirePanelSession();
    try {
      return { ok: true, data: await fn(await comoEquipo(db, assertWritable(s))) };
    } catch (err) {
      return toActionError(err, nombre);
    }
  });
}

/*
 * La entrada de las acciones del panel, con zod. Lo que llega del navegador no es de fiar: un tipo o un id raro es
 * «Revisa los datos.» y no llega al servicio. Solo el motivo de cancelar lleva su propio texto (se escribe a mano).
 */
const BAD = 'Revisa los datos.';

/** Valida con zod; todo error es «Revisa los datos.», salvo los que el esquema trae con su texto y su campo. */
export function entrada<T extends z.ZodType>(schema: T, raw: unknown): z.output<T> {
  const r = schema.safeParse(raw, { error: () => BAD });
  if (r.success) return r.data;
  const issue = r.error.issues[0];
  const field = issue?.message !== BAD && issue?.path.length ? issue.path.map(String).join('.') : undefined;
  throw new UserFacingError(issue?.message ?? BAD, field);
}

/** Cualquier uuid que Postgres acepte, como `isUuid`: clases, reservas, reformers, pausas y fichas de coach. */
export const id = z.guid();
/** El id de una alumna: texto de Better Auth, no uuid (`STUDENT_ID`). */
export const idAlumna = z.string().regex(STUDENT_ID);

/**
 * Texto que llega del navegador sin el carácter nulo (casos de Fable del panel, 17): Postgres no lo guarda y el error
 * saldría «Algo salió mal» con el texto en los parámetros de la consulta. Con él, «Revisa los datos.» sin llegar a la base.
 */
export const texto = z.string().refine((v) => !v.includes('\u0000'));
/** La marca de una pieza que la pantalla vio (`marcaDe`), para el choque «Alguien cambió esto mientras lo veías.». */
export const marca = texto.min(1).max(200);

/** Lo más largo del motivo al cancelar una clase o cerrar un día, como la nota de la clase. Lo ve el equipo en el día y va en el aviso a las alumnas. */
export const MOTIVO_MAX = 140;
const letras = (s: string) => [...s.trim()].length;
/** Motivo opcional: vacío o null es sin motivo; con texto, hasta 140 letras sin contar los espacios de las orillas. */
export const motivo = z
  .union([texto, z.null()])
  .optional()
  .transform((v) => (v ? v : undefined))
  .refine((v) => v === undefined || letras(v) <= MOTIVO_MAX, { error: `Es muy largo. Usa hasta ${MOTIVO_MAX} letras.` });
