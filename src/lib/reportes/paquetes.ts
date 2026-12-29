import { and, eq, isNotNull, isNull, max, sql } from 'drizzle-orm';
import type { Db } from '@/db';
import { acuityImportPackage, booking, classSession, packageType, sale, saleLine, student, studentPackage } from '@/db/schema';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, daysBetween, studioDate } from '@/lib/booking/time';
import { puede, type Equipo } from '@/lib/equipo/acceso';
import { finDePaquete, leerPaquetesFin, type PaqueteFin } from './fin-de-paquete';
import { conTope, type Turno } from './lecturas';
import { periodoDe, primeraClaseCerrada, seCompara, ultimoMesCompleto, type Periodo, type Rango } from './periodo';

/*
 * Renovación y de muestra a paquete (spec de reportes, §7.2 y §7.3). Primero las cuentas, funciones puras; después la
 * lectura. Cuenta paquetes, no alumnas. Nada de dinero: de la venta solo se lee qué se vendió, si fue cortesía y cuándo.
 */

export type Resultado = 'renovo' | 'a_tiempo' | 'no_renovo';
/** `activa` false: solo el nombre; `telefono` va null. */
export type AlumnaR = { studentId: string; nombre: string; telefono: string | null; activa: boolean };
/** `renovadoPor`: el nombre del paquete con el que renovó; null si no renovó. */
export type RenglonRenovacion = AlumnaR & { packageId: string; paquete: string; fin: string; resultado: Resultado; renovadoPor: string | null };
/** `dia`: el de su clase muestra. */
export type RenglonMuestra = AlumnaR & { dia: string; resultado: 'compro' | 'a_tiempo' | 'no_compro' };
/** `pct`, en enteros; null mientras quede alguna a tiempo o si no hay ninguna (`de` = 0). */
export type Proporcion = { si: number; aTiempo: number; no: number; de: number; pct: number | null };
export type ReportePaquetes = {
  /** `anterior` y `muestraAnterior`, null si el periodo no se compara (§4). */
  renovacion: Proporcion; anterior: Proporcion | null;
  /** Los del periodo, con cualquier resultado. */
  renglones: RenglonRenovacion[];
  /** De hoy, sin importar el periodo. */
  aTiempoHoy: RenglonRenovacion[];
  muestra: Proporcion; muestraAnterior: Proporcion | null; renglonesMuestra: RenglonMuestra[];
  /** null: todavía no hay un mes completo con clases dadas en LÜMA. */
  ultimoMes: { mes: Rango; renovacion: Proporcion; anterior: Proporcion | null } | null;
  /** El día de la primera clase cerrada, para decir cuándo se completa su mes; null si no hay ninguna. */
  primeraClase: string | null;
  /** El plazo para renovar con que se contó, el de las reglas. */
  renuevaDias: number;
};

/** Un paquete no anulado, con lo que hace falta para saber si pide renovación y a cuál renueva. */
export type PaqueteR = {
  id: string; studentId: string; name: string; expiresOn: string;
  /** El día en que se acabó, o null si hoy todavía no. */
  fin: string | null;
  /** El día en que se le dio (§7.2, «Cuándo se le dio»). */
  dado: string;
  deAcuity: boolean; muestra: boolean; suelta: boolean; cortesia: boolean;
};

/**
 * `finDePaquete`, pero un fin que todavía no llega es que no se ha acabado: si canceló tarde la clase de mañana, y era la
 * última, se acaba mañana.
 */
export function finHasta(p: PaqueteFin, hoy: string): string | null {
  const fin = finDePaquete(p, hoy);
  return fin !== null && fin <= hoy ? fin : null;
}

const comprado = (p: PaqueteR) => !p.muestra && !p.cortesia;
const comparar = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Los comprados de una alumna, en el orden en que se renuevan: los de Acuity por cuándo se acaban y luego los de LÜMA por cuándo se dieron. */
function enOrden(paquetes: PaqueteR[]): PaqueteR[] {
  const seAcaba = (p: PaqueteR) => p.fin ?? p.expiresOn;
  return paquetes.filter(comprado).sort(
    (a, b) =>
      Number(b.deAcuity) - Number(a.deAcuity) ||
      (a.deAcuity ? 0 : comparar(a.dado, b.dado)) ||
      comparar(seAcaba(a), seAcaba(b)) ||
      comparar(a.id, b.id),
  );
}

