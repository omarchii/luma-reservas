import { and, asc, countDistinct, eq, gt, inArray, isNull, or } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, packageAdjustment, paymentHold, reformer, student, studentNote, studentPackage, user, waitlistEntry } from '@/db/schema';
import { getEmergencyContacts } from '@/lib/alumna/contacto-emergencia';
import { getHealthMany } from '@/lib/alumna/health';
import { coachViews, type CoachView } from '@/lib/alumna/horario';
import { clasesQuedan, saldoResumen } from '@/lib/alumna/saldo';
import { shownName } from '@/lib/audit';
import type { CancelOrigen } from '@/lib/booking/class-cancel';
import { ESPERA_ACTIVA, porQueNoSeCierra } from '@/lib/booking/clase-sola';
import { loadPackages } from '@/lib/booking/core';
import { HOLDING, alCancelarLaClase, haySiguiente, modoEspera, reservaCerrada } from '@/lib/booking/decide';
import { diasAbiertos, veLaAlumna } from '@/lib/booking/dias-abiertos';
import { coachesQueYaNoDan } from '@/lib/booking/reabrir';
import { getBookingRules } from '@/lib/booking/rules';
import { studioDate, studioTime } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import type { PhotoStorage } from '@/lib/photos/storage';
import { isUuid } from '@/lib/validation';
import { NO_ENCONTRADA, acceso, termino, type Acceso, type Equipo } from './acceso';

/*
 * El día y una clase, como los ve el equipo en el panel. Lo de salud sale solo en `claseParaEquipo`, solo a quien tiene
 * `acceso.salud` en esa clase y solo por `saludDe`: lesión y embarazo de `getHealthMany` (la única lectura de la salud) y el
 * contacto de emergencia de `student` (`getEmergencyContacts`, 0028). Nada de salud va al registro del servidor, a la
 * bitácora ni a un error.
 */

export type SaludParaEquipo = { lesion: string | null; embarazo: boolean; emergencia: { nombre: string; telefono: string } | null };
export type ReservaEquipo = {
  id: string;
  alumna: { id: string; name: string; lastName: string };
  status: 'reservada' | 'tomada' | 'falta';
  attendance: 'llego' | 'falta' | null;
  /**
   * «sin clases»: es su última reserva en pie y después de esta no le queda ninguna clase vigente (sin Ilimitado); «vence
   * ese día»: el paquete de esta reserva vence el día de la clase y no tiene otro detrás. En clases que ya terminaron, ninguna.
   */
  marcas: { sinClases: boolean; venceEseDia: boolean };
  /** Solo en `claseParaEquipo`, solo con `acceso.salud` y solo si la alumna dio su permiso; si no, null. */
  salud: SaludParaEquipo | null;
  /** La nota del equipo sobre ella (D-36, 4): la ve quien ve la clase. */
  notaAlumna: string | null;
};
/**
 * Un lugar apartado mientras una alumna paga en línea (spec 3b §5, §9): quién, con su nombre completo («Sofía Martínez», como
 * el dibujo de H8), y hasta qué hora se le guarda (`expires_at` del apartado). No es una reserva: no está en `ocupados`.
 */
