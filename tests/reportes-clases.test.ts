import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, reformer, student, studentPackage, teamMember } from '@/db/schema';
import { markAttendance } from '@/lib/booking/attendance';
import { book } from '@/lib/booking/book';
import { cancelClass } from '@/lib/booking/class-cancel';
import { changeClassCoach, moveClass } from '@/lib/booking/class-move';
import { closeFinishedClasses } from '@/lib/booking/clock';
import { grantPackage } from '@/lib/booking/packages';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { devolverClase } from '@/lib/equipo/saldo';
import { armarClases, faltasDeCien, ocupacion, reporteClases, reporteMeses, reservado, type ClaseContada, type Cuenta } from '@/lib/reportes/clases';
import { notasClases } from '@/lib/reportes/columnas';
import { periodoDe, type Periodo } from '@/lib/reportes/periodo';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

/* Clases: ocupación y faltas (spec de reportes, §5; pruebas 1, 3, 4, 7 y 8 de §11). */

const cuenta = (x: Partial<Cuenta> = {}): Cuenta => ({ clases: 1, lugares: 5, vinieron: 0, faltaron: 0, cancelaronTarde: 0, sinMarcar: 0, ...x });
const NADA = cuenta({ clases: 0, lugares: 0 });
const LLAVES = Object.keys(NADA) as (keyof Cuenta)[];
const solo = (x: Cuenta): Cuenta => Object.fromEntries(LLAVES.map((k) => [k, x[k]])) as Cuenta;
const suma = (xs: Cuenta[]): Cuenta => xs.reduce((a, x) => Object.fromEntries(LLAVES.map((k) => [k, a[k] + x[k]])) as Cuenta, NADA);

/** La suma por hora, por coach y por las horas de cada coach da el total (prueba 1). */
function cuadra(r: Pick<Awaited<ReturnType<typeof reporteClases>>, 'total' | 'porHora' | 'porCoach'>) {
  expect(suma(r.porHora)).toEqual(r.total);
  expect(suma(r.porCoach)).toEqual(r.total);
  for (const c of r.porCoach) expect(suma(c.horas)).toEqual(solo(c));
}

describe('las tres divisiones', () => {
  it('siempre con los dos números, y el porcentaje redondeado', () => {
    const c = cuenta({ lugares: 50, vinieron: 38, faltaron: 4, cancelaronTarde: 3, sinMarcar: 6 });
    expect(ocupacion(c)).toEqual({ n: 38, de: 50, pct: 76 });
    expect(reservado(c)).toEqual({ n: 42, de: 50, pct: 84 });
    expect(faltasDeCien(c)).toEqual({ n: 4, de: 42, pct: 10 });
    // 57.5 sube a 58: 23 / 40 * 100 daría 57.49999…
    expect(ocupacion(cuenta({ lugares: 40, vinieron: 23 })).pct).toBe(58);
  });
  it('sin lugares, o sin nadie que reservara, no hay porcentaje; con lugares vacíos es 0', () => {
    expect(ocupacion(NADA)).toEqual({ n: 0, de: 0, pct: null });
    expect(reservado(NADA).pct).toBeNull();
    expect(faltasDeCien(cuenta({ cancelaronTarde: 2 }))).toEqual({ n: 0, de: 0, pct: null });
    expect(ocupacion(cuenta())).toEqual({ n: 0, de: 5, pct: 0 });
  });
});