export type Renovacion = { paquete: PaqueteR; fin: string; resultado: Resultado; renovadoPor: string | null };

/** El resultado de cada paquete que ya se acabó y pide renovación (ni muestra, ni suelta, ni cortesía), de cualquier fecha. */
export function renovaciones(paquetes: PaqueteR[], hoy: string, renuevaDias: number): Renovacion[] {
  const porAlumna = new Map<string, PaqueteR[]>();
  for (const p of paquetes) {
    const suyos = porAlumna.get(p.studentId);
    if (suyos) suyos.push(p);
    else porAlumna.set(p.studentId, [p]);
  }
  const out: Renovacion[] = [];
  for (const suyos of porAlumna.values()) {
    const orden = enOrden(suyos);
    orden.forEach((paquete, i) => {
      const { fin } = paquete;
      if (fin === null || paquete.suelta) return;
      // El que va justo después, y solo ese: así cada uno renueva a uno.
      const sigue = orden.at(i + 1);
      const renovo = sigue !== undefined && sigue.dado <= addDays(fin, renuevaDias);
      const resultado = renovo ? 'renovo' : !sigue && daysBetween(fin, hoy) <= renuevaDias ? 'a_tiempo' : 'no_renovo';
      out.push({ paquete, fin, resultado, renovadoPor: renovo ? sigue.name : null });
    });
  }
  return out;
}

/** Si compró después de su muestra (o antes de tomarla): un paquete que no es muestra ni cortesía; la suelta sí cuenta. */
export function resultadoDeMuestra(dia: string, suyos: PaqueteR[], hoy: string, nuevaDias: number): RenglonMuestra['resultado'] {
  if (suyos.some((p) => comprado(p) && p.dado <= addDays(dia, nuevaDias))) return 'compro';
  return daysBetween(dia, hoy) <= nuevaDias ? 'a_tiempo' : 'no_compro';
}

export function proporcion(resultados: (Resultado | RenglonMuestra['resultado'])[]): Proporcion {
  const de = resultados.length;
  const si = resultados.filter((r) => r === 'renovo' || r === 'compro').length;
  const aTiempo = resultados.filter((r) => r === 'a_tiempo').length;
  return { si, aTiempo, no: de - si - aTiempo, de, pct: aTiempo > 0 || de === 0 ? null : Math.round((100 * si) / de) };
}

type Rehecha = { id: string; replacedBy: string | null; createdAt: Date };

/** De cada venta que reemplazó a otra, cuándo se hizo la primera de su cadena, sea de quien sea. */
export function primerasVentas(rehechas: Rehecha[]): Map<string, Date> {
  const antes = new Map<string, Rehecha[]>();
  for (const r of rehechas) if (r.replacedBy) antes.set(r.replacedBy, [...(antes.get(r.replacedBy) ?? []), r]);
  const out = new Map<string, Date>();
  for (const nueva of antes.keys()) {
    const vistas = new Set([nueva]);
    let primera: Date | null = null;
    // Un Set se sigue recorriendo con lo que se le agrega, y no repite: no se queda dando vueltas.
    for (const id of vistas) {
      for (const v of antes.get(id) ?? []) {
        vistas.add(v.id);
        if (primera === null || v.createdAt < primera) primera = v.createdAt;
      }
    }
    if (primera) out.set(nueva, primera);
  }
  return out;
}

/** Por lo que se vendió, no por el paquete: uno de 8 traído de Acuity con una clase restante guarda `classes = 1`. */
const esSuelta = (o: { muestra: boolean; saleId: string | null; clasesVenta: number | null; clasesTipo: number | null }) =>
  !o.muestra && (o.saleId ? o.clasesVenta : o.clasesTipo) === 1;

