import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { acuityImportPackage, classSession, packageType, student, studentPackage } from '@/db/schema';
import { aplicarPlan, ultimaFecha } from '@/lib/acuity/aplicar';
import { cuadrar } from '@/lib/acuity/cuadre';
import { ErrorAcuity } from '@/lib/acuity/errores';
import type { DatosAcuity } from '@/lib/acuity/formato';
import { fotoDeLaBase } from '@/lib/acuity/foto';
import { armarPlan, celularesDeLosDatos, correosDeLosDatos, type Plan } from '@/lib/acuity/plan';
import { book } from '@/lib/booking/book';
import { loadPackages } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { addDays, studioInstant } from '@/lib/booking/time';
import { ajustarPaquete } from '@/lib/equipo/saldo';
import { ESCENA, EXPORTADO_EL, datosDeEscena, escenaAcuity, type Escena } from './helpers/acuity';
import { SISTEMA, idDeAlumna } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

/*
 * Casos para romper el importador (T13). La clave de cada uno (H3, F1…) es la de su lista. Todo inventado.
 */

vi.mock('@/lib/email', () => ({ sendEmail: vi.fn(async () => {}) }));
const { corte, ahora } = ESCENA;
let db: Db;
let escena: Escena;
/*
 * La app y la base ven la misma hora, como en la corrida de verdad: PGlite toma la suya de `Date`. Sin esto, la escena
 * queda en su día y `created_at` en el de hoy, y lo que se escribió antes de la corrida cuenta como de después (cuadre, 8).
 * Lo de antes se escribe una hora antes; `aplicar` pone el reloj en la hora de la corrida.
 */
const reloj = (d: Date) => vi.setSystemTime(d);
beforeEach(async () => {
  db = await createTestDb();
  vi.useFakeTimers({ toFake: ['Date'] });
  reloj(new Date(ahora.getTime() - 60 * 60_000));
  escena = await escenaAcuity(db);
});
afterEach(() => {
  vi.useRealTimers();
});
const seco = async (datos: DatosAcuity): Promise<Plan> =>
  armarPlan(datos, await fotoDeLaBase(db, correosDeLosDatos(datos), corte, ultimaFecha(datos, corte), ahora, celularesDeLosDatos(datos)), { corte, exportHora: EXPORTADO_EL, descuentaAlReservar: true });
const aplicar = (datos: DatosAcuity, plan: Plan, cuando = ahora) => {
  reloj(cuando);
  return aplicarPlan(db, datos, { corte, exportHora: plan.exportHora, planHash: plan.hash, planSeco: plan }, cuando);
};
const errorDe = async (p: Promise<unknown>): Promise<string[]> => {
  const e = await p.then(() => null, (x: unknown) => x);
  expect(e).toBeInstanceOf(ErrorAcuity);
  return (e as ErrorAcuity).lista;
};
const cambia = (fn: (d: DatosAcuity) => void) => {
  const d = datosDeEscena();
  fn(d);
  return d;
};
const CAMBIO = 'El plan cambió desde el seco:';

describe('lo que cambia entre el seco y aplicar lo detiene', () => {
  it('H3 · el nombre del tipo de paquete', async () => {
    const plan = await seco(datosDeEscena());
    await db.update(packageType).set({ name: 'Ocho clases' }).where(eq(packageType.key, '8'));
    expect((await errorDe(aplicar(datosDeEscena(), plan)))[0]).toBe(CAMBIO);
  });
  it('H3 · la vigencia del tipo, con un paquete sin vencimiento', async () => {
    const datos = cambia((d) => Object.assign(d.paquetes[0], { venceEl: null }));
    const plan = await seco(datos);
    await db.update(packageType).set({ validityDays: 60 }).where(eq(packageType.key, '8'));
    expect((await errorDe(aplicar(datos, plan)))[0]).toBe(CAMBIO);
  });
  it('H3 · una cuenta que se crea', async () => {
    const plan = await seco(datosDeEscena());
    await db.insert(student).values({ id: idDeAlumna(), name: 'Nora', lastName: 'Nueva', email: 'nueva@ejemplo.mx' });
    expect((await errorDe(aplicar(datosDeEscena(), plan))).join(' ')).toContain('ya tiene cuenta en LÜMA (se creó después del seco)');
  });
  it('H3 · una cuenta que se borra', async () => {
    const plan = await seco(datosDeEscena());
    await db.delete(student).where(eq(student.id, escena.eva));
    expect((await errorDe(aplicar(datosDeEscena(), plan))).join(' ')).toContain('La cuenta de eva@ejemplo.mx ya no está en LÜMA');
  });
  it('H3 · la primera clase ya empezó', async () => {
    const plan = await seco(datosDeEscena());
    const yaEmpezo = new Date('2027-01-04T13:30:00Z'); // 8:30 en Cancún: la clase de A-1 fue a las 8
    expect((await errorDe(aplicar(datosDeEscena(), plan, yaEmpezo))).join(' ')).toContain('ya_paso');
  });
  it('R2a · ella usa su Ilimitado ese día en otra clase, antes de los candados', async () => {
    await grantPackage(db, SISTEMA, { studentId: escena.eva, typeKey: 'ilimitado' }, ahora);
    const plan = await seco(datosDeEscena());
    const [c] = await db.select({ id: classSession.id }).from(classSession).where(eq(classSession.startsAt, studioInstant('2027-01-05', '18:00')));
    await book(db, SISTEMA, { studentId: escena.eva, classId: c.id }, ahora);
    expect((await errorDe(aplicar(datosDeEscena(), plan)))[0]).toBe(CAMBIO);
  });
});

