import { randomUUID } from 'node:crypto';
import type { PGlite } from '@electric-sql/pglite';
import { eq, like } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import type { Db } from '@/db';
import * as schema from '@/db/schema';
import {
  booking, classSession, nominaBono, nominaCierre, nominaCierreCoach, nominaCierreRenglon, nominaFrecuencia, nominaRegla, nominaSueldo, nominaTarifa, setting, student,
  studentPackage, teamMember,
} from '@/db/schema';
import { grantPackage } from '@/lib/booking/packages';
import type { Equipo } from '@/lib/equipo/acceso';
import { cambiarFrecuencia, verCambio } from '@/lib/nomina/ajustes';
import { REGLAS_NOMINA_KEY, type ReglasNomina } from '@/lib/nomina/ajustes-guardados';
import { cuentaDePeriodo, leerBase } from '@/lib/nomina/leer';
import { escribirSueldoDePeriodo, quitarSueldoDePeriodo } from '@/lib/nomina/sueldos';
import type { Cada, CuentaPeriodo, PeriodoN, Regla, SueldoVisto } from '@/lib/nomina/tipos';
import { SISTEMA, at, makeStudent, type Studio } from './booking';
import { makeMember } from './db';

/** Enero de 2027, el mes de las pruebas del pago: el 1 es viernes. */
export const EMPIEZA = '2027-01-01';
const quien = { por: 'Ana', porId: 'prueba', createdAt: at('2026-12-20', '10:00') };

/** Alguien del equipo con cuenta (la bitácora la pide) y los permisos del pago puestos a mano: en el catálogo llegan con su pantalla (N2). */
export async function quienCobra(db: Db, que: 'nada' | 'ver' | 'editar' = 'editar', name = 'Ana'): Promise<Equipo> {
  const permisos = { nada: [], ver: ['nomina.ver'], editar: ['nomina.ver', 'nomina.editar'] }[que];
  return { ...(await makeMember(db, { name, permissions: [] })), permissions: new Set(permisos), coachId: null, role: 'duena' } as unknown as Equipo;
}

/** El pago ya empezado, como lo deja `empezar`: el día de inicio, los dos ajustes y la frecuencia de todas. */
export async function empezado(db: Db, x: Partial<ReglasNomina> & { cada?: Cada } = {}): Promise<void> {
  const { cada = 'quincena', ...reglas } = x;
  await db.insert(setting).values({ key: REGLAS_NOMINA_KEY, value: { inicio: EMPIEZA, contarFaltas: false, pagarVacias: true, ...reglas } });
  await db.insert(nominaFrecuencia).values({ cada, ...quien });
}

/** Cambia el periodo con el día que se veía en ese momento. Si la vista ya falla, guardar dice por qué. */
export async function cambiarVisto(db: Db, e: Equipo, i: { coachId: string | null; cada: Cada | 'la_de_todas'; desde: 'inicio' | 'siguiente' }, now: Date): Promise<{ desde: string }> {
  const vioDesde = await verCambio(db, e, i, now).then((x) => x.desde, () => '');
  return cambiarFrecuencia(db, e, { ...i, vioDesde }, now);
}

/** El sueldo, los días fuera y lo escrito a mano que enseña la pantalla en ese periodo. Si no lleva sueldo, nada que haya guardado. */
export const seVeSueldo = async (db: Db, coachId: string, p: PeriodoN): Promise<SueldoVisto> =>
  (await cuentaDePeriodo(db, await leerBase(db), p, at(p.hasta, '23:59'))).coaches.find((c) => c.coachId === coachId)?.sueldoVisto ?? { deCents: 0, fuera: '', incompleto: false, escrito: null };
/** Escribe el sueldo de un periodo con lo que se veía en ese momento. */
export const escribirVisto = async (db: Db, e: Equipo, i: { coachId: string; periodo: PeriodoN; cents: number; motivo: string | null }, now: Date): Promise<void> =>
  escribirSueldoDePeriodo(db, e, { ...i, vio: await seVeSueldo(db, i.coachId, i.periodo) }, now);
