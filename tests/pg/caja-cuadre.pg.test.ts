import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import type { Pool } from 'pg';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Db, Tx } from '@/db';
import { cashMovement, cashMovementCheck } from '@/db/schema';
import { anularVenta, regresoRecomendado } from '@/lib/caja/anular';
import { corregirPago, mismasLineas, sumaDe } from '@/lib/caja/corregir';
import { cuadreDelDia, marcarCuadre, type Cuadre, type RenglonCuadre } from '@/lib/caja/cuadre';
import { diasDeCaja, ventaAbierta, ventasDelDia } from '@/lib/caja/dia';
import { leerDineroDeVenta } from '@/lib/caja/dinero-venta';
import type { FormaCaja, LineaCaja } from '@/lib/caja/tipos';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { venderPaquete } from '@/lib/equipo/ventas';
import { at, makeStudent, makeStudio } from '../helpers/booking';
import { pagoEnLineaPagadoDePrueba, ventaAbiertaDePrueba, ventaConTraspasoDePrueba, ventaDeCajaDePrueba } from '../helpers/dinero';
import { makeEquipo } from '../helpers/equipo';
import { vioDe } from '../helpers/vio';
import { startRealPostgres } from './helpers';
import { overlapTools } from './overlap';

/* ¿Cuadra el día? (3c, S5; D1, D3 y F2). Cada caso usa sus propios días. */
let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let gerencia: Equipo;
let recepcion: Equipo;
const NOW = at('2026-11-23', '10:00');
const { conCambioEnMedio, overlap } = overlapTools(() => ctx);

beforeAll(async () => {
  ctx = await startRealPostgres();
  await makeStudio(ctx.db);
  gerencia = await makeEquipo(ctx.db, 'duena');
  recepcion = await makeEquipo(ctx.db, 'recepcion');
});
afterEach(async () => ctx?.closeExtras());
afterAll(async () => ctx?.stop());

const lineas = (...ls: [FormaCaja, number][]): LineaCaja[] => ls.map(([method, amountCents]) => ({ method, amountCents }));
const vender = async (studentId: string, typeKey: string, cents: number, now: Date) =>
  venderPaquete(ctx.db, recepcion, { studentId, ventaId: randomUUID(), typeKey, vio: await vioDe(ctx.db, typeKey), pago: { cortesia: false, precioVisto: cents, pagos: [{ method: 'efectivo', amountCents: cents }] } }, now);
const corregir = async (saleId: string, pagos: LineaCaja[], now: Date) =>
  corregirPago(ctx.db, gerencia, { saleId, correctionId: randomUUID(), pagos, vio: (await ventaAbierta(ctx.db, gerencia, saleId, now)).vio }, now);
const cuadre = (dia: string) => cuadreDelDia(ctx.db, gerencia, dia, NOW);
const todos = (c: Cuadre): RenglonCuadre[] => c.formas.flatMap((f) => f.renglones);

/** Anula con el servicio de verdad: sin `regreso`, no se cobró; si no se lo regresa como pagó, dice por qué (S4). */
async function anular(saleId: string, regreso: LineaCaja[] | null, now: Date): Promise<void> {
  const otraForma = regreso !== null && !mismasLineas(regreso, await regresoRecomendado(ctx.db, saleId));
  const { vio } = await ventaAbierta(ctx.db, gerencia, saleId, now);
  await anularVenta(ctx.db, gerencia, { saleId, nota: 'Prueba', regreso: regreso && { formas: regreso, ...(otraForma ? { motivo: 'Así lo pidió' } : {}) }, vio }, now);
}

