import { and, desc, eq, gt, inArray, isNull, sql } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { auditLog, booking, classSession, notification, studentNotification, waitlistEntry } from '@/db/schema';
import { coachShortName } from '@/lib/booking/coach-name';
import { ABRE_DIAS_MAX, getBookingRules } from '@/lib/booking/rules';
import { addDays, studioDate, studioInstant, studioTime } from '@/lib/booking/time';
import { errorSummary } from '@/lib/alumna/safe-log';
import { cuantasPorRevisar } from '@/lib/dinero/revisar';
import { UserFacingError } from '@/lib/errors';
import { faltaLista } from '@/lib/panel/lugares';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { listPendingRequests } from '@/lib/team/requests';
import { PUEDEN_AVISAR, type Equipo } from '../acceso';
import type { ClaseEquipo } from '../dia';
import { TIPOS_AVISO_CLASE, entregaDeAvisos, estadoDe, type Entrega, type TipoAvisoClase } from '../entrega';
import { listarPausas } from '../pausas';
import { clasesDeHoy } from './hoy';

/** «Te esperan» del Inicio (spec del panel, parte 2, sección 5.2): una tarjeta por cosa que pide respuesta. */
export type Tarjeta =
  | { tipo: 'pasa_lista'; classId: string; localDate: string; time: string; startsAt: Date; vienen: number }
  | { tipo: 'no_se_entero'; avisoId: string; que: TipoAvisoClase; startsAt: Date; alumna: { id: string; name: string; lastName: string }; clase: { id: string; localDate: string; time: string } }
  | { tipo: 'su_clase'; classId: string; localDate: string; startsAt: Date; message: string; notificationIds: string[] }
  /** `reason`: solo si es de viaje. Los demás no salen en el Inicio ni viajan al navegador, y ninguno se distingue: así no se deduce cuál es de salud. */
  | { tipo: 'pausa'; id: string; createdAt: Date; alumna: { name: string; lastName: string }; desde: string; hasta: string; reason: 'viaje' | null }
  /** `nombre`: el de todos los días (`coachShortName`). `changes`: las frases de `requestChanges` («la presentación», «la certificación», «la foto»), como en Equipo. */
  | { tipo: 'perfil'; id: string; createdAt: Date; nombre: string; teamMemberId: string; changes: string[] }
  /**
   * No sale del servidor: la arma la vista de «Te esperan» con `usePublish().view` (tarea 11; `deLaPublicacion`) y la pega
   * al final, solo con cambios pendientes (`cuantos` > 0). `fallo`: la última publicación terminó mal (`view.lastFailed`;
   * elección 1 del bloque 9); sin cambios pendientes la falla no sale (decisión del usuario en el J3).
   */
  | { tipo: 'publicar'; cuantos: number; fallo?: true; createdAt: null }
  /**
   * «Hay N pagos por revisar» (DIBUJO-q §4.1, aprobado el 2026-12-19): una sola tarjeta con cuántas cosas esperan en
   * «Por revisar» (`cuantasPorRevisar`), solo con «Ver los ingresos». Va primera: es dinero.
   */
  | { tipo: 'pagos'; cuantas: number };

const DE_CLASE = ['pasa_lista', 'no_se_entero', 'su_clase'] as const;
const conClase = (t: Tarjeta): t is Extract<Tarjeta, { startsAt: Date }> => (DE_CLASE as readonly string[]).includes(t.tipo);

/**
 * Primero los pagos por revisar (es dinero; DIBUJO-q §4.1). Luego las que tienen clase, por la hora de su clase (con la misma hora: pasa lista, no se ha enterado, su clase
 * cambió); luego pausas, cambios de perfil y cambios sin publicar, de la más vieja a la más nueva (lectura 8 de la spec).
 * «Cambios sin publicar» no guarda fecha y va al final.
 */