export type LugarEnPago = { alumna: { id: string; nombre: string }; hasta: Date };
/** `enPago`: solo está si el lugar está apartado mientras alguien paga (el salón lo pinta con H8, `DIBUJO-q.md` §4.12). */
export type LugarEquipo = { reformer: { id: string; number: number; label: string }; reserva: ReservaEquipo | null; apartado: boolean; enPago?: LugarEnPago };
export type ClaseEquipo = {
  id: string;
  localDate: string;
  time: string;
  startsAt: Date;
  durationMinutes: number;
  status: 'programada' | 'cancelada';
  terminada: boolean;
  cancelReason: string | null;
  /**
   * Solo si se canceló: cómo (`clase` si fue sola o es de antes de guardarse el origen; `dia`, `manana` o `tarde` si fue al
   * cerrar; `horario` si la quitó un horario nuevo) y quién, por su nombre (`shownName`: Soporte no sale); `null` si fue el
   * sistema, Soporte o una cancelación de antes de la 0023 (en la pantalla, «el estudio»). `sinCoach`: su coach ya no da
   * clases, así que «Volver a abrir» no la abre (`reabrir`). Igual que `ClaseDeLaSemana.cancelada`. `sinEnterarse`: a quiénes
   * no les llegó que se canceló; solo en `conSinEnterarse`, a quien puede avisarles.
   */
  cancelada: { origen: CancelOrigen; por: string | null; sinCoach?: boolean; sinEnterarse?: { name: string; lastName: string }[] } | null;
  /**
   * Si el lugar que se libere ahora pasa a la primera de la fila: la reserva sigue abierta (`reservaCerrada`, como
   * `offerFreePlaces`) y `modoEspera` da `turnos` (falta más de `esperaDejaDeOfrecerMinutos` y el estudio no quitó los
   * turnos). Si no, «Su lugar pasa a …» no se dice (B8). No mira si la clase se canceló ni si hay fila.
   */
  ofreceLugar: boolean;
  /**
   * Qué pasaría si se cancela ahora, con la misma regla que `cancelClassInTx` (`alCancelarLaClase`). `avisadas`: las alumnas que
   * reciben el aviso, cada una una vez: las que tienen lugar y la que canceló tarde y le costó. Van sus ids y no cuántas, para
   * contar por día sin repetir a la que está en dos clases. `regresan`: cuántas reservas regresan (su clase o su día).
   * `null` si esta persona no la puede cancelar o ya se canceló.
   */
  siSeCancela: { avisadas: string[]; regresan: number } | null;
  /**
   * Se abrió sola (crítica 1, F1) y su día sigue sin abrir para las alumnas: se pinta como abierta. Con su día ya abierto,
   * `false`: es como las demás.
   */
  abiertaSola: boolean;
  /** Abierta sola y sin reservas en pie ni espera activa: tocarla pregunta «¿Cerrar esta clase?» (`porQueNoSeCierra`). */
  cerrable: boolean;
  /** Hora con la que se creó, si el equipo la movió ("08:00"). */
  movidaDe: string | null;
  coach: CoachView;
  /**
   * Las reservas en pie. En una cancelada ya no hay ninguna: ahí son las que tenía al cancelarse, las que se cancelaron con
   * ella (`cancelClassInTx` les pone la misma hora que a la clase); no las que la alumna canceló antes, a tiempo o tarde,
   * ni las que se cayeron por una pausa o un cambio de clase. Así la coach ve «3 alumnas» en su Inicio (bloque 9).
   */
  ocupados: number;
  lugares: LugarEquipo[];
  nota: string | null;
  /** Solo en `claseParaEquipo`: la fila de espera en su orden. */
  fila: { alumna: { id: string; name: string; lastName: string }; status: 'esperando' | 'ofrecida'; venceOferta: Date | null }[];
  acceso: Acceso;
};

type Opts = {
  storage?: Pick<PhotoStorage, 'url'>;
  /** Sin las marcas de saldo: no lee paquetes (el Inicio no las enseña). */
  sinMarcas?: boolean;
};
type ClassRow = typeof classSession.$inferSelect;

