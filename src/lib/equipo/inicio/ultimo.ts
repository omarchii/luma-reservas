import { aliasedTable, and, desc, eq, exists, inArray, isNotNull, isNull, notExists, or, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, creditMovement, student, user } from '@/db/schema';
import { activityText, groupActivity } from '@/lib/activity';
import { nombreDePila } from '@/lib/alumna-borrada';
import { VER_COMO, listRecentAudit } from '@/lib/audit';
import { laHora, studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import type { PermissionKey } from '@/lib/permissions/catalog';
import type { Equipo } from '../acceso';
import { sinElMotivo } from '../saldo';
import { sinElCobro } from '../ventas';

/**
 * Qué permiso pide cada `entity` de la bitácora para salir en «Lo último» (5.8): clases y listas, `clases.ver_todas`;
 * alumnas y paquetes, `alumnas.ver`; la página y las cuentas, `cuentas.gestionar` (así Recepción no ve lo
 * de la página); el horario y los reformers de Ajustes, `clases.ver_todas`. Una prueba revisa que
 * toda entidad del código esté aquí. `null`: no sale nunca.
 */
export const PERMISO_DE_ENTIDAD: Record<string, PermissionKey | null> = {
  clase: 'clases.ver_todas',
  dia: 'clases.ver_todas',
  reserva: 'clases.ver_todas',
  student_notification: 'clases.ver_todas',
  alumna: 'alumnas.ver',
  estudio: 'cuentas.gestionar',
  equipo: 'cuentas.gestionar',
  galeria: 'cuentas.gestionar',
  publicacion: 'cuentas.gestionar',
  solicitud: 'cuentas.gestionar',
  user: 'cuentas.gestionar',
  // Los puestos de Permisos (plan de Ajustes, A5): son de quien maneja las cuentas, como las cuentas.
  puesto: 'cuentas.gestionar',
  // Ajustes (2b; decisión del usuario del 2026-12-08): el horario y los reformers salen para quien ve todas las clases
  // (sus frases no traen dinero ni datos de una alumna); paquetes, políticas, textos e ícono no salen (los de paquetes
  // traen el precio, y el dinero no entra en el Inicio).
  horario: 'clases.ver_todas',
  reformer: 'clases.ver_todas',
  icono: null,
  paquete: null,
  politica: null,
  textos: null,
  // El dinero (3a): nada sale en el Inicio hasta su dibujo (el aviso de «Por revisar» llega con el 3b).
  por_revisar: null,
  venta: null,
  aviso_pasarela: null,
  // Se borraron los datos de una alumna que lo pidió (`pnpm alumna:borrar`): queda en la base, no se enseña.
  borrado: null,
  // Lo que se bajó a Excel: se ve en la hoja de «Bajar todo» (`ultimasBajadas`), no aquí.
  exportacion: null,
};

export type Renglon = { id: string; quien: string; texto: string; at: Date; cuando: string };

/** «hace 5 min», «hace 1 h», o la hora si fue antes de hoy. */
export function haceCuanto(at: Date, now: Date): string {
  const min = Math.floor((+now - +at) / 60_000);
  if (min < 1) return 'ahora';
  if (studioDate(at) !== studioDate(now)) return timeLabel(studioTime(at));
  return min < 60 ? `hace ${min} min` : `hace ${Math.floor(min / 60)} h`;
}
const corto = (n: string | null) => (n ?? 'LÜMA').trim().split(/\s+/)[0];

/**
 * Lo que «Lo último» no enseña de la bitácora: el cobro de una venta (el dinero no entra en el Inicio, spec parte 2,
 * «No entra») y el motivo de devolver o ajustar (puede hablar de su salud). La ficha lo trae completo.
 */
const sinLoPrivado = (action: string, summary: string) => {
  if (action === 'alumna.vender') return sinElCobro(summary);
  if (action === 'alumna.devolver' || action === 'alumna.ajustar') return sinElMotivo(summary);
  return summary;
};

/**
 * Cuántos renglones de la bitácora se piden: se enseñan cuatro, y el margen cubre las repetidas seguidas que
 * `groupActivity` vuelve una. Lo que no se puede ver y «Ver como» ya van fuera en la consulta, así que no gastan el
 * tope. Una tanda de más de 12 repetidas seguidas dice «(12 veces)».
 */
const TOPE_BITACORA = 12;

/** Los cuatro más recientes de lo que hizo el equipo, lo que hizo la alumna desde su app y las listas pasadas. */
export async function leerUltimo(db: DbOrTx, e: Equipo, now: Date): Promise<Renglon[]> {
  const ve = (p: PermissionKey | null | undefined) => !!p && e.permissions.has(p);
  const out: Omit<Renglon, 'cuando'>[] = [];

  // 1. La bitácora (sin Soporte), solo las entidades con su permiso (en la consulta, antes del tope);
  //    sin «Ver como» (también en la consulta; `groupActivity` lo quitaría después y gastaría el tope) y juntas las
  //    repetidas. Si no puede ver ninguna entidad, no se consulta.
  const entidades = Object.entries(PERMISO_DE_ENTIDAD)
    .filter(([, p]) => ve(p))
    .map(([entidad]) => entidad);
  const audit = entidades.length ? await listRecentAudit(db, TOPE_BITACORA, { entities: entidades, exceptActions: Object.values(VER_COMO) }) : [];
  // La frase la arma `activityText`: «Dani canceló…», «Gaby pidió…» (ya trae sujeto), «La página quedó
  // publicada» (tal cual). Si empieza con el nombre de pila, se parte en quién y qué; si no, quién va vacío.
  // Lo privado se corta antes de `groupActivity`, para que se junten las que solo cambian en eso.
  const filas = audit.map((r) => ({ id: r.id, action: r.action, summary: sinLoPrivado(r.action, r.summary), actorName: r.actorName, createdAt: r.createdAt }));
  for (const g of groupActivity(filas, now))
    for (const i of g.items) {
      const frase = activityText({ actorName: i.actorName, summary: i.summary, action: i.action });
      const primero = corto(i.actorName);
      const conNombre = frase.startsWith(`${primero} `);
      const texto = conNombre ? frase.slice(primero.length + 1) : frase;
      out.push({ id: `a:${i.id}`, quien: conNombre ? primero : '', texto: i.times > 1 ? `${texto} (${i.times} veces)` : texto, at: i.createdAt });
    }

  if (ve('clases.ver_todas')) {
    // 2. Lo que hizo la alumna, en clases no canceladas. Quién lo hizo sale de sus movimientos de clases
    //    (`credit_movement.actor_kind`, que escriben reservar, cancelar, cambiar, cancelar una clase y las pausas):
    //    reservó, si el primer movimiento de la reserva es una `reserva` suya (la de un cambio de clase empieza con
    //    `cambio`); canceló, si su movimiento `cancelacion` o `cancelacion_tarde` fue suyo. Así quedan fuera el equipo,
    //    Soporte, el sistema, las pausas y los cambios.
    //    El filtro va en la consulta (`exists`), antes del tope: si se filtrara después, 20 reservas o cancelaciones
    //    más nuevas del equipo dejaban fuera lo de la alumna. Postgres vuelve los `exists` un semi-join (y el `not
    //    exists`, un anti-join): no recorre `credit_movement` una vez por reserva.
    //    Dos consultas: con una sola ordenada por `cancelledAt desc`, los vacíos van primero y llenan el tope.
    const cols = { id: booking.id, status: booking.status, createdAt: booking.createdAt, cancelledAt: booking.cancelledAt, name: student.name, startsAt: classSession.startsAt };
    const base = () => db.select(cols).from(booking).innerJoin(student, eq(student.id, booking.studentId)).innerJoin(classSession, eq(classSession.id, booking.classId));
    const m = aliasedTable(creditMovement, 'm');
    const antes = aliasedTable(creditMovement, 'antes');
    // Reservó ella: su primer movimiento es una `reserva` suya. El `id` (uuid al azar) solo hace el orden estable: no
    // dice cuál se creó primero. Hoy no importa: el movimiento que abre una reserva va en su propia transacción, antes
    // que cualquier otro de ella, y `created_at` (la hora de la base) ya los separa; dos con la misma hora solo salen en
    // una misma transacción (la fila: `pausa` y `reserva`), y esos nunca son el primero.
    const reservoElla = exists(
      db
        .select({ uno: sql`1` })
        .from(m)
        .where(
          and(
            eq(m.bookingId, booking.id),
            eq(m.reason, 'reserva'),
            eq(m.actorKind, 'alumna'),
            notExists(
              db
                .select({ uno: sql`1` })
                .from(antes)
                .where(and(eq(antes.bookingId, m.bookingId), sql`(${antes.createdAt}, ${antes.id}) < (${m.createdAt}, ${m.id})`)),
            ),
          ),
        ),
    );
    const canceloElla = exists(
      db
        .select({ uno: sql`1` })
        .from(m)
        .where(and(eq(m.bookingId, booking.id), inArray(m.reason, ['cancelacion', 'cancelacion_tarde']), eq(m.actorKind, 'alumna'))),
    );
    const nuevas = await base()
      .where(and(eq(classSession.status, 'programada'), reservoElla))
      .orderBy(desc(booking.createdAt), desc(booking.id))
      .limit(20);
    const canceladas = await base()
      .where(and(eq(classSession.status, 'programada'), isNotNull(booking.cancelledAt), canceloElla))
      .orderBy(desc(booking.cancelledAt), desc(booking.id))
      .limit(20);
    for (const b of nuevas) out.push({ id: `r:${b.id}`, quien: nombreDePila(b.name), texto: `reservó la clase de ${laHora(studioTime(b.startsAt))}`, at: b.createdAt });
    for (const b of canceladas)
      out.push({ id: `c:${b.id}`, quien: nombreDePila(b.name), texto: `canceló ${b.status === 'cancelada_tarde' ? 'tarde' : 'a tiempo'} la de ${laHora(studioTime(b.startsAt))}`, at: b.cancelledAt! });

    // 3. Las listas pasadas: un renglón por clase, a la hora de su última marca (pasar lista no va a la bitácora).
    const marcas = await db
      .select({ classId: booking.classId, at: booking.attendanceAt, quien: user.name, startsAt: classSession.startsAt })
      .from(booking)
      .innerJoin(classSession, eq(classSession.id, booking.classId))
      .leftJoin(user, eq(user.id, booking.attendanceBy))
      // Lo que hace Soporte no sale (5.8).
      .where(and(isNotNull(booking.attendanceAt), or(isNull(user.id), eq(user.support, false))))
      .orderBy(desc(booking.attendanceAt), desc(booking.id))
      .limit(60);
    const vistas = new Set<string>();
    for (const m of marcas) {
      if (vistas.has(m.classId)) continue;
      vistas.add(m.classId);
      const hora = laHora(studioTime(m.startsAt));
      // Si la cuenta que marcó ya no existe (`attendance_by` queda vacío), la frase va sin quién y completa, como las de
      // `activityText` que no llevan sujeto («Se cargó…»): no es algo que hizo LÜMA.
      out.push({ id: `l:${m.classId}`, ...(m.quien === null ? { quien: '', texto: `Se pasó lista de ${hora}` } : { quien: corto(m.quien), texto: `pasó lista de ${hora}` }), at: m.at! });
    }
  }
  return out
    .sort((a, b) => +b.at - +a.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .slice(0, 4)
    .map((r) => ({ ...r, cuando: haceCuanto(r.at, now) }));
}