describe('cuadrar el día (D3)', () => {
  it('una tarjeta por forma con sus renglones; una venta repartida sale en cada una con su parte', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Cuadra');
    const now = at('2026-10-14', '18:52');
    const { ventaId } = await venderPaquete(ctx.db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: '12', vio: await vioDe(ctx.db, '12'), pago: { cortesia: false, precioVisto: 210000, pagos: [{ method: 'efectivo', amountCents: 100000 }, { method: 'transferencia', amountCents: 110000 }] } }, now);
    const c = await cuadre('2026-10-14');
    expect(c.formas.map((f) => [f.method, f.totalCents, f.renglones.length])).toEqual([['efectivo', 100000, 1], ['terminal', 0, 0], ['transferencia', 110000, 1]]);
    expect(c.formas[0].renglones[0]).toMatchObject({ saleId: ventaId, nombre: 'Ana Cuadra', que: '12 clases', montoCents: 100000, kind: 'cobro', marcado: false, hora: '6:52 PM', folio: expect.stringMatching(/^L-/), deCents: 210000, cambiada: false, motivo: null, luego: null });
    expect(c.noSuman).toEqual([]);
  });

  it('pagada en una sola forma no dice «de…», y los renglones van del más nuevo al más viejo', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Orden');
    const horas = ['09:00', '11:00', '10:00'];
    for (const h of horas) await vender(ana, '3', 60000, at('2026-10-13', h));
    expect((await cuadre('2026-10-13')).formas[0].renglones.map((r) => [r.hora, r.deCents])).toEqual([['11:00 AM', null], ['10:00 AM', null], ['9:00 AM', null]]);
  });

  it('el día es el de Cancún: lo de 11:59 PM se cuadra ese día y lo de 12:01 AM al siguiente, también al anular', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Medianoche');
    const tarde = await vender(ana, '3', 60000, at('2026-10-05', '23:59'));
    const temprano = await vender(ana, '12', 210000, at('2026-10-06', '00:01'));
    await anular(tarde.ventaId, lineas(['efectivo', 60000]), at('2026-10-06', '23:59'));
    await anular(temprano.ventaId, null, at('2026-10-07', '00:01'));
    const dice = async (dia: string) => todos(await cuadre(dia)).map((r) => [r.saleId, r.montoCents, r.hora, r.motivo, r.luego]);
    expect(await dice('2026-10-05')).toEqual([[tarde.ventaId, 60000, '11:59 PM', null, { que: 'anulada', dia: '2026-10-06' }]]);
    expect(await dice('2026-10-06')).toEqual([[tarde.ventaId, -60000, '11:59 PM', 'devolucion', null], [temprano.ventaId, 210000, '12:01 AM', null, { que: 'anulada', dia: '2026-10-07' }]]);
    expect(await dice('2026-10-07')).toEqual([[temprano.ventaId, -210000, '12:01 AM', 'no_se_cobro', null]]);
  });

  it('un día en que solo se regresó dinero trae lo que salió, sin ventas y con su día completo', async () => {
    const v = await vender(await makeStudent(ctx.db, 'Paula Solo Regresa'), '3', 60000, at('2026-10-10', '12:00'));
    await anular(v.ventaId, lineas(['efectivo', 60000]), at('2026-10-11', '12:00'));
    const c = await cuadre('2026-10-11');
    expect(c).toMatchObject({ dia: '2026-10-11', hayAntes: true, noSuman: [] });
    expect(c.formas.map((f) => f.totalCents)).toEqual([-60000, 0, 0]); // «Salieron $600»
    expect(await ventasDelDia(ctx.db, gerencia, { dia: '2026-10-11' }, NOW)).toMatchObject({ ventas: [], total: { cents: -60000, ventas: 0 }, cuadrado: { marcados: 0, de: 1 } });
    await marcarCuadre(ctx.db, gerencia, { movementId: todos(c)[0].movementId, marcado: true }, NOW);
    expect(todos(await cuadre('2026-10-11'))).toMatchObject([{ marcado: true, folio: expect.stringMatching(/^D-/) }]);
  });

  it('corregida el mismo día: la marca se cae con el pago viejo, que ya no sale; el nuevo sale sin marca', async () => {
    const now = at('2026-10-16', '10:00');
    const v = await vender(await makeStudent(ctx.db, 'Ana Se Cae'), '3', 60000, now);
    const viejo = (await cuadre('2026-10-16')).formas[0].renglones[0].movementId;
    await marcarCuadre(ctx.db, gerencia, { movementId: viejo, marcado: true }, now);
    const { folio } = await corregir(v.ventaId, lineas(['terminal', 60000]), at('2026-10-16', '11:00'));
    const c = await cuadre('2026-10-16');
    expect(c.formas.map((f) => f.renglones.map((r) => `${r.kind}:${r.montoCents}:${r.marcado}:${r.motivo}:${r.folio}`))).toEqual([[], [`cobro:60000:false:null:${folio}`], []]);
    expect((await ventasDelDia(ctx.db, gerencia, { dia: '2026-10-16' }, NOW)).cuadrado).toMatchObject({ marcados: 0, de: 1 });
    await expect(marcarCuadre(ctx.db, gerencia, { movementId: viejo, marcado: true }, now)).rejects.toMatchObject({ code: 'CAMBIO' });
  });

  it('regresada otro día: su día no se mueve ni pierde la marca, y la devolución sale el día en que se hizo', async () => {
    const v = await vender(await makeStudent(ctx.db, 'Ana Regreso'), '3', 60000, at('2026-10-19', '10:00'));
    const suyo = (await cuadre('2026-10-19')).formas[0].renglones[0].movementId;
    await marcarCuadre(ctx.db, gerencia, { movementId: suyo, marcado: true }, NOW);
    await anular(v.ventaId, lineas(['efectivo', 60000]), at('2026-10-20', '09:00'));
    expect((await cuadre('2026-10-19')).formas[0]).toMatchObject({ totalCents: 60000, renglones: [{ movementId: suyo, marcado: true }] });
    expect((await cuadre('2026-10-20')).formas[0]).toMatchObject({ totalCents: -60000, renglones: [{ kind: 'devolucion', montoCents: -60000, marcado: false }] });
  });

  it('no suman: la cortesía, la que no se cobró y lo que pagó otro día por un cambio', async () => {
    const now = at('2026-10-22', '10:00');
    const [ana, bea, caro] = [await makeStudent(ctx.db, 'Ana Cortesía'), await makeStudent(ctx.db, 'Bea Anulada'), await makeStudent(ctx.db, 'Caro Cambia')];
    const cort = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '3', cortesia: true, now });
    const b = await vender(bea, '3', 60000, now);
    await anular(b.ventaId, null, now);
    const vieja = await ventaDeCajaDePrueba(ctx.db, { studentId: caro, typeKey: '3', now: at('2026-10-21', '10:00') });
    const nueva = await ventaConTraspasoDePrueba(ctx.db, { viejaId: vieja.saleId, typeKey: '12', diferencia: lineas(['terminal', 150000]), now });
    const c = await cuadre('2026-10-22');
    expect(c.formas.map((f) => f.totalCents)).toEqual([0, 150000, 0]);
    expect(Object.fromEntries(c.noSuman.map((v) => [v.saleId, [v.estado, v.totalCents, v.anticipoCents, v.pagoAntesDias]]))).toEqual({
      [cort.saleId]: ['normal', 0, 0, []], [b.ventaId]: ['anulada', 60000, 0, []], [nueva.saleId]: ['normal', 210000, 60000, ['2026-10-21']],
    });
    // La que se cambió otro día sigue sumando en el suyo, y lo dice «Cambiada», no `luego`.
    expect(await cuadre('2026-10-21')).toMatchObject({ formas: [{ totalCents: 60000, renglones: [{ cambiada: true, luego: null, motivo: null }] }, {}, {}], noSuman: [] });
  });

  it('lo pagado en línea no entra al cuadre ni a «No suman»', async () => {
    const ana = await makeStudent(ctx.db, 'Ana En Línea');
    const v = await ventaAbiertaDePrueba(ctx.db, { studentId: ana, typeKey: '12', minutos: 15, now: at('2026-10-23', '09:00'), pendiente: {} });
    await pagoEnLineaPagadoDePrueba(ctx.db, { paymentId: v.paymentId!, now: at('2026-10-23', '09:05') });
    const c = await cuadre('2026-10-23');
    expect([c.formas.map((f) => [f.totalCents, f.renglones]), c.noSuman]).toEqual([[[0, []], [0, []], [0, []]], []]);
  });

  it('la que viene de un cambio y se anula otro día se queda en el suyo como estaba; anulada el mismo día, sale solo con sus renglones', async () => {
    const cambiada = async (nombre: string) => {
      const vieja = await ventaDeCajaDePrueba(ctx.db, { studentId: await makeStudent(ctx.db, nombre), typeKey: '3', now: at('2026-10-26', '10:00') });
      return (await ventaConTraspasoDePrueba(ctx.db, { viejaId: vieja.saleId, typeKey: '12', diferencia: lineas(['terminal', 150000]), now: at('2026-10-27', '10:00') })).saleId;
    };
    const [otroDia, mismoDia] = [await cambiada('Caro Otro Día'), await cambiada('Dora Mismo Día')];
    await anular(otroDia, await regresoRecomendado(ctx.db, otroDia), at('2026-10-29', '10:00'));
    await anular(mismoDia, await regresoRecomendado(ctx.db, mismoDia), at('2026-10-27', '18:00'));
    const c = await cuadre('2026-10-27');
    expect(c.noSuman.map((v) => [v.saleId, v.estado, v.tocadaOtroDia, v.anticipoCents, v.pagoAntesDias])).toEqual([[otroDia, 'anulada', '2026-10-29', 60000, ['2026-10-26']]]);
    const suyos = (saleId: string) => todos(c).filter((r) => r.saleId === saleId).map((r) => `${r.kind}:${r.montoCents}`).sort();
    expect(suyos(otroDia)).toEqual(['cobro:150000']);
    expect(suyos(mismoDia)).toEqual(['cobro:150000', 'devolucion:-150000', 'devolucion:-60000']);
  });

  it('con dos cambios en días seguidos dice todos los días en que pagó; con los dos el mismo día, lo de antes sale una sola vez', async () => {
    const encadena = async (nombre: string, dias: [string, string, string]) => {
      const uno = await ventaDeCajaDePrueba(ctx.db, { studentId: await makeStudent(ctx.db, nombre), typeKey: '3', now: at(dias[0], '10:00') });
      const dos = await ventaConTraspasoDePrueba(ctx.db, { viejaId: uno.saleId, typeKey: '12', diferencia: lineas(['efectivo', 150000]), now: at(dias[1], '11:00') });
      const tres = await ventaConTraspasoDePrueba(ctx.db, { viejaId: dos.saleId, typeKey: 'ilimitado', diferencia: lineas(['efectivo', 130000]), now: at(dias[2], '12:00') });
      return { dos: dos.saleId, tres: tres.saleId };
    };
    const noSuman = async (dia: string) => (await cuadre(dia)).noSuman.map((v) => [v.saleId, v.estado, v.anticipoCents, v.pagoAntesDias]);
    const seguidos = await encadena('Eva Seguidos', ['2026-11-02', '2026-11-03', '2026-11-04']);
    expect(await noSuman('2026-11-04')).toEqual([[seguidos.tres, 'normal', 210000, ['2026-11-02', '2026-11-03']]]);
    // Los dos cambios el mismo día: los $600 de ayer, una vez, en la que los recibió, que hoy está «cambiada». Lo cobrado ese día, en sus renglones.
    const junto = await encadena('Fer Junto', ['2026-11-05', '2026-11-06', '2026-11-06']);
    expect(await noSuman('2026-11-06')).toEqual([[junto.dos, 'cambiada', 60000, ['2026-11-05']]]);
    const [ef] = (await cuadre('2026-11-06')).formas;
    expect([ef.totalCents, ef.renglones.map((r) => [r.saleId, r.montoCents, r.cambiada])]).toEqual([280000, [[junto.tres, 130000, false], [junto.dos, 150000, true]]]);
    // Todo el mismo día: suma ahí, en sus renglones, y no sale aparte.
    await encadena('Gaby Mismo Día', ['2026-11-09', '2026-11-09', '2026-11-09']);
    expect(await noSuman('2026-11-09')).toEqual([]);
  });

  it('dice si hay un día antes, con la misma cuenta que «Ventas»: falso en el primero y cierto en los demás, tengan o no ventas', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Primer Día');
    await vender(ana, '3', 60000, at('2025-12-31', '12:00')); // antes que cualquier otro caso de este archivo
    const hayAntes = async (dia: string) => (await cuadre(dia)).hayAntes;
    expect(await hayAntes('2025-12-31')).toBe(false);
    expect((await diasDeCaja(ctx.db, gerencia, { antesDe: '2025-12-31' }, NOW)).dias).toEqual([]);
    expect([await hayAntes('2026-01-01'), await hayAntes('2026-10-22')]).toEqual([true, true]);
    // Un día con una cortesía y nada de dinero también cuenta: sale en «Ventas».
    await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '3', cortesia: true, now: at('2025-12-30', '23:30') });
    expect([await hayAntes('2025-12-30'), await hayAntes('2025-12-31')]).toEqual([false, true]);
  });

  it('Recepción y Coach no lo ven; un día que no llega o mal escrito, no', async () => {
    for (const e of [recepcion, await makeEquipo(ctx.db, 'coach')]) {
      for (const dia of ['2026-11-23', '2026-10-22', 'x']) await expect(cuadreDelDia(ctx.db, e, dia, NOW)).rejects.toThrow(SIN_PERMISO);
    }
    for (const dia of ['2026-11-24', '2026-02-30', 'x']) await expect(cuadre(dia)).rejects.toThrow('Revisa los datos.');
  });
});