async function armar(db: DbOrTx, e: Equipo, rows: ClassRow[], now: Date, detalle: boolean, opts: Opts): Promise<ClaseEquipo[]> {
  const rules = await getBookingRules(db);
  const visibles = rows.map((c) => ({ c, a: acceso(e, c, now, rules) })).filter((x) => x.a.ver);
  if (visibles.length === 0) return [];
  const ids = visibles.map((x) => x.c.id);
  const coaches = new Map((await coachViews(db, visibles.map((x) => x.c.coachId), opts.storage)).map((c) => [c.id, c]));
  // Quién canceló, con el nombre como lo ve el estudio (como `semanaParaEquipo`): una lectura para todas las del día.
  const porIds = [...new Set(visibles.map((x) => x.c.cancelledBy).filter((id): id is string => id !== null))];
  const nombres = new Map(
    porIds.length > 0 ? (await db.select({ id: user.id, name: shownName }).from(user).where(inArray(user.id, porIds))).map((u) => [u.id, u.name]) : [],
  );
  const yaNoDan = await coachesQueYaNoDan(db, visibles.filter((x) => x.c.status === 'cancelada').map((x) => x.c.coachId));
  const reservas = await db
    .select({ b: booking, s: { id: student.id, name: student.name, lastName: student.lastName } })
    .from(booking)
    .innerJoin(student, eq(student.id, booking.studentId))
    .where(and(inArray(booking.classId, ids), inArray(booking.status, HOLDING)));
  // Las perdidas de las clases que puede cancelar: si son de un Ilimitado y si ya se las devolvieron (`siSeCancela`). Una
  // sola lectura para todas.
  const porCancelar = visibles.filter((x) => x.a.cancelar).map((x) => x.c.id);
  const perdidas =
    porCancelar.length > 0
      ? await db
          .select({ id: booking.id, classId: booking.classId, studentId: booking.studentId, status: booking.status, clases: studentPackage.classes, devolucion: packageAdjustment.id })
          .from(booking)
          .innerJoin(studentPackage, eq(studentPackage.id, booking.packageId))
          .leftJoin(packageAdjustment, and(eq(packageAdjustment.bookingId, booking.id), eq(packageAdjustment.kind, 'devolver'), isNull(packageAdjustment.undoneAt)))
          .where(and(inArray(booking.classId, porCancelar), inArray(booking.status, ['falta', 'cancelada_tarde'])))
      : [];
  const siSeCancela = (classId: string): ClaseEquipo['siSeCancela'] => {
    const enPie = reservas.filter((r) => r.b.classId === classId && r.b.status !== 'falta').map((r) => ({ id: r.b.id, studentId: r.s.id, status: r.b.status, ilimitado: false, devuelta: false }));
    const suyas = perdidas.filter((p) => p.classId === classId).map((p) => ({ id: p.id, studentId: p.studentId, status: p.status, ilimitado: p.clases === null, devuelta: p.devolucion !== null }));
    const { avisos, regresan } = alCancelarLaClase([...enPie, ...suyas], rules.ilimitadoTardeGastaDia);
    return { avisadas: avisos.map((b) => b.studentId), regresan: regresan.length };
  };
  // La nota del equipo de cada alumna de estas clases (D-36, 4). `ids` ya son las clases, por eso este se llama `alumnasIds`.
  const alumnasIds = [...new Set(reservas.map((r) => r.s.id))];
  const notas = new Map(
    alumnasIds.length > 0
      ? (await db.select({ id: studentNote.studentId, text: studentNote.text }).from(studentNote).where(inArray(studentNote.studentId, alumnasIds))).map((n) => [n.id, n.text])
      : [],
  );
  // Lo apartado por una oferta, con el mismo filtro que `takenReformers` (la única cuenta de lugares) con `now`: una
  // oferta vencida que el reloj aún no barre ya no aparta.
  const ofertas = await db
    .select({ classId: waitlistEntry.classId, reformerId: waitlistEntry.reformerId })
    .from(waitlistEntry)
    .where(and(inArray(waitlistEntry.classId, ids), ofertaEnPie(now)));
  // Los lugares apartados mientras pagan en línea: cuentan por su estado, no por su hora, como en `takenReformers`.
  const pagando =
    ids.length === 0
      ? []
      : await db
          .select({ classId: paymentHold.classId, reformerId: paymentHold.reformerId, hasta: paymentHold.expiresAt, s: { id: student.id, name: student.name, lastName: student.lastName } })
          .from(paymentHold)
          .innerJoin(student, eq(student.id, paymentHold.studentId))
          .where(and(inArray(paymentHold.classId, ids), eq(paymentHold.status, 'apartado')));
  // Las que tenía cada cancelada: sus reservas canceladas a la misma hora que la clase (ver `ocupados`). Una por alumna.
  const canceladas = visibles.filter((x) => x.c.status === 'cancelada').map((x) => x.c.id);
  const teniaAlCancelar = new Map(
    canceladas.length > 0
      ? (
          await db
            .select({ classId: booking.classId, n: countDistinct(booking.studentId) })
            .from(booking)
            .innerJoin(classSession, eq(classSession.id, booking.classId))
            .where(and(inArray(booking.classId, canceladas), eq(booking.status, 'cancelada'), eq(booking.cancelledAt, classSession.cancelledAt)))
            .groupBy(booking.classId)
        ).map((r) => [r.classId, r.n])
      : [],
  );
  const reformers = await db.select().from(reformer).orderBy(asc(reformer.number));
  // Las marcas solo en clases que no han terminado (decisión del usuario, 2026-12-06; casos de Fable del panel, 7): en
  // una pasada el saldo sería el de hoy y nadie puede hacer nada con él. Así tampoco se leen sus paquetes.
  const conMarcas = opts.sinMarcas
    ? []
    : reservas.filter((r) => {
        const c = visibles.find((x) => x.c.id === r.b.classId)!.c;
        return r.b.status === 'reservada' && !termino(c, now);
      });
  const alumnasConMarcas = [...new Set(conMarcas.map((r) => r.s.id))];
  // Paquetes por alumna (una lectura por alumna, no por reserva); la marca «sin clases», con el día de cada clase.
  const paquetes = new Map<string, Awaited<ReturnType<typeof loadPackages>>>();
  for (const sid of alumnasConMarcas) paquetes.set(sid, await loadPackages(db, sid));
  // Sus reservas en pie (de cualquier clase), para saber si después de esta le queda alguna ya pagada.
  const enPie =
    alumnasConMarcas.length > 0
      ? await db
          .select({ studentId: booking.studentId, startsAt: classSession.startsAt })
          .from(booking)
          .innerJoin(classSession, eq(classSession.id, booking.classId))
          .where(and(inArray(booking.studentId, alumnasConMarcas), eq(booking.status, 'reservada'), eq(classSession.status, 'programada')))
      : [];
  // «sin clases» solo en su última reserva en pie: con su saldo y sin reservas después de esta, al salir ya no le queda
  // nada (el día que se le acaba). Sin Ilimitado.
  const sinClases = (sid: string, c: ClassRow) => {
    const pkgs = paquetes.get(sid)!;
    if (enPie.some((x) => x.studentId === sid && x.startsAt.getTime() > c.startsAt.getTime())) return false;
    return saldoResumen(pkgs, c.localDate).kind !== 'ilimitado' && clasesQuedan(pkgs, c.localDate) === 0;
  };
  // «vence ese día»: el paquete de la reserva vence el día de la clase y no tiene otro detrás que le sirva (regla 1,
  // `haySiguiente`, la misma que usa su app; casos de Fable del panel, 8): con otro detrás no hay nada que ofrecerle.
  const hoy = studioDate(now);
  const venceEseDia = (sid: string, packageId: string, dia: string) => {
    const pkgs = paquetes.get(sid)!;
    return pkgs.find((p) => p.id === packageId)?.expiresOn === dia && !haySiguiente(pkgs, packageId, hoy);
  };
  // Lo de salud solo se lee de las alumnas de las clases donde esta persona lo puede ver (nunca en el día).
  const conSalud = new Set(detalle ? visibles.filter((x) => x.a.salud).map((x) => x.c.id) : []);
  const salud = conSalud.size > 0 ? await saludDe(db, reservas.filter((r) => conSalud.has(r.b.classId)).map((r) => r.s.id)) : new Map<string, SaludParaEquipo>();
  const filas = detalle ? await filaDe(db, ids, now) : new Map<string, ClaseEquipo['fila']>();
  // La lee quien ve la clase y tiene «Escribir la nota…» de las que da o de todas (decisión 12; spec del panel, sección 9).
  const leeNota = e.permissions.has('clases.nota') || e.permissions.has('clases.nota_todas');
  // F1: las que se abrieron solas en un día que las alumnas aún no ven, y si se pueden volver a cerrar (la regla del servidor).
  const abiertos = await diasAbiertos(db, hoy);
  const conEspera = new Set(
    (
      await db
        .selectDistinct({ classId: waitlistEntry.classId })
        .from(waitlistEntry)
        .where(and(inArray(waitlistEntry.classId, ids), inArray(waitlistEntry.status, ESPERA_ACTIVA)))
    ).map((r) => r.classId),
  );
  return visibles.map(({ c, a }) => {
    const suyas = reservas.filter((r) => r.b.classId === c.id);
    const abiertaSola = c.abiertaSolaAt !== null && !veLaAlumna(c.localDate, hoy, rules, abiertos);
    // Un reformer fuera de uso sale solo en la clase donde alguien lo tiene reservado, no como lugar libre en las demás.
    const enEsta = new Set(suyas.map((r) => r.b.reformerId));
    const lugares: LugarEquipo[] = reformers.filter((rf) => rf.inUse || enEsta.has(rf.id)).map((rf) => {
      const r = suyas.find((x) => x.b.reformerId === rf.id);
      const p = pagando.find((x) => x.classId === c.id && x.reformerId === rf.id);
      return {
        reformer: { id: rf.id, number: rf.number, label: rf.label },
        apartado: ofertas.some((o) => o.classId === c.id && o.reformerId === rf.id),
        ...(p ? { enPago: { alumna: { id: p.s.id, nombre: `${p.s.name} ${p.s.lastName}`.trim() }, hasta: p.hasta } } : {}),
        reserva: r
          ? {
              id: r.b.id,
              alumna: r.s,
              status: r.b.status as ReservaEquipo['status'],
              attendance: r.b.attendance as ReservaEquipo['attendance'],
              marcas:
                !opts.sinMarcas && r.b.status === 'reservada' && !termino(c, now)
                  ? { sinClases: sinClases(r.s.id, c), venceEseDia: venceEseDia(r.s.id, r.b.packageId, c.localDate) }
                  : { sinClases: false, venceEseDia: false },
              salud: a.salud && conSalud.has(c.id) ? (salud.get(r.s.id) ?? null) : null,
              notaAlumna: notas.get(r.s.id) ?? null,
            }
          : null,
      };
    });
    return {
      id: c.id,
      localDate: c.localDate,
      time: studioTime(c.startsAt),
      startsAt: c.startsAt,
      durationMinutes: c.durationMinutes,
      status: c.status as ClaseEquipo['status'],
      terminada: termino(c, now),
      cancelReason: c.cancelReason,
      cancelada:
        c.status === 'cancelada'
          ? { origen: c.cancelOrigen ?? 'clase', por: c.cancelledBy ? (nombres.get(c.cancelledBy) ?? null) : null, ...(yaNoDan.has(c.coachId) ? { sinCoach: true } : {}) }
          : null,
      movidaDe: c.movedFrom ? studioTime(c.movedFrom) : null,
      coach: coaches.get(c.coachId)!,
      ocupados: c.status === 'cancelada' ? (teniaAlCancelar.get(c.id) ?? 0) : suyas.length,
      lugares,
      nota: leeNota ? c.staffNote : null,
      fila: filas.get(c.id) ?? [],
      ofreceLugar: !reservaCerrada(c.startsAt, now, rules) && modoEspera(c.startsAt, now, rules) === 'turnos',
      siSeCancela: a.cancelar ? siSeCancela(c.id) : null,
      abiertaSola,
      cerrable: abiertaSola && porQueNoSeCierra(c, { now, diaVisible: false, reservasEnPie: suyas.length, enEspera: conEspera.has(c.id) ? 1 : 0 }) === null,
      acceso: a,
    };
  });
}

