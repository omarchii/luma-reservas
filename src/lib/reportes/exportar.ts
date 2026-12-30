import 'server-only';
import { asc, eq, sql } from 'drizzle-orm';
import writeExcelFile, { type Cell, type Row } from 'write-excel-file/node';
import type { Db } from '@/db';
import { acuityImportPackage, booking, classSession, reformer, saleLine, student, studentPackage, teamMember } from '@/db/schema';
import { balanceSql } from '@/lib/booking/core';
import { cupoSql } from '@/lib/booking/cupo';
import { getBookingRules } from '@/lib/booking/rules';
import { studioDate, studioTime } from '@/lib/booking/time';
import { puede, type Equipo } from '@/lib/equipo/acceso';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { reporteAlumnas } from './alumnas';
import { reporteClases } from './clases';
import {
  ALUMNAS, CLASES, MUESTRA, NO_HAN_VUELTO, NOTAS, PAQUETES, POR_COACH, POR_HORA, QUIEN_REPITE, RENOVACION, RESERVAS, SIN_VENIR, VENCEN_PRONTO,
  notasAlumnas, notasClases, notasPaquetes, notasTodo, type DefHoja, type FilaClase, type Nota, type Tipo, type Valor,
} from './columnas';
import { reportePaquetes } from './paquetes';
import type { Periodo } from './periodo';

/*
 * El archivo de Excel (spec de reportes, §10): el de cada reporte y «Bajar todo». Solo arma; la ruta, la bitácora y el tope
 * van aparte (§10.3). Lo que sale está en `columnas.ts`. Cada consulta nombra sus columnas, y lo que no debe salir (los
 * datos de una cuenta desactivada, el año de nacimiento) se queda en la base.
 */

export type Archivo = 'clases' | 'alumnas' | 'paquetes' | 'todo';
export type Pedido = { archivo: Archivo; periodo?: Periodo };

/** El permiso del dato, además de `reportes.ver` y `reportes.exportar`. */
export const PIDE: Record<Archivo, readonly PermissionKey[]> = {
  clases: ['clases.ver_todas'],
  alumnas: ['alumnas.ver'],
  paquetes: ['alumnas.ver'],
  todo: ['clases.ver_todas', 'alumnas.ver'],
};

// ——— Las celdas ———

const FORMATO = { porcentaje: '0%', dia: 'dd/mm/yyyy', hora: 'h:mm AM/PM', diaHora: 'dd/mm/yyyy h:mm AM/PM' } as const;
// La librería pasa la fecha a Excel por su hora UTC: con el día (y la hora de Cancún) escritos como UTC, no se recorre
// en ninguna zona horaria, ni la del servidor ni la de quien lo abre.
const comoUtc = (dia: string, hora = '00:00') => new Date(`${dia}T${hora}:00Z`);
/** Texto siempre: con «@», Excel tampoco vuelve número una clave ni fórmula un nombre con «=» si alguien edita la celda. */
const texto = (value: string): Cell => ({ value, type: String, format: '@' });

function celda(tipo: Tipo, v: Valor): Cell {
  if (v === null || v === '') return null;
  if (v instanceof Date) return { value: comoUtc(studioDate(v), studioTime(v)), type: Date, format: FORMATO.diaHora };
  if (tipo === 'dia') return { value: comoUtc(String(v)), type: Date, format: FORMATO.dia };
  if (tipo === 'hora') {
    const [h, m] = String(v).split(':').map(Number);
    return { value: (h * 60 + m) / 1440, type: Number, format: FORMATO.hora };
  }
  if (tipo === 'texto' || typeof v === 'string') return texto(String(v));
  return tipo === 'porcentaje' ? { value: v / 100, type: Number, format: FORMATO.porcentaje } : { value: v, type: Number };
}

type Hoja = { sheet: string; data: Row[]; columns: { width: number }[]; stickyRowsCount?: number };

function hoja<R>({ nombre, columnas }: DefHoja<R>, filas: R[]): Hoja {
  return {
    sheet: nombre,
    data: [columnas.map((c): Cell => ({ value: c.titulo, type: String, fontWeight: 'bold' })), ...filas.map((r) => columnas.map((c) => celda(c.tipo, c.valor(r))))],
    columns: columnas.map((c) => ({ width: c.ancho })),
    stickyRowsCount: 1,
  };
}

