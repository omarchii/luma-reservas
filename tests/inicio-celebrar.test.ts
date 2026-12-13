import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, setting, student, teamMember } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, getBookingRules } from '@/lib/booking/rules';
import { cumpleHoy, leerCelebrar, numeroDeClase, senaCelebrar } from '@/lib/equipo/inicio/celebrar';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

describe('puras', () => {
  it('cumpleaños por día y mes; el 29 de febrero se celebra el 28 en años no bisiestos', () => {
    expect(cumpleHoy('1995-12-09', '2026-12-09')).toBe(true);
    expect(cumpleHoy('1995-12-10', '2026-12-09')).toBe(false);
    expect(cumpleHoy('1996-02-29', '2027-02-28')).toBe(true);
    expect(cumpleHoy('1996-02-29', '2028-02-28')).toBe(false);
    expect(cumpleHoy('1996-02-29', '2028-02-29')).toBe(true);
  });
  it('el número de una clase: tomadas antes, más las en pie de hoy antes, más uno', () => {
    const t = (h: string, status: string, hoy = false) => ({ startsAt: new Date(`2026-12-${hoy ? '09' : '01'}T${h}:00Z`), status, deHoy: hoy });
    const previas = [t('10:00', 'tomada'), t('11:00', 'tomada'), t('13:00', 'reservada', true), t('23:00', 'tomada', true)];
    expect(numeroDeClase(previas, new Date('2026-12-09T23:00:00Z'))).toBe(4); // 2 tomadas + la de las 13 de hoy + 1; la propia no cuenta
    // Una `reservada` de otro día (sin cerrar) y las que no se tomaron no cuentan.
    const conOtras = [...previas, t('12:00', 'reservada'), t('14:00', 'falta'), t('15:00', 'cancelada'), t('16:00', 'cancelada_tarde')];
    expect(numeroDeClase(conOtras, new Date('2026-12-09T23:00:00Z'))).toBe(4);
  });
  it('la seña: cumpleaños, meta, primera clase', () => {
    const metas = [1, 10, 25];
    expect(senaCelebrar({ cumple: true, numero: 10 }, metas)).toBe('cumple');
    expect(senaCelebrar({ cumple: false, numero: 10 }, metas)).toBe('meta');
    expect(senaCelebrar({ cumple: false, numero: 1 }, [10, 25])).toBe('primera'); // aunque quiten el 1
    expect(senaCelebrar({ cumple: false, numero: 1 }, metas)).toBe('primera'); // el 1 no es meta
    expect(senaCelebrar({ cumple: false, numero: 7 }, metas)).toBeNull();
    expect(senaCelebrar({ cumple: false, numero: null }, metas)).toBeNull();
  });
});