describe('armarClases, la cuenta', () => {
  // 1 de marzo de 2027: lunes.
  const clase = (x: Partial<ClaseContada> = {}): ClaseContada => ({ ...cuenta(), id: 'c', dia: '2027-03-01', hora: '08:00', coachId: 'a', aproximado: false, ...x });
  const NOMBRES = new Map([['a', 'Gaby'], ['b', 'Ana']]);

  it('se suma y luego se divide: no es el promedio de los porcentajes', () => {
    const r = armarClases([clase({ lugares: 2, vinieron: 2 }), clase({ dia: '2027-03-08', lugares: 8, vinieron: 1 })], NOMBRES);
    // El promedio de 100 % y 13 % sería 56 %.
    expect(ocupacion(r.total)).toEqual({ n: 3, de: 10, pct: 30 });
    expect(r.porHora).toEqual([{ ...cuenta({ clases: 2, lugares: 10, vinieron: 3 }), diaSemana: 0, hora: '08:00', coaches: ['Gaby'] }]);
  });

  it('una celda por día de la semana y hora, en orden; la hora sin clases no sale', () => {
    const r = armarClases(
      [clase({ dia: '2027-03-07', hora: '09:00' }), clase({ dia: '2027-03-02', hora: '18:00' }), clase({ dia: '2027-03-02' }), clase({ dia: '2027-03-01', hora: '19:00' }), clase({ dia: '2027-03-09' })],
      NOMBRES,
    );
    expect(r.porHora.map((h) => [h.diaSemana, h.hora, h.clases])).toEqual([[0, '19:00', 1], [1, '08:00', 2], [1, '18:00', 1], [6, '09:00', 1]]);
  });

  it('las coaches van por nombre en español, como lo enseña el panel, y no por ocupación', () => {
    const nombres = new Map([['1', 'Zoe'], ['2', 'Ángela'], ['3', 'Beatriz de Santiago Ruiz'], ['4', 'ana'], ['5', 'Ñandú'], ['6', 'Nora'], ['7', 'Mary Tere']]);
    const r = armarClases([...nombres.keys()].map((coachId) => clase({ coachId, vinieron: coachId === '1' ? 5 : 0 })), nombres);
    expect(r.porCoach.map((c) => c.nombre)).toEqual(['ana', 'Ángela', 'Beatriz', 'Mary Tere', 'Nora', 'Ñandú', 'Zoe']);
    // El Excel lleva el de su ficha.
    expect(r.porCoach.map((c) => c.nombreCompleto)).toEqual(['ana', 'Ángela', 'Beatriz de Santiago Ruiz', 'Mary Tere', 'Nora', 'Ñandú', 'Zoe']);
  });

  it('dos coaches con el mismo nombre no se juntan', () => {
    const r = armarClases([clase({ coachId: 'y', vinieron: 3 }), clase({ coachId: 'x', vinieron: 1 }), clase({ coachId: 'y', hora: '09:00' })], new Map([['x', 'Ana'], ['y', 'Ana']]));
    expect(r.porCoach.map((c) => [c.coachId, c.nombre, c.clases, c.vinieron])).toEqual([['x', 'Ana', 1, 1], ['y', 'Ana', 2, 3]]);
    cuadra(r);
  });

  it('cada hora dice quién la dio, una vez cada una y por nombre; dos que se llaman igual son dos', () => {
    const nombres = new Map([['1', 'José'], ['2', 'Ángela de Santiago Ruiz'], ['3', 'Ana'], ['4', 'Ana']]);
    const r = armarClases(
      [
        clase({ coachId: '1' }), clase({ coachId: '2', dia: '2027-03-08' }), clase({ coachId: '1', dia: '2027-03-15' }),
        clase({ coachId: '3', hora: '09:00' }), clase({ coachId: '4', hora: '09:00' }), clase({ coachId: '1', hora: '09:00' }),
        clase({ coachId: '4', dia: '2027-03-02' }),
      ],
      nombres,
    );
    expect(r.porHora.map((h) => [h.diaSemana, h.hora, h.coaches])).toEqual([[0, '08:00', ['Ángela', 'José']], [0, '09:00', ['Ana', 'Ana', 'José']], [1, '08:00', ['Ana']]]);
    // En las horas de una coach sobra decirlo.
    expect(r.porCoach[0].horas[0]).not.toHaveProperty('coaches');
  });

  it('cuadra: por hora, por coach y total', () => {
    const muchas = Array.from({ length: 200 }, (_, i) =>
      clase({ id: `${i}`, dia: `2027-03-${String((i % 31) + 1).padStart(2, '0')}`, hora: ['07:00', '08:00', '18:00'][i % 3], coachId: ['a', 'b'][i % 2], lugares: i % 6, vinieron: i % 5, faltaron: i % 2, cancelaronTarde: i % 4, sinMarcar: i % 3 }),
    );
    const r = armarClases(muchas, NOMBRES);
    expect(r.total).toEqual(suma(muchas));
    expect(r.total.clases).toBe(200);
    cuadra(r);
  });

  it('cuenta las clases aproximadas; sin clases, todo en 0', () => {
    expect(armarClases([clase({ aproximado: true }), clase(), clase({ aproximado: true })], NOMBRES).aproximadas).toBe(2);
    expect(armarClases([clase()], NOMBRES).aproximadas).toBe(0);
    expect(armarClases([], NOMBRES)).toEqual({ total: NADA, aproximadas: 0, porHora: [], porCoach: [] });
  });

  it('el Excel dice lo mismo con una aproximada que con muchas, y nada sin ninguna', () => {
    const p = periodoDe({ tipo: 'mes', dia: '2027-03-12' }, '2027-03-12')!;
    const lugares = (aproximadas: number) =>
      new Map(notasClases({ ...armarClases([clase()], NOMBRES), aproximadas, anterior: null, canceladasPorEstudio: 0, quienRepite: [] }, p, at('2027-03-12', '11:20')) as [string, unknown][]).get('Lugares');
    expect(lugares(0)).toBe('Cuántos lugares tuvieron esas clases.');
    for (const n of [1, 31]) expect(lugares(n)).toBe('Cuántos lugares tuvieron esas clases. En alguna es aproximado: se calculó después, no al terminar.');
  });
});

