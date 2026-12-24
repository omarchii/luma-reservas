import { and, asc, eq, gt, gte, inArray, isNull, lte, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { acuityImportBooking, acuityImportPackage, acuityImportRun, booking, classSession, packageType, reformer, student, studentPackage, teamMember, waitlistEntry } from '@/db/schema';
import { coachShortName } from '@/lib/booking/coach-name';
import { HOLDING, loadPackagesMany, takenReformers } from '@/lib/booking/core';
import { usesDay, type PackageView } from '@/lib/booking/decide';
import { horasPara } from '@/lib/booking/horario-version';
import { getBookingRules, type BookingRules } from '@/lib/booking/rules';
import { addDays, studioDate, studioInstant, studioTime } from '@/lib/booking/time';
import { celularParaMarca, conMarca } from '@/lib/booking/muestra-marcas';
import { readState } from '@/lib/system-state';
import { gmailCanonico, limpiarCorreo, nombreCanonico, type CuentaParecida, type Existente } from './cuentas';
import type { TipoLuma } from './paquetes';

/**
 * La foto de la base (plan, T7 y decisión 1; spec §10.1 y §16: R11, R13, R18, R21, R24 y R25): lo que `armarPlan` necesita
 * saber de LÜMA, leído **solo con `select`** (corre dentro de una transacción `read only` en el seco, y dentro de la de
 * `aplicar`, ya con los candados). No escribe nada, ni `audit_log` ni avisos.
 */

export type ClaseFoto = {
  key: string; // = startsAt
  classId: string | null;
  fecha: string;
  hora: string;
  startsAt: string; // toISOString() de studioInstant(fecha, hora)
  coach: string; // como la nombra la app de la alumna (`coachShortName`)
  programada: boolean;
  /**
   * Los reformers libres, como los da `freeReformers`: los que están en uso y nadie tiene en esa clase, ni con una reserva
   * en pie (`reservada`, `tomada`, `falta`) ni apartado por una oferta `ofrecida` de la lista de espera, **venza cuando
   * venza** (`freeReformers` no recibe `now`). En una clase que no existe, los reformers en uso. El reformer de una
   * oferta en pie sí cuenta como ocupado aquí: `apartadas` le dice al plan que la dueña de esa oferta entra sin gastar un
   * lugar (R25), solo si la app se lo respeta (vigente y con el reformer en uso).
   */
  libres: number;
};

export type FotoBase = {
  ahora: string; // ISO de `now`
  clasesHasta: string | null; // hasta qué día existen clases creadas (`reservas.clases_hasta`)
  tipos: TipoLuma[]; // tipos de paquete de LÜMA, en el orden del estudio
  reglas: BookingRules;
  existentes: Map<string, Existente>; // correo limpio → cuenta (lower(email)), de los correos pedidos
  parecidas: CuentaParecida[]; // R11: todas las cuentas de alumna de LÜMA, ordenadas por id
  clases: Map<string, ClaseFoto>; // de `corte` a `hasta`; las que no existen salen de horasPara con classId null
  ocupadas: Map<string, Set<string>>; // correo → keys de clases donde ya tiene lugar en pie
  usadasDia: Map<string, Map<string, Record<string, number>>>; // correo → fecha → usedThatDay por id de paquete
  paquetesLuma: Map<string, PackageView[]>; // R21: correo → sus paquetes en LÜMA (como loadPackages, sin anulados)
  muestras: { correos: Set<string>; celulares: Set<string> }; // R13, R18: quien ya tomó muestra (sin anulados): correo limpio y los dígitos tal cual del celular guardado
  apartadas: Map<string, Map<string, string>>; // R25: key de clase → studentId → reformerId que su oferta le aparta (las que respeta `heldReformer`)
  /** Correo → key de clase → su lugar en pie en la lista de espera (`esperando` u `ofrecida`, venza cuando venza). Solo existentes. */
  enEspera: Map<string, Map<string, 'esperando' | 'ofrecida'>>;
  codigosImportados: Map<string, string>; // R24: código → día (AAAA-MM-DD, Cancún) de su corrida
  idsImportados: Map<string, string>; // R24: id_acuity → día de su corrida
};

const iso = (d: Date) => d.toISOString();

/**
 * La foto para los `correos` del export (se limpian aquí) y las clases de `corte` a `hasta` (los dos incluidos).
 * `ocupadas`, `usadasDia` y `paquetesLuma` traen una llave por cada correo que ya tiene cuenta (vacía si no tiene nada) y
 * ninguna por los que no; `ocupadas` y `usadasDia` solo miran las clases de `corte` a `hasta`. `celulares`, los del export
 * (`celularesDeLosDatos`): sin ellos no se ve si uno es de una alumna borrada que ya tomó la muestra.
 */
export async function fotoDeLaBase(db: DbOrTx, correos: string[], corte: string, hasta: string, now: Date, celulares: string[] = []): Promise<FotoBase> {
  const reglas = await getBookingRules(db);
  const clasesHasta = await readState<string>(db, 'reservas.clases_hasta');

  const tipos: TipoLuma[] = await db
    .select({ id: packageType.id, key: packageType.key, name: packageType.name, classes: packageType.classes, validityDays: packageType.validityDays, isTrial: packageType.isTrial })
    .from(packageType)
    .orderBy(asc(packageType.sortOrder), asc(packageType.key));

  // Cuentas: las pedidas por lower(email), y todas para los pares de R11.
  const todas = await db
    .select({ id: student.id, email: student.email, phone: student.phone, name: student.name, lastName: student.lastName, active: student.active })
    .from(student)
    .orderBy(asc(student.id));
  const parecidas: CuentaParecida[] = todas.map((s) => ({
    id: s.id,
    email: s.email,
    phone: s.phone,
    nombreCanonico: nombreCanonico(s.name, s.lastName),
    gmail: gmailCanonico(s.email),
    active: s.active,
  }));
  const pedidos = new Set(correos.map(limpiarCorreo).filter(Boolean));
  const existentes = new Map<string, Existente>();
  // Si dos filas dan el mismo lower(email) (la columna es única con mayúsculas), gana la que está escrita igual; si
  // ninguna, la de id menor. El par lo enseña T4 como `correo_en_mayusculas` con `parecidas`.
  for (const s of todas) {
    const c = limpiarCorreo(s.email);
    if (!pedidos.has(c)) continue;
    const ya = existentes.get(c);
    if (!ya || (s.email === c && todas.find((t) => t.id === ya.id)!.email !== c)) existentes.set(c, { id: s.id, active: s.active });
  }
  const correoDe = new Map([...existentes].map(([c, e]) => [e.id, c]));
  const ids = [...correoDe.keys()];

  // Clases. Primero las que el reloj aún no crea (después de clases_hasta), luego encima las creadas: una programada gana
  // a la del horario a la misma hora. La del horario sale solo si ese turno (`slotId`) no tiene ya una clase creada esa
  // fecha, en cualquier estado y a cualquier hora (`class-move.ts` cambia `startsAt` y deja el `slotId`): con una, el
  // reloj no crea la del horario (`class_session_slot_date_idx`). Una cancelada de otro turno (una extra, o de un horario
  // anterior) no la pisa: `generateSessions` la crearía al aplicar. Entre dos creadas a la misma hora (una cancelada y la
  // que la reemplazó), la programada.
  const inUse = await db.select({ id: reformer.id }).from(reformer).where(eq(reformer.inUse, true));
  const enUso = new Set(inUse.map((r) => r.id));
  const clases = new Map<string, ClaseFoto>();
  const slotVirtual = new Map<string, string>(); // key de la clase del horario que aún no existe → su slotId
  const desdeVirtual = clasesHasta !== null && clasesHasta >= corte ? addDays(clasesHasta, 1) : corte;
  const horas = await horasPara(db, desdeVirtual, hasta);
  const coachIds = new Set([...horas.values()].flat().map((h) => h.coachId));
  const coaches = coachIds.size === 0 ? [] : await db.select({ id: teamMember.id, name: teamMember.name }).from(teamMember).where(inArray(teamMember.id, [...coachIds]));
  const coachDe = new Map(coaches.map((c) => [c.id, coachShortName(c.name)]));
  for (const [fecha, lista] of horas) {
    for (const h of lista) {
      const k = iso(studioInstant(fecha, h.startTime));
      clases.set(k, { key: k, classId: null, fecha, hora: h.startTime, startsAt: k, coach: coachDe.get(h.coachId) ?? '', programada: true, libres: enUso.size });
      slotVirtual.set(k, h.slotId);
    }
  }
  const creadas = await db
    .select({ id: classSession.id, slotId: classSession.slotId, localDate: classSession.localDate, startsAt: classSession.startsAt, status: classSession.status, coach: teamMember.name })
    .from(classSession)
    .innerJoin(teamMember, eq(teamMember.id, classSession.coachId))
    .where(and(gte(classSession.localDate, corte), lte(classSession.localDate, hasta)))
    .orderBy(asc(classSession.startsAt), asc(classSession.id));
  const ocupados = await takenReformers(
    db,
    creadas.map((c) => c.id),
  );
  const turnoConClase = new Set(creadas.flatMap((c) => (c.slotId ? [`${c.slotId}|${c.localDate}`] : [])));
  for (const [k, slotId] of slotVirtual) {
    if (turnoConClase.has(`${slotId}|${clases.get(k)!.fecha}`)) clases.delete(k);
  }
  const claseKey = new Map<string, string>();
  for (const c of creadas) {
    const k = iso(c.startsAt);
    claseKey.set(c.id, k);
    const ya = clases.get(k);
    if (ya?.classId && ya.programada) continue;
    // La del horario que quedó aquí es de un turno sin clase creada esa fecha: una cancelada (de otro turno) no la pisa.
    if (ya && !ya.classId && c.status !== 'programada') continue;
    const tomados = ocupados.get(c.id)!;
    clases.set(k, {
      key: k,
      classId: c.id,
      fecha: c.localDate,
      hora: studioTime(c.startsAt),
      startsAt: k,
      coach: coachShortName(c.coach),
      programada: c.status === 'programada',
      libres: [...enUso].filter((r) => !tomados.has(r)).length,
    });
  }
  const claseIds = creadas.map((c) => c.id);

  // Lo que ya tienen las existentes en esas fechas.
  const ocupadas = new Map(ids.map((id) => [correoDe.get(id)!, new Set<string>()]));
  const usadasDia = new Map(ids.map((id) => [correoDe.get(id)!, new Map<string, Record<string, number>>()]));
  if (ids.length > 0 && claseIds.length > 0) {
    const suyas = await db
      .select({ studentId: booking.studentId, classId: booking.classId, packageId: booking.packageId, status: booking.status, localDate: classSession.localDate })
      .from(booking)
      .innerJoin(classSession, eq(classSession.id, booking.classId))
      .where(and(inArray(booking.studentId, ids), gte(classSession.localDate, corte), lte(classSession.localDate, hasta), inArray(booking.status, usesDay(reglas))));
    for (const b of suyas) {
      const correo = correoDe.get(b.studentId)!;
      if (HOLDING.includes(b.status)) ocupadas.get(correo)!.add(claseKey.get(b.classId)!);
      // Como `usedThatDay`: cuenta los estados de `usesDay(reglas)` (la cancelada tarde, solo con el ajuste encendido).
      const dias = usadasDia.get(correo)!;
      const dia = dias.get(b.localDate) ?? {};
      dia[b.packageId] = (dia[b.packageId] ?? 0) + 1;
      dias.set(b.localDate, dia);
    }
  }
  const porId = await loadPackagesMany(db, ids);
  const paquetesLuma = new Map(ids.map((id) => [correoDe.get(id)!, porId.get(id)!]));

  // R13, R18: la muestra, con el criterio de `muestra.ts` (un paquete de muestra sin anular; cuenta también la cuenta
  // desactivada) pero sin `muestraTomadaTx`, que pide `Tx`. El celular, en sus dígitos tal cual (como
  // `muestraConMismoCelular`, que compara `regexp_replace(phone, '[^0-9]', '', 'g')`), también si `normalizePhone` no lo lee.
  const conMuestra = await db
    .selectDistinct({ email: student.email, phone: student.phone })
    .from(student)
    .innerJoin(studentPackage, and(eq(studentPackage.studentId, student.id), isNull(studentPackage.voidedAt)))
    .innerJoin(packageType, and(eq(packageType.id, studentPackage.typeId), eq(packageType.isTrial, true)));
  const muestras = { correos: new Set<string>(), celulares: new Set<string>() };
  for (const m of conMuestra) {
    muestras.correos.add(limpiarCorreo(m.email));
    const digitos = (m.phone ?? '').replace(/\D/g, '');
    if (digitos) muestras.celulares.add(digitos);
  }
  // Las que ya la tomaron y pidieron que las borraran: por su marca. El celular, como viene y con su lada, que es como el
  // plan lo compara. También los de las cuentas del export, que son los que revisa si ya existen.
  const guardados = await db.select({ phone: student.phone }).from(student).where(inArray(sql`lower(${student.email})`, correos.map(limpiarCorreo)));
  const borradas = await conMarca(db, { correos: correos.map(limpiarCorreo), celulares: [...celulares, ...guardados.map((g) => g.phone)] });
  for (const c of borradas.correos) muestras.correos.add(c);
  for (const c of borradas.celulares) muestras.celulares.add(c.replace(/\D/g, '')).add(celularParaMarca(c));

  // R25: las ofertas que la app le respeta a su dueña al reservar (`heldReformer`, que usa `reformerForStudent`): en pie,
  // que vencen después de `now` (una sin hora de vencimiento no) y con el reformer en uso. `libres` sí cuenta como ocupado
  // todo reformer de una oferta `ofrecida` (como `freeReformers`): las que no salen aquí siguen restando un lugar. Solo las
  // de la clase que queda en `clases` a esa hora.
  const apartadas = new Map<string, Map<string, string>>();
  if (claseIds.length > 0) {
    const ofertas = await db
      .select({ classId: waitlistEntry.classId, studentId: waitlistEntry.studentId, reformerId: reformer.id })
      .from(waitlistEntry)
      .innerJoin(reformer, eq(reformer.id, waitlistEntry.reformerId))
      .where(and(inArray(waitlistEntry.classId, claseIds), eq(waitlistEntry.status, 'ofrecida'), gt(waitlistEntry.offerExpiresAt, now), eq(reformer.inUse, true)));
    for (const o of ofertas) {
      const k = claseKey.get(o.classId)!;
      if (clases.get(k)?.classId !== o.classId) continue;
      const m = apartadas.get(k) ?? new Map<string, string>();
      m.set(o.studentId, o.reformerId);
      apartadas.set(k, m);
    }
  }

  // Lo que las existentes tienen en pie en la lista de espera de esas clases: el plan pide cerrarlo a mano donde la
  // importación no les da la clase. Una oferta vencida sigue en pie hasta que la expira el reloj (`expireDueOffers`).
  const enEspera = new Map<string, Map<string, 'esperando' | 'ofrecida'>>();
  if (ids.length > 0 && claseIds.length > 0) {
    const filas = await db
      .select({ classId: waitlistEntry.classId, studentId: waitlistEntry.studentId, status: waitlistEntry.status })
      .from(waitlistEntry)
      .where(and(inArray(waitlistEntry.studentId, ids), inArray(waitlistEntry.classId, claseIds), inArray(waitlistEntry.status, ['esperando', 'ofrecida'])));
    for (const w of filas) {
      const k = claseKey.get(w.classId)!;
      if (clases.get(k)?.classId !== w.classId) continue;
      const correo = correoDe.get(w.studentId)!;
      const m = enEspera.get(correo) ?? new Map<string, 'esperando' | 'ofrecida'>();
      m.set(k, w.status as 'esperando' | 'ofrecida');
      enEspera.set(correo, m);
    }
  }

  // R24: lo que ya trajo otra corrida, con el día de Cancún en que se aplicó.
  const codigos = await db
    .select({ code: acuityImportPackage.code, appliedAt: acuityImportRun.appliedAt })
    .from(acuityImportPackage)
    .innerJoin(acuityImportRun, eq(acuityImportRun.id, acuityImportPackage.runId));
  const idsAcuity = await db
    .select({ acuityId: acuityImportBooking.acuityId, appliedAt: acuityImportRun.appliedAt })
    .from(acuityImportBooking)
    .innerJoin(acuityImportRun, eq(acuityImportRun.id, acuityImportBooking.runId));

  return {
    ahora: iso(now),
    clasesHasta,
    tipos,
    reglas,
    existentes,
    parecidas,
    clases,
    ocupadas,
    usadasDia,
    paquetesLuma,
    muestras,
    apartadas,
    enEspera,
    codigosImportados: new Map(codigos.map((c) => [c.code, studioDate(c.appliedAt)])),
    idsImportados: new Map(idsAcuity.map((b) => [b.acuityId, studioDate(b.appliedAt)])),
  };
}

