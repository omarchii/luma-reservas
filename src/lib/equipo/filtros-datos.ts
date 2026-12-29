import { and, asc, eq, gt, inArray, isNull, lte, max } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { booking, classSession, packageType, student, studentPackage } from '@/db/schema';
import { loadPackagesMany } from '@/lib/booking/core';
import { getBookingRules } from '@/lib/booking/rules';
import { studioDate } from '@/lib/booking/time';
import { conTope, type Turno } from '@/lib/reportes/lecturas';
import { leerPaquetesR, type PaqueteR } from '@/lib/reportes/paquetes';
import { puede, type Equipo } from './acceso';
import { contarFiltros, filtrosDe, noHaVuelto, senaDe, type DatosAlumna, type Filtro, type FiltroReal, type ReglasFiltros, type Sena } from './senas';

type Base = { id: string; createdAt: Date };

/**
 * Lo que necesitan los filtros, para todas las alumnas dadas a la vez: sus paquetes, cuatro consultas agrupadas (última
 * clase, reserva por venir, muestra tomada y otro paquete) y cuándo se le acabó cada paquete (`leerPaquetesR`). Nunca una
 * consulta por alumna (spec, sección 4). Sin `turno` van una tras otra, por una sola conexión: la lista, la ficha y el
 * Inicio no le quitan lugar a una reserva. Un reporte pasa el suyo, y entonces cada consulta se forma ahí.
 */
export async function datosDeFiltros(db: Db, alumnas: Base[], now: Date, turno: Turno = conTope(1)): Promise<Map<string, DatosAlumna>> {
  const ids = alumnas.map((a) => a.id);
  if (ids.length === 0) return new Map();
  const enPie = and(inArray(booking.studentId, ids), eq(classSession.status, 'programada'));
  const [paquetes, ultimas, porVenir, muestras, otros, conFin] = await Promise.all([
    turno(() => loadPackagesMany(db, ids)), // Sus consultas van una tras otra: cuenta como una.
    turno(() =>
      db
        .select({ studentId: booking.studentId, dia: max(classSession.localDate) })
        .from(booking)
        .innerJoin(classSession, eq(classSession.id, booking.classId))
        .where(and(enPie, inArray(booking.status, ['reservada', 'tomada']), lte(classSession.startsAt, now)))
        .groupBy(booking.studentId),
    ),
    turno(() =>
      db
        .selectDistinct({ studentId: booking.studentId })
        .from(booking)
        .innerJoin(classSession, eq(classSession.id, booking.classId))
        .where(and(enPie, eq(booking.status, 'reservada'), gt(classSession.startsAt, now))),
    ),
    turno(() =>
      db
        .select({ studentId: booking.studentId, dia: max(classSession.localDate) })
        .from(booking)
        .innerJoin(classSession, eq(classSession.id, booking.classId))
        .innerJoin(studentPackage, eq(studentPackage.id, booking.packageId))
        .innerJoin(packageType, eq(packageType.id, studentPackage.typeId))
        .where(and(inArray(booking.studentId, ids), eq(booking.status, 'tomada'), eq(packageType.isTrial, true)))
        .groupBy(booking.studentId),
    ),
    // Todo paquete tiene tipo (`student_package.type_id` no admite vacío): «otro paquete» es uno cuyo tipo no es de muestra,
    // vendido o de cortesía, vigente o no. Un anulado no cuenta (3a): una venta anulada no es «compró».
    turno(() =>
      db
        .selectDistinct({ studentId: studentPackage.studentId })
        .from(studentPackage)
        .innerJoin(packageType, eq(packageType.id, studentPackage.typeId))
        .where(and(inArray(studentPackage.studentId, ids), eq(packageType.isTrial, false), isNull(studentPackage.voidedAt))),
    ),
    leerPaquetesR(db, studioDate(now), turno, ids),
  ]);
  const ultima = new Map(ultimas.map((u) => [u.studentId, u.dia]));
  const venir = new Set(porVenir.map((v) => v.studentId));
  const muestra = new Map(muestras.map((m) => [m.studentId, m.dia]));
  const otro = new Set(otros.map((o) => o.studentId));
  const suyos = new Map<string, PaqueteR[]>(ids.map((id) => [id, []]));
  for (const p of conFin) suyos.get(p.studentId)?.push(p);
  return new Map(
    alumnas.map((a) => [
      a.id,
      {
        pkgs: paquetes.get(a.id) ?? [],
        altaDia: studioDate(a.createdAt),
        ultimaClase: ultima.get(a.id) ?? null,
        reservaPorVenir: venir.has(a.id),
        muestraTomada: muestra.get(a.id) ?? null,
        otroPaquete: otro.has(a.id),
        seLeAcabo: noHaVuelto(suyos.get(a.id)!),
      },
    ]),
  );
}

export type Evaluada = { id: string; datos: DatosAlumna; filtros: FiltroReal[]; sena: Sena | null };

/** Filtros y seña de cada alumna dada, con las reglas vigentes, o con las que ya leyó quien llama (`listaAlumnas` devuelve sus días). `turno`: el de `datosDeFiltros`. */
export async function evaluarAlumnas(db: Db, alumnas: Base[], now: Date, dadas?: ReglasFiltros, turno?: Turno): Promise<Map<string, Evaluada>> {
  const hoy = studioDate(now);
  const reglas = dadas ?? (await getBookingRules(db));
  const datos = await datosDeFiltros(db, alumnas, now, turno);
  return new Map(
    alumnas.map((a) => {
      const d = datos.get(a.id)!;
      return [a.id, { id: a.id, datos: d, filtros: filtrosDe(d, hoy, reglas), sena: senaDe(d, hoy, reglas) }];
    }),
  );
}

/** Las activas: la misma base que la lista de Alumnas (lo que ella deja fuera queda fuera en todo). */
export async function alumnasActivas(db: DbOrTx) {
  return db
    .select({ id: student.id, name: student.name, lastName: student.lastName, email: student.email, phone: student.phone, image: student.image, createdAt: student.createdAt })
    .from(student)
    .where(eq(student.active, true))
    .orderBy(asc(student.name), asc(student.lastName), asc(student.id));
}

/** Cuántas hay en cada filtro, sin traer la lista (para el Inicio). Con «Ver las alumnas». */
export async function cuentasFiltros(db: Db, e: Equipo, now: Date): Promise<Record<Filtro, number>> {
  puede(e, 'alumnas.ver');
  const todas = await alumnasActivas(db);
  const ev = await evaluarAlumnas(db, todas, now);
  return contarFiltros([...ev.values()].map((x) => x.filtros));
}