describe('reporteClases', () => {
  /** Viernes 12 de marzo de 2027, 10:00 AM. */
  const NOW = at('2027-03-12', '10:00');
  const marzo = periodoDe({ tipo: 'mes', dia: '2027-03-01' }, '2027-03-12')!;
  const MARZO_ENTERO = periodoDe({ tipo: 'mes', dia: '2027-03-01' }, '2027-04-05')!;

  let db: Db;
  let studio: Studio;
  let gerencia: Equipo;
  beforeEach(async () => {
    db = await createTestDb();
    studio = await makeStudio(db);
    gerencia = await makeEquipo(db, 'duena');
  });

  const R = (n: number) => studio.reformers.find((r) => r.number === n)!.id;
  const reporte = (p: Periodo = marzo, now = NOW, e = gerencia) => reporteClases(db, e, p, now);
  const coach = async (name: string) =>
    (await db.insert(teamMember).values({ name, role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id }))[0].id;
  /** Una alumna con un Ilimitado que vale en todas las fechas de la prueba. */
  async function persona(name: string, lastName = '') {
    const id = await makeStudent(db, name);
    await db.update(student).set({ lastName }).where(eq(student.id, id));
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: 'ilimitado' }, at('2027-02-01', '06:00'));
    await db.update(studentPackage).set({ expiresOn: '2027-12-31' }).where(eq(studentPackage.studentId, id));
    return id;
  }
  type Marca = 'tomada' | 'sin_marcar' | 'falta' | 'cancelada_tarde' | 'cancelada' | 'reservada';
  /** Sus reservas escritas directo en la base, ya con su estado final; el reformer es el de su orden. */
  async function reservas(classId: string, marcas: [string, Marca][]) {
    for (const [i, [studentId, marca]] of marcas.entries()) {
      const [p] = await db.select({ id: studentPackage.id }).from(studentPackage).where(eq(studentPackage.studentId, studentId));
      await db.insert(booking).values({
        studentId, classId, packageId: p.id, reformerId: R((i % 5) + 1),
        status: marca === 'sin_marcar' ? 'tomada' : marca,
        attendance: marca === 'tomada' ? 'llego' : marca === 'falta' ? 'falta' : null,
      });
    }
  }
  /** Una clase cerrada con 5 lugares y sus reservas. */
  async function dada(dia: string, hora: string, marcas: [string, Marca][] = [], cambios: Partial<typeof classSession.$inferInsert> = {}) {
    const id = await makeClass(db, studio, dia, hora);
    await db.update(classSession).set({ closedAt: at(dia, '23:00'), cupo: 5, ...cambios }).where(eq(classSession.id, id));
    await reservas(id, marcas);
    return id;
  }

  it('cada estado en su número, y cuadra', async () => {
    const [ana, bea, caro, dani] = [await persona('Ana'), await persona('Bea'), await persona('Caro'), await persona('Dani')];
    const otra = await coach('Mary Tere');
    await dada('2027-03-01', '08:00', [[ana, 'tomada'], [bea, 'sin_marcar'], [caro, 'falta'], [dani, 'cancelada_tarde'], [dani, 'cancelada']]);
    await dada('2027-03-08', '08:00', [[ana, 'tomada']], { coachId: otra });
    await dada('2027-03-09', '18:00', [[ana, 'falta'], [bea, 'tomada']]);
    // Vacía: también cuenta, y baja la ocupación (prueba 4).
    await dada('2027-03-10', '18:00');
    const r = await reporte();
    expect(r.total).toEqual({ clases: 4, lugares: 20, vinieron: 4, faltaron: 2, cancelaronTarde: 1, sinMarcar: 1 });
    expect(ocupacion(r.total)).toEqual({ n: 4, de: 20, pct: 20 });
    expect(r.porHora).toEqual([
      { clases: 2, lugares: 10, vinieron: 3, faltaron: 1, cancelaronTarde: 1, sinMarcar: 1, diaSemana: 0, hora: '08:00', coaches: ['Gaby', 'Mary Tere'] },
      { clases: 1, lugares: 5, vinieron: 1, faltaron: 1, cancelaronTarde: 0, sinMarcar: 0, diaSemana: 1, hora: '18:00', coaches: ['Gaby'] },
      { clases: 1, lugares: 5, vinieron: 0, faltaron: 0, cancelaronTarde: 0, sinMarcar: 0, diaSemana: 2, hora: '18:00', coaches: ['Gaby'] },
    ]);
    expect(r.porCoach.map((c) => [c.nombre, c.clases, c.vinieron, c.lugares, c.faltaron])).toEqual([['Gaby', 3, 3, 15, 2], ['Mary Tere', 1, 1, 5, 0]]);
    expect(r.porCoach[1].horas).toEqual([{ clases: 1, lugares: 5, vinieron: 1, faltaron: 0, cancelaronTarde: 0, sinMarcar: 0, diaSemana: 0, hora: '08:00' }]);
    expect(r.aproximadas).toBe(0);
    cuadra(r);
  });

  it('solo las programadas que ya se cerraron: ni por cerrar, ni cancelada después de cerrada', async () => {
    const [ana, bea] = [await persona('Ana'), await persona('Bea')];
    await dada('2027-03-11', '08:00', [[ana, 'tomada']]);
    const sinCerrar = await makeClass(db, studio, '2027-03-12', '09:00');
    await reservas(sinCerrar, [[bea, 'cancelada_tarde'], [bea, 'cancelada_tarde']]);
    // La cerró el reloj y ese mismo día se canceló: conserva `closed_at` y el cupo.
    const antes = await makeClass(db, studio, '2027-03-12', '07:00');
    await book(db, alumna(ana), { studentId: ana, classId: antes }, at('2027-03-11', '10:00'));
    expect(await closeFinishedClasses(db, at('2027-03-12', '08:00'))).toBe(1);
    expect((await reporte()).total.clases).toBe(2);
    await cancelClass(db, { kind: 'equipo', id: gerencia.id }, { classId: antes }, at('2027-03-12', '08:30'));
    const [fila] = await db.select().from(classSession).where(eq(classSession.id, antes));
    expect([fila.status, fila.closedAt === null, fila.cupo]).toEqual(['cancelada', false, 5]);
    const r = await reporte();
    expect(r.total).toEqual(cuenta({ vinieron: 1 }));
    expect(r.canceladasPorEstudio).toBe(1);
    expect(r.quienRepite).toEqual([]);
  });

  it('canceladas por el estudio: las de hora ya pasada, también sin origen; las que quitó un horario nuevo, no', async () => {
    const cancelada = async (dia: string, hora: string, cancelOrigen: 'clase' | 'dia' | 'manana' | 'tarde' | 'horario' | null) => {
      const id = await makeClass(db, studio, dia, hora);
      await db.update(classSession).set({ status: 'cancelada', cancelledAt: at('2027-02-20', '10:00'), cancelOrigen }).where(eq(classSession.id, id));
    };
    await cancelada('2027-03-01', '08:00', 'clase');
    await cancelada('2027-03-02', '08:00', 'dia');
    await cancelada('2027-03-03', '08:00', 'manana');
    await cancelada('2027-03-03', '18:00', 'tarde');
    await cancelada('2027-03-04', '08:00', null);
    await cancelada('2027-03-05', '08:00', 'horario');
    // Hoy: la de las 10:00 empieza en este momento; la de las 6 PM todavía no pasa.
    await cancelada('2027-03-12', '10:00', 'clase');
    await cancelada('2027-03-12', '18:00', 'clase');
    // De otro mes.
    await cancelada('2027-02-28', '20:00', 'clase');
    const r = await reporte();
    expect(r.canceladasPorEstudio).toBe(6);
    expect(r.total).toEqual(NADA);
    expect([r.porHora, r.porCoach]).toEqual([[], []]);
    expect((await reporte(MARZO_ENTERO, at('2027-04-05', '10:00'))).canceladasPorEstudio).toBe(7);
  });

  it('el día y el mes son los de Cancún, de noche también', async () => {
    // A las 8 PM de Cancún ya es el día siguiente en UTC.
    await dada('2027-02-28', '20:00');
    await dada('2027-03-31', '20:00');
    await dada('2027-04-01', '07:00');
    const r = await reporte(MARZO_ENTERO, at('2027-04-05', '10:00'));
    // El 31 de marzo de 2027 es miércoles.
    expect(r.porHora).toEqual([{ ...cuenta(), diaSemana: 2, hora: '20:00', coaches: ['Gaby'] }]);
    const dia = (d: string) => periodoDe({ tipo: 'fechas', desde: d, hasta: d }, '2027-04-05')!;
    expect((await reporte(dia('2027-03-31'))).total.clases).toBe(1);
    expect((await reporte(dia('2027-04-01'))).total.clases).toBe(1);
    expect((await reporte(dia('2027-04-02'))).total.clases).toBe(0);
  });

  it('el cupo: sacar un reformer después no lo cambia, y uno fuera de uso con alumna sí cuenta', async () => {
    const [ana, bea] = [await persona('Ana'), await persona('Bea')];
    const ANTES = at('2027-03-10', '10:00');
    const una = await makeClass(db, studio, '2027-03-11', '08:00');
    const dos = await makeClass(db, studio, '2027-03-11', '18:00');
    await book(db, alumna(ana), { studentId: ana, classId: una, reformerId: R(1) }, ANTES);
    await book(db, alumna(bea), { studentId: bea, classId: dos, reformerId: R(5) }, ANTES);
    await closeFinishedClasses(db, at('2027-03-11', '09:00'));
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.id, R(4)));
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.id, R(5)));
    await closeFinishedClasses(db, at('2027-03-11', '19:00'));
    const r = await reporte();
    // La de la mañana se queda con 5; la de la tarde, 3 en uso más el 5, que lo tuvo Bea.
    expect(r.porHora.map((h) => [h.hora, h.lugares])).toEqual([['08:00', 5], ['18:00', 4]]);
    expect([r.total.lugares, r.aproximadas]).toEqual([9, 0]);
  });

  it('cerrada con el cupo vacío: se cuenta al leer, cada clase con las suyas, y sale aproximada', async () => {
    const [ana, bea] = [await persona('Ana'), await persona('Bea')];
    for (const n of [1, 2]) await db.update(reformer).set({ inUse: false }).where(eq(reformer.id, R(n)));
    await dada('2027-03-02', '08:00', [[ana, 'tomada'], [bea, 'falta']], { cupo: null });
    await dada('2027-03-02', '09:00', [[ana, 'tomada'], [bea, 'cancelada_tarde']], { cupo: null });
    await dada('2027-03-02', '18:00', [], { cupo: null });
    // Un cupo guardado en 0 se respeta.
    await dada('2027-03-02', '19:00', [], { cupo: 0 });
    const r = await reporte();
    expect(r.porHora.map((h) => h.lugares)).toEqual([5, 4, 3, 0]);
    expect(ocupacion(r.porHora[3]).pct).toBeNull();
    expect(r.aproximadas).toBe(3);
    cuadra(r);
  });

  it('el cupo que calculó la migración también es aproximado; el del periodo anterior no cuenta para decirlo', async () => {
    await dada('2027-02-03', '08:00', [], { cupoAproximado: true });
    await dada('2027-03-03', '08:00');
    expect((await reporte()).aproximadas).toBe(0);
    await dada('2027-03-04', '08:00', [], { cupoAproximado: true });
    expect((await reporte()).aproximadas).toBe(1);
  });

  it('la clase movida va a su hora nueva y la suplencia, a quien la dio', async () => {
    const quien = { kind: 'equipo', id: gerencia.id } as const;
    const suplente = await coach('Ana');
    const cls = await makeClass(db, studio, '2027-03-11', '08:00');
    await moveClass(db, quien, { classId: cls, time: '18:00' }, at('2027-03-10', '10:00'));
    await changeClassCoach(db, quien, { classId: cls, coachId: suplente }, at('2027-03-10', '10:05'));
    await closeFinishedClasses(db, at('2027-03-11', '19:00'));
    const r = await reporte();
    expect(r.porHora.map((h) => [h.diaSemana, h.hora])).toEqual([[3, '18:00']]);
    expect(r.porCoach.map((c) => [c.coachId, c.nombre])).toEqual([[suplente, 'Ana']]);
  });

  it('una coach que ya no está en el equipo sale con lo que dio', async () => {
    await dada('2027-03-02', '08:00');
    await db.update(teamMember).set({ removedAt: NOW, visible: false }).where(eq(teamMember.id, studio.coachId));
    expect((await reporte()).porCoach.map((c) => c.nombre)).toEqual(['Gaby']);
  });

  it('la falta cuenta aunque después se le devuelva la clase', async () => {
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, at('2027-03-10', '09:00'));
    const cls = await makeClass(db, studio, '2027-03-11', '08:00');
    const { bookingId } = await book(db, alumna(ana), { studentId: ana, classId: cls }, at('2027-03-10', '10:00'));
    await markAttendance(db, { kind: 'equipo', id: gerencia.id }, { bookingId, mark: 'falta' }, at('2027-03-11', '08:10'));
    await closeFinishedClasses(db, at('2027-03-11', '09:00'));
    await devolverClase(db, gerencia, { studentId: ana, bookingId, motivo: 'se_enfermo' }, at('2027-03-11', '12:00'));
    expect((await reporte()).total).toEqual(cuenta({ faltaron: 1 }));
  });

  describe('con cuál se compara', () => {
    it('los mismos días del mes anterior, solo su total', async () => {
      const ana = await persona('Ana');
      await dada('2027-02-01', '08:00', [[ana, 'tomada']]);
      await dada('2027-02-12', '20:00', [[ana, 'falta']]);
      // Marzo va en el 12: febrero se corta ahí.
      await dada('2027-02-13', '08:00', [[ana, 'tomada']]);
      await dada('2027-03-02', '08:00', [[ana, 'tomada']]);
      const r = await reporte();
      expect(r.anterior).toEqual(cuenta({ clases: 2, lugares: 10, vinieron: 1, faltaron: 1 }));
      expect(r.total).toEqual(cuenta({ vinieron: 1 }));
    });
    it('nada si el anterior empieza antes de la primera clase cerrada, o si no hay ninguna', async () => {
      expect((await reporte()).anterior).toBeNull();
      await dada('2027-02-02', '08:00');
      expect((await reporte()).anterior).toBeNull();
      // Con historia de sobra y el anterior sin clases, se compara con 0 lugares: sin porcentaje.
      await dada('2027-01-05', '08:00');
      expect((await reporte()).anterior).toEqual(cuenta());
      const semana = periodoDe({ tipo: 'semana', dia: '2027-03-01' }, '2027-03-12')!;
      expect((await reporte(semana)).anterior).toEqual(NADA);
    });
  });

  describe('quién repite', () => {
    it('desde 2 entre faltas y cancelaciones tardías, de más a menos y por nombre en español', async () => {
      const zoe = await persona('Zoe', 'Ruiz');
      const angela = await persona('Ángela');
      const beaZ = await persona('Bea', 'Zárate');
      const beaA = await persona('Bea', 'Ávila');
      const una = await persona('Una');
      const deAntes = await persona('Antes');
      await dada('2027-02-10', '08:00', [[deAntes, 'falta']]);
      await dada('2027-03-01', '08:00', [[zoe, 'falta'], [angela, 'falta'], [beaZ, 'cancelada_tarde'], [beaA, 'falta'], [una, 'falta']]);
      await dada('2027-03-02', '08:00', [[zoe, 'cancelada_tarde'], [angela, 'cancelada_tarde'], [beaZ, 'cancelada_tarde'], [beaA, 'falta'], [una, 'tomada']]);
      await dada('2027-03-03', '08:00', [[zoe, 'cancelada_tarde'], [una, 'cancelada'], [deAntes, 'falta']]);
      expect((await reporte()).quienRepite).toEqual([
        { studentId: zoe, nombre: 'Zoe Ruiz', faltas: 1, tarde: 2 },
        { studentId: angela, nombre: 'Ángela', faltas: 1, tarde: 1 },
        { studentId: beaA, nombre: 'Bea Ávila', faltas: 2, tarde: 0 },
        { studentId: beaZ, nombre: 'Bea Zárate', faltas: 0, tarde: 2 },
      ]);
    });

    it('cada clase cuenta una vez: tarde y luego falta en la misma es una falta; tarde dos veces, una tardía; si al final vino, nada', async () => {
      const [ana, bea, caro, dani] = [await persona('Ana'), await persona('Bea'), await persona('Caro'), await persona('Dani')];
      // Ana y Bea se quedan en una sola clase, y Dani también: a la otra sí vino. Caro repite, con dos.
      await dada('2027-03-01', '08:00', [[ana, 'cancelada_tarde'], [ana, 'falta'], [bea, 'cancelada_tarde'], [bea, 'cancelada_tarde']]);
      await dada('2027-03-02', '08:00', [[caro, 'cancelada_tarde'], [caro, 'falta'], [dani, 'cancelada_tarde'], [dani, 'tomada']]);
      await dada('2027-03-03', '08:00', [[caro, 'cancelada_tarde'], [caro, 'cancelada_tarde'], [dani, 'falta']]);
      const r = await reporte();
      expect(r.quienRepite).toEqual([
        { studentId: caro, nombre: 'Caro', faltas: 1, tarde: 1 },
      ]);
      // Los números de arriba siguen siendo de reservas (§5).
      expect(r.total).toMatchObject({ faltaron: 3, cancelaronTarde: 7 });
    });

    it('una cuenta desactivada cuenta en los números y no sale con nombre', async () => {
      const ana = await persona('Ana');
      await dada('2027-03-01', '08:00', [[ana, 'falta']]);
      await dada('2027-03-02', '08:00', [[ana, 'falta']]);
      expect((await reporte()).quienRepite).toHaveLength(1);
      await db.update(student).set({ active: false }).where(eq(student.id, ana));
      const r = await reporte();
      expect(r.quienRepite).toEqual([]);
      expect(r.total.faltaron).toBe(2);
    });

    it('sin `alumnas.ver` trae el nombre, sin su clave; dos que se llaman igual no se juntan', async () => {
      const [ana, otraAna] = [await persona('Ana'), await persona('Ana')];
      await dada('2027-03-01', '08:00', [[ana, 'falta'], [otraAna, 'falta']]);
      await dada('2027-03-02', '08:00', [[ana, 'falta'], [otraAna, 'cancelada_tarde']]);
      const e = await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas'] });
      const r = await reporte(marzo, NOW, e);
      expect(r.quienRepite).toHaveLength(2);
      expect(r.quienRepite).toContainEqual({ studentId: null, nombre: 'Ana', faltas: 2, tarde: 0 });
      expect(r.quienRepite).toContainEqual({ studentId: null, nombre: 'Ana', faltas: 1, tarde: 1 });
      expect(JSON.stringify(r)).not.toContain(ana);
    });
  });

  describe('los meses con clases dadas', () => {
    it('los de antes del de hoy, del más reciente al más viejo, cada uno una vez; solo cerradas y en pie', async () => {
      expect(await reporteMeses(db, gerencia, 'clases', NOW)).toEqual([]);
      for (const dia of ['2026-12-31', '2027-02-01', '2027-02-28', '2027-03-01']) await dada(dia, '20:00');
      // Enero: una sin cerrar y una que se canceló después de cerrarse.
      await makeClass(db, studio, '2027-01-05', '08:00');
      await dada('2027-01-06', '08:00', [], { status: 'cancelada' });
      expect(await reporteMeses(db, gerencia, 'clases', NOW)).toEqual(['2027-02-01', '2026-12-01']);
      // A las 11 de la noche del 31 de marzo sigue siendo marzo en Cancún.
      expect((await reporteMeses(db, gerencia, 'clases', at('2027-03-31', '23:00')))[0]).toBe('2027-02-01');
      expect((await reporteMeses(db, gerencia, 'clases', at('2027-04-01', '00:10')))[0]).toBe('2027-03-01');
    });
  });

  it('sin `clases.ver_todas` se niega antes de leer nada', async () => {
    const e = await makeEquipo(db, 'coach', { permissions: ['clases.ver_propias', 'alumnas.ver'] });
    const leer = vi.fn();
    const sinBase = new Proxy({}, { get: leer }) as Db;
    await expect(reporteClases(sinBase, e, marzo, NOW)).rejects.toThrow(SIN_PERMISO);
    expect(leer).not.toHaveBeenCalled();
  });

  it('las mismas consultas con una clase que con muchas', async () => {
    const cliente = (db as unknown as { $client: { query: (...x: unknown[]) => unknown } }).$client;
    const espia = vi.spyOn(cliente, 'query');
    const consultas = async () => {
      espia.mockClear();
      await reporte();
      return espia.mock.calls.length;
    };
    const ana = await persona('Ana');
    await dada('2027-03-01', '08:00', [[ana, 'falta']], { cupo: null });
    const conUna = await consultas();
    expect(conUna).toBeGreaterThan(0);
    for (let d = 2; d <= 11; d++) await dada(`2027-03-${String(d).padStart(2, '0')}`, '08:00', [[await persona(`Alumna ${d}`), 'falta'], [ana, 'falta']], { cupo: null });
    expect(await consultas()).toBe(conUna);
  });
});
