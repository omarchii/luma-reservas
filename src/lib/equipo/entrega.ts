import { and, eq, inArray } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, student, studentNotification } from '@/db/schema';
import { HOLDING } from '@/lib/booking/decide';
import { getBookingRules } from '@/lib/booking/rules';
import { UserFacingError } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { NO_ENCONTRADA, SIN_PERMISO, acceso, type Equipo } from './acceso';

export type TipoAvisoClase = 'clase_cancelada' | 'clase_movida' | 'coach_cambiada';
export type EstadoEntrega = 'le_llego' | 'no_le_llego' | 'enviando' | 'de_antes';
export type Entrega = {
  alumna: { id: string; name: string; lastName: string; phone: string | null };
  /**
   * `de_antes`: entregado sin resultado por canal. Son los avisos de antes de la migración 0019 (2e-avisos), que solo
   * entraron a la bandeja: «de antes de los envíos», no «no le llegó» (plan del 2e-avisos, 2B).
   */
  estado: EstadoEntrega;
  /** EmailResult y PushResult (`src/lib/avisos/canales.ts`); vacíos mientras se manda o si es de antes de los envíos. */
  correo: string | null;
  app: string | null;
};
const ORDEN: Record<EstadoEntrega, number> = { no_le_llego: 0, enviando: 1, le_llego: 2, de_antes: 3 };

function estadoDe(n: { deliveredAt: Date | null; emailResult: string | null; pushResult: string | null }): EstadoEntrega {
  // Primero lo que ya salió: con el push enviado y el correo aún en camino (vuelta sin terminar), ya le llegó.
  if (n.emailResult === 'enviado' || n.pushResult === 'enviado') return 'le_llego';
  if (n.deliveredAt === null) return 'enviando';
  if (n.emailResult === null && n.pushResult === null) return 'de_antes';
  return 'no_le_llego';
}

/**
 * Por cada alumna de la clase, cómo salió el último aviso de ese tipo (spec 2A, sección 7: «a quién no le llegó por
 * ningún canal, para que le avise de otra forma»). Lo ven quienes ven la clase y pueden cambiarla o reservar por alumnas
 * (decisión 10: Gerencia y Recepción, la coach no). El teléfono sale solo por eso; nada de salud.
 */
export async function entregaDeAvisos(db: DbOrTx, e: Equipo, input: { classId: string; tipo: TipoAvisoClase }, now: Date): Promise<Entrega[]> {
  const [c] = isUuid(input.classId) ? await db.select().from(classSession).where(eq(classSession.id, input.classId)) : [];
  const a = c ? acceso(e, c, now, await getBookingRules(db)) : null;
  if (!c || !a?.ver) throw new UserFacingError(NO_ENCONTRADA);
  if (!a.entrega) throw new UserFacingError(SIN_PERMISO);
  // Una sola lectura de las reservas de la clase: sus ids (para la clave del aviso) y sus alumnas. Si la clase se movió o
  // cambió de coach, solo las que siguen en pie: a la que canceló sin costo después del cambio su aviso le salió vencido,
  // y no se le tiene que avisar de otra forma (revisión de la tarea 9). Cancelada la clase, todas pasan a `cancelada`.
  const enPie = input.tipo === 'clase_cancelada' ? undefined : inArray(booking.status, HOLDING);
  const reservas = await db
    .select({ id: booking.id, studentId: booking.studentId })
    .from(booking)
    .where(and(eq(booking.classId, c.id), enPie));
  if (reservas.length === 0) return [];
  const ids = new Set(reservas.map((r) => r.id));
  const avisos = await db
    .select({ n: studentNotification, s: { id: student.id, name: student.name, lastName: student.lastName, phone: student.phone } })
    .from(studentNotification)
    .innerJoin(student, eq(student.id, studentNotification.studentId))
    .where(and(eq(studentNotification.kind, input.tipo), inArray(studentNotification.studentId, [...new Set(reservas.map((r) => r.studentId))])));
  // La clave lleva la reserva en su segundo pedazo («cancelada:<reserva>», «movida:<reserva>:<hora>»): solo los de esta clase.
  // «Cambió tu coach» de antes de que se moviera la clase: lo reemplazó «Tu clase cambió de hora», que ya nombra a la coach
  // nueva (y no salió: `vigencia.ts`). No es «no le llegó»: no se enseña. La hora del cambio va en la clave
  // (`coach:<reserva>:<ms>`), en la misma escala que `moved_at`.
  const reemplazado = (key: string) => input.tipo === 'coach_cambiada' && c.movedAt !== null && c.movedAt.getTime() > Number(key.split(':')[2]);
  const deLaClase = avisos.filter((x) => ids.has(x.n.dedupeKey.split(':')[1]) && !reemplazado(x.n.dedupeKey));
  const ultimo = new Map<string, (typeof deLaClase)[number]>();
  for (const x of deLaClase) if (!ultimo.has(x.s.id) || ultimo.get(x.s.id)!.n.createdAt < x.n.createdAt) ultimo.set(x.s.id, x);
  return [...ultimo.values()]
    .map(({ n, s }): Entrega => ({ alumna: s, estado: estadoDe(n), correo: n.emailResult, app: n.pushResult }))
    .sort(
      (x, y) =>
        ORDEN[x.estado] - ORDEN[y.estado] ||
        x.alumna.name.localeCompare(y.alumna.name, 'es') ||
        x.alumna.lastName.localeCompare(y.alumna.lastName, 'es') ||
        (x.alumna.id < y.alumna.id ? -1 : x.alumna.id > y.alumna.id ? 1 : 0),
    );
}