describe('la lectura', () => {
  let db: Db;
  let studio: Studio;
  const NOW = at('2026-12-09', '07:00');
  beforeEach(async () => {
    db = await createTestDb();
    studio = await makeStudio(db);
  });
  async function conClaseHoy(nombre: string, hora: string, classId?: string) {
    const id = await makeStudent(db, nombre);
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, at('2026-12-01', '07:00'));
    await book(db, alumna(id), { studentId: id, classId: classId ?? (await makeClass(db, studio, '2026-12-09', hora)) }, at('2026-12-08', '07:00'));
    return id;
  }
  it('primera clase, cumpleaños que viene y que no viene, en orden', async () => {
    const sofia = await conClaseHoy('Sofía', '09:00');
    const paula = await conClaseHoy('Paula', '18:00');
    await db.update(student).set({ birthDate: '1990-12-09', phone: '+52 998 111 2222' }).where(eq(student.id, paula));
    const ana = await makeStudent(db, 'Ana');
    await db.update(student).set({ birthDate: '1990-12-09', phone: '+52 998 333 4444' }).where(eq(student.id, ana));
    const r = await leerCelebrar(db, await makeEquipo(db, 'duena'), NOW);
    expect(r.map((x) => [x.alumna.id, x.sena, x.clase?.time ?? null])).toEqual([[sofia, 'primera', '09:00'], [paula, 'cumple', '18:00'], [ana, 'cumple', null]]);
    // El teléfono solo viaja si su hoja lo enseña: de quien viene (Paula), no.
    expect(r.map((x) => x.telefono)).toEqual([null, null, '+52 998 333 4444']);
  });
  it('la seña trae a la coach de su clase, con su nombre corto («con Mary Tere») y su foto (aquí, ninguna)', async () => {
    await db.update(teamMember).set({ name: 'Mary Tere' }).where(eq(teamMember.id, studio.coachId));
    const [otra] = await db.insert(teamMember).values({ name: 'Valeria de Santiago Ruiz', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    const sofia = await conClaseHoy('Sofía', '09:00');
    const paula = await conClaseHoy('Paula', '18:00', await makeClass(db, { ...studio, coachId: otra.id }, '2026-12-09', '18:00'));
    const r = await leerCelebrar(db, await makeEquipo(db, 'duena'), NOW);
    expect(r.map((x) => [x.alumna.id, x.clase?.coach])).toEqual([
      [sofia, { id: studio.coachId, name: 'Mary Tere', short: 'Mary Tere', first: 'Mary', photo: null }],
      [paula, { id: otra.id, name: 'Valeria de Santiago Ruiz', short: 'Valeria', first: 'Valeria', photo: null }],
    ]);
  });
  it('sin «Ver las alumnas» no sale quien cumple y no viene, ni teléfonos', async () => {
    const ana = await makeStudent(db, 'Ana');
    await db.update(student).set({ birthDate: '1990-12-09' }).where(eq(student.id, ana));
    const sofia = await conClaseHoy('Sofía', '09:00');
    const r = await leerCelebrar(db, await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas'] }), NOW);
    expect(r.map((x) => x.alumna.id)).toEqual([sofia]);
    expect(r[0].telefono).toBeNull();
  });
  it('la coach: solo las de sus clases, sin teléfonos', async () => {
    const sofia = await conClaseHoy('Sofía', '09:00');
    await db.update(student).set({ phone: '+52 998 111 2222' }).where(eq(student.id, sofia));
    // Otra coach con su clase de hoy y una alumna en su primera clase: no es de esta coach.
    const [otra] = await db.insert(teamMember).values({ name: 'Mary', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    await conClaseHoy('Paula', '10:00', await makeClass(db, { ...studio, coachId: otra.id }, '2026-12-09', '10:00'));
    // Y una que cumple y no viene.
    const ana = await makeStudent(db, 'Ana');
    await db.update(student).set({ birthDate: '1990-12-09' }).where(eq(student.id, ana));
    const r = await leerCelebrar(db, await makeEquipo(db, 'coach', { coachId: studio.coachId }), NOW);
    expect(r.map((x) => [x.alumna.id, x.sena])).toEqual([[sofia, 'primera']]);
    expect(r[0].telefono).toBeNull();
  });
  it('la meta cuenta solo tomadas en lo pasado y no se cuenta a sí misma', async () => {
    const id = await conClaseHoy('Regina', '09:00');
    const [pkg] = await db.select({ packageId: booking.packageId }).from(booking).where(eq(booking.studentId, id));
    for (let i = 1; i <= 9; i++) {
      const c = await makeClass(db, studio, `2026-11-${String(i + 10).padStart(2, '0')}`, '08:00');
      await db.insert(booking).values({ studentId: id, classId: c, reformerId: studio.reformers[0].id, packageId: pkg.packageId, status: 'tomada' });
    }
    // Una falta y una cancelada en lo pasado no suman: sigue siendo la clase 10.
    for (const [dia, status] of [['2026-11-25', 'falta'], ['2026-11-26', 'cancelada']] as const) {
      const c = await makeClass(db, studio, dia, '08:00');
      await db.insert(booking).values({ studentId: id, classId: c, reformerId: studio.reformers[0].id, packageId: pkg.packageId, status });
    }
    expect((await leerCelebrar(db, await makeEquipo(db, 'duena'), NOW))[0]).toMatchObject({ sena: 'meta', numero: 10 });
  });

  it('cumple y además es su primera clase o una meta de las del estudio; un número cualquiera, o una meta que quitaron, no', async () => {
    const id = await conClaseHoy('Regina', '09:00');
    await db.update(student).set({ birthDate: '1990-12-09' }).where(eq(student.id, id));
    const duena = await makeEquipo(db, 'duena');
    const leida = async () => (await leerCelebrar(db, duena, NOW))[0];
    expect(await leida()).toMatchObject({ sena: 'cumple', numero: 1, tambien: 'primera' });
    const [pkg] = await db.select({ packageId: booking.packageId }).from(booking).where(eq(booking.studentId, id));
    const tomar = async (dia: string) => {
      const c = await makeClass(db, studio, dia, '08:00');
      await db.insert(booking).values({ studentId: id, classId: c, reformerId: studio.reformers[0].id, packageId: pkg.packageId, status: 'tomada' });
    };
    for (let i = 1; i <= 8; i++) await tomar(`2026-11-${String(i + 10).padStart(2, '0')}`);
    expect(await leida()).toMatchObject({ sena: 'cumple', numero: 9, tambien: null });
    await tomar('2026-11-19');
    expect(await leida()).toMatchObject({ sena: 'cumple', numero: 10, tambien: 'meta' });
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...(await getBookingRules(db)), metas: [1, 25] } });
    expect(await leida()).toMatchObject({ sena: 'cumple', numero: 10, tambien: null });
  });

  it('dice si su clase ya terminó, a la hora con la que se lee', async () => {
    await conClaseHoy('Regina', '09:00');
    const duena = await makeEquipo(db, 'duena');
    const terminada = async (hora: string) => (await leerCelebrar(db, duena, at('2026-12-09', hora)))[0].clase!.terminada;
    expect([await terminada('08:00'), await terminada('09:49'), await terminada('09:50')]).toEqual([false, false, true]);
  });

  it('el corte de «hoy» es la medianoche de Cancún: la de las 19:00 cuenta para la de las 20:00', async () => {
    // Con el corte en UTC (23:59 Z = 18:59 de Cancún) la de las 19:00 quedaba fuera de las previas: la de las 20:00
    // sería la 9 y no saldría nadie (segunda revisión, N3).
    const id = await conClaseHoy('Noche', '20:00');
    const [pkg] = await db.select({ packageId: booking.packageId }).from(booking).where(eq(booking.studentId, id));
    for (let i = 1; i <= 8; i++) {
      const c = await makeClass(db, studio, `2026-11-${String(i + 10).padStart(2, '0')}`, '08:00');
      await db.insert(booking).values({ studentId: id, classId: c, reformerId: studio.reformers[0].id, packageId: pkg.packageId, status: 'tomada' });
    }
    const siete = await makeClass(db, studio, '2026-12-09', '19:00');
    await db.insert(booking).values({ studentId: id, classId: siete, reformerId: studio.reformers[1].id, packageId: pkg.packageId, status: 'reservada' });
    // 8 tomadas + la de las 19:00 de hoy: la de las 20:00 es la clase 10 (meta); la de las 19:00 es la 9 y no da seña.
    expect((await leerCelebrar(db, await makeEquipo(db, 'duena'), NOW)).find((x) => x.alumna.id === id))
      .toMatchObject({ sena: 'meta', numero: 10, clase: { time: '20:00' } });
  });

  it('con la misma hora, o sin clase, desempata por nombre: dos cargas dan el mismo orden', async () => {
    const clase = await makeClass(db, studio, '2026-12-09', '09:00');
    const zoe = await conClaseHoy('Zoé', '09:00', clase);
    const bere = await conClaseHoy('Berenice', '09:00', clase);
    const marta = await makeStudent(db, 'Marta');
    const elsa = await makeStudent(db, 'Elsa');
    for (const id of [marta, elsa]) await db.update(student).set({ birthDate: '1988-12-09' }).where(eq(student.id, id));
    const duena = await makeEquipo(db, 'duena');
    const ids = (await leerCelebrar(db, duena, NOW)).map((x) => x.alumna.id);
    expect(ids).toEqual([bere, zoe, elsa, marta]);
    expect((await leerCelebrar(db, duena, NOW)).map((x) => x.alumna.id)).toEqual(ids);
  });

  it('no sale quien cumple y está inactiva, ni quien viene sin seña, ni una clase cancelada', async () => {
    const inactiva = await makeStudent(db, 'Inés');
    await db.update(student).set({ birthDate: '1990-12-09', active: false }).where(eq(student.id, inactiva));
    const id = await conClaseHoy('Carla', '09:00');
    const [pkg] = await db.select({ packageId: booking.packageId }).from(booking).where(eq(booking.studentId, id));
    for (let i = 1; i <= 3; i++) {
      const c = await makeClass(db, studio, `2026-11-${String(i + 10).padStart(2, '0')}`, '08:00');
      await db.insert(booking).values({ studentId: id, classId: c, reformerId: studio.reformers[0].id, packageId: pkg.packageId, status: 'tomada' });
    }
    const cancelada = await makeClass(db, studio, '2026-12-09', '10:00');
    await conClaseHoy('Lucía', '10:00', cancelada); // su primera clase, pero la clase se canceló
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, cancelada));
    expect(await leerCelebrar(db, await makeEquipo(db, 'duena'), NOW)).toEqual([]); // Carla va en su clase 4: nada que celebrar
  });
});
