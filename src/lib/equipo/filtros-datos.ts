import { and, asc, eq, gt, inArray, isNull, lte, max } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, packageType, student, studentPackage } from '@/db/schema';
import { loadPackagesMany } from '@/lib/booking/core';
import { getBookingRules } from '@/lib/booking/rules';
import { studioDate } from '@/lib/booking/time';
import { puede, type Equipo } from './acceso';
import { contarFiltros, filtrosDe, senaDe, type DatosAlumna, type Filtro, type FiltroReal, type ReglasFiltros, type Sena } from './senas';

type Base = { id: string; createdAt: Date };

/**
 * Lo que necesitan los filtros, para todas las alumnas dadas a la vez: sus paquetes y cuatro consultas agrupadas (última
 * clase, reserva por venir, muestra tomada y otro paquete). Nunca una consulta por alumna (spec, sección 4).
 */
export async function datosDeFiltros(db: DbOrTx, alumnas: Base[], now: Date): Promise<Map<string, DatosAlumna>> {
  const ids = alumnas.map((a) => a.id);
  if (ids.length === 0) return new Map();
  const enPie = and(inArray(booking.studentId, ids), eq(classSession.status, 'programada'));
  const paquetes = await loadPackagesMany(db, ids);
  const ultimas = await db
    .select({ studentId: booking.studentId, dia: max(classSession.localDate) })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(enPie, inArray(booking.status, ['reservada', 'tomada']), lte(classSession.startsAt, now)))
    .groupBy(booking.studentId);
  const porVenir = await db
    .selectDistinct({ studentId: booking.studentId })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(enPie, eq(booking.status, 'reservada'), gt(classSession.startsAt, now)));
  const muestras = await db
    .select({ studentId: booking.studentId, dia: max(classSession.localDate) })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .innerJoin(studentPackage, eq(studentPackage.id, booking.packageId))
    .innerJoin(packageType, eq(packageType.id, studentPackage.typeId))
    .where(and(inArray(booking.studentId, ids), eq(booking.status, 'tomada'), eq(packageType.isTrial, true)))
    .groupBy(booking.studentId);
  // Todo paquete tiene tipo (`student_package.type_id` no admite vacío): «otro paquete» es uno cuyo tipo no es de muestra,
  // vendido o de cortesía, vigente o no. Un anulado no cuenta (3a): una venta anulada no es «compró».
  const otros = await db
    .selectDistinct({ studentId: studentPackage.studentId })
    .from(studentPackage)
    .innerJoin(packageType, eq(packageType.id, studentPackage.typeId))
    .where(and(inArray(studentPackage.studentId, ids), eq(packageType.isTrial, false), isNull(studentPackage.voidedAt)));
  const ultima = new Map(ultimas.map((u) => [u.studentId, u.dia]));
  const venir = new Set(porVenir.map((v) => v.studentId));
  const muestra = new Map(muestras.map((m) => [m.studentId, m.dia]));
  const otro = new Set(otros.map((o) => o.studentId));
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
      },
    ]),
  );
}

export type Evaluada = { id: string; datos: DatosAlumna; filtros: FiltroReal[]; sena: Sena | null };

/** Filtros y seña de cada alumna dada, con las reglas vigentes, o con las que ya leyó quien llama (`listaAlumnas` devuelve sus días). */
export async function evaluarAlumnas(db: DbOrTx, alumnas: Base[], now: Date, dadas?: ReglasFiltros): Promise<Map<string, Evaluada>> {
  const hoy = studioDate(now);
  const reglas = dadas ?? (await getBookingRules(db));
  const datos = await datosDeFiltros(db, alumnas, now);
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
export async function cuentasFiltros(db: DbOrTx, e: Equipo, now: Date): Promise<Record<Filtro, number>> {
  puede(e, 'alumnas.ver');
  const todas = await alumnasActivas(db);
  const ev = await evaluarAlumnas(db, todas, now);
  return contarFiltros([...ev.values()].map((x) => x.filtros));
}
