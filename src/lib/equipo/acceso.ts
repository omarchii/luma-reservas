import { and, eq, isNull } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { teamMember } from '@/db/schema';
import { reservaCerrada } from '@/lib/booking/decide';
import type { BookingRules } from '@/lib/booking/rules';
import { addDays, studioDate } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import type { PermissionKey } from '@/lib/permissions/catalog';

/**
 * Quien mira o actúa desde el panel: sus permisos (por persona), la ficha de coach ligada a su cuenta, si tiene, y la clave
 * del puesto de su cuenta (`user.role`; null sin puesto). Ningún acceso depende del puesto (decisión 12): todo va por permisos.
 */
export type Equipo = { id: string; name: string; permissions: ReadonlySet<PermissionKey>; coachId: string | null; role: string | null };

/** La ficha de coach ligada a la cuenta (Equipo → «Ligar cuenta»), si no se quitó del equipo. */
export async function coachIdDe(db: DbOrTx, userId: string): Promise<string | null> {
  const [row] = await db.select({ id: teamMember.id }).from(teamMember).where(and(eq(teamMember.userId, userId), isNull(teamMember.removedAt)));
  return row?.id ?? null;
}

/** El nombre de la ficha de coach ligada a la cuenta (para el saludo del Inicio), o null si no tiene. */
export async function nombreDeFicha(db: DbOrTx, userId: string): Promise<string | null> {
  const [row] = await db.select({ name: teamMember.name }).from(teamMember).where(and(eq(teamMember.userId, userId), isNull(teamMember.removedAt)));
  return row?.name ?? null;
}

export async function comoEquipo(db: DbOrTx, m: { id: string; name: string; permissions: ReadonlySet<PermissionKey>; role: string | null }): Promise<Equipo> {
  return { id: m.id, name: m.name, permissions: m.permissions, coachId: await coachIdDe(db, m.id), role: m.role };
}

export type ClaseParaAcceso = { coachId: string; localDate: string; startsAt: Date; durationMinutes: number; status: string; closedAt: Date | null };

export type Acceso = {
  ver: boolean;
  /** Es la coach de esa clase. */
  esSuya: boolean;
  pasarLista: boolean;
  corregirLista: boolean;
  salud: boolean;
  nota: boolean;
  cancelar: boolean;
  mover: boolean;
  cambiarCoach: boolean;
  reservar: boolean;
  /** «A quién no le llegó el aviso» (decisión 10): quien cambia clases o reserva por alumnas. */
  entrega: boolean;
};

export const MIN = 60_000;
const NADA: Acceso = {
  ver: false, esSuya: false, pasarLista: false, corregirLista: false, salud: false, nota: false,
  cancelar: false, mover: false, cambiarCoach: false, reservar: false, entrega: false,
};

export const termino = (c: Pick<ClaseParaAcceso, 'startsAt' | 'durationMinutes' | 'closedAt'>, now: Date) =>
  c.closedAt !== null || now.getTime() >= c.startsAt.getTime() + c.durationMinutes * MIN;

/**
 * Quién puede avisarle a una alumna de un cambio en su clase y ver cómo le llegó (spec 5.2 y 9): la entrega de la
 * clase (`acceso.entrega`), la tarjeta «no se ha enterado» del Inicio, su hoja y «Ya se enteró». Una sola lista.
 */
export const PUEDEN_AVISAR = ['clases.cancelar', 'clases.mover', 'clases.coach', 'reservas.alumnas'] as const satisfies readonly PermissionKey[];

/**
 * La única regla de quién puede qué en una clase (memoria luma-permisos; D-30; decisiones del 2026-12-06). La coach ve
 * y pasa lista solo en las suyas, desde `listaAbreMinutos` antes y hasta que acaba ese día; corregir una lista es solo
 * con la clase terminada. Lo de salud: «en todas» o, en las suyas, «en sus clases»; nunca por ver todas las clases. «En
 * sus clases» solo de hoy en adelante y de los últimos `saludDiasAtras` días (decisión del usuario, 2026-12-06).
 */