export function ordenarTarjetas(t: Tarjeta[]): Tarjeta[] {
  const pagos = t.filter((x) => x.tipo === 'pagos');
  const clase = t.filter(conClase).sort((a, b) => +a.startsAt - +b.startsAt || DE_CLASE.indexOf(a.tipo) - DE_CLASE.indexOf(b.tipo) || desempate(a, b));
  const resto = t.filter((x) => !conClase(x) && x.tipo !== 'pagos') as Exclude<Tarjeta, { startsAt: Date } | { tipo: 'pagos' }>[];
  resto.sort((a, b) => (a.createdAt === null ? (b.createdAt === null ? 0 : 1) : b.createdAt === null ? -1 : +a.createdAt - +b.createdAt) || cmp(idDe(a), idDe(b)));
  return [...pagos, ...clase, ...resto];
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const idDe = (t: Exclude<Tarjeta, { startsAt: Date } | { tipo: 'pagos' }>) => ('id' in t ? t.id : '');

/** A la misma hora y del mismo tipo: «no se ha enterado» por la alumna (nombre, apellido) y su aviso; las otras, por la clase. */
function desempate(a: Extract<Tarjeta, { startsAt: Date }>, b: Extract<Tarjeta, { startsAt: Date }>) {
  if (a.tipo === 'no_se_entero' && b.tipo === 'no_se_entero') {
    return a.alumna.name.localeCompare(b.alumna.name, 'es') || a.alumna.lastName.localeCompare(b.alumna.lastName, 'es') || cmp(a.avisoId, b.avisoId);
  }
  return cmp('classId' in a ? a.classId : a.clase.id, 'classId' in b ? b.classId : b.clase.id);
}

const tiene = (e: Equipo, ...p: PermissionKey[]) => p.some((x) => e.permissions.has(x));

/** «Pasa lista»: las clases de hoy que da esta persona, con la lista abierta y alguna sin marcar. */
async function pasaLista(db: DbOrTx, e: Equipo, now: Date): Promise<Tarjeta[]> {
  if (!e.permissions.has('lista.pasar')) return [];
  const clases = await clasesDeHoy(db, e, now);
  return clases
    .filter((c) => c.status === 'programada' && c.acceso.esSuya && c.acceso.pasarLista && faltaLista(c))
    .map((c) => ({ tipo: 'pasa_lista' as const, classId: c.id, localDate: c.localDate, time: c.time, startsAt: c.startsAt, vienen: c.ocupados }));
}

/** Las alumnas con alguna reserva o fila en esa clase, también las canceladas. */
async function alumnasDe(db: DbOrTx, classId: string): Promise<string[]> {
  const conLugar = await db.selectDistinct({ id: booking.studentId }).from(booking).where(eq(booking.classId, classId));
  const enFila = await db.selectDistinct({ id: waitlistEntry.studentId }).from(waitlistEntry).where(eq(waitlistEntry.classId, classId));
  return [...new Set([...conLugar, ...enFila].map((x) => x.id))];
}

/** Un aviso de clase que nadie le ha hecho llegar a la alumna: su entrega (con su teléfono), su tipo y su clase. */
export type SinEnterarse = Entrega & { tipo: TipoAvisoClase; clase: { id: string; localDate: string; startsAt: Date } };

/**
 * «No se ha enterado»: una por alumna y clase, con su **último** aviso de clase (cancelada, movida, cambio de coach,
 * cambio de hora en la fila, lugar cambiado o reserva cancelada por un reformer fuera de uso), cuando ese último
 * quedó en «no le llegó», ella no lo ha abierto, la clase todavía no empieza y no hay «Ya se enteró» en la bitácora (spec 5.2). Primero se elige el último y luego se mira su estado: si el
 * último sí le llegó, no hay tarjeta aunque uno de antes no le haya llegado. Usa `entregaDeAvisos` por clase (que decide
 * el estado y quién puede verlo).
 *
 * Es la única definición: la tarjeta (`noSeHanEnterado`), la hoja y «Ya se enteró» (`no-se-entero.ts`) la usan, para
 * que no puedan contar distinto. Con `soloClase`, solo esa clase, y un error de acceso (no ve la clase) se lanza en vez
 * de esconderse: la hoja lo dice.
 */
export async function sinEnterarse(db: DbOrTx, e: Equipo, now: Date, soloClase?: string): Promise<SinEnterarse[]> {
  if (!tiene(e, ...PUEDEN_AVISAR)) return [];
  // El segundo pedazo de la clave del aviso es la reserva o la fila (`refDeLaClave` en `entrega.ts`; esta es su copia en
  // SQL: si cambia una, cambia la otra).
  const ref = sql<string>`split_part(${studentNotification.dedupeKey}, ':', 2)`;
  // Tope: una clase se abre a lo más `ABRE_DIAS_MAX` días antes (`rules.ts`); un aviso más viejo no puede ser de una clase
  // que no ha empezado. Así la lectura no crece con la historia.
  const desde = studioInstant(addDays(studioDate(now), -ABRE_DIAS_MAX), '00:00');
  const suyas = soloClase ? await alumnasDe(db, soloClase) : null;
  if (suyas?.length === 0) return [];
  const avisos = await db
    .select({
      classId: classSession.id, tipo: studentNotification.kind, localDate: classSession.localDate, startsAt: classSession.startsAt,
      deliveredAt: studentNotification.deliveredAt, emailResult: studentNotification.emailResult, pushResult: studentNotification.pushResult, readAt: studentNotification.readAt,
    })
    .from(studentNotification)
    // Con una sola clase, solo sus reservas y sus filas (van por índice), y los avisos de esas alumnas: no las de todo el estudio.
    .leftJoin(booking, and(sql`${booking.id}::text = ${ref}`, soloClase ? eq(booking.classId, soloClase) : undefined))
    .leftJoin(waitlistEntry, and(sql`${waitlistEntry.id}::text = ${ref}`, soloClase ? eq(waitlistEntry.classId, soloClase) : undefined))
    .innerJoin(classSession, sql`${classSession.id} = coalesce(${booking.classId}, ${waitlistEntry.classId})`)
    // Sin filtrar por `deliveredAt`: un aviso más nuevo que sigue `enviando` también cuenta, para que el «último» sea él y no
    // uno viejo que no le llegó (spec 5.2: `enviando` no cuenta; segunda revisión, N8). El estado se filtra después,
    // sobre el último, y el tope acota la lectura.
    .where(
      and(
        inArray(studentNotification.kind, [...TIPOS_AVISO_CLASE]),
        gt(studentNotification.createdAt, desde),
        gt(classSession.startsAt, now),
        soloClase ? eq(classSession.id, soloClase) : undefined,
        suyas ? inArray(studentNotification.studentId, suyas) : undefined,
      ),
    );
  // Solo se piden las clases con algún aviso sin leer que no le llegó (con `estadoDe`, la misma regla de `entrega.ts`):
  // sin uno así no puede haber tarjeta. En esas se miran todos los tipos, para elegir bien el último de cada alumna.
  const conPendiente = new Set(avisos.filter((n) => n.readAt === null && estadoDe(n) === 'no_le_llego').map((n) => n.classId));
  if (conPendiente.size === 0) return [];
  const pares = new Map<string, (typeof avisos)[number]>();
  for (const n of avisos) if (conPendiente.has(n.classId)) pares.set(`${n.classId}:${n.tipo}`, n);
  const rules = await getBookingRules(db);
  // Una por una, no con `Promise.all`: «Ya se enteró» llama aquí dentro de una transacción (un solo cliente de
  // node-postgres), y encimar consultas en un cliente es obsoleto en pg 8 y se quita en pg 9. Son pocas clases.
  const porPar: { c: (typeof avisos)[number]; entregas: Entrega[] }[] = [];
  for (const c of pares.values()) {
    try {
      porPar.push({ c, entregas: await entregaDeAvisos(db, e, { classId: c.classId, tipo: c.tipo as TipoAvisoClase }, now, rules) });
    } catch (err) {
      // No ve esa clase o no puede: en «Te esperan» no es para esta persona; en la hoja se dice.
      if (err instanceof UserFacingError && !soloClase) porPar.push({ c, entregas: [] });
      else throw err;
    }
  }
  type Ultimo = Entrega & { tipo: TipoAvisoClase; cls: (typeof avisos)[number] };
  // El más nuevo; con la misma hora, un orden fijo (por tipo y luego por aviso) para que no dependa de cómo llegaron.
  const masNuevo = (x: Ultimo, a: Ultimo) =>
    (+x.avisoAt - +a.avisoAt || TIPOS_AVISO_CLASE.indexOf(x.tipo) - TIPOS_AVISO_CLASE.indexOf(a.tipo) || cmp(x.avisoId, a.avisoId)) > 0;
  const ultimo = new Map<string, Ultimo>();
  for (const { c, entregas } of porPar) {
    for (const x of entregas) {
      const k = `${x.alumna.id}:${c.classId}`;
      const nuevo: Ultimo = { ...x, tipo: c.tipo as TipoAvisoClase, cls: c };
      const a = ultimo.get(k);
      if (!a || masNuevo(nuevo, a)) ultimo.set(k, nuevo);
    }
  }
  const pendientes = [...ultimo.values()].filter((x) => x.estado === 'no_le_llego' && !x.leido);
  const ids = pendientes.map((x) => x.avisoId);
  const ya = new Set(
    ids.length
      ? (await db.select({ id: auditLog.entityId }).from(auditLog).where(and(eq(auditLog.action, 'aviso.enterada'), eq(auditLog.entity, 'student_notification'), inArray(auditLog.entityId, ids)))).map((x) => x.id)
      : [],
  );
  return pendientes
    .filter((x) => !ya.has(x.avisoId))
    .map(({ tipo, cls, ...x }): SinEnterarse => ({ ...x, tipo, clase: { id: cls.classId, localDate: cls.localDate, startsAt: cls.startsAt } }));
}

/**
 * Una clase cancelada con quiénes perdieron su lugar por cualquier cancelación de esa clase y aún no lo saben, para decirlo en
 * la clase: las mismas de «Te esperan», con su permiso. Si se canceló, se volvió a abrir y se canceló otra vez, también quien no
 * supo de la primera: puede creer que aún tiene clase. Las de otro aviso (cambió su reformer) no van. Si esa
 * lectura falla, la clase se abre igual, sin ellas. Pide el pool (`Db`): en una transacción, el fallo la dejaría inservible.
 */
export async function conSinEnterarse(db: Db, e: Equipo, c: ClaseEquipo, now: Date): Promise<ClaseEquipo> {
  if (!c.cancelada || c.startsAt <= now) return c;
  try {
    const ellas = (await sinEnterarse(db, e, now, c.id)).filter((x) => x.tipo === 'clase_cancelada').map((x) => ({ name: x.alumna.name, lastName: x.alumna.lastName }));
    return { ...c, cancelada: { ...c.cancelada, sinEnterarse: ellas.sort((a, b) => a.name.localeCompare(b.name, 'es')) } };
  } catch (err) {
    console.error('No se pudo leer quién no se ha enterado de una clase cancelada', errorSummary(err));
    return c;
  }
}

/** Las tarjetas «no se ha enterado» de «Te esperan» (sin el teléfono: la tarjeta no lo enseña). */
export async function noSeHanEnterado(db: DbOrTx, e: Equipo, now: Date) {
  return (await sinEnterarse(db, e, now)).map(
    (x): Extract<Tarjeta, { tipo: 'no_se_entero' }> => ({
      tipo: 'no_se_entero', avisoId: x.avisoId, que: x.tipo, startsAt: x.clase.startsAt,
      alumna: { id: x.alumna.id, name: x.alumna.name, lastName: x.alumna.lastName },
      clase: { id: x.clase.id, localDate: x.clase.localDate, time: studioTime(x.clase.startsAt) },
    }),
  );
}

/** «Su clase cambió»: avisos propios sin leer cuya clase (por su fecha) es de hoy o de mañana. Una por clase, con el último. */
async function suClase(db: DbOrTx, e: Equipo, now: Date): Promise<Tarjeta[]> {
  const hoy = studioDate(now);
  const rows = await db
    .select({ id: notification.id, message: notification.message, createdAt: notification.createdAt, classId: classSession.id, localDate: classSession.localDate, startsAt: classSession.startsAt })
    .from(notification)
    .innerJoin(classSession, sql`${classSession.id}::text = ${notification.refId}`)
    .where(and(eq(notification.userId, e.id), isNull(notification.readAt), inArray(classSession.localDate, [hoy, addDays(hoy, 1)])))
    .orderBy(desc(notification.createdAt));
  const porClase = new Map<string, Extract<Tarjeta, { tipo: 'su_clase' }>>();
  for (const r of rows) {
    const t = porClase.get(r.classId);
    if (t) t.notificationIds.push(r.id);
    else porClase.set(r.classId, { tipo: 'su_clase', classId: r.classId, localDate: r.localDate, startsAt: r.startsAt, message: r.message, notificationIds: [r.id] });
  }
  return [...porClase.values()];
}

/**
 * Lo que lee cada tarjeta que no es de clase. Se puede reemplazar en las pruebas. «Cambios sin publicar» no está aquí:
 * el layout del panel ya arma la vista de publicar en cada página (`PublishProvider`), y leerla otra vez duplicaría ese
 * cálculo; la tarjeta la pone la vista con `usePublish()` (tarea 11).
 */
export type Fuentes = {
  pausas: (db: DbOrTx, e: Equipo, now: Date) => Promise<Tarjeta[]>;
  perfiles: (db: DbOrTx, e: Equipo) => Promise<Tarjeta[]>;
  pagos: (db: DbOrTx, e: Equipo) => Promise<Tarjeta[]>;
};
export const FUENTES: Fuentes = {
  pausas: async (db, e, now) =>
    (await listarPausas(db, e, now)).map((p) => ({
      tipo: 'pausa' as const, id: p.id, createdAt: p.createdAt, alumna: { name: p.student.name, lastName: p.student.lastName },
      desde: p.from, hasta: p.to, reason: p.reason === 'viaje' ? 'viaje' : null,
    })),
  // `Equipo` ya trae lo que pide el `Actor` de los permisos (id, nombre y permisos).
  perfiles: async (db, e) =>
    (await listPendingRequests(db, e)).map((r) => ({ tipo: 'perfil' as const, id: r.id, createdAt: r.createdAt, nombre: coachShortName(r.name), teamMemberId: r.teamMemberId, changes: r.changes })),
  // Una tarjeta por todas, no una por cosa: el detalle está en «Por revisar».
  pagos: async (db, e) => {
    const cuantas = await cuantasPorRevisar(db, e);
    return cuantas > 0 ? [{ tipo: 'pagos' as const, cuantas }] : [];
  },
};

/** Los pagos por revisar, sin tumbar las demás tarjetas si su lectura falla: el aviso no sale y «Por revisar» sigue en su página. */
async function pagosSinTumbar(db: Db, e: Equipo, f: Fuentes): Promise<Tarjeta[]> {
  try {
    return await f.pagos(db, e);
  } catch (err) {
    console.error('No se pudieron contar los pagos por revisar', errorSummary(err));
    return [];
  }
}

/**
 * «Te esperan», en orden. Cada tarjeta solo con su permiso. Las lecturas van en paralelo: por eso pide el pool (`Db`) y
 * no una transacción, que tiene una sola conexión y no admite consultas a la vez.
 */
export async function leerTeEsperan(db: Db, e: Equipo, now: Date, f: Fuentes = FUENTES): Promise<Tarjeta[]> {
  const partes = await Promise.all([
    pasaLista(db, e, now),
    noSeHanEnterado(db, e, now),
    suClase(db, e, now),
    e.permissions.has('pausas.contestar') ? f.pausas(db, e, now) : [],
    e.permissions.has('perfil.aprobar') ? f.perfiles(db, e) : [],
    e.permissions.has('caja.ingresos') ? pagosSinTumbar(db, e, f) : [],
  ]);
  return ordenarTarjetas(partes.flat());
}
