import { and, eq, inArray } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, student, studentNotification, waitlistEntry } from '@/db/schema';
import { horaDeLaClave } from '@/lib/avisos/vigencia';
import { HOLDING } from '@/lib/booking/decide';
import { getBookingRules, type BookingRules } from '@/lib/booking/rules';
import { UserFacingError } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { NO_ENCONTRADA, SIN_PERMISO, acceso, type Equipo } from './acceso';

/**
 * Los avisos de una clase que el equipo sigue («A quién no le llegó el aviso», la tarjeta «no se ha enterado»). Los dos
 * últimos los manda sacar un reformer de uso (`reformer-fuera.ts`): «Cambiamos tu lugar» y «El estudio canceló tu
 * reserva» (menor 5 de la revisión de la rama de la 2b, decisión del usuario del 2026-12-08). Este último también sale
 * cuando el equipo cancela una reserva desde el panel: va igual, es el mismo aviso.
 */
export const TIPOS_AVISO_CLASE = ['clase_cancelada', 'clase_movida', 'coach_cambiada', 'espera_movida', 'lugar_cambiado', 'reserva_cancelada'] as const;
export type TipoAvisoClase = (typeof TIPOS_AVISO_CLASE)[number];
export type EstadoEntrega = 'le_llego' | 'no_le_llego' | 'enviando' | 'de_antes';
export type Entrega = {
  alumna: { id: string; name: string; lastName: string; phone: string | null };
  /**
   * `de_antes`: entregado sin resultado por canal. Son los avisos de antes de la migración 0019 (2e-avisos), que solo
   * entraron a la bandeja: «de antes de los envíos», no «no le llegó» (plan del 2e-avisos, 2B).
   */
  estado: EstadoEntrega;
  /** EmailResult y PushResult (`src/lib/avisos/canales.ts`); vacíos hasta el primer intento o si es de antes de los envíos. */
  correo: string | null;
  app: string | null;
  /** El aviso de la alumna (`student_notification.id`), para «Ya se enteró». */
  avisoId: string;
  avisoAt: Date;
  /** Ella lo abrió en su app (`readAt`). */
  leido: boolean;
};
const ORDEN: Record<EstadoEntrega, number> = { no_le_llego: 0, enviando: 1, le_llego: 2, de_antes: 3 };

/**
 * La reserva (o la fila de espera) de la clave del aviso: su segundo pedazo («cancelada:<reserva>», «movida:<reserva>:<hora>»,
 * «espera-movida:<fila>:<hora>»). `te-esperan.ts` lleva una copia en SQL (`split_part`): si cambia una, cambia la otra.
 */
export const refDeLaClave = (key: string) => key.split(':')[1];

/** Quien sigue en la fila de espera (esperando o con un lugar ofrecido), como `HOLDING` con las reservas. */
const EN_LA_FILA = ['esperando', 'ofrecida'] as const;

/** La única regla de cómo salió un aviso; `te-esperan.ts` la usa para no leer de más. */
export function estadoDe(n: { deliveredAt: Date | null; emailResult: string | null; pushResult: string | null }): EstadoEntrega {
  // Primero lo que ya salió: con el push enviado y el correo aún en camino (vuelta sin terminar), ya le llegó.
  if (n.emailResult === 'enviado' || n.pushResult === 'enviado') return 'le_llego';
  // El correo ya falló y se está reintentando (`avisos/entrega.ts`): mientras no salga, el equipo tiene que saberlo.
  if (n.emailResult === 'fallo') return 'no_le_llego';
  if (n.deliveredAt === null) return 'enviando';
  if (n.emailResult === null && n.pushResult === null) return 'de_antes';
  return 'no_le_llego';
}

/**
 * De quién es cada aviso: las reservas de la clase o, para «Cambió la hora de la clase» (`espera_movida`), sus filas de
 * espera. Si la clase se movió o cambió de coach, solo las que siguen en pie (o en la fila): a la que canceló sin costo o
 * salió de la fila después del cambio su aviso le salió vencido, y no se le tiene que avisar de otra forma (revisión de
 * la tarea 9). Cancelada la clase, todas pasan a `cancelada`. «El estudio canceló tu reserva» es de una reserva ya
 * cancelada: también todas. «Cambiamos tu lugar», solo las que siguen en pie (la que canceló después ya no lo necesita).
 */
