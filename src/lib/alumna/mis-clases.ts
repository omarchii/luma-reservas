import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, reformer, studentPackage, teamMember } from '@/db/schema';
import { loadPackages } from '@/lib/booking/core';
import { cancelKind, esperaEnFila, haySiguiente, movidaDespues, paqueteActual, paquetesVigentes } from '@/lib/booking/decide';
import { diasAbiertos } from '@/lib/booking/dias-abiertos';
import { getBookingRules, type BookingRules } from '@/lib/booking/rules';
import { addDays, daysBetween, studioDate, studioTime } from '@/lib/booking/time';
import { loadCamino, type Camino } from './camino';
import { loadPausas, type Pausa } from './congelar';
import { loadFilas, type MiFila } from './espera';
import { errorSummary } from './safe-log';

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
  /** Del Ilimitado: la ventana de cancelar y su aviso dicen otra cosa (H9). */
  ilimitado: boolean;
  /** Hasta qué instante cancelar regresa la clase y se puede cambiar de clase (reglas 4 y 5). */
  cambiaHasta: Date;
  /** La lista ya la marcó como que llegó (antes de la hora sigue «reservada»): «Tu clase» dice ese porqué (`notaTuClase`). */
  llego: boolean;
  /**
   * Lo que puede hacer a la hora de leerla. Al confirmar, el servidor lo revisa otra vez. Marcada como que llegó, ya no
   * cancela (`cancelBookingTx`) y solo cambia de clase si el estudio movió esa clase después de que reservó
   * (`moveBooking`; decisión del 2026-12-08).
   */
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
  /**
   * Días que le quedan si vence dentro de `venceAvisoDias` («Vence en 2 días», H4), como `tu-paquete.ts`; null si no, si
   * todavía no empieza, si tiene otro en fila detrás, si ya no le quedan clases (como el aviso `paqueteVence`, regla 13)
   * o si hoy está en pausa (sus días no corren; el boleto tampoco lo dice).
   */
  porVencer: number | null;
  pausa: Pausa | null;
  /**
   * La pausa que ya usó este paquete (en curso, terminada o quitada), o null. Una por paquete (H1): «Este lo congelaste
   * del 10 al 16 de noviembre». `quitada`: la quitó antes de que empezara («Quitaste su pausa antes de que empezara.», C10).
   */
  pausaUsada: { from: string; to: string; quitada: boolean } | null;
  /**
   * Espera en fila y todavía no empieza (regla 1): «Después: Paquete 12 clases · Empieza cuando se acabe este…». Para las
   * vistas (`esperaEnFila`): si el de adelante ya no tiene clases y empieza otro día, este ya no espera a nada y se pinta
   * como un paquete que empieza otro día (el caso raro, decidido por Fable el 2026-12-05).
   */
  enFila: boolean;
  /** El paquete al que espera en fila, o null: «Después: …» va bajo la tarjeta de ese (o del primero de su fila que corre). */
  followsId: string | null;
  /**
   * Regla 8: ya empezó, todavía no usa su pausa y no tiene una solicitud en revisión. Uno que todavía no empieza (en fila
   * o con fecha de inicio) no se congela: Congelar diría «Tu paquete todavía no empieza.».
   */
  puedeCongelar: boolean;
};

export type MisClases = {
  proximas: MiClase[];
  /** Sus filas en listas de espera (2e-espera): las que esperan y las que tienen oferta, por hora de la clase. */
  espera: MiFila[];
  /** La hora del servidor al leer, en ISO: el contador de una oferta cuenta con ella (2e-espera, lectura 8). */
  ahora: string;
  /** Sus paquetes vigentes en el orden de `paquetesVigentes` (primero los que sirven hoy; luego la regla 1): el primero es el que está usando. Casi siempre es uno (lectura 6). */
  paquetes: MiPaquete[];
  /** Sin paquetes vigentes: si nunca tuvo uno o se le venció. null si tiene. */
  sinPaquete: 'nunca' | 'vencido' | null;
  /** Con `sinPaquete === 'vencido'`, el día que venció el último («Tu paquete venció el 30 de noviembre.»); si no, null. */
  vencio: string | null;
  /**
   * Lo que piden los textos de la pantalla: la ventana de cancelar (`cancelDialog`, `cancelToast`), el aviso de vencer y
   * los días abiertos del horario («Ver el horario» en pausa, `vacio`).
   */
  reglas: Pick<BookingRules, 'cancelarHoras' | 'ilimitadoTardeGastaDia' | 'venceAvisoDias' | 'ilimitadoPorDia' | 'abreDias'>;
  /**
   * Los días que el equipo abrió antes y pasan de hoy + `abreDias` (D-35), en orden: ya los ve en el horario («Ver el
   * horario» en pausa, `vacio`).
   */
  abiertos: string[];
  camino: Pick<Camino, 'tomadas' | 'desde' | 'ultima' | 'metas' | 'siguiente' | 'faltan' | 'reservadasSemana'>;
};