/**
 * Solo lo que pide `noHaVuelto` (senas.ts) de los paquetes no anulados de esas alumnas: lo mismo que `leerPaquetesR`, sin las
 * ventas rehechas ni el cruce con Acuity, que solo dicen cuándo se dio. No revisa permisos: los revisa quien la llama.
 */
export async function leerAcabados(db: Db, hoy: string, studentIds: string[], turno: Turno = conTope()): Promise<Pick<PaqueteR, 'id' | 'studentId' | 'name' | 'fin' | 'muestra' | 'suelta'>[]> {
  if (studentIds.length === 0) return [];
  const [paquetes, tipos] = await Promise.all([
    leerPaquetesFin(db, studentIds, turno),
    turno(() =>
      db
        .select({ id: studentPackage.id, muestra: packageType.isTrial, clasesTipo: packageType.classes, saleId: saleLine.saleId, clasesVenta: saleLine.classes })
        .from(studentPackage)
        .innerJoin(packageType, eq(packageType.id, studentPackage.typeId))
        .leftJoin(saleLine, eq(saleLine.packageId, studentPackage.id))
        // Los ids, en un solo parámetro, como en `leerPaquetesFin`.
        .where(and(isNull(studentPackage.voidedAt), sql`${studentPackage.studentId} = any(${sql.param(studentIds)}::text[])`)),
    ),
  ]);
  const tipo = new Map(tipos.map((t) => [t.id, t]));
  return paquetes.flatMap((p) => {
    const t = tipo.get(p.id);
    if (!t) return []; // Se dio o se anuló entre una consulta y otra.
    return { id: p.id, studentId: p.studentId, name: p.name, fin: finHasta(p, hoy), muestra: t.muestra, suelta: esSuelta(t) };
  });
}

/** Todos los paquetes no anulados, de todas las alumnas. No revisa permisos: los revisa el reporte que la llama. */
export async function leerPaquetesR(db: Db, hoy: string, turno: Turno = conTope()): Promise<PaqueteR[]> {
  const [paquetes, origenes, rehechas] = await Promise.all([
    leerPaquetesFin(db, undefined, turno),
    turno(() =>
      db
        .select({
          id: studentPackage.id, muestra: packageType.isTrial, clasesTipo: packageType.classes,
          saleId: saleLine.saleId, clasesVenta: saleLine.classes, cortesia: saleLine.cortesia, deAcuity: acuityImportPackage.packageId,
        })
        .from(studentPackage)
        .innerJoin(packageType, eq(packageType.id, studentPackage.typeId))
        .leftJoin(saleLine, eq(saleLine.packageId, studentPackage.id))
        .leftJoin(acuityImportPackage, eq(acuityImportPackage.packageId, studentPackage.id))
        .where(isNull(studentPackage.voidedAt)),
    ),
    turno(() => db.select({ id: sale.id, replacedBy: sale.replacedBy, createdAt: sale.createdAt }).from(sale).where(isNotNull(sale.replacedBy))),
  ]);
  const origen = new Map(origenes.map((o) => [o.id, o]));
  const primera = primerasVentas(rehechas);
  return paquetes.flatMap((p) => {
    const o = origen.get(p.id);
    if (!o) return []; // Se dio o se anuló entre una consulta y otra.
    const deAcuity = o.deAcuity !== null;
    return {
      id: p.id, studentId: p.studentId, name: p.name, expiresOn: p.expiresOn, fin: finHasta(p, hoy),
      dado: deAcuity ? p.startsOn : studioDate((o.saleId && primera.get(o.saleId)) || p.createdAt),
      deAcuity, muestra: o.muestra,
      suelta: esSuelta(o),
      cortesia: o.cortesia ?? false,
    };
  });
}

/** El día de la clase muestra que tomó cada alumna: la más reciente, como en «Solo su muestra». */
const muestrasTomadas = (db: Db) =>
  db
    .select({ studentId: booking.studentId, dia: max(classSession.localDate) })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .innerJoin(studentPackage, eq(studentPackage.id, booking.packageId))
    .innerJoin(packageType, eq(packageType.id, studentPackage.typeId))
    .where(and(eq(booking.status, 'tomada'), eq(packageType.isTrial, true), isNull(studentPackage.voidedAt)))
    .groupBy(booking.studentId);