/** Lo quita viendo la cantidad que hay en ese momento; si ya no está, una cualquiera. */
export async function quitarVisto(db: Db, e: Equipo, id: string, now: Date): Promise<void> {
  const x = (await leerBase(db)).escritos.find((y) => y.id === id);
  await quitarSueldoDePeriodo(db, e, { id, vio: { cents: x?.cents ?? 0, motivo: x?.motivo ?? null } }, now);
}

/** Una base en la que no se puede ni empezar a guardar: lo que se rechaza con ella se rechaza antes de tomar el candado. */
export const sinCandado = { transaction: () => Promise.reject(new Error('Llegó a pedir el candado.')) } as unknown as Db;

/** Cuántas veces se escribe en la bitácora al guardar algo, contando consultas y no renglones. */
export async function escritasEnBitacora(db: Db, guarda: (vista: Db) => Promise<unknown>): Promise<number> {
  let n = 0;
  await guarda(drizzle({ client: (db as unknown as { $client: PGlite }).$client, schema, logger: { logQuery: (q) => void (/^insert into "audit_log"/i.test(q) && n++) } }) as unknown as Db);
  return n;
}

/** Otra instructora. */
export async function otraCoach(db: Db, name: string, x: Partial<typeof teamMember.$inferInsert> = {}): Promise<string> {
  const [c] = await db.insert(teamMember).values({ name, role: 'Instructora', kind: 'instructora', sortOrder: 9, ...x }).returning({ id: teamMember.id });
  return c.id;
}

/*
 * Lo que Gerencia escribe, directo en la base: no pasa por las reglas de T8 a T11. `createdAt` es cuándo se escribió.
 */
type Cuando = { createdAt?: Date };
export const tarifa = async (db: Db, coachId: string, cents: number | null, desde = EMPIEZA, x: { hasta?: string } & Cuando = {}) =>
  (await db.insert(nominaTarifa).values({ ...quien, coachId, cents, desde, ...x }).returning({ id: nominaTarifa.id }))[0].id;
export const sueldo = async (db: Db, coachId: string, cents: number | null, x: { cada?: Cada; desde?: string | null } & Cuando = {}) =>
  (await db.insert(nominaSueldo).values({ ...quien, coachId, cents, ...x, cada: cents === null ? null : (x.cada ?? 'quincena') }).returning({ id: nominaSueldo.id }))[0].id;
export const regla = async (db: Db, condicion: Regla['condicion'], cents: number, x: Partial<Omit<Regla, 'id' | 'orden'>> = {}) =>
  (await db.insert(nominaRegla).values({ condicion, cents, desde: EMPIEZA, ...x, porQuien: quien.por, porId: quien.porId, createdAt: quien.createdAt }).returning({ id: nominaRegla.id }))[0].id;
/** Lo que se veía en la lista: esas clases, todas de esa coach. */
export const seVio = (coachId: string, ...ids: string[]) => ids.map((claseId) => ({ claseId, coachId }));
export async function bono(db: Db, coachId: string, dia: string, cents = 10000, motivo = 'Apoyo') {
  const id = randomUUID();
  await db.insert(nominaBono).values({ ...quien, id, coachId, dia, cents, motivo });
  return id;
}

const ALUMNA = 'Alumna del pago';
/** Las mismas alumnas para todas las clases: cada una con su paquete. */
async function alumnasDelPago(db: Db, n: number) {
  const leer = () => db.select({ studentId: studentPackage.studentId, packageId: studentPackage.id }).from(studentPackage).innerJoin(student, eqAlumna).where(like(student.name, `${ALUMNA}%`)).orderBy(student.name);
  for (let i = (await leer()).length; i < n; i++) await grantPackage(db, SISTEMA, { studentId: await makeStudent(db, `${ALUMNA} ${i}`), typeKey: 'ilimitado' }, at('2027-01-01', '06:00'));
  return (await leer()).slice(0, n);
}
const eqAlumna = eq(student.id, studentPackage.studentId);