// Sus paquetes vigentes: primero los que sirven hoy y luego la regla 1 (lectura 6). Viven junto a `pickPackage`, con su mismo orden, y Congelar los usa igual.
export { paqueteActual, paquetesVigentes };

/** Mis clases, para la alumna de la sesión. */
export async function loadMisClases(db: DbOrTx, studentId: string, now: Date): Promise<MisClases> {
  const rules = await getBookingRules(db);
  const today = studioDate(now);
  const rows = await db
    .select({
      bookingId: booking.id,
      packageId: booking.packageId,
      bookedAt: booking.createdAt,
      attendance: booking.attendance,
      movedAt: classSession.movedAt,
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

  const pkgs = await loadPackages(db, studentId);
  const proximas = rows.map(({ packageId, movedAt, bookedAt, attendance, ...r }): MiClase => {
    // Lo mismo que cobra `cancelBooking`: si el estudio la movió después de que reservó, sin costo hasta que empieza.
    const movida = movidaDespues({ movedAt }, { createdAt: bookedAt });
    const k = cancelKind(r.startsAt, now, rules, movida);
    return {
      ...r,
      time: studioTime(r.startsAt),
      ilimitado: pkgs.find((p) => p.id === packageId)?.classes === null,
      cambiaHasta: movida ? r.startsAt : new Date(r.startsAt.getTime() - rules.cancelarHoras * HOUR),
      llego: attendance === 'llego',
      puede: {
        cambiarLugar: k !== 'ya_empezo',
        cambiarClase: k === 'a_tiempo' && (attendance !== 'llego' || movida),
        cancelar: k === 'ya_empezo' || attendance === 'llego' ? null : k,
      },
    };
  });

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
    const pausaUsada =
      pausa?.estado === 'pausa' ? { from: pausa.from, to: pausa.to, quitada: false } : pausa?.estado === 'usada' ? { from: pausa.from, to: pausa.to, quitada: pausa.quitada } : null;
    const fila = esperaEnFila(p, pkgs, today);
    const dias = daysBetween(today, p.expiresOn);
    // Como `sendExpiryNotices`: con otro detrás que todavía le sirve no se le avisa que vence (sigue el otro,
    // `haySiguiente`), ni si ya no le quedan clases. En pausa tampoco, como el boleto (`tuPaqueteVista`).
    const enPausa = p.pauses.some((x) => x.from <= today && today <= x.to);
    const avisa = p.startsOn <= today && !enPausa && dias <= rules.venceAvisoDias && (p.classes === null || p.balance > 0) && !haySiguiente(pkgs, p.id, today);
    const porVencer = avisa ? dias : null;
    return {
      id: p.id,
      name: names.find((n) => n.id === p.id)?.name ?? '',
      classes: p.classes,
      quedan: p.balance,
      startsOn: p.startsOn,
      expiresOn: p.expiresOn,
      porVencer,
      pausa,
      pausaUsada,
      enFila: fila,
      followsId: p.followsId,
      puedeCongelar: !pausaUsada && pausa?.estado !== 'revision' && p.startsOn <= today,
    };
  });
  const sinPaquete = paquetes.length > 0 ? null : pkgs.length === 0 ? 'nunca' : 'vencido';
  const vencio = sinPaquete === 'vencido' ? pkgs.reduce((max, p) => (p.expiresOn > max ? p.expiresOn : max), pkgs[0].expiresOn) : null;

  const { tomadas, desde, ultima, metas, siguiente, faltan, reservadasSemana } = await loadCamino(db, studentId, now);
  return {
    proximas,
    // Si la lista de espera no se puede leer, Mis clases sale igual, sin ella.
    espera: await loadFilas(db, studentId, now).catch((err: unknown) => {
      console.error('[alumna] no se pudo leer su lista de espera en Mis clases:', errorSummary(err));
      return [];
    }),
    ahora: now.toISOString(),
    paquetes,
    sinPaquete,
    vencio,
    reglas: { cancelarHoras: rules.cancelarHoras, ilimitadoTardeGastaDia: rules.ilimitadoTardeGastaDia, venceAvisoDias: rules.venceAvisoDias, ilimitadoPorDia: rules.ilimitadoPorDia, abreDias: rules.abreDias },
    abiertos: [...(await diasAbiertos(db, addDays(today, rules.abreDias + 1)))].sort(),
    camino: { tomadas, desde, ultima, metas, siguiente, faltan, reservadasSemana },
  };
}
