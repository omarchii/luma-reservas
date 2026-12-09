import { and, asc, desc, eq, inArray, isNull, not, sql, type SQL } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, packageAdjustment, packageType, student, studentNote, studentPackage, teamMember, user } from '@/db/schema';
import { saldoResumen, type Saldo } from '@/lib/alumna/saldo';
import { shownName } from '@/lib/audit';
import { loadPackages } from '@/lib/booking/core';
import { muestraConMismoCelular } from '@/lib/booking/muestra';
import { cancelKind, enFila, movidaDespues } from '@/lib/booking/decide';
import { getBookingRules } from '@/lib/booking/rules';
import { studioDate, studioTime } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { isStudentId } from '@/lib/validation';
import { puede, type Equipo } from './acceso';
import { NO_ALUMNA } from './alumna-datos';
import { saludDe, type SaludParaEquipo } from './dia';
import { evaluarAlumnas } from './filtros-datos';
import type { Sena } from './senas';

export type Circulo =
  | { estado: 'tomada' | 'reservada'; bookingId: string }
  /** La perdida se toca para devolverla: trae aquí si se puede, aunque la clase no esté entre las pasadas que se leen. */
  | { estado: 'perdida'; bookingId: string; puedeDevolver: boolean }
  | { estado: 'queda' };
export type ClaseFicha = {
  bookingId: string;
  classId: string;
  localDate: string;
  time: string;
  coach: string;
  status: 'reservada' | 'tomada' | 'falta' | 'cancelada_tarde';
  devuelta: boolean;
  /** Su paquete ya venció (`expiresOn` antes de hoy): devolverla pide además «Devolver con el paquete vencido». */
  paqueteVencido: boolean;
  puedeDevolver: boolean;
  puedeCambiar: boolean;
};
export type Ficha = {
  alumna: { id: string; name: string; lastName: string; email: string; phone: string | null; birthDate: string | null; memberSince: string | null; image: string | null };
  sena: Sena | null;
  saldo: Saldo;
  /**
   * El paquete que usa (o el último, si ya no tiene vigente: para devolver con el paquete vencido). Ilimitado: sin círculos
   * y `quedan: null`. Vencido: sin círculos «queda» y `quedan: 0` (las que no usó ya no las puede tomar).
   */
  paquete: { id: string; name: string; classes: number | null; startsOn: string; expiresOn: string; vencido: boolean; quedan: number | null; circulos: Circulo[] } | null;
  /** Los que esperan en fila (`enFila`, la misma regla que ajustar): no se ajustan, sus fechas las pone la fila. */
  enFila: { id: string; name: string; classes: number | null; startsOn: string; expiresOn: string }[];
  /** Los que se dieron con su fecha de inicio y aún no empiezan: no esperan a nadie y se pueden ajustar. */
  porEmpezar: { id: string; name: string; classes: number | null; startsOn: string; expiresOn: string }[];
  clases: { proximas: ClaseFicha[]; pasadas: ClaseFicha[] };
  /** Solo con «Ver lo de salud en todas las clases» (`salud.ver_todas`); si no, null. */
  salud: SaludParaEquipo | null;
  nota: { texto: string; at: Date; por: string | null } | null;
  puede: { reservar: boolean; vender: boolean; cortesia: boolean; ajustar: boolean; devolver: boolean; devolverVencido: boolean; nota: boolean; datos: boolean };
  /**
   * Lo que se le puede vender (vacío sin «Vender» ni «Cortesía»). La muestra sale apagada (`yaLaTomo`) si ya la tomó ella
   * o otra cuenta con su mismo celular; en ese caso `conOtraCuenta` trae el nombre de esa cuenta (null en lo demás).
   */
  paquetesParaVender: { key: string; name: string; classes: number | null; validityDays: number; priceCents: number; isTrial: boolean; recommended: boolean; yaLaTomo: boolean; conOtraCuenta: string | null }[];
};

/** Cuántas clases pasadas trae «Sus clases» (las demás, en «Lo que ha pasado»). */
export const PASADAS_MAX = 20;

const perdida = (st: string) => st === 'falta' || st === 'cancelada_tarde';