describe('lo que se movió otro día (F2): folio, motivo y luego', () => {
  const dice = async (dia: string) => todos(await cuadre(dia)).map((r) => [r.kind, r.montoCents, r.motivo, r.folio, r.luego]);

  it('anulada otro día regresando el dinero: ayer dice cuándo se anuló; hoy resta con su «D-»', async () => {
    const v = await vender(await makeStudent(ctx.db, 'Paula Regresa'), '12', 210000, at('2026-09-07', '10:00'));
    const { folio } = await ventaAbierta(ctx.db, gerencia, v.ventaId, NOW);
    await anular(v.ventaId, lineas(['efectivo', 100000], ['transferencia', 110000]), at('2026-09-08', '10:00'));
    const ds = (await ventaAbierta(ctx.db, gerencia, v.ventaId, NOW)).devoluciones.map((d) => d.folio);
    expect(ds).toHaveLength(2);
    expect(await dice('2026-09-07')).toEqual([['cobro', 210000, null, folio, { que: 'anulada', dia: '2026-09-08' }]]);
    expect(await dice('2026-09-08')).toEqual([['devolucion', -100000, 'devolucion', ds[0], null], ['devolucion', -110000, 'devolucion', ds[1], null]]);
  });

  it('corregida otro día: resta con el folio de antes y suma con el nuevo', async () => {
    const v = await vender(await makeStudent(ctx.db, 'Renata Corrige'), '12', 210000, at('2026-09-09', '10:00'));
    const { folio: antes } = await ventaAbierta(ctx.db, gerencia, v.ventaId, NOW);
    const { folio: nuevo } = await corregir(v.ventaId, lineas(['efectivo', 100000], ['terminal', 110000]), at('2026-09-10', '10:00'));
    expect(nuevo).not.toBe(antes);
    expect(await dice('2026-09-09')).toEqual([['cobro', 210000, null, antes, { que: 'corregida', dia: '2026-09-10' }]]);
    expect(await dice('2026-09-10')).toEqual([['cobro_anulado', -210000, 'corregida', antes, null], ['cobro', 100000, 'corregida', nuevo, null], ['cobro', 110000, 'corregida', nuevo, null]]);
  });

  it('a la misma hora y en la misma forma, lo que resta va arriba de lo que suma', async () => {
    // El empate lo decidiría el id, que es al azar: con doce ventas corregidas en el mismo instante no puede salir bien por suerte.
    const ids: string[] = [];
    for (let i = 0; i < 12; i++) ids.push((await vender(await makeStudent(ctx.db, `Rita Empate ${i}`), '12', 210000, at('2026-08-10', '10:00'))).ventaId);
    for (const id of ids) await corregir(id, lineas(['efectivo', 100000], ['terminal', 110000]), at('2026-08-11', '10:00'));
    const [efectivo] = (await cuadre('2026-08-11')).formas;
    expect(efectivo.renglones.map((r) => r.montoCents)).toEqual([...Array(12).fill(-210000), ...Array(12).fill(100000)]);
  });

  it('corregida dos veces en días distintos: cada renglón dice el día en que se fue su dinero, no el de la última corrección', async () => {
    const v = await vender(await makeStudent(ctx.db, 'Irma Dos Correcciones'), '3', 60000, at('2026-08-03', '10:00'));
    await corregir(v.ventaId, lineas(['terminal', 60000]), at('2026-08-04', '10:00'));
    await corregir(v.ventaId, lineas(['transferencia', 60000]), at('2026-08-05', '10:00'));
    const de = async (dia: string) => (await cuadre(dia)).formas.flatMap((f) => f.renglones.map((r) => [f.method, r.montoCents, r.luego]));
    expect(await de('2026-08-03')).toEqual([['efectivo', 60000, { que: 'corregida', dia: '2026-08-04' }]]);
    expect(await de('2026-08-04')).toEqual([['efectivo', -60000, null], ['terminal', 60000, { que: 'corregida', dia: '2026-08-05' }]]);
    expect(await de('2026-08-05')).toEqual([['terminal', -60000, null], ['transferencia', 60000, null]]);
  });

  it('corregida un día y anulada otro sin cobrar: cada día dice lo suyo', async () => {
    const v = await vender(await makeStudent(ctx.db, 'Olga Tres Días'), '3', 60000, at('2026-09-16', '10:00'));
    const { folio: antes } = await ventaAbierta(ctx.db, gerencia, v.ventaId, NOW);
    const { folio: nuevo } = await corregir(v.ventaId, lineas(['terminal', 60000]), at('2026-09-17', '10:00'));
    await anular(v.ventaId, null, at('2026-09-18', '10:00'));
    const luego = { que: 'anulada', dia: '2026-09-18' };
    expect(await dice('2026-09-16')).toEqual([['cobro', 60000, null, antes, luego]]);
    expect(await dice('2026-09-17')).toEqual([['cobro_anulado', -60000, 'corregida', antes, null], ['cobro', 60000, 'corregida', nuevo, luego]]);
    expect(await dice('2026-09-18')).toEqual([['cobro_anulado', -60000, 'no_se_cobro', nuevo, null]]);
  });

  it('vendida ayer, y hoy corregida y anulada sin cobrar: lo que resta dice «no se cobró», con el folio de ayer', async () => {
    const v = await vender(await makeStudent(ctx.db, 'Ana Dos Cosas'), '3', 60000, at('2026-11-11', '10:00'));
    const { folio } = await ventaAbierta(ctx.db, gerencia, v.ventaId, NOW);
    await corregir(v.ventaId, lineas(['terminal', 60000]), at('2026-11-12', '10:00'));
    await anular(v.ventaId, null, at('2026-11-12', '12:00'));
    // La tarjeta se cobró y se anuló el mismo día: no sale. Queda la resta del efectivo de ayer.
    expect(await dice('2026-11-12')).toEqual([['cobro_anulado', -60000, 'no_se_cobro', folio, null]]);
    expect(await dice('2026-11-11')).toEqual([['cobro', 60000, null, folio, { que: 'anulada', dia: '2026-11-12' }]]);
  });

  it('lo que le pasa el mismo día no lo dice `luego`: anulada regresando y corregida ese día', async () => {
    const [a, b] = [await vender(await makeStudent(ctx.db, 'Ana Mismo Día'), '3', 60000, at('2026-09-25', '10:00')), await vender(await makeStudent(ctx.db, 'Bea Mismo Día'), '12', 210000, at('2026-09-25', '09:00'))];
    await anular(a.ventaId, lineas(['terminal', 60000]), at('2026-09-25', '12:00'));
    await corregir(b.ventaId, lineas(['transferencia', 210000]), at('2026-09-25', '13:00'));
    expect(todos(await cuadre('2026-09-25')).map((r) => [r.kind, r.montoCents, r.motivo, r.luego])).toEqual([['cobro', 60000, null, null], ['devolucion', -60000, 'devolucion', null], ['cobro', 210000, null, null]]);
  });

  it('corregida otro día y después cambiada: su día dice que se corrigió, que es a donde se fue ese dinero, y también que se cambió', async () => {
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: await makeStudent(ctx.db, 'Ana Corrige Y Cambia'), typeKey: '3', conRecibo: true, now: at('2026-09-27', '10:00') });
    await corregir(v.saleId, lineas(['terminal', 60000]), at('2026-09-28', '10:00'));
    await ventaConTraspasoDePrueba(ctx.db, { viejaId: v.saleId, typeKey: '12', diferencia: lineas(['efectivo', 150000]), now: at('2026-09-29', '10:00') });
    const de = async (dia: string) => todos(await cuadre(dia)).map((r) => [r.montoCents, r.motivo, r.cambiada, r.luego]);
    expect(await de('2026-09-27')).toEqual([[60000, null, true, { que: 'corregida', dia: '2026-09-28' }]]);
    expect(await de('2026-09-28')).toEqual([[-60000, 'corregida', true, null], [60000, 'corregida', true, null]]);
    expect(await de('2026-09-29')).toEqual([[150000, null, false, null]]);
  });

  it('vendida ayer, y hoy corregida y anulada regresando el dinero: lo que resta la corrección sigue siendo corrección', async () => {
    const v = await vender(await makeStudent(ctx.db, 'Ana Corrige Y Regresa'), '3', 60000, at('2026-11-13', '10:00'));
    await corregir(v.ventaId, lineas(['terminal', 60000]), at('2026-11-14', '10:00'));
    await anular(v.ventaId, lineas(['terminal', 60000]), at('2026-11-14', '12:00'));
    expect((await dice('2026-11-14')).map((r) => r.slice(0, 3))).toEqual([['cobro_anulado', -60000, 'corregida'], ['devolucion', -60000, 'devolucion'], ['cobro', 60000, 'corregida']]);
  });
});

