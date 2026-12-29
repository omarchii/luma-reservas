import { randomUUID } from 'node:crypto';
import { asc, eq, like } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, nominaCierre, nominaCierreCoach, nominaCierreRenglon, nominaPago, teamMember } from '@/db/schema';
import type { Equipo } from '@/lib/equipo/acceso';
import { cerrarPeriodo } from '@/lib/nomina/cerrar';
import { cuentaDePeriodo, leerBase, periodoCerrado } from '@/lib/nomina/leer';
import { type ComoSePago, type Forma, type PagoEscrito, corregirPagada, faltaPagar, marcarPagada, marcarTodas, quitarPagada } from '@/lib/nomina/pago';
import type { PeriodoN } from '@/lib/nomina/tipos';
import { at, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { bono, cerrarDePrueba, clase, empezado, escritasEnBitacora, otraCoach, quienCobra, tarifa } from './helpers/nomina';

/* «Pagada» (spec 4c §7; pruebas 15 y 16 de §12, lo del servidor). Lo que cuida la base, en `nomina-esquema`; dos a la vez, en `tests/pg`. */

const Q = (desde: string, hasta: string): PeriodoN => ({ desde, hasta, cada: 'quincena', corto: false });
const ENE1 = Q('2027-01-01', '2027-01-15');
const ENE2 = Q('2027-01-16', '2027-01-31');
const EL16 = at('2027-01-16', '10:00');
const EL17 = at('2027-01-17', '10:00');
const HOY = '2027-01-16';
const TOTAL = 159000;

let db: Db;
let st: Studio;
let e: Equipo;
let cierreId: string;
/** El renglón de la foto de cada una: Gaby $1,590, Beto $1,000.50 y Caro $0. */
let gaby: string;
let beto: string;
let caro: string;
let foto: unknown;

const leerFoto = async () => [await db.select().from(nominaCierre), await db.select().from(nominaCierreCoach).orderBy(asc(nominaCierreCoach.id)), await db.select().from(nominaCierreRenglon).orderBy(asc(nominaCierreRenglon.cierreCoachId), asc(nominaCierreRenglon.lugar))];
const deLaFoto = async (id: string) => Object.fromEntries((await periodoCerrado(db, e, id)).coaches.map((c) => [c.nombre, c.cierreCoachId]));

beforeEach(async () => {
  db = await createTestDb();
  st = await makeStudio(db);
  e = await quienCobra(db);
  await db.update(teamMember).set({ name: 'Gaby' }).where(eq(teamMember.id, st.coachId));
  await empezado(db, { pagarVacias: false });
  await bono(db, st.coachId, '2027-01-10', TOTAL);
  await bono(db, await otraCoach(db, 'Beto'), '2027-01-10', 100050);
  const c = await otraCoach(db, 'Caro');
  await tarifa(db, c, 25000);
  await clase(db, st, '2027-01-05', '08:00', { coachId: c });
  cierreId = await cerrarDePrueba(db, ENE1);
  ({ Gaby: gaby, Beto: beto, Caro: caro } = await deLaFoto(cierreId));
  foto = await leerFoto();
});

const pago = (x: Partial<PagoEscrito> = {}): PagoEscrito => ({ fecha: HOY, como: null, nota: null, ...x });
const marcar = async (x: Partial<PagoEscrito> & { envio?: string; id?: string; now?: Date } = {}) => {
  const { envio = randomUUID(), id = gaby, now = EL16, ...p } = x;
  await marcarPagada(db, e, { envio, cierreCoachId: id, ...pago(p) }, now);
  return envio;
};
const corregir = async (vio: string, x: Partial<PagoEscrito> & { envio?: string; id?: string; now?: Date } = {}) => {
  const { envio = randomUUID(), id = gaby, now = EL17, ...p } = x;
  await corregirPagada(db, e, { envio, cierreCoachId: id, vio, ...pago(p) }, now);
  return envio;
};
const quitar = (vio: string, id = gaby) => quitarPagada(db, e, { cierreCoachId: id, vio }, EL17);
const todas = async (coaches: { cierreCoachId: string; forma: Forma | null }[], x: { envio?: string; fecha?: string; cierreId?: string; now?: Date } = {}) => {
  const { envio = randomUUID(), now = EL16, ...r } = x;
  await marcarTodas(db, e, { envio, cierreId, fecha: HOY, coaches, ...r }, now);
  return envio;
};
const dos = (a: Forma, x: number, b: Forma, y: number): ComoSePago => ({ reparto: [{ forma: a, cents: x }, { forma: b, cents: y }] });
/** Lo que se lee por `periodoCerrado`. */
const leido = async (id = gaby) => (await periodoCerrado(db, e, cierreId)).coaches.find((c) => c.cierreCoachId === id)!.pago;
const filas = () => db.select().from(nominaPago).orderBy(asc(nominaPago.cierreCoachId));
const bitacora = async () => (await db.select().from(auditLog).where(like(auditLog.action, 'nomina.%')).orderBy(asc(auditLog.createdAt))).map((b) => [b.action, b.entityId, b.summary]);
const falla = (p: Promise<unknown>, codigo: string) => expect(p).rejects.toMatchObject({ codigo });
/** Lo que se rechaza no escribe nada, ni en la bitácora. */
const sinEscribir = async (fn: () => Promise<void>) => {
  const antes = [await filas(), await bitacora()];
  await fn();
  expect([await filas(), await bitacora()]).toEqual(antes);
};
const VACIO = { transferenciaCents: null, efectivoCents: null, otroCents: null, nota: null, por: 'Ana', corregidaPor: null };

describe('marcar a una', () => {
  it('solo con la fecha: hoy, o cualquiera de antes, también de antes del periodo', async () => {
    for (const fecha of [HOY, '2027-01-15', '2026-11-03', '2024-02-29']) {
      const envio = await marcar({ fecha });
      expect(await leido()).toEqual({ ...VACIO, envio, fecha });
      await quitar(envio);
    }
    expect(await leerFoto()).toEqual(foto);
  });

  it('con cada forma sola, que lleva el total, y con cada par de formas en los dos órdenes', async () => {
    const col = { transferencia: 'transferenciaCents', efectivo: 'efectivoCents', otro: 'otroCents' } as const;
    const formas = Object.keys(col) as Forma[];
    for (const forma of formas) {
      const envio = await marcar({ como: { forma } });
      expect(await leido()).toEqual({ ...VACIO, envio, fecha: HOY, [col[forma]]: TOTAL });
      await quitar(envio);
    }
    for (const a of formas) {
      for (const b of formas.filter((x) => x !== a)) {
        const envio = await marcar({ como: dos(a, 100001, b, 58999) });
        expect(await leido()).toEqual({ ...VACIO, envio, fecha: HOY, [col[a]]: 100001, [col[b]]: 58999 });
        await quitar(envio);
      }
    }
  });

  it('la nota: con forma y sin ella, sin espacios a los lados, de 140 letras; una de puros espacios es sin nota', async () => {
    const larga = '😀'.repeat(140);
    for (const [nota, queda] of [['  Va completo ', 'Va completo'], [larga, larga], ['   ', null], ['', null], ['\u200b \n', null]] as const) {
      for (const como of [null, { forma: 'otro' }] as const) {
        const envio = await marcar({ nota, como });
        expect((await leido())?.nota).toBe(queda);
        await quitar(envio);
      }
    }
    await sinEscribir(() => falla(marcar({ nota: 'x'.repeat(141) }), 'DATOS'));
  });

  it('guarda quién y cuándo, y el total de la foto', async () => {
    const envio = await marcar({ id: beto });
    expect(await filas()).toEqual([expect.objectContaining({ cierreCoachId: beto, totalCents: 100050, envio, por: 'Ana', porId: e.id, createdAt: EL16, corregidaPor: null, corregidaPorId: null, corregidaAt: null })]);
  });

  it('un reparto que no suma exacto no se guarda', async () => {
    await sinEscribir(async () => {
      for (const y of [58999, 59001, 1]) await falla(marcar({ como: dos('transferencia', 100000, 'efectivo', y) }), 'NO_SUMA');
    });
  });

  it('una parte en cero, negativa o con fracción, la misma forma dos veces, tres formas, una sola en el reparto o una cantidad donde no va', async () => {
    const parte = (forma: string, cents: number) => ({ forma, cents });
    const malos: unknown[] = [
      dos('transferencia', TOTAL, 'efectivo', 0), dos('transferencia', TOTAL + 1, 'efectivo', -1), dos('transferencia', 100000.5, 'efectivo', 58999.5), dos('efectivo', 100000, 'efectivo', 59000),
      { reparto: [parte('transferencia', 100000), parte('efectivo', 58000), parte('otro', 1000)] }, { reparto: [parte('transferencia', TOTAL)] }, { reparto: [] },
      { reparto: [parte('transferencia', 100000), parte('tarjeta', 59000)] }, { forma: 'tarjeta' }, { forma: 'efectivo', cents: 100 }, { forma: 'efectivo', reparto: dos('transferencia', 1, 'otro', 2) }, {}, undefined, 'efectivo',
    ];
    await sinEscribir(async () => {
      for (const como of malos) await falla(marcarPagada(db, e, { envio: randomUUID(), cierreCoachId: gaby, fecha: HOY, nota: null, como: como as ComoSePago }, EL16), 'DATOS');
    });
  });

  it('una fecha futura, con el día de Cancún, o que no existe', async () => {
    const casiMedianoche = at(HOY, '23:59');
    await sinEscribir(async () => {
      await falla(marcar({ fecha: '2027-01-17', now: casiMedianoche }), 'FECHA_FUTURA');
      for (const fecha of ['2027-02-30', '', 'hoy']) await falla(marcar({ fecha }), 'DATOS');
    });
    await marcar({ fecha: '2027-01-17', now: at('2027-01-17', '00:00') });
  });

  it('un total de $0, una de un periodo abierto o que no existe, y un id que no lo es', async () => {
    await sinEscribir(async () => {
      for (const como of [null, { forma: 'efectivo' }] as const) await falla(marcar({ id: caro, como }), 'TOTAL_CERO');
      // Un periodo abierto no tiene foto que marcar: ni con el id de la coach ni con el del cierre.
      for (const id of [randomUUID(), st.coachId, cierreId]) await falla(marcar({ id }), 'NO_EXISTE');
      await falla(marcar({ id: 'x' }), 'DATOS');
      await falla(marcar({ envio: 'x' }), 'DATOS');
    });
  });

  it('un doble toque guarda una vez y deja un renglón, también si ya es otro día', async () => {
    const x = { como: dos('transferencia', 100000, 'efectivo', 59000), nota: 'Va completo' };
    const envio = await marcar(x);
    await sinEscribir(async () => {
      await marcar({ ...x, envio, now: EL17 });
      await marcar({ ...x, envio: envio.toUpperCase(), nota: ' Va completo ' });
    });
    expect(await bitacora()).toHaveLength(1);
  });

  it('el mismo envío con otros datos, o una ya marcada por alguien más, es que cambió', async () => {
    const envio = await marcar({ como: { forma: 'efectivo' } });
    await sinEscribir(async () => {
      await falla(marcar({ envio, como: { forma: 'otro' } }), 'CAMBIO');
      await falla(marcar({ envio, como: { forma: 'efectivo' }, fecha: '2027-01-15' }), 'CAMBIO');
      await falla(marcar({ envio, como: { forma: 'efectivo' }, nota: 'x' }), 'CAMBIO');
      await falla(marcar({ como: { forma: 'efectivo' } }), 'CAMBIO');
    });
  });
});

describe('marcar todas', () => {
  it('cada coach con su forma o sin ella; la de $0 no entra', async () => {
    const envio = await todas([{ cierreCoachId: gaby, forma: 'transferencia' }, { cierreCoachId: beto, forma: null }], { fecha: '2027-01-15' });
    expect(await leido(gaby)).toEqual({ ...VACIO, envio, fecha: '2027-01-15', transferenciaCents: TOTAL });
    expect(await leido(beto)).toEqual({ ...VACIO, envio, fecha: '2027-01-15' });
    expect(await leido(caro)).toBeNull();
    expect(await bitacora()).toEqual([
      ['nomina.pagada', beto, 'Marcó pagado lo de Beto del 1 al 15 de enero, $1,000.50: el 15 de enero de 2027, sin forma'],
      ['nomina.pagada', gaby, 'Marcó pagado lo de Gaby del 1 al 15 de enero, $1,590: el 15 de enero de 2027, Transferencia $1,590'],
    ]);
    expect(await leerFoto()).toEqual(foto);
  });

  it('la bitácora se escribe de una vez, con un renglón por coach y en orden', async () => {
    const coaches = [{ cierreCoachId: gaby, forma: null }, { cierreCoachId: beto, forma: null }];
    expect(await escritasEnBitacora(db, (vista) => marcarTodas(vista, e, { envio: randomUUID(), cierreId, fecha: HOY, coaches }, EL16))).toBe(1);
    expect((await bitacora()).map(([, de]) => de)).toEqual([beto, gaby]);
  });

  it('solo las que faltan: con una ya marcada, la lista es sin ella', async () => {
    const antes = await marcar();
    await todas([{ cierreCoachId: beto, forma: 'efectivo' }]);
    expect([(await leido(gaby))?.envio, (await leido(beto))?.efectivoCents]).toEqual([antes, 100050]);
  });

  it('si la lista ya no es la que falta, ninguna', async () => {
    const [g, b] = [{ cierreCoachId: gaby, forma: 'efectivo' }, { cierreCoachId: beto, forma: null }] as const;
    await sinEscribir(async () => {
      // Le falta una, le sobra la de $0 o trae una que no es de ahí.
      await falla(todas([b]), 'CAMBIO');
      await falla(todas([g, b, { cierreCoachId: caro, forma: null }]), 'CAMBIO');
      await falla(todas([g, { cierreCoachId: randomUUID(), forma: null }]), 'CAMBIO');
      await falla(todas([{ cierreCoachId: randomUUID(), forma: null }]), 'CAMBIO');
    });
    // Alguien marcó a Gaby mientras se veía la lista de las dos.
    const envio = await marcar();
    await sinEscribir(() => falla(todas([g, b]), 'CAMBIO'));
    // Y a la que le quitaron la seña mientras se veía la lista de una.
    await quitar(envio);
    await sinEscribir(() => falla(todas([b]), 'CAMBIO'));
  });

  it('un reparto, una nota, una coach dos veces, una lista vacía, una forma que no es o una fecha futura', async () => {
    const mal = (coaches: unknown, x: object = {}) => marcarTodas(db, e, { envio: randomUUID(), cierreId, fecha: HOY, coaches: coaches as { cierreCoachId: string; forma: Forma | null }[], ...x }, EL16);
    const [g, b] = [{ cierreCoachId: gaby, forma: null }, { cierreCoachId: beto, forma: null }];
    await sinEscribir(async () => {
      for (const coaches of [
        [{ ...g, nota: 'x' }, b], [{ ...g, reparto: [] }, b], [{ ...g, como: dos('otro', 100000, 'efectivo', 59000) }, b], [{ cierreCoachId: gaby }, b], [{ ...g, forma: 'tarjeta' }, b], [g, b, g], [],
      ]) await falla(mal(coaches), 'DATOS');
      await falla(mal([g, b], { nota: 'x' }), 'DATOS');
      await falla(mal([g, b], { fecha: '2027-02-30' }), 'DATOS');
      await falla(mal([g, b], { fecha: '2027-01-17' }), 'FECHA_FUTURA');
      await falla(mal([g, b], { cierreId: randomUUID() }), 'NO_EXISTE');
    });
  });

  it('un doble toque guarda una vez; el mismo envío ya con otra cosa, no', async () => {
    const lista = [{ cierreCoachId: gaby, forma: 'otro' as const }, { cierreCoachId: beto, forma: null }];
    const envio = await todas(lista);
    await sinEscribir(async () => {
      await todas(lista, { envio, now: EL17 });
      await todas(lista.toReversed(), { envio });
      await falla(todas([lista[0], { cierreCoachId: beto, forma: 'efectivo' }], { envio }), 'CAMBIO');
      await falla(todas(lista, { envio, fecha: '2027-01-15' }), 'CAMBIO');
      await falla(todas(lista), 'CAMBIO');
    });
    expect(await bitacora()).toHaveLength(2);
    // Le quitaron la seña a una: el envío de antes no la vuelve a marcar.
    await quitar(envio);
    await sinEscribir(() => falla(todas(lista, { envio }), 'CAMBIO'));
  });
});

describe('corregir', () => {
  it('la fecha, la forma, el reparto y la nota, con quién la marcó y quién la corrigió', async () => {
    const uno = await marcar({ como: { forma: 'transferencia' }, nota: 'Va completo' });
    e = await quienCobra(db, 'editar', 'Sofi');
    const dosE = await corregir(uno, { fecha: '2027-01-15', como: dos('otro', 1, 'efectivo', 158999), nota: 'En dos partes' });
    expect(await leido()).toEqual({ envio: dosE, fecha: '2027-01-15', transferenciaCents: null, efectivoCents: 158999, otroCents: 1, nota: 'En dos partes', por: 'Ana', corregidaPor: 'Sofi' });
    expect((await filas())[0]).toMatchObject({ createdAt: EL16, corregidaPorId: e.id, corregidaAt: EL17, totalCents: TOTAL });
    // Y se le puede quitar todo menos la fecha.
    const tres = await corregir(dosE);
    expect(await leido()).toEqual({ ...VACIO, envio: tres, fecha: HOY, corregidaPor: 'Sofi' });
    expect((await bitacora()).slice(1)).toEqual([
      ['nomina.pagada_corregir', gaby, 'Corrigió el pago de Gaby del 1 al 15 de enero, $1,590. Decía: el 16 de enero de 2027, Transferencia $1,590, «Va completo». Ahora: el 15 de enero de 2027, Efectivo $1,589.99 y Otro $0.01, «En dos partes»'],
      ['nomina.pagada_corregir', gaby, 'Corrigió el pago de Gaby del 1 al 15 de enero, $1,590. Decía: el 15 de enero de 2027, Efectivo $1,589.99 y Otro $0.01, «En dos partes». Ahora: el 16 de enero de 2027, sin forma'],
    ]);
    expect(await leerFoto()).toEqual(foto);
  });

  it('sin cambiar nada no escribe; un doble toque, una sola vez', async () => {
    const x = { como: dos('transferencia', 100000, 'efectivo', 59000), nota: 'Va' };
    const vio = await marcar(x);
    await sinEscribir(async () => {
      await corregir(vio, x);
      await corregir(vio, { como: dos('efectivo', 59000, 'transferencia', 100000), nota: ' Va ' });
    });
    const envio = await corregir(vio, { nota: 'Otra' });
    await sinEscribir(async () => {
      await corregir(vio, { envio, nota: 'Otra' });
      await falla(corregir(vio, { envio, nota: 'Una más' }), 'CAMBIO');
    });
  });

  it('una que cambió, que ya no está marcada o con el envío que se veía', async () => {
    const vio = await marcar();
    await sinEscribir(() => falla(corregir(vio, { envio: vio, nota: 'x' }), 'CAMBIO'));
    const otra = await corregir(vio, { nota: 'Primera' });
    await sinEscribir(() => falla(corregir(vio, { nota: 'Segunda' }), 'CAMBIO'));
    await quitar(otra);
    await sinEscribir(async () => {
      await falla(corregir(otra, { nota: 'Tarde' }), 'CAMBIO');
      await falla(corregir(otra, { id: randomUUID() }), 'NO_EXISTE');
    });
    // Quitada y vuelta a marcar igual: ya es otro pago.
    await marcar({ nota: 'Primera' });
    await sinEscribir(() => falla(corregir(otra, { nota: 'Tarde' }), 'CAMBIO'));
  });

  it('se rechaza lo mismo que al marcar', async () => {
    const vio = await marcar({ como: { forma: 'efectivo' } });
    await sinEscribir(async () => {
      await falla(corregir(vio, { como: dos('transferencia', 100000, 'efectivo', 58999) }), 'NO_SUMA');
      await falla(corregir(vio, { fecha: '2027-01-18' }), 'FECHA_FUTURA');
      for (const x of [{ como: dos('transferencia', TOTAL, 'efectivo', 0) }, { como: dos('otro', 1, 'otro', 158999) }, { nota: 'x'.repeat(141) }, { fecha: '2027-02-30' }]) await falla(corregir(vio, x), 'DATOS');
      await falla(corregir('x'), 'DATOS');
    });
  });
});

describe('quitar', () => {
  it('borra todo junto; volver a marcar empieza vacía, y la bitácora guarda lo que decía', async () => {
    const vio = await marcar({ como: dos('transferencia', 100000, 'efectivo', 59000), nota: 'Va completo' });
    await quitar(vio);
    expect(await filas()).toEqual([]);
    const envio = await marcar({ now: EL17 });
    expect(await leido()).toEqual({ ...VACIO, envio, fecha: HOY });
    expect((await bitacora()).map((b) => [b[0], b[2]])).toEqual([
      ['nomina.pagada', 'Marcó pagado lo de Gaby del 1 al 15 de enero, $1,590: el 16 de enero de 2027, Transferencia $1,000 y Efectivo $590, «Va completo»'],
      ['nomina.pagada_quitar', 'Le quitó «Pagada» a lo de Gaby del 1 al 15 de enero, $1,590. Decía: el 16 de enero de 2027, Transferencia $1,000 y Efectivo $590, «Va completo»'],
      ['nomina.pagada', 'Marcó pagado lo de Gaby del 1 al 15 de enero, $1,590: el 16 de enero de 2027, sin forma'],
    ]);
    expect(await leerFoto()).toEqual(foto);
  });

  it('una que ya no está cuenta como hecha; una que cambió, no', async () => {
    const vio = await marcar();
    const otra = await marcar({ id: beto });
    await quitar(vio);
    await sinEscribir(() => quitar(vio));
    const nueva = await marcar();
    await sinEscribir(async () => {
      await falla(quitar(vio), 'CAMBIO');
      await falla(quitar('x'), 'DATOS');
    });
    await quitar(await corregir(nueva, { nota: 'Va' }));
    expect((await filas()).map((f) => f.envio)).toEqual([otra]);
  });
});

describe('lo que falta pagar', () => {
  it('un periodo tras otro, por fecha, con lo de más de $0 que no se ha marcado, por nombre', async () => {
    await bono(db, st.coachId, '2027-01-20', 5000);
    const dosId = await cerrarDePrueba(db, ENE2);
    const { Gaby: gaby2 } = await deLaFoto(dosId);
    e = await quienCobra(db, 'ver');
    const primero = { cierreId, periodo: ENE1, coaches: [{ cierreCoachId: beto, nombre: 'Beto', totalCents: 100050 }, { cierreCoachId: gaby, nombre: 'Gaby', totalCents: TOTAL }] };
    const segundo = { cierreId: dosId, periodo: ENE2, coaches: [{ cierreCoachId: gaby2, nombre: 'Gaby', totalCents: 5000 }] };
    expect(await faltaPagar(db, e)).toEqual([primero, segundo]);

    const ver = e;
    e = await quienCobra(db);
    const envio = await marcar();
    expect(await faltaPagar(db, ver)).toEqual([{ ...primero, coaches: [primero.coaches[0]] }, segundo]);
    await marcar({ id: beto });
    expect(await faltaPagar(db, ver)).toEqual([segundo]);
    await marcar({ id: gaby2 });
    expect(await faltaPagar(db, ver)).toEqual([]);
    await quitar(envio);
    expect(await faltaPagar(db, ver)).toEqual([{ ...primero, coaches: [primero.coaches[1]] }]);
  });

  it('con el nombre de la foto, aunque ya haya salido del equipo', async () => {
    await db.update(teamMember).set({ name: 'Otro nombre', removedAt: EL16 }).where(eq(teamMember.id, st.coachId));
    expect((await faltaPagar(db, e))[0].coaches[1]).toMatchObject({ cierreCoachId: gaby, nombre: 'Gaby' });
    await marcar();
    expect((await bitacora())[0][2]).toMatch(/^Marcó pagado lo de Gaby /);
  });
});

it('un periodo cerrado con `cerrarPeriodo` se marca y se lee igual', async () => {
  await bono(db, st.coachId, '2027-01-20', 5000);
  const now = at('2027-02-01', '10:00');
  const cuenta = await cuentaDePeriodo(db, await leerBase(db), ENE2, now);
  const vio = Object.fromEntries(cuenta.coaches.map((c) => [c.coachId, c.totalCents]));
  const r = await cerrarPeriodo(db, e, { id: randomUUID(), periodo: ENE2, vio }, now);
  if (r.estado !== 'cerrado') throw new Error(JSON.stringify(r));
  const [{ cierreCoachId }] = (await faltaPagar(db, e))[1].coaches;
  const envio = await marcar({ id: cierreCoachId, como: { forma: 'efectivo' }, fecha: '2027-02-01', now });
  const c = await periodoCerrado(db, e, r.cierreId);
  expect(c.coaches.filter((x) => x.pago)).toMatchObject([{ nombre: 'Gaby', totalCents: 5000, pago: { ...VACIO, envio, fecha: '2027-02-01', efectivoCents: 5000 } }]);
});

it('sin permiso no se lee ni se escribe; con «ver», solo se lee', async () => {
  const vio = await marcar();
  const b = beto;
  for (const que of ['nada', 'ver'] as const) {
    e = await quienCobra(db, que);
    await sinEscribir(async () => {
      const no = (p: Promise<unknown>) => expect(p).rejects.toThrow(/permiso/i);
      await no(marcar({ id: b }));
      await no(todas([{ cierreCoachId: b, forma: null }]));
      await no(corregir(vio, { nota: 'x' }));
      await no(quitar(vio));
      if (que === 'nada') await no(faltaPagar(db, e));
    });
  }
  expect(await faltaPagar(db, e)).toHaveLength(1);
});
