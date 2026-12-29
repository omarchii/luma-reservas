import { and, asc, eq, gt, inArray, isNull, lte, max } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { booking, classSession, packageType, student, studentPackage } from '@/db/schema';
import { loadPackagesMany } from '@/lib/booking/core';
import { getBookingRules } from '@/lib/booking/rules';
import { studioDate } from '@/lib/booking/time';
import { conTope, type Turno } from '@/lib/reportes/lecturas';
import { leerAcabados } from '@/lib/reportes/paquetes';
import { puede, type Equipo } from './acceso';
import { contarFiltros, filtrosDe, noHaVuelto, senaDe, ultimoDia, type DatosAlumna, type Filtro, type FiltroReal, type ReglasFiltros, type Sena } from './senas';

type Base = { id: string; createdAt: Date };
export type OpcionesDeLectura = { turno?: Turno; sinAcabados?: boolean };

/**
 * Lo que necesitan los filtros, para todas las alumnas dadas a la vez: sus paquetes, cuatro consultas agrupadas (última
 * clase, reserva por venir, muestra tomada y otro paquete) y, solo de quien ya no tiene clases, cuándo se le acabó cada
 * paquete (`leerAcabados`). Nunca una consulta por alumna (spec, sección 4). Sin `turno` van una tras otra, por una sola conexión: la lista, la ficha y el
 * Inicio no le quitan lugar a una reserva. Un reporte pasa el suyo, y entonces cada consulta se forma ahí. Con
 * `sinAcabados` no se lee cuándo se le acabó a nadie: `seLeAcabo` va en null y «No han vuelto» no sale en sus filtros.
 */
export async function datosDeFiltros(db: Db, alumnas: Base[], now: Date, { turno = conTope(1), sinAcabados = false }: OpcionesDeLectura = {}): Promise<Map<string, DatosAlumna>> {
  const ids = alumnas.map((a) => a.id);
  if (ids.length === 0) return new Map();
  const enPie = and(inArray(booking.studentId, ids), eq(classSession.status, 'programada'));
  const [paquetes, ultimas, porVenir, muestras, otros] = await Promise.all([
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
  ]);
  const ultima = new Map(ultimas.map((u) => [u.studentId, u.dia]));
  const venir = new Set(porVenir.map((v) => v.studentId));
  const muestra = new Map(muestras.map((m) => [m.studentId, m.dia]));
  const otro = new Set(otros.map((o) => o.studentId));
  // Con algo que le sirva, con una reserva por venir (su paquete no se ha acabado, y con reservas no se anula) o sin un
  // paquete que no sea de muestra, `noHaVuelto` da null: de ellas no se lee nada, y si no queda ninguna no se consulta.
  const hoy = studioDate(now);
  const seAcabaron = sinAcabados ? [] : ids.filter((id) => otro.has(id) && !venir.has(id) && ultimoDia(paquetes.get(id) ?? [], hoy) === null);
  const suyos = new Map<string, Awaited<ReturnType<typeof leerAcabados>>>();
  for (const p of await leerAcabados(db, hoy, seAcabaron, turno)) suyos.set(p.studentId, [...(suyos.get(p.studentId) ?? []), p]);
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
        seLeAcabo: noHaVuelto(suyos.get(a.id) ?? []),
      },
    ]),
  );
}

export type Evaluada = { id: string; datos: DatosAlumna; filtros: FiltroReal[]; sena: Sena | null };

/** Filtros y seña de cada alumna dada, con las reglas vigentes, o con las que ya leyó quien llama (`listaAlumnas` devuelve sus días). `opciones`: las de `datosDeFiltros`. */
export async function evaluarAlumnas(db: Db, alumnas: Base[], now: Date, dadas?: ReglasFiltros, opciones?: OpcionesDeLectura): Promise<Map<string, Evaluada>> {
  const hoy = studioDate(now);
  const reglas = dadas ?? (await getBookingRules(db));
  const datos = await datosDeFiltros(db, alumnas, now, opciones);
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

/** Las cuentas que lee el Inicio: sin «No han vuelto», que no enseña y pide leer cuándo se le acabó a cada una. */
export type CuentasDelInicio = Omit<Record<Filtro, number>, 'no_han_vuelto'>;

/** Cuántas hay en cada filtro, sin traer la lista (para el Inicio). Con «Ver las alumnas». */
export async function cuentasFiltros(db: Db, e: Equipo, now: Date): Promise<CuentasDelInicio> {
  puede(e, 'alumnas.ver');
  const todas = await alumnasActivas(db);
  const ev = await evaluarAlumnas(db, todas, now, undefined, { sinAcabados: true });
  const cuentas: Partial<Record<Filtro, number>> & CuentasDelInicio = contarFiltros([...ev.values()].map((x) => x.filtros));
  delete cuentas.no_han_vuelto;
  return cuentas;
}