const dentro = (dia: string, r: Rango) => r.desde <= dia && dia <= r.hasta;

/** Paquetes: renovación y de muestra a paquete. Con «Ver las alumnas». */
export async function reportePaquetes(db: Db, e: Equipo, p: Periodo, now: Date): Promise<ReportePaquetes> {
  puede(e, 'alumnas.ver');
  const hoy = studioDate(now);
  const turno = conTope();
  const [reglas, paquetes, tomadas, primera, alumnas] = await Promise.all([
    turno(() => getBookingRules(db)),
    leerPaquetesR(db, hoy, turno),
    turno(() => muestrasTomadas(db)),
    turno(() => primeraClaseCerrada(db)),
    turno(() => db.select({ id: student.id, name: student.name, lastName: student.lastName, phone: student.phone, active: student.active }).from(student)),
  ]);

  const deQuien = new Map(alumnas.map((a) => [a.id, a]));
  const alumnaR = (studentId: string): AlumnaR => {
    const a = deQuien.get(studentId);
    const activa = a?.active ?? false;
    return { studentId, nombre: a ? `${a.name} ${a.lastName}`.trim() : '', telefono: activa ? (a?.phone ?? null) : null, activa };
  };
  /** De la más reciente a la más vieja; en empate, por nombre. */
  const ordenar = <R extends AlumnaR>(filas: R[], dia: (r: R) => string) =>
    filas.sort((a, b) => comparar(dia(b), dia(a)) || a.nombre.localeCompare(b.nombre, 'es') || comparar(a.studentId, b.studentId));

  const todas = renovaciones(paquetes, hoy, reglas.renuevaDias);
  const renovacionDe = (r: Rango) => proporcion(todas.filter((x) => dentro(x.fin, r)).map((x) => x.resultado));
  const renglonesDe = (xs: Renovacion[]) =>
    ordenar(
      xs.map((x): RenglonRenovacion => ({ ...alumnaR(x.paquete.studentId), packageId: x.paquete.id, paquete: x.paquete.name, fin: x.fin, resultado: x.resultado, renovadoPor: x.renovadoPor })),
      (r) => r.fin,
    );

  const conMuestra = new Map<string, PaqueteR[]>(tomadas.map((t) => [t.studentId, []]));
  for (const x of paquetes) conMuestra.get(x.studentId)?.push(x);
  const muestras = tomadas.flatMap(({ studentId, dia }) =>
    dia === null ? [] : { studentId, dia, resultado: resultadoDeMuestra(dia, conMuestra.get(studentId)!, hoy, reglas.nuevaDias) },
  );
  const muestraDe = (r: Rango) => proporcion(muestras.filter((x) => dentro(x.dia, r)).map((x) => x.resultado));

  const compara = seCompara(p, primera);
  const mes = ultimoMesCompleto(hoy, reglas.renuevaDias);
  // El periodo de ese mes trae el mes anterior, y se compara con la misma regla. Antes de la primera clase no hay mes.
  const periodoMes = periodoDe({ tipo: 'mes', dia: mes.desde }, hoy);
  const hayMes = primera !== null && mes.hasta >= primera;

  return {
    renovacion: renovacionDe(p),
    anterior: compara ? renovacionDe(p.anterior) : null,
    renglones: renglonesDe(todas.filter((x) => dentro(x.fin, p))),
    aTiempoHoy: renglonesDe(todas.filter((x) => x.resultado === 'a_tiempo')),
    muestra: muestraDe(p),
    muestraAnterior: compara ? muestraDe(p.anterior) : null,
    renglonesMuestra: ordenar(muestras.filter((x) => dentro(x.dia, p)).map((x): RenglonMuestra => ({ ...alumnaR(x.studentId), dia: x.dia, resultado: x.resultado })), (r) => r.dia),
    ultimoMes: hayMes
      ? { mes, renovacion: renovacionDe(mes), anterior: periodoMes && seCompara(periodoMes, primera) ? renovacionDe(periodoMes.anterior) : null }
      : null,
    primeraClase: primera,
    renuevaDias: reglas.renuevaDias,
  };
}