describe('marcar y quitar la marca', () => {
  const unMovimiento = async (nombre: string, dia: string) => {
    await vender(await makeStudent(ctx.db, nombre), '3', 60000, at(dia, '10:00'));
    return todos(await cuadre(dia))[0].movementId;
  };
  const marcas = (id: string) => ctx.db.select().from(cashMovementCheck).where(eq(cashMovementCheck.movementId, id));
  const cuadrado = async (dia: string) => (await ventasDelDia(ctx.db, gerencia, { dia }, NOW)).cuadrado;

  it('se guarda quién y cuándo; marcar lo ya marcado deja la primera; quitarla dos veces no falla', async () => {
    const id = await unMovimiento('Ana Marca', '2026-10-15');
    await marcarCuadre(ctx.db, gerencia, { movementId: id, marcado: true }, NOW);
    await marcarCuadre(ctx.db, await makeEquipo(ctx.db, 'duena'), { movementId: id.toUpperCase(), marcado: true }, at('2026-11-23', '11:00'));
    expect(await marcas(id)).toEqual([{ movementId: id, checkedBy: gerencia.id, checkedAt: NOW }]);
    expect(await cuadrado('2026-10-15')).toMatchObject({ marcados: 1, de: 1 });
    for (let i = 0; i < 2; i++) await marcarCuadre(ctx.db, gerencia, { movementId: id, marcado: false }, NOW);
    expect(await marcas(id)).toEqual([]);
    expect(await cuadrado('2026-10-15')).toMatchObject({ marcados: 0, de: 1 });
  });

  it('dos personas a la vez dejan una sola marca, la de quien llegó primero, y a ninguna le falla', async () => {
    const id = await unMovimiento('Ana A La Vez', '2026-10-17');
    const [otra, tercera] = [await makeEquipo(ctx.db, 'duena'), await makeEquipo(ctx.db, 'duena')];
    const marcar = (e: Equipo) => () => marcarCuadre(ctx.newDb(), e, { movementId: id, marcado: true }, NOW);
    // La primera ya la puso y no ha terminado de guardar: las otras dos la esperan.
    const r = await overlap((tx) => marcarCuadre(tx as unknown as Db, gerencia, { movementId: id, marcado: true }, NOW), [marcar(otra), marcar(tercera)]);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    expect((await marcas(id)).map((m) => m.checkedBy)).toEqual([gerencia.id]);
    expect(await cuadrado('2026-10-17')).toMatchObject({ marcados: 1, de: 1 });
  });

  it('un movimiento que no existe, una entrada de efectivo o un dato mal escrito, no', async () => {
    const [entrada] = await ctx.db.insert(cashMovement).values({ kind: 'entrada', method: 'efectivo', amountCents: 50000, note: 'Cambio', createdAt: at('2026-10-18', '09:00') }).returning({ id: cashMovement.id });
    for (const movementId of [randomUUID(), entrada.id, 'x']) await expect(marcarCuadre(ctx.db, gerencia, { movementId, marcado: true }, NOW)).rejects.toThrow('Revisa los datos.');
    expect(await marcas(entrada.id)).toEqual([]);
    expect(todos(await cuadre('2026-10-18'))).toEqual([]); // la entrada tampoco sale ni suma
  });

  it('sin permiso contesta siempre lo mismo, exista o no, y no guarda ni quita nada', async () => {
    const id = await unMovimiento('Ana Sin Permiso', '2026-10-24');
    await marcarCuadre(ctx.db, gerencia, { movementId: id, marcado: true }, NOW);
    for (const e of [recepcion, await makeEquipo(ctx.db, 'coach')]) {
      for (const movementId of [id, randomUUID(), 'x']) for (const marcado of [true, false]) await expect(marcarCuadre(ctx.db, e, { movementId, marcado }, NOW)).rejects.toThrow(SIN_PERMISO);
    }
    expect((await marcas(id)).map((m) => m.checkedBy)).toEqual([gerencia.id]);
  });
});