/** La ficha de una alumna activa (D-36, 2), con «Ver las alumnas». La salud, con `salud.ver_todas`; la nota, si hay. */
export async function fichaAlumna(db: DbOrTx, e: Equipo, studentId: string, now: Date): Promise<Ficha> {
  puede(e, 'alumnas.ver');
  if (!isStudentId(studentId)) throw new UserFacingError(NO_ALUMNA);
  const [s] = await db.select().from(student).where(and(eq(student.id, studentId), eq(student.active, true)));
  if (!s) throw new UserFacingError(NO_ALUMNA);
  const hoy = studioDate(now);
  const has = (k: Parameters<Equipo['permissions']['has']>[0]) => e.permissions.has(k);
  const rules = await getBookingRules(db);
  const pkgs = await loadPackages(db, studentId);
  const nombres = new Map(
    (await db.select({ id: studentPackage.id, name: studentPackage.name }).from(studentPackage).where(eq(studentPackage.studentId, studentId))).map((p) => [p.id, p.name]),
  );
  // El que usa: el vigente con algo que tomar que vence primero y ya empezó; si no hay, el último que empezó.
  const empezados = pkgs.filter((p) => p.startsOn <= hoy);
  const enUso =
    empezados.filter((p) => p.expiresOn >= hoy && (p.classes === null || p.balance > 0)).sort((a, b) => a.expiresOn.localeCompare(b.expiresOn))[0] ??
    [...empezados].sort((a, b) => (b.grantedAt ?? 0) - (a.grantedAt ?? 0))[0] ??
    null;

  // Tres lecturas con tope: las próximas (todas), las últimas PASADAS_MAX pasadas y las del paquete que usa (sus círculos).
  const EN_SU_CUENTA = ['reservada', 'tomada', 'falta', 'cancelada_tarde'];
  const noTermina = sql`${classSession.startsAt} + make_interval(mins => ${classSession.durationMinutes}) > ${now.toISOString()}::timestamptz`;
  const esProximaSql = and(eq(booking.status, 'reservada'), isNull(classSession.closedAt), noTermina);
  const leer = (donde: SQL | undefined) =>
    db
      .select({ b: booking, c: classSession, coach: teamMember.name })
      .from(booking)
      .innerJoin(classSession, eq(classSession.id, booking.classId))
      .innerJoin(teamMember, eq(teamMember.id, classSession.coachId))
      .where(and(eq(booking.studentId, studentId), inArray(booking.status, EN_SU_CUENTA), donde));
  const proximasRows = await leer(esProximaSql).orderBy(asc(classSession.startsAt), asc(booking.id));
  const pasadasRows = await leer(not(esProximaSql!)).orderBy(desc(classSession.startsAt), desc(booking.id)).limit(PASADAS_MAX);
  const suyasRows = enUso && enUso.classes !== null ? await leer(eq(booking.packageId, enUso.id)).orderBy(asc(classSession.startsAt), asc(booking.id)) : [];
  const devueltas = new Set(
    (
      await db
        .select({ id: packageAdjustment.bookingId })
        .from(packageAdjustment)
        .where(and(eq(packageAdjustment.studentId, studentId), eq(packageAdjustment.kind, 'devolver'), isNull(packageAdjustment.undoneAt)))
    ).map((x) => x.id),
  );
  type Fila = (typeof pasadasRows)[number];
  const clasesDe = new Map(pkgs.map((p) => [p.id, p.classes]));
  const venceDe = new Map(pkgs.map((p) => [p.id, p.expiresOn]));
  // Vencido = su `expiresOn` antes de hoy (día de Cancún), la misma regla con la que `devolverClase` pide el permiso del vencido.
  const paqueteVencido = (r: Fila) => (venceDe.get(r.b.packageId) ?? hoy) < hoy;
  const puedeDevolverla = (r: Fila) =>
    has('clases.devolver') &&
    perdida(r.b.status) &&
    !devueltas.has(r.b.id) &&
    clasesDe.get(r.b.packageId) != null &&
    (!paqueteVencido(r) || has('clases.devolver_vencido'));
  const aClase = (r: Fila): ClaseFicha => ({
    bookingId: r.b.id,
    classId: r.c.id,
    localDate: r.c.localDate,
    time: studioTime(r.c.startsAt),
    coach: r.coach,
    status: r.b.status as ClaseFicha['status'],
    devuelta: devueltas.has(r.b.id),
    paqueteVencido: paqueteVencido(r),
    puedeDevolver: puedeDevolverla(r),
    // C14: la misma regla que `moveBooking` (las horas y, marcada como que llegó, solo con la clase movida por el estudio,
    // 2026-12-08): si la rechazaría, la ficha no la ofrece.
    puedeCambiar:
      has('reservas.alumnas') &&
      r.b.status === 'reservada' &&
      r.c.status === 'programada' &&
      cancelKind(r.c.startsAt, now, rules, movidaDespues(r.c, r.b)) === 'a_tiempo' &&
      (r.b.attendance !== 'llego' || movidaDespues(r.c, r.b)),
  });
  const proximas = proximasRows.map(aClase);
  const pasadas = pasadasRows.map(aClase);

  let paquete: Ficha['paquete'] = null;
  if (enUso) {
    const suyas = suyasRows;
    const vencido = enUso.expiresOn < hoy;
    // C15: vencido, las que no usó ya no «le quedan»; el Ilimitado guarda 0 en sus movimientos: no cuenta clases.
    const quedan = enUso.classes === null ? null : vencido ? 0 : Math.max(enUso.balance, 0);
    const circulos: Circulo[] =
      enUso.classes === null
        ? []
        : [
            ...suyas
              .filter((r) => r.b.status === 'tomada' || r.b.status === 'reservada' || (perdida(r.b.status) && !devueltas.has(r.b.id)))
              .map(
                (r): Circulo =>
                  r.b.status === 'tomada' || r.b.status === 'reservada'
                    ? { estado: r.b.status, bookingId: r.b.id }
                    : { estado: 'perdida', bookingId: r.b.id, puedeDevolver: puedeDevolverla(r) },
              ),
            ...Array.from({ length: quedan ?? 0 }, (): Circulo => ({ estado: 'queda' })),
          ];
    paquete = {
      id: enUso.id,
      name: nombres.get(enUso.id)!,
      classes: enUso.classes,
      startsOn: enUso.startsOn,
      expiresOn: enUso.expiresOn,
      vencido,
      quedan,
      circulos,
    };
  }
  // «En fila» es la misma regla que para ajustar (`enFila`: espera a otro y no empieza). Uno dado con su fecha de inicio
  // (sin `followsId`) tampoco empieza aún, pero no espera a nadie y sí se ajusta: va en `porEmpezar`.
  const futuros = pkgs
    .filter((p) => p.startsOn > hoy)
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn))
    .map((p) => ({ fila: enFila(p, hoy), p: { id: p.id, name: nombres.get(p.id)!, classes: p.classes, startsOn: p.startsOn, expiresOn: p.expiresOn } }));
  const fila = futuros.filter((x) => x.fila).map((x) => x.p);
  const porEmpezar = futuros.filter((x) => !x.fila).map((x) => x.p);

  const [nota] = await db
    .select({ texto: studentNote.text, at: studentNote.updatedAt, por: shownName })
    .from(studentNote)
    .leftJoin(user, eq(user.id, studentNote.updatedBy))
    .where(eq(studentNote.studentId, studentId));
  const salud = has('salud.ver_todas') ? ((await saludDe(db, [studentId])).get(studentId) ?? null) : null;

  const vende = has('paquetes.vender') || has('paquetes.cortesia');
  const tipos = vende ? await db.select().from(packageType).where(eq(packageType.visible, true)).orderBy(asc(packageType.sortOrder)) : [];
  const tomoMuestra =
    tipos.some((t) => t.isTrial) &&
    (
      await db
        .select({ id: studentPackage.id })
        .from(studentPackage)
        .innerJoin(packageType, eq(packageType.id, studentPackage.typeId))
        .where(and(eq(studentPackage.studentId, studentId), eq(packageType.isTrial, true)))
        .limit(1)
    ).length > 0;
  // Por celular (2026-12-08): si otra cuenta con su mismo celular ya la tomó, también sale apagada, con el nombre de esa cuenta.
  const otraCuenta = tipos.some((t) => t.isTrial) && !tomoMuestra ? await muestraConMismoCelular(db, studentId) : null;

  return {
    alumna: { id: s.id, name: s.name, lastName: s.lastName, email: s.email, phone: s.phone, birthDate: s.birthDate, memberSince: s.memberSince, image: s.image },
    sena: (await evaluarAlumnas(db, [{ id: s.id, createdAt: s.createdAt }], now)).get(s.id)!.sena,
    saldo: saldoResumen(pkgs, hoy),
    paquete,
    enFila: fila,
    porEmpezar,
    clases: { proximas, pasadas },
    salud,
    nota: nota ? { texto: nota.texto, at: nota.at, por: nota.por } : null,
    puede: {
      reservar: has('reservas.alumnas'),
      vender: has('paquetes.vender'),
      cortesia: has('paquetes.cortesia'),
      ajustar: has('saldo.ajustar'),
      devolver: has('clases.devolver'),
      devolverVencido: has('clases.devolver_vencido'),
      nota: has('alumnas.nota'),
      datos: has('alumnas.datos'),
    },
    paquetesParaVender: tipos.map((t) => ({
      key: t.key,
      name: t.name,
      classes: t.classes,
      validityDays: t.validityDays,
      priceCents: t.priceCents,
      isTrial: t.isTrial,
      recommended: t.recommended,
      yaLaTomo: t.isTrial && (tomoMuestra || otraCuenta !== null),
      conOtraCuenta: t.isTrial && otraCuenta ? otraCuenta.nombre : null,
    })),
  };
}
