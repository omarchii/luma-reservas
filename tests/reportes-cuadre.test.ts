// tests/reportes-cuadre.test.ts
import { eq, getTableName, is, sql } from 'drizzle-orm';
import { PgTable } from 'drizzle-orm/pg-core';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import * as schema from '@/db/schema';
import { booking, classSession, creditMovement, packageType, reformer, student, teamMember } from '@/db/schema';
import { coachShortName } from '@/lib/booking/coach-name';
import { addDays, weekdayOf } from '@/lib/booking/time';
import type { Equipo } from '@/lib/equipo/acceso';
import { listaAlumnas } from '@/lib/equipo/alumnas';
import { leerNumeros } from '@/lib/equipo/inicio/numeros';
import { reporteAlumnas, type ReporteAlumnas } from '@/lib/reportes/alumnas';
import { reporteClases, type Cuenta, type ReporteClases } from '@/lib/reportes/clases';
import { armarExcel, type Archivo } from '@/lib/reportes/exportar';
import { reportePaquetes, type ReportePaquetes } from '@/lib/reportes/paquetes';
import { periodoDe } from '@/lib/reportes/periodo';
import { DIAS_TITULO } from '@/lib/fechas-es';
import { at, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { ventaDeCajaDePrueba } from './helpers/dinero';
import { makeEquipo } from './helpers/equipo';
import { abrir, renglones, type Celda, type Libro } from './helpers/excel';

vi.mock('server-only', () => ({}));

/*
 * El cuadre de los reportes sobre un mismo mes (pruebas 1, 2 y 10 de §11): el mismo número en cada reporte, en su archivo de
 * Excel, en «Bajar todo», en Alumnas y en el Inicio. Los números de Clases se cuentan otra vez aquí, desde los renglones de
 * «Bajar todo»; los de Alumnas y Paquetes se comparan con lo que se sembró, persona por persona.
 */

const HOY = '2027-04-01';
const NOW = at(HOY, '10:00');
const MARZO = periodoDe({ tipo: 'mes', dia: '2027-03-01' }, HOY)!;
const FEBRERO = periodoDe({ tipo: 'mes', dia: '2027-02-01' }, HOY)!;
const TABLAS = (Object.values(schema) as unknown[]).filter((t): t is PgTable => is(t, PgTable));

let db: Db;
let e: Equipo;
let clases: ReporteClases;
let alumnas: ReporteAlumnas;
let paquetes: ReportePaquetes;
let deClases: Libro;
let deAlumnas: Libro;
let dePaquetes: Libro;
let todo: Libro;
let antes: string;
let despues: string;

const foto = async () => JSON.stringify(await Promise.all(TABLAS.map(async (t) => [getTableName(t), (await db.execute(sql`select * from ${t}`)).rows])));
const excel = async (archivo: Archivo) =>
  abrir((await armarExcel(db, e, { archivo, ...(archivo === 'clases' || archivo === 'paquetes' ? { periodo: MARZO } : {}) }, NOW)).contenido);

/** Febrero y marzo, de lunes a viernes, cuatro clases al día y tres coaches. */
async function sembrar() {
  const studio = await makeStudio(db);
  await db.insert(packageType).values({ key: 'largo', name: '60 clases', priceCents: 300000, classes: 60, validityDays: 90, sortOrder: 6 });
  const otras = await db.insert(teamMember).values(['Ana Ruiz', 'Ana Soto'].map((name, i) => ({ name, role: 'Instructora', kind: 'instructora' as const, sortOrder: i + 2 }))).returning({ id: teamMember.id });
  const coaches = [studio.coachId, ...otras.map((c) => c.id)];
  // Uno fuera de uso: baja el cupo de una clase cerrada con el cupo vacío, menos en las que alguien lo tuvo.
  await db.update(reformer).set({ inUse: false }).where(eq(reformer.number, 5));

  const paquete = new Map<string, string>();
  let celular = 0;
  type Venta = [tipo: string, dia: string, cortesia?: boolean];
  const quien = async (nombre: string, ...ventas: Venta[]) => {
    const id = await makeStudent(db, nombre);
    await db.update(student).set({ lastName: 'Prueba', phone: `+52 998 000 00${String(++celular).padStart(2, '0')}`, createdAt: at('2027-01-04', '10:00') }).where(eq(student.id, id));
    for (const [typeKey, dia, cortesia] of ventas) paquete.set(id, (await ventaDeCajaDePrueba(db, { studentId: id, typeKey, cortesia, now: at(dia, '09:00') })).packageId);
    return id;
  };
  const varias = (n: number, nombre: string, ...ventas: Venta[]) => Promise.all(Array.from({ length: n }, (_, i) => quien(`${nombre} ${i + 1}`, ...ventas)));
  const siempre = await varias(6, 'Siempre', ['ilimitado', '2027-01-20'], ['ilimitado', '2027-02-20'], ['ilimitado', '2027-03-05']);
  const pausadas = await varias(3, 'Dejó de venir', ['largo', '2027-02-01']);
  await varias(4, 'Se fue', ['12', '2027-01-10']);
  // Se les acabó el 1 de marzo, hace 31 días; a «Justo», el 2: hoy es su día 30.
  await quien('No renovó', ['12', '2027-01-30']);
  await quien('Con cortesía', ['12', '2027-01-30'], ['12', '2027-03-05', true]);
  await quien('Renovó el día 30', ['12', '2027-01-30'], ['12', '2027-03-31']);
  await quien('Justo', ['12', '2027-01-31']);
  const [faltoMuestra] = await varias(1, 'Faltó a su muestra', ['muestra', '2027-03-08']);
  const [desactivada] = await varias(1, 'Desactivada', ['ilimitado', '2027-03-01']);
  await varias(2, 'A tiempo', ['12', '2027-02-10']);
  await varias(3, 'Por vencer', ['12', '2027-03-05']);
  const nuevas = await varias(2, 'Muestra', ['muestra', '2027-03-08']);

  // Un azar que siempre da lo mismo.
  let semilla = 7;
  const azar = (n: number) => (semilla = (semilla * 48271) % 2147483647) % n;
  for (let dia = '2027-02-01'; dia < HOY; dia = addDays(dia, 1)) {
    if (weekdayOf(dia) > 4) continue;
    for (const [i, hora] of ['08:00', '09:00', '18:00', '19:00'].entries()) {
      const cancelada = azar(15) === 0;
      const sinCupo = azar(6) === 0;
      const [{ id: classId }] = await db
        .insert(classSession)
        .values({
          localDate: dia, startsAt: at(dia, hora), durationMinutes: 50, coachId: coaches[azar(3)], closedAt: cancelada ? null : at(dia, '20:00'), cupo: cancelada || sinCupo ? null : 5,
          ...(cancelada ? { status: 'cancelada', cancelledAt: at(dia, '06:00'), cancelOrigen: 'clase' as const } : {}),
        })
        .returning({ id: classSession.id });
      if (cancelada) continue;
      const van = [...siempre, ...(dia < '2027-02-20' ? pausadas : []), ...(dia === '2027-03-10' && i === 0 ? [...nuevas, faltoMuestra] : [])].filter((id) => azar(5) < 2 || nuevas.includes(id) || id === faltoMuestra).slice(-5);
      const filas = van.flatMap((studentId, n) => {
        const base = { studentId, classId, packageId: paquete.get(studentId)!, reformerId: studio.reformers[n].id, createdAt: at(dia, '05:00') };
        const vino = { ...base, status: 'tomada', attendance: azar(6) === 0 ? null : 'llego' };
        const falto = { ...base, status: 'falta', attendance: 'falta' };
        const tarde = { ...base, status: 'cancelada_tarde', cancelledAt: at(dia, '06:00') };
        if (nuevas.includes(studentId)) return [vino];
        if (studentId === faltoMuestra) return [falto];
        // Una de cada nueve cancela tarde, vuelve a reservar la misma y no llega; y otra, sí llega.
        return [[vino], [vino], [vino], [vino], [falto], [tarde], [{ ...tarde, status: 'cancelada' }, vino], [tarde, falto], [tarde, vino]][azar(9)];
      });
      if (filas.length === 0) continue;
      const puestas = await db.insert(booking).values(filas).returning({ id: booking.id, studentId: booking.studentId, packageId: booking.packageId, status: booking.status });
      await db.insert(creditMovement).values(
        puestas.filter((b) => b.status !== 'cancelada').map((b) => ({ packageId: b.packageId, studentId: b.studentId, bookingId: b.id, delta: -1, reason: 'reserva', actorKind: 'alumna', createdAt: at(dia, '05:00') })),
      );
    }
  }

  // Lo que no entra: dos clases de una cuenta que se desactivó salen arriba y no en «Quién repite»; una que nadie cerró, y
  // la hora vacía que quitó un horario nuevo, en ningún lado.
  const suelta = async (dia: string, cambios: Partial<typeof classSession.$inferInsert>) =>
    (await db.insert(classSession).values({ localDate: dia, startsAt: at(dia, '12:00'), durationMinutes: 50, coachId: coaches[0], ...cambios }).returning({ id: classSession.id }))[0].id;
  const falta = (classId: string, studentId: string) => ({ classId, studentId, packageId: paquete.get(studentId)!, reformerId: studio.reformers[0].id, status: 'falta', attendance: 'falta' });
  for (const dia of ['2027-03-03', '2027-03-04']) await db.insert(booking).values(falta(await suelta(dia, { closedAt: at(dia, '13:00'), cupo: 5 }), desactivada));
  await db.insert(booking).values(falta(await suelta('2027-03-30', {}), siempre[0]));
  await suelta('2027-03-31', { status: 'cancelada', cancelledAt: at('2027-03-01', '10:00'), cancelOrigen: 'horario' });
  await db.update(student).set({ active: false }).where(eq(student.id, desactivada));
}

beforeAll(async () => {
  db = await createTestDb({ compartida: true });
  e = await makeEquipo(db, 'duena');
  await sembrar();
  antes = await foto();
  [clases, alumnas, paquetes] = [await reporteClases(db, e, MARZO, NOW), await reporteAlumnas(db, e, NOW), await reportePaquetes(db, e, MARZO, NOW)];
  [deClases, deAlumnas, dePaquetes, todo] = [await excel('clases'), await excel('alumnas'), await excel('paquetes'), await excel('todo')];
  despues = await foto();
});

type Fila = Record<string, Celda>;
const LLAVES = ['clases', 'lugares', 'vinieron', 'faltaron', 'cancelaronTarde', 'sinMarcar'] as const;
const solo = (c: Cuenta) => Object.fromEntries(LLAVES.map((k) => [k, c[k]]));
/** Las clases dadas de un mes en «Bajar todo», y sus reservas. */
const delMes = (hoja: 'Clases' | 'Reservas', mes: string) => renglones(todo, hoja).filter((f) => String(f.Fecha).startsWith(`día ${mes}`));
function contar(dadas: Fila[], reservas: Fila[]) {
  const claves = new Set(dadas.map((c) => c.Clave));
  const de = (...estados: string[]) => reservas.filter((r) => claves.has(r['Clave de la clase']) && estados.includes(String(r.Estado))).length;
  return {
    clases: dadas.length,
    lugares: dadas.reduce((n, c) => n + Number(c.Lugares), 0),
    vinieron: de('Vino', 'Sin marcar'),
    faltaron: de('Faltó'),
    cancelaronTarde: de('Cancelada tarde'),
    sinMarcar: de('Sin marcar'),
  };
}
const dadasDe = (mes: string) => delMes('Clases', mes).filter((c) => c.Estado === 'Dada');

describe('el mismo mes, contado en todos lados', () => {
  it('lo sembrado trae de todo', () => {
    for (const n of [...Object.values(clases.total), clases.canceladasPorEstudio, clases.quienRepite.length]) expect(n).toBeGreaterThan(0);
    const { sinVenir, noHanVuelto, vencenPronto } = alumnas;
    const grupos = { sinVenir, noHanVuelto, vencenPronto, renglones: paquetes.renglones, aTiempo: paquetes.aTiempoHoy, muestras: paquetes.renglonesMuestra };
    for (const [grupo, filas] of Object.entries(grupos)) expect(filas.length, grupo).toBeGreaterThan(0);
    expect(clases.aproximadas).toBeGreaterThan(0);
    expect(clases.porCoach).toHaveLength(3);
    // La misma clase, tarde y luego falta: sin esto no se probaría que cuenta una vez.
    const pares = delMes('Reservas', '2027-03').filter((r) => r.Estado === 'Faltó' || r.Estado === 'Cancelada tarde').map((r) => `${r['Clave de la alumna']} ${r['Clave de la clase']}`);
    expect(new Set(pares).size).toBeLessThan(pares.length);
  });

  it('Clases: el total, por hora, por coach y las horas de cada coach dan lo de «Bajar todo»; y el mes anterior, lo de su reporte', async () => {
    const [dadas, reservas] = [dadasDe('2027-03'), delMes('Reservas', '2027-03')];
    expect(clases.total).toEqual(contar(dadas, reservas));
    const horaDe = (c: Fila) => `${weekdayOf(String(c.Fecha).slice(4))} ${String(c.Hora).slice(5)}`;
    const deHoras = (filas: Fila[]) =>
      [...Map.groupBy(filas, horaDe)].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, suyas]) => ({ ...contar(suyas, reservas), diaSemana: Number(k[0]), hora: k.slice(2) }));
    // Y quién dio cada hora: cada coach una vez, por nombre.
    const laDieron = (k: string) => [...new Set(dadas.filter((d) => horaDe(d) === k).map((d) => String(d.Coach)))].map(coachShortName).sort((a, b) => a.localeCompare(b, 'es'));
    expect(clases.porHora).toEqual(deHoras(dadas).map((h) => ({ ...h, coaches: laDieron(`${h.diaSemana} ${h.hora}`) })));
    for (const c of clases.porCoach) {
      const suyas = dadas.filter((d) => d.Coach === c.nombreCompleto);
      expect(solo(c)).toEqual(contar(suyas, reservas));
      expect(c.horas).toEqual(deHoras(suyas));
    }
    expect(clases.porCoach.reduce((n, c) => n + c.clases, 0)).toBe(clases.total.clases);
    // Menos la que quitó un horario nuevo.
    expect(clases.canceladasPorEstudio).toBe(delMes('Clases', '2027-03').filter((c) => c.Estado === 'Cancelada').length - 1);
    expect(clases.anterior).toEqual(contar(dadasDe('2027-02'), delMes('Reservas', '2027-02')));
    expect((await reporteClases(db, e, FEBRERO, NOW)).total).toEqual(clases.anterior);
  });

  it('en «Bajar todo», cada clase trae lo de sus reservas', () => {
    const suyas = Map.groupBy(renglones(todo, 'Reservas'), (r) => r['Clave de la clase']);
    for (const c of renglones(todo, 'Clases')) {
      const n = contar([c], suyas.get(c.Clave) ?? []);
      expect([c.Vinieron, c.Faltaron, c['Cancelaron tarde']]).toEqual([n.vinieron, n.faltaron, n.cancelaronTarde]);
    }
  });

  it('Quién repite: clases con falta o cancelación tardía, una vez cada una, contadas desde las reservas', () => {
    const dadas = new Set(dadasDe('2027-03').map((c) => c.Clave));
    const malas = delMes('Reservas', '2027-03').filter((r) => dadas.has(r['Clave de la clase']) && (r.Estado === 'Faltó' || r.Estado === 'Cancelada tarde'));
    // A la que al final vino no le cuenta esa clase.
    const vino = new Set(delMes('Reservas', '2027-03').filter((r) => r.Estado === 'Vino' || r.Estado === 'Sin marcar').map((r) => `${r['Clave de la alumna']} ${r['Clave de la clase']}`));
    const cuentan = malas.filter((r) => !vino.has(`${r['Clave de la alumna']} ${r['Clave de la clase']}`));
    expect(cuentan.length).toBeLessThan(malas.length);
    const esperadas = [...Map.groupBy(cuentan, (r) => String(r['Clave de la alumna']))].flatMap(([studentId, suyas]) => {
      const porClase = [...Map.groupBy(suyas, (r) => r['Clave de la clase']).values()];
      const faltas = porClase.filter((rs) => rs.some((r) => r.Estado === 'Faltó')).length;
      return porClase.length >= 2 ? [{ studentId, nombre: String(suyas[0]['Nombre de la alumna']), faltas, tarde: porClase.length - faltas }] : [];
    });
    // La desactivada tiene dos faltas y no sale con nombre.
    const inactivas = new Set(renglones(todo, 'Alumnas').filter((a) => a['Cuenta activa'] === 'No').map((a) => a.Clave));
    expect(esperadas.filter((x) => inactivas.has(x.studentId))).toHaveLength(1);
    const orden = (x: { studentId: string | null }[]) => [...x].sort((a, b) => (a.studentId! < b.studentId! ? -1 : 1));
    expect(orden(clases.quienRepite)).toEqual(orden(esperadas.filter((x) => !inactivas.has(x.studentId))));
  });

  it('el Excel de Clases trae lo del reporte', () => {
    expect(renglones(deClases, 'Por día y hora').map((f) => [f['Día'], f.Hora, f.Clases, f.Vinieron, f.Lugares, f.Faltaron])).toEqual(
      clases.porHora.map((h) => [DIAS_TITULO[h.diaSemana], `hora ${h.hora}`, h.clases, h.vinieron, h.lugares, h.faltaron]),
    );
    expect(renglones(deClases, 'Por coach').map((f) => [f.Coach, f.Clases, f.Vinieron, f.Lugares, f.Faltaron])).toEqual(
      clases.porCoach.map((c) => [c.nombreCompleto, c.clases, c.vinieron, c.lugares, c.faltaron]),
    );
    expect(renglones(deClases, 'Quién repite').map((f) => [f.Nombre, f.Faltas, f['Cancelaciones tarde']])).toEqual(clases.quienRepite.map((r) => [r.nombre, r.faltas, r.tarde]));
  });

  it('«Sin venir», «No han vuelto» y «Vencen pronto»: las mismas aquí, en Alumnas y en su Excel; las que enseña el Inicio, también ahí', async () => {
    const { cuentas } = await leerNumeros(db, e, NOW);
    for (const [filtro, filas] of [['sin_venir', alumnas.sinVenir], ['no_han_vuelto', alumnas.noHanVuelto], ['vencen_pronto', alumnas.vencenPronto]] as const) {
      const lista = await listaAlumnas(db, e, { filtro, q: '' }, NOW);
      expect(lista.alumnas.map((a) => a.id).sort()).toEqual(filas.map((f) => f.studentId).sort());
      if (filtro === 'no_han_vuelto') expect(lista.alumnas.map((a) => a.id)).toEqual(filas.map((f) => f.studentId)); // y en el mismo orden
      expect(lista.cuentas[filtro]).toBe(filas.length);
      if (filtro !== 'no_han_vuelto') expect(cuentas![filtro]).toBe(filas.length);
    }
    for (const [hoja, dia, filas] of [['Sin venir', 'Sin venir desde', alumnas.sinVenir], ['No han vuelto', 'Se le acabó', alumnas.noHanVuelto], ['Vencen pronto', 'Vence', alumnas.vencenPronto]] as const) {
      expect(renglones(deAlumnas, hoja).map((f) => [f.Nombre, f[dia], f['Le quedan']])).toEqual(filas.map((r) => [r.nombre, `día ${r.desde}`, r.leQuedan ?? 'Ilimitado']));
    }
  });

  it('Alumnas y Paquetes: cada quien donde le toca, por lo que se sembró', () => {
    const P = 'Prueba';
    const n = (nombre: string, cuantas: number) => Array.from({ length: cuantas }, (_, i) => `${nombre} ${i + 1} ${P}`);
    const nombres = (filas: { nombre: string }[]) => filas.map((f) => f.nombre).sort();
    expect(nombres(alumnas.noHanVuelto)).toEqual([...n('Se fue', 4), `No renovó ${P}`, `Justo ${P}`].sort());
    expect(nombres(alumnas.sinVenir)).toEqual(n('Dejó de venir', 3));
    expect(nombres(alumnas.vencenPronto)).toEqual([...n('Por vencer', 3), `Con cortesía ${P}`].sort());
    const con = (resultado: string) => nombres(paquetes.renglones.filter((r) => r.resultado === resultado));
    expect(con('renovo')).toEqual([...n('Siempre', 6), `Renovó el día 30 ${P}`].sort());
    expect(con('no_renovo')).toEqual([`Con cortesía ${P}`, `No renovó ${P}`]);
    // Una cuenta desactivada también cuenta: su paquete se acabó el 31 de marzo.
    expect(con('a_tiempo')).toEqual([...n('A tiempo', 2), ...n('Desactivada', 1), `Justo ${P}`]);
    expect(nombres(paquetes.renglonesMuestra)).toEqual(n('Muestra', 2));
  });

  it('Paquetes: las partes suman el total, y su Excel trae los mismos', () => {
    for (const [p, filas, si, no, hoja] of [
      [paquetes.renovacion, paquetes.renglones, 'Renovó', 'No renovó', 'Renovación'],
      [paquetes.muestra, paquetes.renglonesMuestra, 'Compró', 'No compró', 'Muestra a paquete'],
    ] as const) {
      expect([p.de, p.si + p.no + p.aTiempo]).toEqual([filas.length, filas.length]);
      const bajados = renglones(dePaquetes, hoja);
      expect(bajados.map((f) => f.Nombre)).toEqual(filas.map((f) => f.nombre));
      expect([si, 'Todavía a tiempo', no].map((r) => bajados.filter((f) => f.Resultado === r).length)).toEqual([p.si, p.aTiempo, p.no]);
    }
  });

  it('pedir los tres reportes y los cuatro archivos no cambia ninguna tabla', () => {
    expect(TABLAS.length).toBeGreaterThan(40);
    expect(despues).toBe(antes);
  });
});