describe('cómo se lee', () => {
  it('con cien ventas hace las mismas consultas que con una', async () => {
    const cuantas = async (dia: string) => {
      const db = ctx.newDb();
      let n = 0;
      (db as unknown as { $client: Pool }).$client.on('connect', (c) => {
        const query = c.query.bind(c) as (...a: unknown[]) => unknown;
        c.query = ((...a: unknown[]) => (n++, query(...a))) as typeof c.query;
      });
      await cuadreDelDia(db, gerencia, dia, NOW);
      return n;
    };
    // De todo un poco: la vendida ayer que hoy se corrige, la que viene de un cambio de ayer, la cortesía, la regresada y las de siempre.
    const llenar = async (ayer: string, hoy: string, veces: number) => {
      for (let i = 0; i < veces; i++) {
        const [a, b] = [await makeStudent(ctx.db, `Ana ${hoy} ${i}`), await makeStudent(ctx.db, `Bea ${hoy} ${i}`)];
        const [x, y, z] = [
          await ventaDeCajaDePrueba(ctx.db, { studentId: a, typeKey: '3', conRecibo: true, now: at(ayer, '10:00') }),
          await ventaDeCajaDePrueba(ctx.db, { studentId: b, typeKey: '3', conRecibo: true, now: at(ayer, '10:00') }),
          await ventaDeCajaDePrueba(ctx.db, { studentId: a, typeKey: '3', conRecibo: true, now: at(hoy, '09:00') }),
        ];
        await corregir(x.saleId, lineas(['terminal', 60000]), at(hoy, '10:00'));
        await ventaConTraspasoDePrueba(ctx.db, { viejaId: y.saleId, typeKey: '12', diferencia: lineas(['efectivo', 150000]), now: at(hoy, '10:00') });
        await anular(z.saleId, lineas(['efectivo', 60000]), at(hoy, '11:00'));
        await ventaDeCajaDePrueba(ctx.db, { studentId: b, typeKey: '3', cortesia: true, now: at(hoy, '12:00') });
        for (const h of ['13:00', '14:00']) await ventaDeCajaDePrueba(ctx.db, { studentId: b, typeKey: '3', conRecibo: true, now: at(hoy, h) });
      }
    };
    await llenar('2026-09-21', '2026-09-22', 1);
    await llenar('2026-09-23', '2026-09-24', 20);
    const con1 = await cuantas('2026-09-22');
    expect(con1).toBeGreaterThan(5); // sí se están contando
    const c = await cuadre('2026-09-24');
    expect([new Set([...todos(c), ...c.noSuman].map((x) => x.saleId)).size, todos(c).length, c.noSuman.length]).toEqual([120, 140, 40]);
    expect(await cuantas('2026-09-24')).toBe(con1);
  });

  it('todo sale de la misma lectura: una venta que entra a la mitad no se cuenta a medias', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Lectura');
    await vender(ana, '3', 60000, at('2026-10-30', '09:00'));
    // La otra transacción tiene la tabla de ventas: la lectura ya leyó la caja y espera ahí. En ese momento entra una cortesía.
    let otra!: Tx;
    const [r] = await conCambioEnMedio<Cuadre>(
      async (tx) => {
        otra = tx;
        await tx.execute(sql`lock table sale in access exclusive mode`);
      },
      [() => cuadreDelDia(ctx.newDb(), gerencia, '2026-10-30', NOW)],
      () => ventaDeCajaDePrueba(otra as unknown as Db, { studentId: ana, typeKey: '3', cortesia: true, now: at('2026-10-30', '09:01') }),
      [],
    );
    expect(r).toMatchObject({ status: 'fulfilled', value: { formas: [{ totalCents: 60000 }, {}, {}], noSuman: [] } });
    expect((await cuadre('2026-10-30')).noSuman).toHaveLength(1);
  });
});

