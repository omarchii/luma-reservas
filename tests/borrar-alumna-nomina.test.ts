import { randomUUID } from 'node:crypto';
import { eq, like, sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, nominaBono, nominaCierreRenglon, nominaClase, nominaDiferencia, nominaFrecuencia, teamMember } from '@/db/schema';
import { borrarAlumna, buscarRestos, loQueQuedo, planBorrarAlumna } from '@/lib/apertura/borrar-alumna';
import { cambiarMotivos } from '@/lib/apertura/borrar-nomina';
import { ponerBono } from '@/lib/nomina/bonos';
import { regresarLote } from '@/lib/nomina/diferencias';
import type { PeriodoN } from '@/lib/nomina/tipos';
import { at, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { ELLA, rastros } from './helpers/borrar-alumna';
import { cerrar, claseSuya, decide, ella, ENE1, ENE2, escenaNomina, FEB2, noPagar, todoLoDelPago } from './helpers/borrar-nomina';
import { createTestDb } from './helpers/db';
import { mensajeDe } from './helpers/dinero-filas';
import { bono, clase, empezado, otraCoach, quienCobra, tarifa } from './helpers/nomina';

/* Al borrar a una alumna, su nombre sale también de los motivos del pago a coaches (spec 4c §16, 41). Solo el nombre. */

let db: Db;
let st: Studio;
beforeEach(async () => {
  db = await createTestDb();
  st = await makeStudio(db);
});

const NOMBRE = `${ELLA.name} ${ELLA.lastName}`;
const CERRADO = 'en un periodo ya cerrado: ahí ya no se puede corregir desde el panel';
const EL10 = at('2027-01-10', '12:00');
const EL20 = at('2027-01-20', '10:00');
const plan = async () => (await planBorrarAlumna(db, ELLA.email, FEB2, { renuncia: true }))!;
const borrar = async () => (await borrarAlumna(db, { correo: ELLA.email, codigo: (await plan()).codigo, renuncia: true }, FEB2))!;
/** Lo mismo que había, con su nombre cambiado y nada más. */
const sinElla = (x: Record<string, string[]>, de = ELLA.name) => Object.fromEntries(Object.entries(x).map(([t, filas]) => [t, filas.map((f) => f.replaceAll(de, 'Alumna borrada')).sort()]));
const enOrden = (x: Record<string, string[]>) => Object.fromEntries(Object.entries(x).map(([t, filas]) => [t, [...filas].sort()]));
const quitados = async () => (await db.execute(sql`select tgname from pg_trigger where not tgisinternal and tgenabled = 'D'`)).rows;

it.each([ELLA.name, `${ELLA.name} ${ELLA.lastName}`])('«%s» en todos lados: solo cambia el nombre, igual en la fila, la foto y la bitácora', async (nombre) => {
  const e = await escenaNomina(db, st, nombre);
  const antes = await todoLoDelPago(db);
  // La escena de verdad la nombra en cada lugar: si no, la prueba no probaría nada.
  const con = Object.entries(antes).filter(([, filas]) => filas.some((f) => f.includes(nombre))).map(([t]) => t);
  expect(con).toEqual(['nomina_bono', 'nomina_cierre_renglon', 'nomina_clase', 'nomina_correccion', 'nomina_pago', 'nomina_sueldo_periodo', 'bitacora']);
  const deFoto = (await db.select().from(nominaCierreRenglon)).map((r) => r.datos).filter((d) => JSON.stringify(d).includes(nombre)).map((d) => d.tipo).sort();
  expect(deFoto).toEqual(['bono', 'clase', 'correccion', 'no_pagada', 'sueldo']);
  const acciones = (await db.selectDistinct({ a: auditLog.action }).from(auditLog).where(like(auditLog.summary, `%${nombre}%`))).map((x) => x.a).sort();
  expect(acciones).toEqual(['nomina.bono', 'nomina.correccion', 'nomina.decidir_clase', 'nomina.no_pagarla', 'nomina.pagada', 'nomina.pagada_corregir', 'nomina.pagada_quitar', 'nomina.quitar_bono', 'nomina.quitar_correccion', 'nomina.regresar_clase', 'nomina.regresar_diferencia', 'nomina.sueldo_periodo', 'nomina.sueldo_periodo_quitar']);

  const p = await plan();
  expect(p.detiene).toEqual([]);
  expect(await todoLoDelPago(db)).toEqual(antes);
  const r = await borrar();
  expect(enOrden(await todoLoDelPago(db))).toEqual(sinElla(antes, nombre));
  expect(await rastros(db)).toEqual([]);
  expect(await buscarRestos(db, p)).toEqual([]);
  expect(await loQueQuedo(db, e.id, p)).toEqual([]);
  expect(await quitados()).toEqual([]);

  // Lo que se le dice a quien corre el comando: qué es y de cuándo, una vez cada motivo, y nunca el texto.
  expect(p.seBorra.delPago).toBe(Object.values(antes).flat().filter((f) => f.includes(nombre)).length);
  expect(r.porLeer).toEqual(p.porLeer);
  expect(p.porLeer.slice(0, 6)).toEqual([
    { que: 'El motivo del sueldo de un periodo', cuando: 'del 1 al 15 de enero', pago: 'sin_nombre' },
    { que: 'El motivo de un bono', cuando: 'Dom 10 ene', pago: 'sin_nombre' },
    { que: 'El motivo de pagar o no una clase', cuando: 'Mar 5 ene · 8:00 AM', pago: 'sin_nombre' },
    { que: 'El motivo de pagar o no una clase', cuando: 'Vie 8 ene · 9:00 AM', pago: 'sin_nombre' },
    { que: 'El motivo de una corrección a mano', cuando: 'Mié 20 ene', pago: 'sin_nombre' },
    { que: 'La nota de un pago a una coach', cuando: 'del 1 al 15 de enero', pago: 'sin_nombre' },
  ]);
  expect(p.porLeer.slice(6).every((x) => x.que === 'Una frase de la bitácora del pago a coaches')).toBe(true);
  expect(JSON.stringify([p.porLeer, r])).not.toMatch(/xiomara|avisó|sola|\$/i);
});

it('la foto sigue sin dejarse editar, ni por los motivos', async () => {
  await escenaNomina(db, st);
  await borrar();
  for (const que of [sql`update nomina_cierre_renglon set datos = datos`, sql`update nomina_cierre set por = 'x'`, sql`update nomina_cierre_coach set nombre = 'x'`, sql`delete from nomina_cierre_renglon`]) {
    expect(mensajeDe(await db.execute(que).then(() => null, (e: unknown) => e))).toContain('Un periodo cerrado no cambia');
  }
});

it('sin nada del pago a coaches que la nombre, no se dice ni se toca nada', async () => {
  await escenaNomina(db, st, 'Renata');
  const antes = await todoLoDelPago(db);
  const p = await plan();
  expect([p.seBorra.delPago, p.porLeer]).toEqual([0, []]);
  await borrar();
  expect(await todoLoDelPago(db)).toEqual(antes);
});

describe('si el nombre puede ser de otra persona, no se cambia y se dice', () => {
  const sigue = async () => {
    const antes = await todoLoDelPago(db);
    const p = await plan();
    expect(p.seBorra.delPago).toBe(0);
    const r = await borrar();
    expect(await todoLoDelPago(db)).toEqual(antes);
    return r.porLeer;
  };
  it.each([
    ['otra alumna', () => makeStudent(db, 'xiómara')],
    ['otra coach', () => otraCoach(db, 'Xiomara Ruiz')],
    ['alguien del equipo sin ficha', () => quienCobra(db, 'nada', 'Xiomara')],
  ])('en un bono, con %s que lleva esa palabra', async (_, crear) => {
    await crear();
    await ella(db);
    await bono(db, st.coachId, '2027-01-05', 100, `Apoyó a ${ELLA.name}`);
    expect(await sigue()).toEqual([{ que: 'El motivo de un bono', cuando: 'Mar 5 ene', pago: 'sigue' }]);
  });
  it('con su apellido ya no es la otra: se quita', async () => {
    await makeStudent(db, 'Xiomara Ruiz');
    await ella(db);
    await bono(db, st.coachId, '2027-01-05', 100, `Apoyó a ${NOMBRE}`);
    await borrar();
    expect((await db.select().from(nominaBono))[0].motivo).toBe('Apoyó a Alumna borrada');
  });

  it('también en una clase suya se compara con todas: las que no estuvieron, las coaches y quien lo decidió', async () => {
    const id = await ella(db);
    const e = await quienCobra(db, 'editar', ELLA.name);
    await empezado(db);
    await tarifa(db, st.coachId, 25000);
    await otraCoach(db, 'Xiomara Ruiz');
    await makeStudent(db, 'Xiomara Ruiz');
    const motivos = ['Lo autorizó Xiomara, de gerencia', 'La iba a cubrir la coach Xiomara Ruiz', 'Se fue a la clase de Xiomara Ruiz', 'Quiroz Perla apartó y no pagó'];
    for (const [i, m] of motivos.entries()) await decide(db, e, await claseSuya(db, st, id, `2027-01-0${i + 4}`, '08:00'), st.coachId, m);
    await decide(db, e, await claseSuya(db, st, id, '2027-01-09', '08:00'), st.coachId, `${NOMBRE} no llegó; lo autorizó Xiomara`);
    await cerrar(db, e, ENE1, EL20);
    const r = await borrar();
    const quedan = [...motivos, 'Alumna borrada no llegó; lo autorizó Xiomara'].sort();
    expect((await db.select().from(nominaClase)).map((x) => x.motivo).sort()).toEqual(quedan);
    // Las copias, igual que su fila.
    expect((await db.select().from(nominaCierreRenglon)).flatMap(({ datos: d }) => (d.tipo === 'clase' ? [d.clase.decision!.motivo] : [])).sort()).toEqual(quedan);
    expect((await db.select().from(auditLog).where(eq(auditLog.action, 'nomina.decidir_clase'))).map((a) => /«(.*)»$/.exec(a.summary)![1]).sort()).toEqual(quedan);
    expect(r.porLeer.map((x) => [x.pago, x.fijo])).toEqual(quedan.map(() => ['sigue', CERRADO]));
  });
  it('y con el nombre que la coach tenía al cerrar', async () => {
    const e = await quienCobra(db);
    await empezado(db);
    await tarifa(db, st.coachId, 25000);
    await db.update(teamMember).set({ name: 'Xiomara Ruiz' }).where(eq(teamMember.id, st.coachId));
    await clase(db, st, '2027-01-04', '08:00', { vinieron: 1 });
    await cerrar(db, e, ENE1, EL20);
    await db.update(teamMember).set({ name: 'Gaby' }).where(eq(teamMember.id, st.coachId));
    await ella(db);
    await bono(db, st.coachId, '2027-01-20', 100, `Apoyó a ${ELLA.name}`);
    expect(await sigue()).toEqual([{ que: 'El motivo de un bono', cuando: 'Mié 20 ene', pago: 'sigue' }]);
  });

  it('la coach, quien lo decidió y a quién cubrió no se tocan aunque se llamen igual', async () => {
    const id = await ella(db);
    const e = await quienCobra(db, 'editar', ELLA.name);
    await empezado(db);
    const tocaya = await otraCoach(db, ELLA.name);
    await tarifa(db, tocaya, 25000);
    await tarifa(db, st.coachId, 25000);
    const suya = await claseSuya(db, st, id, '2027-01-05', '08:00');
    await decide(db, e, suya, st.coachId, `${NOMBRE} avisó`);
    await clase(db, st, '2027-01-06', '08:00', { titularId: tocaya, vinieron: 1 });
    await clase(db, st, '2027-01-07', '08:00', { coachId: tocaya, vinieron: 1 });
    await cerrar(db, e, ENE1, EL20);
    const antes = await todoLoDelPago(db);
    await borrar();
    const cambia = (f: string) => f.replaceAll(`${NOMBRE} avisó`, 'Alumna borrada avisó');
    expect(enOrden(await todoLoDelPago(db))).toEqual(Object.fromEntries(Object.entries(antes).map(([t, filas]) => [t, filas.map(cambia).sort()])));
  });

  it('en la bitácora, el nombre de la coach se queda aunque ya no se llame así', async () => {
    const e = await quienCobra(db);
    await empezado(db);
    await db.update(teamMember).set({ name: ELLA.name }).where(eq(teamMember.id, st.coachId));
    await ponerBono(db, e, { id: randomUUID(), coachId: st.coachId, periodo: ENE1, cents: 100, motivo: `Apoyó a ${NOMBRE}` }, EL10);
    await db.update(teamMember).set({ name: 'Gaby' }).where(eq(teamMember.id, st.coachId));
    await ella(db);
    await borrar();
    const [{ summary }] = await db.select().from(auditLog).where(eq(auditLog.action, 'nomina.bono'));
    expect(summary).toMatch(/^Le puso a Xiomara un bono .*: «Apoyó a Alumna borrada»$/);
  });

  it('un «No pagarla» que se regresó ya cerrado el periodo que lo enseña: la foto y la bitácora quedan iguales entre sí', async () => {
    for (const otra of [false, true]) {
      db = await createTestDb();
      st = await makeStudio(db);
      const e = await escenaNomina(db, st);
      if (otra) await makeStudent(db, ELLA.name);
      const [{ lote }] = await db.select().from(nominaDiferencia).where(eq(nominaDiferencia.que, 'no_pagada'));
      await regresarLote(db, e.e, lote, FEB2);
      await borrar();
      const [foto] = (await db.select().from(nominaCierreRenglon)).flatMap(({ datos: d }) => (d.tipo === 'no_pagada' ? [d.motivo] : []));
      expect(foto).toBe(`${otra ? ELLA.name : 'Alumna borrada'} canceló a las 8:50`);
      const frases = await db.select().from(auditLog).where(eq(auditLog.entityId, lote));
      expect(frases.map((a) => a.summary.includes(`«${foto}»`))).toEqual([true, true]);
    }
  });

  it('en minúsculas no se toca y se dice; una frase que no se reconoce, tampoco', async () => {
    await ella(db);
    const e = await quienCobra(db);
    await empezado(db);
    await ponerBono(db, e, { id: randomUUID(), coachId: st.coachId, periodo: ENE1, cents: 100, motivo: 'apoyó a xiomara' }, EL10);
    await db.insert(auditLog).values([
      { actorId: e.id, action: 'nomina.nueva', entity: 'nomina', summary: `Hizo algo nuevo: «lo pidió ${ELLA.name}»`, createdAt: at('2027-01-11', '10:00') },
      // Fuera de las comillas es alguien del equipo: ni se dice.
      { actorId: e.id, action: 'nomina.nueva', entity: 'nomina', summary: `Quitó el «Sin sueldo» de ${ELLA.name}`, createdAt: at('2027-01-12', '10:00') },
    ]);
    expect(await sigue()).toEqual([
      { que: 'El motivo de un bono', cuando: 'Dom 10 ene', pago: 'sigue' },
      { que: 'Una frase de la bitácora del pago a coaches', cuando: 'Lun 11 ene', pago: 'sigue', fijo: 'la bitácora no se corrige desde el panel' },
    ]);
  });
});

it('un motivo de 140 letras que ya no cabe no pierde ni un número, y queda igual en sus copias', async () => {
  const id = await ella(db);
  const e = await quienCobra(db);
  await empezado(db);
  await tarifa(db, st.coachId, 25000);
  const suya = await claseSuya(db, st, id, '2027-01-05', '08:00');
  const cola = ' el 5 de enero: $1,250.50';
  const motivo = `Avisó ${ELLA.name}, ${'x'.repeat(140 - 6 - ELLA.name.length - 2 - cola.length)}${cola}`;
  await decide(db, e, suya, st.coachId, motivo);
  await cerrar(db, e, ENE1, EL20);
  await borrar();
  const nuevo = motivo.replace(ELLA.name, '…');
  expect((await db.select().from(nominaClase)).map((x) => x.motivo)).toEqual([nuevo]);
  expect((await db.select().from(nominaCierreRenglon)).flatMap(({ datos: d }) => (d.tipo === 'clase' ? [d.clase.decision!.motivo] : []))).toEqual([nuevo]);
  expect((await db.select().from(auditLog).where(eq(auditLog.entityId, suya)))[0].summary).toContain(`: «${nuevo}»`);
});

it('dice qué se queda en un periodo cerrado, en uno abierto y en una decisión anulada', async () => {
  const id = await ella(db);
  const e = await quienCobra(db);
  await makeStudent(db, ELLA.name);
  await empezado(db);
  await tarifa(db, st.coachId, 25000);
  const pone = (periodo: PeriodoN, now: Date) => ponerBono(db, e, { id: randomUUID(), coachId: st.coachId, periodo, cents: 100, motivo: `Apoyó a ${ELLA.name}` }, now);
  await pone(ENE1, EL10);
  const suya = await claseSuya(db, st, id, '2027-01-05', '08:00');
  await decide(db, e, suya, st.coachId, `${ELLA.name} avisó`);
  await db.update(nominaClase).set({ anuladaAt: EL10 });
  // Otra se anula ya cerrado el periodo: en su foto sigue.
  const otra = await claseSuya(db, st, id, '2027-01-06', '08:00');
  await decide(db, e, otra, st.coachId, `Solo venía ${ELLA.name}`);
  await cerrar(db, e, ENE1, EL20);
  await db.update(nominaClase).set({ anuladaAt: EL20 }).where(eq(nominaClase.claseId, otra));
  await pone(ENE2, EL20);
  expect((await plan()).porLeer).toEqual([
    { que: 'El motivo de un bono', cuando: 'Dom 10 ene', pago: 'sigue', fijo: CERRADO },
    { que: 'El motivo de un bono', cuando: 'Mié 20 ene', pago: 'sigue' },
    { que: 'El motivo de pagar o no una clase', cuando: 'Mar 5 ene · 8:00 AM', pago: 'sigue', fijo: 'esa decisión se anuló y ya no sale en el panel' },
    { que: 'El motivo de pagar o no una clase', cuando: 'Mié 6 ene · 8:00 AM', pago: 'sigue', fijo: 'esa decisión se anuló y ya no sale en el panel' },
    { que: 'El motivo de pagar o no una clase', cuando: 'del 1 al 15 de enero', pago: 'sigue', fijo: CERRADO },
  ]);
});

it('el seco enseña cómo está y cómo queda cada motivo que cambia, una vez aunque tenga copias, y nada de lo que se queda', async () => {
  const id = await ella(db);
  const e = await quienCobra(db);
  await empezado(db);
  await tarifa(db, st.coachId, 25000);
  // Con su correo pegado, su nombre también sale.
  await decide(db, e, await claseSuya(db, st, id, '2027-01-05', '08:00'), st.coachId, `Avisó ${ELLA.name} Zarzuela ${ELLA.email} que no venía`);
  await decide(db, e, await claseSuya(db, st, id, '2027-01-06', '08:00'), st.coachId, `Clase de ${ELLA.name}`);
  await cerrar(db, e, ENE1, EL20);
  const p = await plan();
  expect(p.seBorra.delPago).toBe(3);
  expect(p.comoQueda).toEqual([{ que: 'El motivo de pagar o no una clase', cuando: 'Mar 5 ene · 8:00 AM', antes: `Avisó ${ELLA.name} Zarzuela ${ELLA.email} que no venía`, despues: 'Avisó Alumna borrada [borrado] que no venía' }]);
  await borrar();
  expect((await db.select().from(nominaClase)).map((x) => x.motivo).sort()).toEqual(['Avisó Alumna borrada [borrado] que no venía', `Clase de ${ELLA.name}`]);
  expect(await loQueQuedo(db, id, p)).toEqual([]);
});

it('lo cerrado de una coach puede seguir abierto para otra', async () => {
  await ella(db);
  const e = await quienCobra(db);
  await empezado(db);
  const luz = await otraCoach(db, 'Luz');
  await tarifa(db, st.coachId, 25000);
  await tarifa(db, luz, 25000);
  await db.insert(nominaFrecuencia).values({ coachId: luz, cada: 'semana', desde: null, por: 'Ana', porId: 'prueba', createdAt: at('2026-12-20', '10:00') });
  await clase(db, st, '2027-01-02', '08:00', { coachId: luz, vinieron: 1 });
  const EL2 = at('2027-01-02', '12:00');
  const semana: PeriodoN = { desde: '2027-01-01', hasta: '2027-01-03', cada: 'semana', corto: true };
  await ponerBono(db, e, { id: randomUUID(), coachId: st.coachId, periodo: ENE1, cents: 100, motivo: `Por ${ELLA.name}` }, EL2);
  await ponerBono(db, e, { id: randomUUID(), coachId: luz, periodo: semana, cents: 100, motivo: `Con ${ELLA.name}` }, EL2);
  await cerrar(db, e, semana, at('2027-01-05', '10:00'));
  // Los dos del mismo día: sale cada uno, porque solo uno se puede corregir.
  const uno = { que: 'El motivo de un bono', cuando: 'Sáb 2 ene', pago: 'sigue' };
  const { porLeer } = await plan();
  expect(porLeer).toHaveLength(2);
  expect(porLeer).toEqual(expect.arrayContaining([uno, { ...uno, fijo: CERRADO }]));
});

it('una decisión anulada no tapa a la viva de la misma clase', async () => {
  const id = await ella(db);
  const e = await quienCobra(db);
  await empezado(db);
  await tarifa(db, st.coachId, 25000);
  const suya = await claseSuya(db, st, id, '2027-01-05', '08:00');
  await decide(db, e, suya, st.coachId, `Por ${ELLA.name}`);
  await db.update(nominaClase).set({ anuladaAt: EL10 });
  await decide(db, e, suya, st.coachId, `Por ${ELLA.name}, tarde`);
  const una = { que: 'El motivo de pagar o no una clase', cuando: 'Mar 5 ene · 8:00 AM', pago: 'sigue' };
  const { porLeer } = await plan();
  expect(porLeer).toHaveLength(2);
  expect(porLeer).toEqual(expect.arrayContaining([una, { ...una, fijo: 'esa decisión se anuló y ya no sale en el panel' }]));
});

it('la foto de una decisión anulada se dice aunque otra clase tenga el mismo motivo', async () => {
  const id = await ella(db);
  const e = await quienCobra(db);
  await empezado(db);
  await tarifa(db, st.coachId, 25000);
  await decide(db, e, await claseSuya(db, st, id, '2027-01-05', '08:00'), st.coachId, `Por ${ELLA.name}`);
  await cerrar(db, e, ENE1, EL20);
  await db.update(nominaClase).set({ anuladaAt: EL20 });
  await decide(db, e, await claseSuya(db, st, id, '2027-01-18', '08:00'), st.coachId, `Por ${ELLA.name}`, false, EL20);
  const una = { que: 'El motivo de pagar o no una clase', pago: 'sigue' };
  expect((await plan()).porLeer).toEqual([
    { ...una, cuando: 'Mar 5 ene · 8:00 AM', fijo: 'esa decisión se anuló y ya no sale en el panel' },
    { ...una, cuando: 'Lun 18 ene · 8:00 AM' },
    { ...una, cuando: 'del 1 al 15 de enero', fijo: CERRADO },
  ]);
});

it('un «No pagarla» de después del cierre se puede corregir hasta que cierra el periodo que lo enseña; ya regresado, queda en la foto', async () => {
  const id = await ella(db);
  const e = await quienCobra(db);
  await makeStudent(db, ELLA.name);
  await empezado(db);
  await tarifa(db, st.coachId, 25000);
  await clase(db, st, '2027-01-04', '08:00', { vinieron: 1 });
  const cierreId = await cerrar(db, e, ENE1, EL20);
  const claseId = await claseSuya(db, st, id, '2027-01-08', '09:00');
  const lote = await noPagar(db, e, { cierreId, coachId: st.coachId, claseId, motivo: `${ELLA.name} canceló` });
  const suya = { que: 'El motivo de pagar o no una clase', cuando: 'Vie 8 ene · 9:00 AM', pago: 'sigue' };
  expect((await plan()).porLeer).toEqual([suya]);
  await cerrar(db, e, ENE2, at('2027-02-01', '10:00'));
  expect((await plan()).porLeer).toEqual([{ ...suya, fijo: CERRADO }]);
  await regresarLote(db, e, lote, FEB2);
  expect((await plan()).porLeer).toEqual([{ ...suya, cuando: 'del 16 al 31 de enero', fijo: CERRADO }]);
});

it('un motivo escrito después del seco cambia el código: no se borra nada', async () => {
  await ella(db);
  const { codigo } = await plan();
  await bono(db, st.coachId, '2027-01-05', 100, `Apoyó a ${ELLA.name}`);
  await expect(borrarAlumna(db, { correo: ELLA.email, codigo, renuncia: true }, FEB2)).rejects.toThrow('Algo cambió');
  // Otro del mismo día se lista igual, y también cuenta.
  const conUno = (await plan()).codigo;
  await bono(db, st.coachId, '2027-01-05', 100, `Cubrió a ${ELLA.name}`);
  await expect(borrarAlumna(db, { correo: ELLA.email, codigo: conUno, renuncia: true }, FEB2)).rejects.toThrow('Algo cambió');
});

it('uno escrito justo después de borrarla se dice en la comprobación, y su nombre completo sale en los restos', async () => {
  const id = await ella(db);
  const p = await plan();
  await borrar();
  await bono(db, st.coachId, '2027-01-05', 100, `Apoyó a ${NOMBRE}`);
  expect(await loQueQuedo(db, id, p)).toEqual(['1 texto del pago a coaches con su nombre.']);
  expect(await buscarRestos(db, p)).toEqual([{ tabla: 'nomina_bono', columna: 'motivo', que: 'nombre', n: 1 }]);
});

it('si algo más del renglón cambiara al escribir el motivo, se deshace todo', async () => {
  const id = await bono(db, st.coachId, '2027-01-05', 100, 'Apoyó');
  await db.execute(sql.raw(`create function de_prueba() returns trigger language plpgsql as $$ begin new.cents := 200; return new; end $$`));
  await db.execute(sql`create trigger de_prueba before update on nomina_bono for each row execute function de_prueba()`);
  const cambio = { tabla: 'nomina_bono', llave: 'id', id, ruta: ['motivo'], valor: 'Otro' } as const;
  await expect(db.transaction((tx) => cambiarMotivos(tx, [{ ...cambio, ruta: [...cambio.ruta] }]))).rejects.toThrow('se deshace todo');
  expect(await db.select().from(nominaBono)).toMatchObject([{ cents: 100, motivo: 'Apoyó' }]);
  await db.execute(sql`drop function de_prueba cascade`);
  await expect(db.transaction((tx) => cambiarMotivos(tx, [{ ...cambio, ruta: ['motivo'], id: randomUUID() }]))).rejects.toThrow('se deshace todo');
});