describe('los bordes entran y cuadran', () => {
  it('F1 · vence el día del corte y sin fecha de compra: 0 días de vigencia, con su reserva de ese día', async () => {
    const datos = cambia((d) => {
      Object.assign(d.paquetes[0], { venceEl: corte, compradoEl: null });
      d.reservas = d.reservas.filter((r) => r.idAcuity !== 'A-2');
      Object.assign(d.reservas[0], { fecha: corte, hora: '18:00' });
    });
    const plan = await seco(datos);
    expect(plan.paquetes.find((p) => p.codigo === 'P-1')).toMatchObject({ startsOn: corte, expiresOn: corte, validityDays: 0, clases: 6 });
    const r = await aplicar(datos, plan);
    expect(await cuadrar(db, r.runId)).toEqual([]);
    const [nueva] = await db.select({ id: student.id }).from(student).where(eq(student.email, 'nueva@ejemplo.mx'));
    expect((await loadPackages(db, nueva.id))[0]).toMatchObject({ expiresOn: corte, balance: 5 });
  });

  it('S1 · otra cuenta ya tomó la muestra con el mismo celular ilegible: queda fuera desde el plan, y la corrida entra', async () => {
    const raro = '998 111 2233 ext 9';
    await db.update(student).set({ phone: raro }).where(eq(student.id, escena.eva));
    const otra = idDeAlumna();
    await db.insert(student).values({ id: otra, name: 'Otra', email: 'otra@ejemplo.mx', phone: raro });
    await grantPackage(db, SISTEMA, { studentId: otra, typeKey: 'muestra' }, ahora);
    const datos = cambia((d) => {
      Object.assign(d.paquetes[1], { producto: 'Muestra', restantes: 1 });
      d.mapa.push({ producto: 'Muestra', tipoLuma: 'muestra', nombreEnLuma: '', motivo: '' });
    });
    const plan = await seco(datos);
    expect(plan.fuera.map((f) => f.motivo)).toContain('ya tomó su clase muestra');
    const r = await aplicar(datos, plan);
    expect(await cuadrar(db, r.runId)).toEqual([]);
    expect(await db.select().from(studentPackage).where(eq(studentPackage.studentId, escena.eva))).toEqual([]);
  });

  it('A18 · reservas.csv con las citas de antes del corte: no entran, no cuentan ni cambian el saldo', async () => {
    const limpio = await seco(datosDeEscena());
    const con = await seco(cambia((d) => d.reservas.push({ ...d.reservas[0], idAcuity: 'A-0', fecha: '2026-12-29' })));
    expect(con.reservas).toEqual(limpio.reservas);
    expect(con.paquetes).toEqual(limpio.paquetes);
    expect(con.hash).toBe(limpio.hash);
  });
});

describe('C3 · el vencimiento que movió «Ajustar» en el panel', () => {
  it.each([['acortado 10 días', -10], ['alargado 90 días', 90]])('%s antes de la corrida, en un paquete que ella no trajo: entra y cuadra', async (_que, dias) => {
    const pkg = await grantPackage(db, SISTEMA, { studentId: escena.eva, typeKey: '12' }, ahora);
    const [p] = await loadPackages(db, escena.eva);
    await ajustarPaquete(db, await makeEquipo(db, 'duena'), { studentId: escena.eva, packageId: pkg, vence: addDays(p.expiresOn, dias), motivo: 'correccion' }, ahora);
    const plan = await seco(datosDeEscena());
    const r = await aplicar(datosDeEscena(), plan);
    expect(await cuadrar(db, r.runId)).toEqual([]);
  });

  it('en un paquete de la corrida sigue siendo una falla, también por el invariante', async () => {
    const r = await aplicar(datosDeEscena(), await seco(datosDeEscena()));
    const [p] = await db
      .select({ id: studentPackage.id, vence: studentPackage.expiresOn }).from(studentPackage)
      .innerJoin(acuityImportPackage, eq(acuityImportPackage.packageId, studentPackage.id)).where(eq(acuityImportPackage.code, 'P-1'));
    await db.update(studentPackage).set({ expiresOn: addDays(p.vence, 90) }).where(eq(studentPackage.id, p.id));
    const fallas = await cuadrar(db, r.runId);
    expect(fallas.some((f) => f.startsWith('Paquete P-1') && f.includes('días y vence el'))).toBe(true);
    expect(fallas.some((f) => f.startsWith('Alumna nueva@ejemplo.mx: 5: '))).toBe(true);
  });
});