/*
 * La cuenta que no puede fallar: días mezclados al azar (con semilla fija), con ventas repartidas, cortesías, correcciones,
 * cambios, pases a otra alumna y anulaciones con y sin regreso, el mismo día y otros. Se compara contra `cash_movement` leída aparte.
 */
describe('propiedad: cada peso sale una vez', () => {
  const azar = (semilla: number) => () => {
    semilla = (semilla + 0x6d2b79f5) | 0;
    let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const FORMAS: FormaCaja[] = ['efectivo', 'terminal', 'transferencia'];

  it.each([[1, '2026-02'], [2, '2026-03'], [3, '2026-04']])('semilla %i', async (semilla, mes) => {
    const r = azar(semilla);
    const uno = <T,>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
    const repartir = (total: number): LineaCaja[] => {
      const formas = [...FORMAS].sort(() => r() - 0.5).slice(0, 1 + Math.floor(r() * 3));
      const partes = formas.map((method, i) => ({ method, amountCents: i === 0 ? total - (formas.length - 1) * 10000 : 10000 }));
      return partes.filter((p) => p.amountCents > 0);
    };
    const alumnas = [];
    for (let i = 0; i < 4; i++) alumnas.push(await makeStudent(ctx.db, `Azar ${semilla} ${i}`));
    const dias = ['02', '03', '04', '05', '06'].map((d) => `${mes}-${d}`);
    const vivas: string[] = [];
    const hechas = new Set<string>();
    const saca = () => vivas.splice(Math.floor(r() * vivas.length), 1)[0];
    for (const dia of dias) {
      for (let i = 0; i < 14; i++) {
        const now = at(dia, `${String(7 + i).padStart(2, '0')}:00`);
        const que = i < 3 ? 'vender' : uno(['vender', 'cortesia', 'corregir', 'corregir', 'cambiar', 'cambiar', 'anular', 'regresar']);
        if (que === 'vender' || que === 'cortesia' || vivas.length === 0) {
          const [typeKey, cents] = uno([['3', 60000], ['12', 210000]] as const);
          const v = await ventaDeCajaDePrueba(ctx.db, { studentId: uno(alumnas), typeKey, conRecibo: true, now, ...(que === 'cortesia' ? { cortesia: true } : { pagos: repartir(cents) }) });
          if (que !== 'cortesia') vivas.push(v.saleId);
        } else if (que === 'corregir') {
          const saleId = uno(vivas);
          const v = await ventaAbierta(ctx.db, gerencia, saleId, now);
          const pagos = repartir(sumaDe(v.formas));
          if (!v.puede.corregir || mismasLineas(pagos, v.formas)) continue;
          await corregir(saleId, pagos, now);
        } else if (que === 'cambiar') {
          const viejaId = saca();
          const { totalCents } = await ventaAbierta(ctx.db, gerencia, viejaId, now);
          const [typeKey, cents] = totalCents === 60000 ? (['12', 210000] as const) : (['ilimitado', 340000] as const);
          const nueva = await ventaConTraspasoDePrueba(ctx.db, { viejaId, typeKey, diferencia: cents === totalCents ? [] : repartir(cents - totalCents), now, studentId: uno(alumnas) });
          vivas.push(nueva.saleId);
        } else {
          const saleId = saca();
          const d = (await leerDineroDeVenta(ctx.db, saleId))!;
          // Una que viene de un cambio solo se anula regresando (D7).
          const regresa = que === 'regresar' || d.pagos.some((p) => p.method === 'traspaso');
          await anular(saleId, regresa ? (r() < 0.5 ? await regresoRecomendado(ctx.db, saleId) : repartir(d.venta.totalCents)) : null, now);
        }
        hechas.add(que);
      }
    }
    expect([...hechas].sort()).toEqual(['anular', 'cambiar', 'corregir', 'cortesia', 'regresar', 'vender']); // la semilla sí probó de todo

    let restan = 0;
    let aparte = 0;
    for (const dia of dias) {
      const c = await cuadre(dia);
      const enDia = sql`to_char(m.created_at at time zone 'America/Cancun', 'YYYY-MM-DD') = ${dia}`;
      const suyos = (await ctx.db.execute<{ id: string; method: FormaCaja; cents: number; se_cancela: boolean }>(sql`
        select m.id, m.method, m.amount_cents as cents,
          exists (select 1 from cash_movement o where o.payment_id = m.payment_id and o.kind <> m.kind and to_char(o.created_at at time zone 'America/Cancun', 'YYYY-MM-DD') = ${dia}) as se_cancela
        from cash_movement m where ${enDia}`)).rows;
      // Cada movimiento, una vez y en su forma; faltan solo los que ese mismo día se cancelan.
      expect(c.formas.flatMap((f) => f.renglones.map((x) => `${f.method}:${x.movementId}:${x.montoCents}`)).sort()).toEqual(suyos.filter((m) => !m.se_cancela).map((m) => `${m.method}:${m.id}:${m.cents}`).sort());
      // Los renglones suman el total de su forma, y ese total es el de `cash_movement`, también contando los que se cancelan.
      for (const f of c.formas) {
        expect(f.renglones.reduce((s, x) => s + x.montoCents, 0)).toBe(f.totalCents);
        expect(suyos.filter((m) => m.method === f.method).reduce((s, m) => s + m.cents, 0)).toBe(f.totalCents);
      }
      const d = await ventasDelDia(ctx.db, gerencia, { dia }, NOW);
      expect(d.total!.cents).toBe(c.formas.reduce((s, f) => s + f.totalCents, 0));
      expect(d.cuadrado).toMatchObject({ de: todos(c).length });

      // El dinero de otro día: una vez, en la venta que lo recibió ese día, salvo la que ese mismo día se anuló.
      const deAntes = (await ctx.db.execute<{ id: string; cents: number }>(sql`
        select s.id, sum(p.amount_cents)::int as cents from sale s join payment p on p.sale_id = s.id and p.method = 'traspaso' join payment a on a.id = p.from_payment_id join sale v on v.id = a.sale_id
        where to_char(s.created_at at time zone 'America/Cancun', 'YYYY-MM-DD') = ${dia} and to_char(v.created_at at time zone 'America/Cancun', 'YYYY-MM-DD') < ${dia}
          and not (s.void_kind is not distinct from 'anulada' and to_char(s.voided_at at time zone 'America/Cancun', 'YYYY-MM-DD') = ${dia})
        group by s.id`)).rows;
      const conAnticipo = c.noSuman.filter((v) => v.pagoAntesDias.length > 0);
      expect(conAnticipo.map((v) => `${v.saleId}:${v.anticipoCents}`).sort()).toEqual(deAntes.map((v) => `${v.id}:${v.cents}`).sort());
      expect(conAnticipo.flatMap((v) => v.pagoAntesDias).every((x) => x < dia)).toBe(true);
      expect(new Set(c.noSuman.map((v) => v.saleId)).size).toBe(c.noSuman.length);

      // Ninguna venta del día se pierde: si no sale en ningún lado, es que lo suyo ya está en otra de ese mismo día.
      const salen = new Set([...todos(c), ...c.noSuman].map((x) => x.saleId));
      for (const v of d.ventas.filter((x) => !salen.has(x.saleId))) expect([v.anticipoCents > 0, v.formas]).toEqual([true, []]);
      restan += todos(c).filter((x) => x.montoCents < 0).length;
      aparte += conAnticipo.length;
    }
    expect(Math.min(restan, aparte)).toBeGreaterThan(0);
  });
});
