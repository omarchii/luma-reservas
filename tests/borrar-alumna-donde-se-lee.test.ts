import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, student } from '@/db/schema';
import { borrarAlumna, planBorrarAlumna } from '@/lib/apertura/borrar-alumna';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { MUESTRA_YA_USADA, muestraOtraCuenta } from '@/lib/booking/muestra';
import { grantPackage } from '@/lib/booking/packages';
import { aRevisarTx, porRevisar, yaRevisadas } from '@/lib/dinero/revisar';
import type { Equipo } from '@/lib/equipo/acceso';
import { claseParaEquipo } from '@/lib/equipo/dia';
import { leerUltimo } from '@/lib/equipo/inicio/ultimo';
import { venderPaquete } from '@/lib/equipo/ventas';
import { cosasDeLaVista, revisadasDeLaVista } from '@/lib/panel/por-revisar/vista';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { AHORA, ELLA, escenaCompleta } from './helpers/borrar-alumna';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';
import { vioDe } from './helpers/vio';

/* Dónde se lee «Alumna borrada» después de borrarla (visto bueno del usuario, 2026-12-22): completa, nunca «Alumna» a secas. */

let db: Db;
let studio: Studio;
let duena: Equipo;
beforeEach(async () => {
  vi.stubEnv('BETTER_AUTH_SECRET', 'una-clave-de-prueba-larga-y-al-azar');
  db = await createTestDb();
  studio = await makeStudio(db);
  duena = await makeEquipo(db, 'duena');
});
afterEach(() => vi.unstubAllEnvs());

const borrar = async (now = AHORA) => {
  const p = (await planBorrarAlumna(db, ELLA.email, now, { renuncia: true }))!;
  expect(p.detiene).toEqual([]);
  await borrarAlumna(db, { correo: ELLA.email, codigo: p.codigo, renuncia: true }, now);
};
const llamarla = async (name: string) => {
  const id = await makeStudent(db, name);
  await db.update(student).set(ELLA).where(eq(student.id, id));
  return id;
};

it('la lista de una clase pasada: su nombre completo, sin foto que enseñar, y su marca', async () => {
  const e = await escenaCompleta(db, studio);
  await borrar();
  const c = await claseParaEquipo(db, duena, e.pasada, AHORA);
  const suya = c.lugares.find((l) => l.reserva)!.reserva!;
  expect(suya).toMatchObject({ alumna: { id: e.id, name: 'Alumna borrada', lastName: '' }, status: 'tomada', salud: null, notaAlumna: null });
  expect(Object.keys(suya.alumna).sort()).toEqual(['id', 'lastName', 'name']);
});

it('«Lo último»: reservó y canceló, con «Alumna borrada»; otra, con su nombre de pila', async () => {
  const id = await llamarla('Xiomara');
  const otra = await makeStudent(db, 'Ana María');
  for (const s of [id, otra]) await grantPackage(db, SISTEMA, { studentId: s, typeKey: '12' }, at('2026-12-01', '07:00'));
  const reserva = async (s: string, hora: string, cuando: string) => book(db, alumna(s), { studentId: s, classId: await makeClass(db, studio, '2026-12-22', hora) }, at('2026-12-20', cuando));
  const r = await reserva(id, '08:00', '09:50');
  await reserva(otra, '09:00', '09:51');
  await cancelBooking(db, alumna(id), { studentId: id, bookingId: r.bookingId }, at('2026-12-20', '09:52'));
  await borrar();
  const lee = (await leerUltimo(db, duena, AHORA)).map((x) => `${x.quien} ${x.texto}`);
  expect(lee).toEqual(['Alumna borrada canceló a tiempo la de las 8:00 AM', 'Ana reservó la clase de las 9:00 AM', 'Alumna borrada reservó la clase de las 8:00 AM']);
});

it('la bitácora, como sale en «Lo último»: lo que el equipo hizo por ella', async () => {
  await escenaCompleta(db, studio);
  await borrar();
  // Las más recientes: la base les puso la hora de hoy de verdad.
  await db.update(auditLog).set({ createdAt: at('2026-12-20', '10:01') });
  const lee = (await leerUltimo(db, duena, at('2026-12-20', '10:05'))).map((x) => `${x.quien} ${x.texto}`).join('\n');
  expect(lee).toMatch(/dio de alta a Alumna borrada|le regresó a Alumna borrada una clase|reservó a Alumna borrada en la clase|le avisó a Alumna borrada de la clase/);
  expect(lee).not.toMatch(/xiomar|zarzuela/i);
  expect(lee).not.toMatch(/Alumna(?! borrada)/);
});

it('«Por revisar» y «Ya revisado»: la frase, quién y la nota', async () => {
  const e = await escenaCompleta(db, studio);
  await borrar();
  expect(revisadasDeLaVista(await yaRevisadas(db, duena, { limite: 50 }), AHORA)).toMatchObject([
    { que: 'No se pudo devolver el dinero a Alumna borrada.', alumna: { id: e.id, nombre: 'Alumna borrada' }, nota: '[borrado]' },
  ]);
  // Algo suyo que llega después de borrarla.
  await db.transaction((tx) => aRevisarTx(tx, { kind: 'pago_de_mas', paymentId: e.compra.paymentId, saleId: e.compra.saleId }));
  expect(cosasDeLaVista(await porRevisar(db, duena), AHORA)).toMatchObject([{ alumna: { id: e.id, nombre: 'Alumna borrada' } }]);
});

describe('el error de la clase muestra', () => {
  it('al equipo le dice «Alumna borrada»; a quien no ve a las alumnas, no nombra a nadie', async () => {
    const id = await llamarla('Xiomara');
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: 'muestra' }, AHORA);
    await borrar();
    const otra = await makeStudent(db, 'Bea');
    await db.update(student).set({ phone: ELLA.phone }).where(eq(student.id, otra));
    const vender = async (quien: Equipo) => venderPaquete(db, quien, { studentId: otra, ventaId: randomUUID(), typeKey: 'muestra', vio: await vioDe(db, 'muestra'), pago: { cortesia: true } }, AHORA);
    await expect(vender(duena)).rejects.toThrow('Ya tomó la clase muestra con otra cuenta (mismo celular): Alumna borrada.');
    expect(muestraOtraCuenta('Alumna borrada')).toBe('Ya tomó la clase muestra con otra cuenta (mismo celular): Alumna borrada.');
    const sinVer: Equipo = { ...duena, permissions: new Set([...duena.permissions].filter((p) => p !== 'alumnas.ver')) };
    await expect(vender(sinVer)).rejects.toThrow(MUESTRA_YA_USADA);
  });

  it('lo que llega a un componente de cliente (`muestra.ts`, `frases.ts`) no trae `node:` por este camino', () => {
    const lee = (f: string) => readFileSync(join(process.cwd(), 'src/lib', f), 'utf8');
    for (const f of ['alumna-borrada.ts', 'booking/muestra.ts', 'panel/por-revisar/frases.ts']) expect(lee(f), f).not.toMatch(/from 'node:|@\/lib\/apertura/);
  });
});
