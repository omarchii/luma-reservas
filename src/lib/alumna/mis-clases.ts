import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, reformer, studentPackage, teamMember } from '@/db/schema';
import { loadPackages } from '@/lib/booking/core';
import { cancelKind, pausedDays, type PackageView } from '@/lib/booking/decide';
import { getBookingRules, type BookingRules } from '@/lib/booking/rules';
import { studioDate, studioTime } from '@/lib/booking/time';
import { loadCamino, type Camino } from './camino';
import { loadPausas, type Pausa } from './congelar';

const HOUR = 3_600_000;

/** Una clase reservada que todavía no termina (lectura 3). */
export type MiClase = {
  bookingId: string;
  classId: string;
  /** Día de Cancún. */
  date: string;
  startsAt: Date;
  /** "18:00" */
  time: string;
  duration: number;
  coachId: string;
  /** El nombre completo; la pantalla usa `coachViews` del 2c (lectura 14). */
  coachName: string;
  reformer: number;
  reformerLabel: string;
  /** Hasta qué instante cancelar regresa la clase y se puede cambiar de clase (reglas 4 y 5). */
  cambiaHasta: Date;
  /** Lo que puede hacer a la hora de leerla. Al confirmar, el servidor lo revisa otra vez. */
  puede: { cambiarLugar: boolean; cambiarClase: boolean; cancelar: 'a_tiempo' | 'tarde' | null };
};

/** Un paquete vigente, con su saldo y el estado de su pausa (lecturas 6 y 12). */
export type MiPaquete = {
  id: string;
  name: string;
  /** Vacío = Ilimitado. */
  classes: number | null;
  quedan: number;
  startsOn: string;
  expiresOn: string;
  pausa: Pausa | null;
  diasPausaQuedan: number;
  /**
   * Regla 8 (lectura 13): le quedan días y este paquete no tiene una solicitud en revisión, aunque tenga a la vista
   * una pausa aceptada o «No se pudo». Cómo se ven juntos lo dibuja Fable.
   */
  puedeCongelar: boolean;
};

export type MisClases = {
  proximas: MiClase[];
  /** Sus paquetes vigentes en el orden de la regla 1: el primero es el que está usando. Casi siempre es uno (lectura 6). */
  paquetes: MiPaquete[];
  /** Sin paquetes vigentes: si nunca tuvo uno o se le venció. null si tiene. */
  sinPaquete: 'nunca' | 'vencido' | null;
  /** Lo que piden los textos de la pantalla (la ventana de cancelar, `cancelDialog`). */
  reglas: Pick<BookingRules, 'cancelarHoras'>;
  camino: Pick<Camino, 'tomadas' | 'desde' | 'ultima' | 'metas' | 'siguiente' | 'faltan' | 'reservadasSemana'>;
};

// El orden de `pickPackage` (regla 1): el que vence primero; si empatan, el Ilimitado; luego por id.
const orden = (a: PackageView, b: PackageView) => a.expiresOn.localeCompare(b.expiresOn) || Number(a.classes !== null) - Number(b.classes !== null) || a.id.localeCompare(b.id);
const conClases = (p: PackageView) => p.classes === null || p.balance > 0;

/** Sus paquetes vigentes en el orden de la regla 1: primero los que tienen clases (o el Ilimitado), después los que ya no (lectura 6). */
export function paquetesVigentes(pkgs: PackageView[], today: string): PackageView[] {
  const vigentes = pkgs.filter((p) => p.expiresOn >= today).sort(orden);
  return [...vigentes.filter(conClases), ...vigentes.filter((p) => !conClases(p))];
}

/** El paquete que está usando: el primero de `paquetesVigentes`, o null. */
export function paqueteActual(pkgs: PackageView[], today: string): PackageView | null {
  return paquetesVigentes(pkgs, today)[0] ?? null;
}

/** Mis clases, para la alumna de la sesión. */
export async function loadMisClases(db: DbOrTx, studentId: string, now: Date): Promise<MisClases> {
  const rules = await getBookingRules(db);
  const today = studioDate(now);
  const rows = await db
    .select({
      bookingId: booking.id,
      classId: classSession.id,
      date: classSession.localDate,
      startsAt: classSession.startsAt,
      duration: classSession.durationMinutes,
      coachId: classSession.coachId,
      coachName: teamMember.name,
      reformer: reformer.number,
      reformerLabel: reformer.label,
    })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .innerJoin(reformer, eq(reformer.id, booking.reformerId))
    .innerJoin(teamMember, eq(teamMember.id, classSession.coachId))
    .where(
      and(
        eq(booking.studentId, studentId),
        eq(booking.status, 'reservada'),
        eq(classSession.status, 'programada'),
        // Hasta que termina, aunque el reloj todavía no la cierre.
        sql`${classSession.startsAt} + make_interval(mins => ${classSession.durationMinutes}) > ${now.toISOString()}::timestamptz`,
      ),
    )
    .orderBy(asc(classSession.startsAt));

  const proximas = rows.map((r): MiClase => {
    const k = cancelKind(r.startsAt, now, rules);
    return {
      ...r,
      time: studioTime(r.startsAt),
      cambiaHasta: new Date(r.startsAt.getTime() - rules.cancelarHoras * HOUR),
      puede: { cambiarLugar: k !== 'ya_empezo', cambiarClase: k === 'a_tiempo', cancelar: k === 'ya_empezo' ? null : k },
    };
  });

  const pkgs = await loadPackages(db, studentId);
  const vigentes = paquetesVigentes(pkgs, today);
  const names =
    vigentes.length === 0
      ? []
      : await db
          .select({ id: studentPackage.id, name: studentPackage.name })
          .from(studentPackage)
          .where(
            inArray(
              studentPackage.id,
              vigentes.map((p) => p.id),
            ),
          );
  const pausas = await loadPausas(db, studentId, now);
  const paquetes = vigentes.map((p): MiPaquete => {
    const pausa = pausas.get(p.id) ?? null;
    const diasPausaQuedan = Math.max(0, rules.pausaDiasMax - pausedDays(p));
    return {
      id: p.id,
      name: names.find((n) => n.id === p.id)?.name ?? '',
      classes: p.classes,
      quedan: p.balance,
      startsOn: p.startsOn,
      expiresOn: p.expiresOn,
      pausa,
      diasPausaQuedan,
      puedeCongelar: diasPausaQuedan > 0 && pausa?.estado !== 'revision',
    };
  });
  const sinPaquete = paquetes.length > 0 ? null : pkgs.length === 0 ? 'nunca' : 'vencido';

  const { tomadas, desde, ultima, metas, siguiente, faltan, reservadasSemana } = await loadCamino(db, studentId, now);
  return {
    proximas,
    paquetes,
    sinPaquete,
    reglas: { cancelarHoras: rules.cancelarHoras },
    camino: { tomadas, desde, ultima, metas, siguiente, faltan, reservadasSemana },
  };
}