async function deQuien(db: DbOrTx, classId: string, tipo: TipoAvisoClase) {
  if (tipo === 'espera_movida') {
    return db
      .select({ id: waitlistEntry.id, studentId: waitlistEntry.studentId })
      .from(waitlistEntry)
      .where(and(eq(waitlistEntry.classId, classId), inArray(waitlistEntry.status, [...EN_LA_FILA])));
  }
  const enPie = tipo === 'clase_cancelada' || tipo === 'reserva_cancelada' ? undefined : inArray(booking.status, HOLDING);
  const filas = await db
    .select({ id: booking.id, studentId: booking.studentId, status: booking.status })
    .from(booking)
    .where(and(eq(booking.classId, classId), enPie));
  if (tipo !== 'reserva_cancelada' && tipo !== 'clase_cancelada') return filas;
  // Quien después volvió a reservar esa misma clase ya está anotada: su «El estudio canceló tu reserva» no cuenta (H-2 de
  // la revisión de t-rama). Tampoco el de una clase que se canceló y se volvió a abrir; mientras siga cancelada, nadie está anotada.
  const anotadas = new Set(filas.filter((r) => HOLDING.includes(r.status)).map((r) => r.studentId));
  return filas.filter((r) => !anotadas.has(r.studentId));
}

/**
 * Por cada alumna de la clase, cómo salió el último aviso de ese tipo (spec 2A, sección 7: «a quién no le llegó por
 * ningún canal, para que le avise de otra forma»). Lo ven quienes ven la clase y pueden cambiarla o reservar por alumnas
 * (decisión 10: Gerencia y Recepción, la coach no). El teléfono sale solo por eso; nada de salud. Primero a quien no le
 * llegó; con el mismo estado, por nombre y apellido. `rules`, si ya se leyeron (el Inicio pide varias clases a la vez).
 */
export async function entregaDeAvisos(
  db: DbOrTx,
  e: Equipo,
  input: { classId: string; tipo: TipoAvisoClase },
  now: Date,
  rules?: BookingRules,
): Promise<Entrega[]> {
  const [c] = isUuid(input.classId) ? await db.select().from(classSession).where(eq(classSession.id, input.classId)) : [];
  const a = c ? acceso(e, c, now, rules ?? (await getBookingRules(db))) : null;
  if (!c || !a?.ver) throw new UserFacingError(NO_ENCONTRADA);
  if (!a.entrega) throw new UserFacingError(SIN_PERMISO);
  // Una sola lectura de las reservas (o filas) de la clase: sus ids (para la clave del aviso) y sus alumnas.
  const filas = await deQuien(db, c.id, input.tipo);
  if (filas.length === 0) return [];
  const ids = new Set(filas.map((r) => r.id));
  const alumnas = [...new Set(filas.map((r) => r.studentId))];
  const avisos = await db
    .select({ n: studentNotification, s: { id: student.id, name: student.name, lastName: student.lastName, phone: student.phone } })
    .from(studentNotification)
    .innerJoin(student, eq(student.id, studentNotification.studentId))
    .where(and(eq(studentNotification.kind, input.tipo), inArray(studentNotification.studentId, alumnas)));
  // Los avisos que `vigencia.ts` esconde porque otro los reemplazó no son «no le llegó»: no se enseñan.
  // «Cambió tu coach» de antes de que se moviera la clase: lo reemplazó «Tu clase cambió de hora», que ya nombra a la
  // coach nueva. La hora del cambio va en la clave (`coach:<reserva>:<ms>`), en la misma escala que `moved_at`.
  const reemplazado = (key: string) => input.tipo === 'coach_cambiada' && c.movedAt !== null && c.movedAt.getTime() > horaDeLaClave(key);
  // La clave lleva la reserva (o la fila) en su segundo pedazo («cancelada:<reserva>», «movida:<reserva>:<hora>»,
  // «espera-movida:<fila>:<hora>»): solo los de esta clase.
  const deLaClase = avisos.filter((x) => ids.has(refDeLaClave(x.n.dedupeKey)) && !reemplazado(x.n.dedupeKey));
  const ultimo = new Map<string, (typeof deLaClase)[number]>();
  for (const x of deLaClase) if (!ultimo.has(x.s.id) || ultimo.get(x.s.id)!.n.createdAt < x.n.createdAt) ultimo.set(x.s.id, x);
  return [...ultimo.values()]
    .map(({ n, s }): Entrega => ({
      alumna: s, estado: estadoDe(n), correo: n.emailResult, app: n.pushResult, avisoId: n.id, avisoAt: n.createdAt, leido: n.readAt !== null,
    }))
    .sort(
      (x, y) =>
        ORDEN[x.estado] - ORDEN[y.estado] ||
        x.alumna.name.localeCompare(y.alumna.name, 'es') ||
        x.alumna.lastName.localeCompare(y.alumna.lastName, 'es') ||
        (x.alumna.id < y.alumna.id ? -1 : x.alumna.id > y.alumna.id ? 1 : 0),
    );
}
