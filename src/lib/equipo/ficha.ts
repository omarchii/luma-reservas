import { and, asc, desc, eq, inArray, isNull, not, sql, type SQL } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, classSession, packageAdjustment, reformer, student, studentNote, studentPackage, teamMember, user } from '@/db/schema';
import { getHealth } from '@/lib/alumna/health';
import { coachViews, type CoachView } from '@/lib/alumna/horario';
import { saldoResumen, type Saldo } from '@/lib/alumna/saldo';
import { shownName } from '@/lib/audit';
import { loadPackages } from '@/lib/booking/core';
import { cancelKind, enFila, movidaDespues } from '@/lib/booking/decide';
import { diasAbiertos } from '@/lib/booking/dias-abiertos';
import { getBookingRules, type BookingRules } from '@/lib/booking/rules';
import { addDays, studioDate, studioTime } from '@/lib/booking/time';
import { vencidoAlDevolver } from '@/lib/booking/vencido';
import { UserFacingError } from '@/lib/errors';
import type { PhotoStorage } from '@/lib/photos/storage';
import { isStudentId } from '@/lib/validation';
import { puede, type Equipo } from './acceso';
import { NO_ALUMNA } from './alumna-datos';
import { saludDe, type SaludParaEquipo } from './dia';
import { evaluarAlumnas } from './filtros-datos';
import { paquetesParaVender, type PaqueteParaVender } from './para-vender';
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
  /**
   * Su lugar (`booking.reformer_id`): el «Deshacer» de «Cambiarla» desde la ficha la regresa ahí (plan de Alumnas, tarea 12).
   * La columna es NOT NULL, así que hoy siempre viene; el tipo admite null como `PasosCambiarla.deClase.reformerId`.
   */
  reformerId: string | null;
  /** El número de ese reformer («lugar 3»; `reformer.number`, NOT NULL): «Sus clases» lo dice. */
  reformerNumber: number;
  coach: string;
  /**
   * Su coach con su foto chica, de `coachViews`: la misma forma que `ClaseEquipo.coach` (dia.ts), para pasarla tal cual a
   * `BoletoClase` y a «Sus clases». `coach` sigue siendo su nombre (los textos «Con Cami»).
   */
  coachVista: CoachView;
  status: 'reservada' | 'tomada' | 'falta' | 'cancelada_tarde';
  devuelta: boolean;
  /**
   * Para devolverla, su paquete ya venció (`vencidoAlDevolver`: desde su último día, caso 3 del dinero, 2026-12-12): pide
   * además «Devolver con el paquete vencido» y días. No es lo que la ficha enseña como vencido (`paquete.vencido`).
   */
  paqueteVencido: boolean;
  /** Su paquete vence hoy (su último día): para devolverla ya cuenta como vencido y la hoja lo dice en presente (caso 12 del dinero). */
  paqueteVenceHoy: boolean;
  /**
   * Se reservó con un Ilimitado (su paquete no cuenta clases, `classes` null): ni Gerencia la devuelve (`ILIMITADO`,
   * saldo.ts). La misma regla con la que `puedeDevolver` sale `false`; la ficha no le ofrece a Recepción pedírsela a
   * Gerencia aunque esté vencido (tarea 7, `ofreceDevolver`).
   */
  delIlimitado: boolean;
  puedeDevolver: boolean;
  puedeCambiar: boolean;
};
export type Ficha = {
  alumna: { id: string; name: string; lastName: string; email: string; phone: string | null; birthDate: string | null; memberSince: string | null; image: string | null };
  sena: Sena | null;
  /**
   * Las clases que ha tomado, de todos sus paquetes: sus reservas en `tomada`, la misma cuenta que Tu camino y las metas
   * (`rail.ts`, `attendance.ts`). La marcada como que llegó cuenta al cerrarse su clase. «Alumna desde marzo · 24 clases»
   * (`cabF`, p2-linea.js:140; decidido el 2026-12-11).
   */
  clasesTomadas: number;
  saldo: Saldo;
  /**
   * El paquete que usa (o el último, si ya no tiene vigente: para devolver con el paquete vencido). Ilimitado: sin círculos
   * y `quedan: null`. Vencido: sin círculos «queda» y `quedan: 0` (las que no usó ya no las puede tomar). `vencieron`: solo
   * con el paquete vencido y con clases, cuántas se le vencieron sin usar (su saldo al vencer); Ajustar dice «clases · se le
   * vencieron 4» (dibujo de lo apartado, grupo F, `f-vencido`; decidido por el usuario el 2026-12-12).
   */
  paquete: {
    id: string;
    name: string;
    classes: number | null;
    startsOn: string;
    expiresOn: string;
    vencido: boolean;
    quedan: number | null;
    vencieron?: number;
    circulos: Circulo[];
  } | null;
  /** Los que esperan en fila (`enFila`, la misma regla que ajustar): no se ajustan, sus fechas las pone la fila. */
  enFila: { id: string; name: string; classes: number | null; startsOn: string; expiresOn: string }[];
  /**
   * Los que se dieron con su fecha de inicio y aún no empiezan: no esperan a nadie y se pueden ajustar. `quedan`: cuántas le
   * quedan (su saldo, como `paquete.quedan`; null el Ilimitado): si se ajustó antes de empezar, ya no es `classes`.
   * `circulos`: como los de `paquete` (sus reservas, perdidas y lo que le queda; el Ilimitado, ninguno): una clase reservada
   * en su primer día ya se cargó a este paquete (`coversDate`) y se pinta reservada, no como un ajuste.
   */
  porEmpezar: { id: string; name: string; classes: number | null; startsOn: string; expiresOn: string; quedan: number | null; circulos: Circulo[] }[];
  clases: { proximas: ClaseFicha[]; pasadas: ClaseFicha[] };
  /**
   * Solo con «Ver lo de salud en todas las clases» (`salud.ver_todas`); si no, null. Con el permiso siempre viene: lo que se
   * enseña sale de `saludDe` (vacío si no hay nada) y `contesto` dice si ella contestó las dos preguntas de salud (la lesión
   * y el embarazo) con su permiso en pie. «Sus datos» dice «Algo que cuidar · Nada, según lo que contestó» solo con
   * `contesto` y nada que cuidar; con `contesto: false` (no ha contestado, contestó una sola, o retiró su permiso) ese «Nada»
   * no sale. Ojo: `contesto: false` no quiere decir que no haya nada: la lesión o el embarazo que sí contestó vienen igual y
   * se enseñan siempre.
   */
  salud: (SaludParaEquipo & { contesto: boolean }) | null;
  nota: { texto: string; at: Date; por: string | null } | null;
  puede: { reservar: boolean; vender: boolean; cortesia: boolean; ajustar: boolean; devolver: boolean; devolverVencido: boolean; nota: boolean; datos: boolean };
  /**
   * Lo que se le puede vender (vacío sin «Vender» ni «Cortesía»). La muestra sale apagada (`yaLaTomo`) si ya la tomó ella
   * o otra cuenta con su mismo celular; en ese caso `conOtraCuenta` trae el nombre de esa cuenta (null en lo demás).
   */
  paquetesParaVender: PaqueteParaVender[];
  /**
   * El día de Cancún con que se leyó. La ficha lo usa en vez del reloj del navegador («Hoy», «Mañana», «Vence hoy», los días
   * de «Reservarle»): el servidor y el navegador pintan lo mismo aunque la página se arme poco antes de medianoche.
   */
  hoy: string;
  /** De las reglas de reservar: cuántos días ve la alumna («Reservarle») y cuántas clases por día da el Ilimitado. */
  reglas: Pick<BookingRules, 'abreDias' | 'ilimitadoPorDia'>;
  /** Los días que el equipo abrió antes y pasan de hoy + `abreDias` (D-35), en orden: «Reservarle» ofrece los que ve la alumna. */
  abiertos: string[];
};