/**
 * Lo de salud para el equipo: lesión y embarazo por `getHealthMany` (la única lectura de la salud), solo con el permiso en
 * pie (`getHealth` ya los vacía si lo retiró); el contacto de emergencia, de `student` (0028), aunque haya retirado el permiso
 * o nunca haya llenado su salud (decisión 7). Lo llama quien ya revisó el permiso de salud. Si no queda nada que enseñar, no
 * viene. Nada de esto va al registro, a la bitácora ni a un error.
 */
export async function saludDe(db: DbOrTx, ids: string[]): Promise<Map<string, SaludParaEquipo>> {
  const out = new Map<string, SaludParaEquipo>();
  if (ids.length === 0) return out;
  const [saludes, contactos] = await Promise.all([getHealthMany(db, ids), getEmergencyContacts(db, ids)]);
  for (const id of new Set(ids)) {
    const h = saludes.get(id);
    const conPermiso = !!h && h.consentAt !== null;
    const s: SaludParaEquipo = {
      lesion: conPermiso && h.hasInjury === true && h.injury ? h.injury : null,
      embarazo: conPermiso && h.pregnant === true,
      emergencia: contactos.get(id) ?? null,
    };
    if (s.lesion || s.embarazo || s.emergencia) out.set(id, s);
  }
  return out;
}