export function acceso(
  e: Equipo,
  c: ClaseParaAcceso,
  now: Date,
  rules: Pick<BookingRules, 'listaAbreMinutos' | 'saludDiasAtras' | 'cierraMinutos'>,
): Acceso {
  const has = (k: PermissionKey) => e.permissions.has(k);
  const esSuya = e.coachId !== null && e.coachId === c.coachId;
  const ver = has('clases.ver_todas') || (esSuya && has('clases.ver_propias'));
  if (!ver) return NADA;
  const enPie = c.status === 'programada';
  const acabo = termino(c, now);
  // Lo que aplican los servicios (casos de Fable del panel, 6): mover y reservar, hasta que empieza (`moveClass`,
  // `assertBookable`); reservar, además, hasta `cierraMinutos` antes. El equipo reserva también en un día que las alumnas
  // todavía no ven (regla 6 del usuario, 2026-12-07): `abreDias` no cuenta aquí.
  const empezo = now.getTime() >= c.startsAt.getTime();
  const abre = c.startsAt.getTime() - rules.listaAbreMinutos * MIN;
  return {
    ver,
    esSuya,
    // Abre `listaAbreMinutos` antes (el límite de abajo) y cierra al acabar el día de la clase. Con `<=` y no `===`,
    // una clase a las 00:15 abre a las 23:45 del día anterior (fechas 'YYYY-MM-DD': se comparan como texto).
    pasarLista: enPie && esSuya && has('lista.pasar') && now.getTime() >= abre && studioDate(now) <= c.localDate,
    corregirLista: enPie && acabo && has('lista.corregir'),
    // Fechas 'YYYY-MM-DD' de Cancún: se comparan como texto.
    salud: has('salud.ver_todas') || (esSuya && has('salud.ver_propias') && c.localDate >= addDays(studioDate(now), -rules.saludDiasAtras)),
    // La nota (decisión 12; spec del panel, sección 9): «Escribir la nota en todas las clases» la deja escribir en cualquiera
    // que vea; «Escribir la nota de las clases que da», solo en las suyas. Coach empieza solo con la segunda: aunque se le dé
    // «Ver todas las clases», la escribe solo en las que da (decisión del usuario, 2026-12-06) y lee la de las demás.
    nota: enPie && (has('clases.nota_todas') || (esSuya && has('clases.nota'))),
    // Cancelar, también ya terminada, hasta que acaba ese día (una clase que no se dio; decisión del usuario, 2026-12-06).
    // Cambiar la coach, hasta que termina (la suplente que llega con la clase empezada; misma decisión).
    cancelar: enPie && (!acabo || studioDate(now) === c.localDate) && has('clases.cancelar'),
    mover: enPie && !empezo && has('clases.mover'),
    cambiarCoach: enPie && !acabo && has('clases.coach'),
    reservar: enPie && !reservaCerrada(c.startsAt, now, rules) && has('reservas.alumnas'),
    entrega: PUEDEN_AVISAR.some(has),
  };
}

export const NO_ENCONTRADA = 'No encontramos esa clase.';
export const SIN_PERMISO = 'No tienes permiso para hacer esto. Pídele acceso a gerencia.';

/** Exige el permiso y devuelve a quien actúa como lo anotan los servicios de reservas (`actorKind: 'equipo'`). */
export function puede(e: Equipo, permiso: PermissionKey) {
  if (!e.permissions.has(permiso)) throw new UserFacingError(SIN_PERMISO);
  return { kind: 'equipo', id: e.id } as const;
}

/**
 * Todo lo de «Agregar clases y abrir días» (abrir una clase, su cuadro y su «Deshacer»; abrir días antes, la semana y su
 * «Deshacer»; volver a abrir un día) toca las clases de todo el estudio: pide también «Ver todas las clases», como
 * «Cerrar este día» (menor 7 de la revisión de la rama de la 2b y H-1 de la revisión de t-rama).
 */
export function puedeAbrir(e: Equipo) {
  puede(e, 'clases.ver_todas');
  return puede(e, 'clases.abrir');
}