const hojaNotas = (notas: Nota[]): Hoja => ({
  sheet: NOTAS,
  data: notas.map(([que, dice]) => [{ value: que, type: String, fontWeight: 'bold' }, celda('texto', dice)]),
  columns: [{ width: 27 }, { width: 110 }],
});

// ——— «Bajar todo» ———

const nombreCompleto = (a: { nombre: string; apellido: string }) => `${a.nombre} ${a.apellido}`.trim();

/** Todo sale de la misma foto de la base, que además no deja escribir: ninguna reserva sin su clase o su alumna. */
async function leerTodo(db: Db) {
  return db.transaction(
    async (tx) => {
      // Una lectura que no contesta no se queda con la conexión.
      await tx.execute(sql`set local statement_timeout = '60s'`);
      const siActiva = <T>(columna: T) => sql<string | null>`case when ${student.active} then ${columna} end`;
      const alumnas = await tx
        .select({
          id: student.id, nombre: student.name, apellido: student.lastName, activa: student.active,
          celular: siActiva(student.phone), correo: siActiva(student.email), desde: siActiva(sql`${student.memberSince}::text`),
          cumple: siActiva(sql`to_char(${student.birthDate}, 'MM-DD')`),
        })
        .from(student);
      const paquetes = await tx
        .select({
          id: studentPackage.id, alumnaId: studentPackage.studentId, paquete: studentPackage.name, clases: studentPackage.classes, quedan: balanceSql(studentPackage.id),
          empieza: studentPackage.startsOn, vence: studentPackage.expiresOn, origen: studentPackage.origin,
          conVenta: sql<boolean>`${saleLine.packageId} is not null`, cortesia: sql<boolean>`coalesce(${saleLine.cortesia}, false)`,
          deAcuity: sql<boolean>`${acuityImportPackage.packageId} is not null`, anulado: sql<boolean>`${studentPackage.voidedAt} is not null`,
        })
        .from(studentPackage)
        .leftJoin(saleLine, eq(saleLine.packageId, studentPackage.id))
        .leftJoin(acuityImportPackage, eq(acuityImportPackage.packageId, studentPackage.id))
        .orderBy(asc(studentPackage.startsOn), asc(studentPackage.id));
      const clases = await tx
        .select({
          id: classSession.id, dia: classSession.localDate, empieza: classSession.startsAt, duracion: classSession.durationMinutes, coach: teamMember.name,
          cancelada: sql<boolean>`${classSession.status} = 'cancelada'`, cerrada: sql<boolean>`${classSession.closedAt} is not null`,
          // Cerrada con el cupo vacío (la cerró una versión anterior): la misma cuenta que el reporte (§3).
          lugares: sql<number | null>`case when ${classSession.status} = 'programada' and ${classSession.closedAt} is not null then coalesce(${classSession.cupo}, ${cupoSql(classSession.id)}) end`,
        })
        .from(classSession)
        .innerJoin(teamMember, eq(teamMember.id, classSession.coachId))
        .orderBy(asc(classSession.startsAt), asc(classSession.id));
      const reservas = await tx
        .select({
          id: booking.id, claseId: booking.classId, alumnaId: booking.studentId, reformer: reformer.number, paqueteId: booking.packageId, estado: booking.status,
          marcada: sql<boolean>`${booking.attendance} is not null`, hecha: booking.createdAt, cancelada: booking.cancelledAt,
        })
        .from(booking)
        .innerJoin(reformer, eq(reformer.id, booking.reformerId))
        .orderBy(asc(booking.createdAt), asc(booking.id));
      return { alumnas, paquetes, clases, reservas };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}

async function hojasDeTodo(db: Db): Promise<{ hojas: Hoja[]; alumnas: number }> {
  const t = await leerTodo(db);
  t.alumnas.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es') || a.apellido.localeCompare(b.apellido, 'es') || (a.id < b.id ? -1 : 1));
  const deQuien = new Map(t.alumnas.map((a) => [a.id, nombreCompleto(a)]));
  const clases = new Map(t.clases.map(({ empieza, ...c }) => [c.id, { ...c, hora: studioTime(empieza), vinieron: 0, faltaron: 0, cancelaronTarde: 0 } satisfies FilaClase]));
  for (const { claseId, estado } of t.reservas) {
    const c = clases.get(claseId)!;
    if (estado === 'tomada') c.vinieron++;
    else if (estado === 'falta') c.faltaron++;
    else if (estado === 'cancelada_tarde') c.cancelaronTarde++;
  }
  // En el orden de las clases y, dentro de cada una, en el que reservaron.
  const porClase = Map.groupBy(t.reservas, (r) => r.claseId);
  const reservas = [...clases.values()].flatMap(({ id, dia, hora, coach }) =>
    (porClase.get(id) ?? []).map((r) => ({ ...r, dia, hora, coach, alumna: deQuien.get(r.alumnaId)! })),
  );
  return {
    hojas: [
      hoja(ALUMNAS, t.alumnas),
      hoja(PAQUETES, t.paquetes.map((p) => ({ ...p, alumna: deQuien.get(p.alumnaId)! }))),
      hoja(CLASES, [...clases.values()]),
      hoja(RESERVAS, reservas),
    ],
    alumnas: t.alumnas.length,
  };
}

// ——— El archivo ———

/** «2027-01» en un mes; si no, sus dos días (o uno). */
const nombreDePeriodo = (p: Periodo) => (p.tipo === 'mes' ? p.desde.slice(0, 7) : p.desde === p.hasta ? p.desde : `${p.desde}-a-${p.hasta}`);

function conPeriodo(p: Periodo | undefined): Periodo {
  if (!p) throw new Error('A este archivo le falta el periodo.');
  return p;
}

async function armar(db: Db, e: Equipo, pedido: Pedido, now: Date): Promise<{ de: string; hojas: Hoja[]; alumnas?: number }> {
  switch (pedido.archivo) {
    case 'clases': {
      const p = conPeriodo(pedido.periodo);
      const r = await reporteClases(db, e, p, now);
      return { de: nombreDePeriodo(p), hojas: [hoja(POR_HORA, r.porHora), hoja(POR_COACH, r.porCoach), hoja(QUIEN_REPITE, r.quienRepite), hojaNotas(notasClases(r, p, now))] };
    }
    case 'alumnas': {
      const r = await reporteAlumnas(db, e, now);
      const reglas = await getBookingRules(db);
      return { de: studioDate(now), hojas: [hoja(SIN_VENIR, r.sinVenir), hoja(NO_HAN_VUELTO, r.noHanVuelto), hoja(VENCEN_PRONTO, r.vencenPronto), hojaNotas(notasAlumnas(reglas, now))] };
    }
    case 'paquetes': {
      const p = conPeriodo(pedido.periodo);
      const r = await reportePaquetes(db, e, p, now);
      const reglas = await getBookingRules(db);
      return { de: nombreDePeriodo(p), hojas: [hoja(RENOVACION, r.renglones), hoja(MUESTRA, r.renglonesMuestra), hojaNotas(notasPaquetes(reglas, p, now))] };
    }
    case 'todo': {
      const { hojas, alumnas } = await hojasDeTodo(db);
      return { de: studioDate(now), hojas: [...hojas, hojaNotas(notasTodo(now))], alumnas };
    }
  }
}

/** `periodo` solo en 'clases' y 'paquetes'. Pide el pool (`Db`), como los reportes. `alumnas`: cuántas trae «Bajar todo». */
export async function armarExcel(db: Db, e: Equipo, pedido: Pedido, now: Date): Promise<{ nombre: string; contenido: Buffer; alumnas?: number }> {
  for (const permiso of PIDE[pedido.archivo]) puede(e, permiso);
  const { de, hojas, alumnas } = await armar(db, e, pedido, now);
  return { nombre: `luma-${pedido.archivo}-${de}.xlsx`, contenido: await writeExcelFile(hojas).toBuffer(), alumnas };
}