/** Cuántas clases pasadas trae «Sus clases» (las demás, en «Lo que ha pasado»). */
export const PASADAS_MAX = 20;

const perdida = (st: string) => st === 'falta' || st === 'cancelada_tarde';

/** La ficha de una alumna activa (D-36, 2), con «Ver las alumnas». La salud, con `salud.ver_todas`; la nota, si hay. */
export async function fichaAlumna(db: Db, e: Equipo, studentId: string, now: Date, opts: { storage?: Pick<PhotoStorage, 'url'> } = {}): Promise<Ficha> {
  puede(e, 'alumnas.ver');
  if (!isStudentId(studentId)) throw new UserFacingError(NO_ALUMNA);
  const [s] = await db.select().from(student).where(and(eq(student.id, studentId), eq(student.active, true)));
  if (!s) throw new UserFacingError(NO_ALUMNA);
  const hoy = studioDate(now);
  const has = (k: Parameters<Equipo['permissions']['has']>[0]) => e.permissions.has(k);
  const rules = await getBookingRules(db);
  // Con los anulados (3a): una reserva pasada puede ser de uno (un reembolso que quitó un paquete ya usado). Lo que usa y lo
  // que viene (`pkgs`), sin ellos; los mapas de las clases (`clasesDe`, `venceDe`), con todos.
  const todos = await loadPackages(db, studentId, { conAnulados: true });
  const pkgs = todos.filter((p) => !p.anulado);
  const anulados = new Set(todos.filter((p) => p.anulado).map((p) => p.id));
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
      .select({ b: booking, c: classSession, coach: teamMember.name, lugar: reformer.number })
      .from(booking)
      .innerJoin(classSession, eq(classSession.id, booking.classId))
      .innerJoin(teamMember, eq(teamMember.id, classSession.coachId))
      .innerJoin(reformer, eq(reformer.id, booking.reformerId))
      .where(and(eq(booking.studentId, studentId), inArray(booking.status, EN_SU_CUENTA), donde));
  const proximasRows = await leer(esProximaSql).orderBy(asc(classSession.startsAt), asc(booking.id));
  const pasadasRows = await leer(not(esProximaSql!)).orderBy(desc(classSession.startsAt), desc(booking.id)).limit(PASADAS_MAX);
  // Con círculos: el que usa y los que empiezan después (uno por empezar puede traer ya reservas en sus días, `coversDate`).
  const conCirculos = pkgs.filter((p) => p.classes !== null && (p.id === enUso?.id || p.startsOn > hoy)).map((p) => p.id);
  const suyasRows = conCirculos.length > 0 ? await leer(inArray(booking.packageId, conCirculos)).orderBy(asc(classSession.startsAt), asc(booking.id)) : [];
  const devueltas = new Set(
    (
      await db
        .select({ id: packageAdjustment.bookingId })
        .from(packageAdjustment)
        .where(and(eq(packageAdjustment.studentId, studentId), eq(packageAdjustment.kind, 'devolver'), isNull(packageAdjustment.undoneAt)))
    ).map((x) => x.id),
  );
  // La coach con su foto, como las demás lecturas del panel (`coachViews`, dia.ts): una sola lectura para todas sus clases.
  const coaches = new Map((await coachViews(db, [...proximasRows, ...pasadasRows].map((r) => r.c.coachId), opts.storage)).map((c) => [c.id, c]));
  type Fila = (typeof pasadasRows)[number];
  const clasesDe = new Map(todos.map((p) => [p.id, p.classes]));
  const venceDe = new Map(todos.map((p) => [p.id, p.expiresOn]));
  // Del Ilimitado: su paquete no cuenta clases (`classes` null, como `devolverClase`, saldo.ts:121). Una sola expresión para
  // `puedeDevolverla` y `ClaseFicha.delIlimitado`: así no se separan. `booking.package_id` es NOT NULL y `todos` trae todos
  // sus paquetes, también los anulados: siempre está en el mapa.
  const esDelIlimitado = (r: Fila) => clasesDe.get(r.b.packageId) == null;
  // Vencido para devolver = desde su último día (día de Cancún), la misma regla con la que `devolverClase` pide el permiso
  // del vencido (`vencidoAlDevolver`; caso 3 del dinero, 2026-12-12).
  const paqueteVencido = (r: Fila) => vencidoAlDevolver(venceDe.get(r.b.packageId) ?? '9999-12-31', hoy);
  const puedeDevolverla = (r: Fila) =>
    has('clases.devolver') &&
    perdida(r.b.status) &&
    !devueltas.has(r.b.id) &&
    // De un paquete anulado no se devuelve (Devolver lo rechaza: `NO_PAQUETE`, M8).
    !anulados.has(r.b.packageId) &&
    !esDelIlimitado(r) &&
    (!paqueteVencido(r) || has('clases.devolver_vencido'));
  const aClase = (r: Fila): ClaseFicha => ({
    bookingId: r.b.id,
    classId: r.c.id,
    localDate: r.c.localDate,
    time: studioTime(r.c.startsAt),
    reformerId: r.b.reformerId,
    reformerNumber: r.lugar,
    coach: r.coach,
    coachVista: coaches.get(r.c.coachId)!,
    status: r.b.status as ClaseFicha['status'],
    devuelta: devueltas.has(r.b.id),
    paqueteVencido: paqueteVencido(r),
    paqueteVenceHoy: venceDe.get(r.b.packageId) === hoy,
    delIlimitado: esDelIlimitado(r),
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
  /** Los círculos de un paquete con clases: sus tomadas, reservadas y perdidas sin devolver, y luego las que le quedan. */
  const circulosDe = (packageId: string, quedan: number): Circulo[] => [
    ...suyasRows
      .filter((r) => r.b.packageId === packageId && (r.b.status === 'tomada' || r.b.status === 'reservada' || (perdida(r.b.status) && !devueltas.has(r.b.id))))
      .map(
        (r): Circulo =>
          r.b.status === 'tomada' || r.b.status === 'reservada'
            ? { estado: r.b.status, bookingId: r.b.id }
            : { estado: 'perdida', bookingId: r.b.id, puedeDevolver: puedeDevolverla(r) },
      ),
    ...Array.from({ length: quedan }, (): Circulo => ({ estado: 'queda' })),
  ];

  let paquete: Ficha['paquete'] = null;
  if (enUso) {
    const vencido = enUso.expiresOn < hoy;
    // C15: vencido, las que no usó ya no «le quedan»; el Ilimitado guarda 0 en sus movimientos: no cuenta clases.
    const quedan = enUso.classes === null ? null : vencido ? 0 : Math.max(enUso.balance, 0);
    const circulos = enUso.classes === null ? [] : circulosDe(enUso.id, quedan ?? 0);
    paquete = {
      id: enUso.id,
      name: nombres.get(enUso.id)!,
      classes: enUso.classes,
      startsOn: enUso.startsOn,
      expiresOn: enUso.expiresOn,
      vencido,
      quedan,
      // Las que no usó siguen en su saldo hasta que Devolver o Ajustar las cierran (`vencidas_quitadas`): sin migración.
      ...(vencido && enUso.classes !== null ? { vencieron: Math.max(enUso.balance, 0) } : {}),
      circulos,
    };
  }
  // «En fila» es la misma regla que para ajustar (`enFila`: espera a otro y no empieza). Uno dado con su fecha de inicio
  // (sin `followsId`) tampoco empieza aún, pero no espera a nadie y sí se ajusta: va en `porEmpezar`.
  const futuros = pkgs
    .filter((p) => p.startsOn > hoy)
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn))
    .map((p) => ({
      fila: enFila(p, hoy),
      // Lo que le queda, como `paquete.quedan`: uno por empezar no está vencido; el Ilimitado no lleva cuenta.
      quedan: p.classes === null ? null : Math.max(p.balance, 0),
      p: { id: p.id, name: nombres.get(p.id)!, classes: p.classes, startsOn: p.startsOn, expiresOn: p.expiresOn },
    }));
  const fila = futuros.filter((x) => x.fila).map((x) => x.p);
  const porEmpezar = futuros.filter((x) => !x.fila).map((x) => ({ ...x.p, quedan: x.quedan, circulos: x.quedan === null ? [] : circulosDe(x.p.id, x.quedan) }));

  const [nota] = await db
    .select({ texto: studentNote.text, at: studentNote.updatedAt, por: shownName })
    .from(studentNote)
    .leftJoin(user, eq(user.id, studentNote.updatedBy))
    .where(eq(studentNote.studentId, studentId));
  // Con el permiso siempre viene (plan de Alumnas, tarea 1; D-T1b = A): lo que se enseña, de `saludDe` (vacío si no hay
  // nada), y si contestó las dos preguntas con su permiso en pie (con una sola no se puede decir «Nada»; el usuario,
  // 2026-12-09). Lo que sí contestó que hay que cuidar sale igual. Sin el permiso, null.
  let salud: Ficha['salud'] = null;
  if (has('salud.ver_todas')) {
    const h = await getHealth(db, studentId);
    const contesto = h !== null && h.consentAt !== null && h.hasInjury !== null && h.pregnant !== null;
    salud = { ...((await saludDe(db, [studentId])).get(studentId) ?? { lesion: null, embarazo: false, emergencia: null }), contesto };
  }

  const [{ tomadas }] = await db
    .select({ tomadas: sql<number>`count(*)::int` })
    .from(booking)
    .where(and(eq(booking.studentId, studentId), eq(booking.status, 'tomada')));

  // La misma lectura que usan las hojas que venden sin ficha (alta, «Llegó sin reserva»): una sola regla.
  const paraVender = await paquetesParaVender(db, e, studentId);

  return {
    alumna: { id: s.id, name: s.name, lastName: s.lastName, email: s.email, phone: s.phone, birthDate: s.birthDate, memberSince: s.memberSince, image: s.image },
    clasesTomadas: tomadas,
    // La seña no depende de «No han vuelto» (4b §6): no se lee.
    sena: (await evaluarAlumnas(db, [{ id: s.id, createdAt: s.createdAt }], now, rules, { sinAcabados: true })).get(s.id)!.sena,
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
    paquetesParaVender: paraVender.paquetes,
    hoy,
    reglas: { abreDias: rules.abreDias, ilimitadoPorDia: rules.ilimitadoPorDia },
    abiertos: [...(await diasAbiertos(db, addDays(hoy, rules.abreDias + 1)))].sort(),
  };
}