type Clase = {
  coachId?: string;
  /** `null`: de antes de la migración, no se sabe. */
  titularId?: string | null;
  /** Con las sin marcar, como las cuenta el sistema. */
  vinieron?: number;
  sinMarcar?: number;
  faltaron?: number;
  /** `cancelada`: como casi todas, sin `closed_at`. */
  queda?: 'cerrada' | 'por_dar' | 'cancelada';
};
/** Una clase de 50 minutos ya como quedó, con sus reservas. Sin nadie, vacía. Los reformers del estudio alcanzan para 5. */
export async function clase(db: Db, st: Studio, dia: string, hora: string, { coachId = st.coachId, titularId = coachId, vinieron = 0, sinMarcar = 0, faltaron = 0, queda = 'cerrada' }: Clase = {}): Promise<string> {
  const startsAt = at(dia, hora);
  const fin = new Date(startsAt.getTime() + 50 * 60_000);
  const [{ id }] = await db
    .insert(classSession)
    .values({
      localDate: dia, startsAt, durationMinutes: 50, coachId, coachTitularId: titularId,
      ...(queda === 'cerrada' && { closedAt: fin, cupo: st.reformers.length }),
      ...(queda === 'cancelada' && { status: 'cancelada', cancelledAt: startsAt, cancelOrigen: 'clase' as const }),
    })
    .returning({ id: classSession.id });
  // El disparador llena la titular vacía al crearla.
  if (titularId === null) await db.update(classSession).set({ coachTitularId: null }).where(eq(classSession.id, id));
  const alumnas = await alumnasDelPago(db, vinieron + faltaron);
  if (alumnas.length > 0) {
    await db.insert(booking).values(
      alumnas.map((a, i) => {
        const vino = i < vinieron;
        const marca = !vino ? 'falta' : i < vinieron - sinMarcar ? 'llego' : null;
        return { ...a, classId: id, reformerId: st.reformers[i].id, status: queda !== 'cerrada' ? 'reservada' : vino ? 'tomada' : 'falta', attendance: marca, attendanceAt: marca ? fin : null };
      }),
    );
  }
  return id;
}

/**
 * Cierra un periodo sin revisar nada de lo que revisa `cerrarPeriodo`: guarda la foto de lo que hoy da, que cuadra. Con
 * `cuenta`, guarda esa. Para probar lo que pasa con un periodo ya cerrado. Devuelve el id del cierre.
 */
export async function cerrarDePrueba(db: Db, p: PeriodoN, x: { cuenta?: CuentaPeriodo; por?: string; cuando?: Date; juntoCon?: string } = {}): Promise<string> {
  const cuando = x.cuando ?? at(p.hasta, '23:59');
  const cuenta = x.cuenta ?? (await cuentaDePeriodo(db, await leerBase(db), p, cuando));
  const id = randomUUID();
  const { desde, hasta, cada, corto } = cuenta.periodo;
  await db.transaction(async (tx) => {
    await tx.insert(nominaCierre).values({ id, desde, hasta, cada, corto, totalCents: cuenta.totalCents, ...cuenta.ajustes, reglas: cuenta.reglas, juntoCon: x.juntoCon, por: x.por ?? 'Ana', porId: 'prueba', createdAt: cuando });
    for (const { renglones, ...c } of cuenta.coaches) {
      if (renglones.length === 0) continue;
      const [cc] = await tx.insert(nominaCierreCoach).values({ cierreId: id, ...c }).returning({ id: nominaCierreCoach.id });
      await tx.insert(nominaCierreRenglon).values(renglones.map((r, lugar) => ({ cierreCoachId: cc.id, lugar, clave: r.clave, claseId: r.tipo === 'clase' ? r.clase.id : null, cents: r.cents, datos: r })));
    }
  });
  return id;
}