/** Una oferta que sigue en pie a esta hora: sin vencimiento o con el vencimiento por delante (como `takenReformers`). */
const ofertaEnPie = (now: Date) =>
  and(eq(waitlistEntry.status, 'ofrecida'), or(isNull(waitlistEntry.offerExpiresAt), gt(waitlistEntry.offerExpiresAt, now)));

/** La fila de espera: las que esperan y las ofertas en pie. Una oferta vencida que el reloj aún no barre no sale. */
async function filaDe(db: DbOrTx, ids: string[], now: Date): Promise<Map<string, ClaseEquipo['fila']>> {
  const rows = await db
    .select({ w: waitlistEntry, s: { id: student.id, name: student.name, lastName: student.lastName } })
    .from(waitlistEntry)
    .innerJoin(student, eq(student.id, waitlistEntry.studentId))
    .where(and(inArray(waitlistEntry.classId, ids), or(eq(waitlistEntry.status, 'esperando'), ofertaEnPie(now))))
    .orderBy(asc(waitlistEntry.position));
  const out = new Map<string, ClaseEquipo['fila']>();
  for (const r of rows) {
    const list = out.get(r.w.classId) ?? [];
    list.push({ alumna: r.s, status: r.w.status as 'esperando' | 'ofrecida', venceOferta: r.w.offerExpiresAt });
    out.set(r.w.classId, list);
  }
  return out;
}

/** Las clases de un día de Cancún que esta persona puede ver, en su orden (también las canceladas). Sin salud ni fila. */
export async function diaParaEquipo(db: DbOrTx, e: Equipo, date: string, now: Date, opts: Opts = {}): Promise<ClaseEquipo[]> {
  const rows = await db.select().from(classSession).where(eq(classSession.localDate, date)).orderBy(asc(classSession.startsAt));
  return armar(db, e, rows, now, false, opts);
}

/** Una clase con todo: salud (si puede), fila y nota. Si no la puede ver, no existe. */
export async function claseParaEquipo(db: DbOrTx, e: Equipo, classId: string, now: Date, opts: Opts = {}): Promise<ClaseEquipo> {
  const rows = isUuid(classId) ? await db.select().from(classSession).where(eq(classSession.id, classId)) : [];
  const [c] = await armar(db, e, rows, now, true, opts);
  if (!c) throw new UserFacingError(NO_ENCONTRADA);
  return c;
}
