import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { classSession } from '@/db/schema';
import { PERIODO_DIAS_MAX, periodoDe, primeraClaseCerrada, seCompara, ultimoMesCompleto, type Seleccion } from '@/lib/reportes/periodo';
import { addDays, daysBetween } from '@/lib/booking/time';
import { at, makeClass, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const semana = (dia: string): Seleccion => ({ tipo: 'semana', dia });
const mes = (dia: string): Seleccion => ({ tipo: 'mes', dia });
const fechas = (desde: string, hasta: string): Seleccion => ({ tipo: 'fechas', desde, hasta });

describe('periodo: la semana (4b §4)', () => {
  it('va de lunes a domingo, con cualquier día que se escoja, y se compara con la semana anterior', () => {
    // El 1 de marzo de 2027 es lunes.
    for (let i = 0; i < 7; i++) {
      expect(periodoDe(semana(addDays('2027-03-01', i)), '2027-03-20')).toEqual({
        tipo: 'semana', desde: '2027-03-01', hasta: '2027-03-07', fin: '2027-03-07', enCurso: false, anterior: { desde: '2027-02-22', hasta: '2027-02-28' },
      });
    }
    expect(periodoDe(semana('2027-02-28'), '2027-03-20')?.desde).toBe('2027-02-22');
  });

  it('en curso llega hasta hoy y se compara con los mismos días de la anterior', () => {
    const jueves = { tipo: 'semana', desde: '2027-03-01', hasta: '2027-03-04', fin: '2027-03-07', enCurso: true, anterior: { desde: '2027-02-22', hasta: '2027-02-25' } };
    expect(periodoDe(semana('2027-03-04'), '2027-03-04')).toEqual(jueves);
    // Un día de esta semana que aún no llega: la semana ya empezó, así que vale.
    expect(periodoDe(semana('2027-03-07'), '2027-03-04')).toEqual(jueves);
    expect(periodoDe(semana('2027-03-01'), '2027-03-01')).toMatchObject({ hasta: '2027-03-01', enCurso: true, anterior: { desde: '2027-02-22', hasta: '2027-02-22' } });
  });

  it('cruza el año', () => {
    expect(periodoDe(semana('2027-01-01'), '2027-01-20')).toMatchObject({ desde: '2026-12-28', hasta: '2027-01-03', anterior: { desde: '2026-12-21', hasta: '2026-12-27' } });
  });
});

describe('periodo: el mes (4b §4)', () => {
  it('completo, contra el mes anterior completo, aunque tenga más o menos días', () => {
    expect(periodoDe(mes('2027-03-15'), '2027-04-20')).toEqual({
      tipo: 'mes', desde: '2027-03-01', hasta: '2027-03-31', fin: '2027-03-31', enCurso: false, anterior: { desde: '2027-02-01', hasta: '2027-02-28' },
    });
    // Febrero ya cerrado se compara con enero entero, no con sus primeros 28 días.
    expect(periodoDe(mes('2027-02-01'), '2027-03-01')).toMatchObject({ hasta: '2027-02-28', enCurso: false, anterior: { desde: '2027-01-01', hasta: '2027-01-31' } });
    expect(periodoDe(mes('2028-02-29'), '2028-03-01')).toMatchObject({ hasta: '2028-02-29', fin: '2028-02-29' });
  });

  it('en curso, contra los mismos días: del 1 al 12 de marzo contra del 1 al 12 de febrero', () => {
    expect(periodoDe(mes('2027-03-01'), '2027-03-12')).toEqual({
      tipo: 'mes', desde: '2027-03-01', hasta: '2027-03-12', fin: '2027-03-31', enCurso: true, anterior: { desde: '2027-02-01', hasta: '2027-02-12' },
    });
  });

  it('si el anterior tiene menos días, llega hasta su último día: 31 de marzo contra febrero de 28 y de 29', () => {
    // El último día sigue en curso: hoy va a medias.
    expect(periodoDe(mes('2027-03-31'), '2027-03-31')).toMatchObject({ hasta: '2027-03-31', enCurso: true, anterior: { desde: '2027-02-01', hasta: '2027-02-28' } });
    expect(periodoDe(mes('2028-03-31'), '2028-03-31')).toMatchObject({ enCurso: true, anterior: { desde: '2028-02-01', hasta: '2028-02-29' } });
    expect(periodoDe(mes('2027-03-29'), '2027-03-29')?.anterior.hasta).toBe('2027-02-28');
    // Al revés, el anterior con más días se queda en los mismos: del 1 al 28.
    expect(periodoDe(mes('2027-02-28'), '2027-02-28')?.anterior).toEqual({ desde: '2027-01-01', hasta: '2027-01-28' });
  });

  it('cruza el año', () => {
    expect(periodoDe(mes('2027-01-10'), '2027-01-10')).toMatchObject({ desde: '2027-01-01', anterior: { desde: '2026-12-01', hasta: '2026-12-10' } });
    expect(periodoDe(mes('2026-12-10'), '2027-01-10')).toMatchObject({ hasta: '2026-12-31', anterior: { desde: '2026-11-01', hasta: '2026-11-30' } });
  });
});

describe('periodo: dos fechas (4b §4)', () => {
  it('contra los mismos días justo antes', () => {
    expect(periodoDe(fechas('2027-03-10', '2027-03-19'), '2027-04-01')).toEqual({
      tipo: 'fechas', desde: '2027-03-10', hasta: '2027-03-19', fin: '2027-03-19', enCurso: false, anterior: { desde: '2027-02-28', hasta: '2027-03-09' },
    });
    expect(periodoDe(fechas('2027-01-01', '2027-01-01'), '2027-04-01')?.anterior).toEqual({ desde: '2026-12-31', hasta: '2026-12-31' });
  });

  it('en curso llega hasta hoy, y se compara con los primeros días del anterior completo', () => {
    expect(periodoDe(fechas('2027-03-10', '2027-03-19'), '2027-03-12')).toEqual({
      tipo: 'fechas', desde: '2027-03-10', hasta: '2027-03-12', fin: '2027-03-19', enCurso: true, anterior: { desde: '2027-02-28', hasta: '2027-03-02' },
    });
    // Siete días en curso caen en los mismos días de la semana: de miércoles a viernes contra de miércoles a viernes.
    expect(periodoDe(fechas('2027-03-10', '2027-03-16'), '2027-03-12')).toMatchObject({ hasta: '2027-03-12', enCurso: true, anterior: { desde: '2027-03-03', hasta: '2027-03-05' } });
    expect(periodoDe(fechas('2027-03-10', '2027-03-19'), '2027-03-19')).toMatchObject({ enCurso: true, anterior: { desde: '2027-02-28', hasta: '2027-03-09' } });
  });

  it('hasta 366 días, contando el primero y el último; con 367, null', () => {
    expect(PERIODO_DIAS_MAX).toBe(366);
    // 2028 es bisiesto: entero son 366 días.
    expect(daysBetween('2028-01-01', '2028-12-31') + 1).toBe(366);
    expect(periodoDe(fechas('2028-01-01', '2028-12-31'), '2029-02-01')?.anterior).toEqual({ desde: '2026-12-31', hasta: '2027-12-31' });
    expect(periodoDe(fechas('2028-01-01', '2029-01-01'), '2029-02-01')).toBeNull();
    // Se mide lo que se escogió, no solo lo que ya pasó.
    expect(periodoDe(fechas('2028-01-01', '2029-01-01'), '2028-01-05')).toBeNull();
  });
});

describe('periodo: lo que no se entiende es null', () => {
  const HOY = '2027-03-12';
  it('fechas que no existen o mal escritas', () => {
    for (const malo of ['', '2027-02-29', '2027-02-30', '2027-13-01', '2027-00-10', '2027-3-1', '12/03/2027', '2027-03-01T00:00', ' 2027-03-01', 'hoy']) {
      expect(periodoDe(semana(malo), HOY), malo).toBeNull();
      expect(periodoDe(mes(malo), HOY), malo).toBeNull();
      expect(periodoDe(fechas(malo, '2027-03-10'), HOY), malo).toBeNull();
      expect(periodoDe(fechas('2027-03-01', malo), HOY), malo).toBeNull();
    }
    // La dirección puede no traer la fecha.
    expect(periodoDe({ tipo: 'mes' } as unknown as Seleccion, HOY)).toBeNull();
    expect(periodoDe({ tipo: 'fechas', desde: '2027-03-01' } as unknown as Seleccion, HOY)).toBeNull();
    expect(periodoDe({ tipo: 'anio', dia: '2027-03-01' } as unknown as Seleccion, HOY)).toBeNull();
  });

  it('el año 0, que Postgres no entiende, tampoco en el anterior', () => {
    for (const s of [semana('0000-01-01'), mes('0000-05-01'), fechas('0000-01-01', '0000-01-02'), mes('0001-01-01'), fechas('0001-01-01', '0001-01-01')]) expect(periodoDe(s, HOY)).toBeNull();
    expect(periodoDe(mes('0001-02-01'), HOY)?.anterior.desde).toBe('0001-01-01');
  });

  it('al revés o que empieza después de hoy', () => {
    expect(periodoDe(fechas('2027-03-10', '2027-03-09'), HOY)).toBeNull();
    expect(periodoDe(fechas('2027-03-13', '2027-03-20'), HOY)).toBeNull();
    expect(periodoDe(fechas('2027-03-12', '2027-03-20'), HOY)?.hasta).toBe(HOY);
    // El 12 de marzo de 2027 es viernes: la semana que sigue empieza el 15.
    expect(periodoDe(semana('2027-03-15'), HOY)).toBeNull();
    expect(periodoDe(mes('2027-04-01'), HOY)).toBeNull();
    expect(periodoDe(mes('9999-12-31'), HOY)).toBeNull();
    expect(periodoDe(semana('9999-12-31'), HOY)).toBeNull();
  });
});

describe('¿se compara? (4b §4)', () => {
  const p = periodoDe(mes('2027-03-01'), '2027-03-12')!;
  it('no, si el anterior empieza antes de la primera clase cerrada o si no hay ninguna', () => {
    expect(seCompara(p, null)).toBe(false);
    expect(seCompara(p, '2027-02-02')).toBe(false);
    expect(seCompara(p, '2027-02-01')).toBe(true);
    expect(seCompara(p, '2026-11-20')).toBe(true);
  });

  it('la primera clase cerrada: la de fecha más vieja, sin contar las que no se han cerrado ni las canceladas', async () => {
    const db = await createTestDb();
    const studio = await makeStudio(db);
    expect(await primeraClaseCerrada(db)).toBeNull();
    const cierra = async (id: string, cuando: Date) => db.update(classSession).set({ closedAt: cuando }).where(eq(classSession.id, id));
    // A las 8 de la noche de Cancún ya es el día siguiente en UTC: cuenta su día de Cancún.
    const noche = await makeClass(db, studio, '2027-02-03', '20:00');
    const tarde = await makeClass(db, studio, '2027-02-05', '08:00');
    await makeClass(db, studio, '2027-02-01', '08:00');
    const cancelada = await makeClass(db, studio, '2027-02-02', '08:00');
    await db.update(classSession).set({ status: 'cancelada', closedAt: at('2027-02-02', '09:00') }).where(eq(classSession.id, cancelada));
    expect(await primeraClaseCerrada(db)).toBeNull();
    // Se cerró antes la más nueva: manda la fecha de la clase, no cuándo se cerró.
    await cierra(tarde, at('2027-02-05', '09:00'));
    expect(await primeraClaseCerrada(db)).toBe('2027-02-05');
    await cierra(noche, at('2027-02-06', '09:00'));
    expect(await primeraClaseCerrada(db)).toBe('2027-02-03');
  });
});

describe('el último mes completo (4b §7.2)', () => {
  const ENERO = { desde: '2027-01-01', hasta: '2027-01-31' };
  const DICIEMBRE = { desde: '2026-12-01', hasta: '2026-12-31' };
  it('con 30 días, enero queda completo el 3 de marzo', () => {
    expect(ultimoMesCompleto('2027-03-02', 30)).toEqual(DICIEMBRE);
    expect(ultimoMesCompleto('2027-03-03', 30)).toEqual(ENERO);
    expect(ultimoMesCompleto('2027-03-31', 30)).toEqual({ desde: '2027-02-01', hasta: '2027-02-28' });
    // En bisiesto, un día antes.
    expect(ultimoMesCompleto('2028-03-01', 30)).toEqual({ desde: '2027-12-01', hasta: '2027-12-31' });
    expect(ultimoMesCompleto('2028-03-02', 30)).toEqual({ desde: '2028-01-01', hasta: '2028-01-31' });
  });

  it('con 7 y con 90 días', () => {
    expect(ultimoMesCompleto('2027-02-07', 7)).toEqual(DICIEMBRE);
    expect(ultimoMesCompleto('2027-02-08', 7)).toEqual(ENERO);
    expect(ultimoMesCompleto('2027-05-01', 90)).toEqual(DICIEMBRE);
    expect(ultimoMesCompleto('2027-05-02', 90)).toEqual(ENERO);
  });
});
