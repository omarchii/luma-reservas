import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { packageType } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { igualParaClase } from '@/lib/alumna/sin-clases';
import { grantPackage } from '@/lib/booking/packages';
import { addDays, studioDate } from '@/lib/booking/time';
import { VENTANA_TOPES_MS } from '@/lib/compra/estado';
import { desdeDe, opcionParaTipo, paquetesParaComprar, precioDesde, ultimoParaRepetir } from '@/lib/compra/opciones';
import { comprasUltimaHora, rechazosUltimaHora } from '@/lib/compra/topes';
import { SISTEMA, alumna, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { compraDePrueba, tipoDe } from './helpers/compra';
import { createTestDb } from './helpers/db';
import { intentoDePrueba } from './helpers/dinero-filas';

// «Cobrar en línea» lo prueba G3 (`cobrarEnLineaActivo`); aquí solo se prende o se apaga.
const estado = vi.hoisted(() => ({ cobros: true }));
vi.mock('@/lib/compra/encender', () => ({ cobrarEnLineaActivo: async () => estado.cobros }));

const MIN = 60_000;
let db: Db;
let studio: Studio;
let ana: string;
let now: Date;
let dia: string;
beforeEach(async () => {
  estado.cobros = true;
  db = await createTestDb();
  studio = await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  now = new Date();
  dia = addDays(studioDate(now), 2);
});

const ocultar = (key: string) => db.update(packageType).set({ visible: false }).where(eq(packageType.key, key));

describe('paquetesParaComprar: lo que vende Paquetes, sin la muestra (spec 3b §2; decisión 1)', () => {
  it('en el orden de Paquetes, con su precio de hoy, sin clase y sin fila', async () => {
    const r = await paquetesParaComprar(db, ana, {}, now);
    expect(r.map((o) => o.name)).toEqual(['12 clases', '3 clases', 'Ilimitado']);
    expect(r[0]).toEqual({ typeId: (await tipoDe(db, '12')).id, name: '12 clases', classes: 12, validityDays: 30, priceCents: 210000, sirveParaClase: null, empiezaEnFila: false });
    expect(r[2].classes).toBeNull();
  });

  it('la muestra no sale aunque se vea en Paquetes', async () => {
    const muestra = await tipoDe(db, 'muestra');
    const r = await paquetesParaComprar(db, ana, {}, now);
    expect(r.some((o) => o.typeId === muestra.id)).toBe(false);
  });

  it('con «Cobrar en línea» apagado no ofrece nada', async () => {
    estado.cobros = false;
    expect(await paquetesParaComprar(db, ana, {}, now)).toEqual([]);
  });

  it('un tipo que no se ve en Paquetes no se ofrece', async () => {
    await ocultar('3');
    expect((await paquetesParaComprar(db, ana, {}, now)).map((o) => o.name)).toEqual(['12 clases', 'Ilimitado']);
  });

  it('sin paquetes, cada uno le sirve para su clase', async () => {
    const cls = await makeClass(db, studio, dia, '18:00');
    const r = await paquetesParaComprar(db, ana, { classId: cls }, now);
    expect(r.map((o) => o.sirveParaClase)).toEqual([true, true, true]);
  });

  // Spec 3b §2: «Ilimitado ya usado ese día»: el nuevo espera en fila detrás y tampoco sirve para otra clase de ese día.
  it('con su Ilimitado ya usado ese día, ninguno sirve para otra clase de ese día y todos esperan en fila', async () => {
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'ilimitado' }, now);
    const manana = await makeClass(db, studio, dia, '08:00');
    const tarde = await makeClass(db, studio, dia, '18:00');
    await book(db, alumna(ana), { studentId: ana, classId: manana }, now);
    const r = await paquetesParaComprar(db, ana, { classId: tarde }, now);
    expect(r.map((o) => [o.sirveParaClase, o.empiezaEnFila])).toEqual([
      [false, true],
      [false, true],
      [false, true],
    ]);
  });

  it('una clase que no existe, o un id que no es uuid, se lee como sin clase', async () => {
    for (const classId of ['00000000-0000-4000-8000-000000000000', 'no-es-uuid']) {
      const r = await paquetesParaComprar(db, ana, { classId }, now);
      expect(r.every((o) => o.sirveParaClase === null)).toBe(true);
    }
  });
});

describe('ultimoParaRepetir: «Comprar otro igual» (spec 3b §2, regla 15)', () => {
  it('sin paquetes: null', async () => {
    expect(await ultimoParaRepetir(db, ana, now)).toBeNull();
  });

  it('el último que recibió, de cualquier origen, menos la muestra, con el precio de hoy', async () => {
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, new Date(now.getTime() - 10 * MIN));
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, now);
    await db.update(packageType).set({ priceCents: 65000 }).where(eq(packageType.key, '3'));
    expect(await ultimoParaRepetir(db, ana, now)).toMatchObject({ name: '3 clases', priceCents: 65000, sirveParaClase: null });
  });

  it('solo la muestra: null', async () => {
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, now);
    expect(await ultimoParaRepetir(db, ana, now)).toBeNull();
  });

  it('si ese tipo ya no se vende, null (el botón no sale)', async () => {
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, now);
    await ocultar('3');
    expect(await ultimoParaRepetir(db, ana, now)).toBeNull();
  });

  it('con «Cobrar en línea» apagado, null', async () => {
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, now);
    estado.cobros = false;
    expect(await ultimoParaRepetir(db, ana, now)).toBeNull();
  });

  it('el de otra alumna no cuenta', async () => {
    const bea = await makeStudent(db, 'Bea');
    await grantPackage(db, SISTEMA, { studentId: bea, typeKey: '3' }, now);
    expect(await ultimoParaRepetir(db, ana, now)).toBeNull();
  });

  // Revisión de K1, hallazgo 3: con paquetes de las dos, el más nuevo de otra alumna no cambia el suyo.
  it('el paquete más nuevo de otra alumna no le cambia el suyo', async () => {
    const bea = await makeStudent(db, 'Bea');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, new Date(now.getTime() - 10 * MIN));
    await grantPackage(db, SISTEMA, { studentId: bea, typeKey: '12' }, now);
    expect(await ultimoParaRepetir(db, ana, now)).toMatchObject({ name: '3 clases' });
  });
});

describe('igualParaClase: el de «Comprar otro igual», medido contra la clase que tocó (N3)', () => {
  it('el último que recibió, con el precio de hoy y si le sirve para esa clase', async () => {
    const cls = await makeClass(db, studio, dia, '18:00');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, now);
    await db.update(packageType).set({ priceCents: 65000 }).where(eq(packageType.key, '3'));
    expect(await igualParaClase(db, ana, cls, now)).toMatchObject({ typeId: (await tipoDe(db, '3')).id, classes: 3, priceCents: 65000, sirveParaClase: true });
  });
  it('con su Ilimitado ya usado ese día, otro igual no le sirve para esa clase', async () => {
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'ilimitado' }, now);
    await book(db, alumna(ana), { studentId: ana, classId: await makeClass(db, studio, dia, '08:00') }, now);
    expect(await igualParaClase(db, ana, await makeClass(db, studio, dia, '18:00'), now)).toMatchObject({ classes: null, sirveParaClase: false });
  });
  it('sin paquetes, si ya no se vende o con «Cobrar en línea» apagado: null', async () => {
    const cls = await makeClass(db, studio, dia, '18:00');
    expect(await igualParaClase(db, ana, cls, now)).toBeNull();
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, now);
    estado.cobros = false;
    expect(await igualParaClase(db, ana, cls, now)).toBeNull();
    estado.cobros = true;
    await ocultar('3');
    expect(await igualParaClase(db, ana, cls, now)).toBeNull();
  });
});

describe('precioDesde: «Desde $1,450» de la tarjeta del horario (N4)', () => {
  it('el mismo que da lo que puede comprar, sin leer nada de la alumna: una sola consulta', async () => {
    const consultas = vi.spyOn(db, 'select');
    const r = await precioDesde(db);
    expect(consultas).toHaveBeenCalledTimes(1);
    consultas.mockRestore();
    expect(r).toBe(desdeDe(await paquetesParaComprar(db, ana, {}, now)));
    expect(r).toBe((await tipoDe(db, '3')).priceCents);
  });
  it('ni los ocultos ni la clase suelta cuentan; sin paquetes que vender, null', async () => {
    await db.update(packageType).set({ classes: 1 }).where(eq(packageType.key, '3'));
    expect(await precioDesde(db)).toBe((await tipoDe(db, '12')).priceCents);
    for (const k of ['12', 'ilimitado']) await ocultar(k);
    expect(await precioDesde(db)).toBeNull();
  });
});

describe('opcionParaTipo: uno solo, para empezar la compra (K2)', () => {
  it('la muestra, un tipo oculto o uno que no existe: null', async () => {
    expect(await opcionParaTipo(db, ana, (await tipoDe(db, 'muestra')).id, {}, now)).toBeNull();
    await ocultar('3');
    expect(await opcionParaTipo(db, ana, (await tipoDe(db, '3')).id, {}, now)).toBeNull();
    expect(await opcionParaTipo(db, ana, '00000000-0000-4000-8000-000000000000', {}, now)).toBeNull();
    expect(await opcionParaTipo(db, ana, 'no-es-uuid', {}, now)).toBeNull();
  });

  it('no mira «Cobrar en línea»: eso lo revisa quien empieza la compra', async () => {
    estado.cobros = false;
    expect(await opcionParaTipo(db, ana, (await tipoDe(db, '12')).id, {}, now)).toMatchObject({ name: '12 clases', priceCents: 210000 });
  });

  it('con clase, dice si le sirve, igual que paquetesParaComprar', async () => {
    const cls = await makeClass(db, studio, dia, '18:00');
    expect(await opcionParaTipo(db, ana, (await tipoDe(db, '3')).id, { classId: cls }, now)).toMatchObject({ sirveParaClase: true, empiezaEnFila: false });
  });
});

describe('topes de la última hora, con filas que llevan su hora (spec 3b §11.7)', () => {
  it('rechazos: solo los suyos y solo los de la última hora', async () => {
    const bea = await makeStudent(db, 'Bea');
    const suya = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: { referencia: 'ch_ana' } });
    const otra = await compraDePrueba(db, { studentId: bea, typeKey: '12', now, pendiente: { referencia: 'ch_bea' } });
    await intentoDePrueba(db, { paymentId: suya.paymentId, studentId: ana, createdAt: new Date(now.getTime() - 61 * MIN) });
    await intentoDePrueba(db, { paymentId: suya.paymentId, studentId: ana, createdAt: new Date(now.getTime() - 59 * MIN) });
    await intentoDePrueba(db, { paymentId: suya.paymentId, studentId: ana, createdAt: now });
    await intentoDePrueba(db, { paymentId: otra.paymentId, studentId: bea, createdAt: now });
    expect(await rechazosUltimaHora(db, ana, now)).toBe(2);
  });

  it('compras: sus ventas en línea creadas en la última hora, en el estado que estén', async () => {
    const bea = await makeStudent(db, 'Bea');
    await compraDePrueba(db, { studentId: ana, typeKey: '12', now: new Date(now.getTime() - 61 * MIN), status: 'vencida' });
    await compraDePrueba(db, { studentId: ana, typeKey: '12', now: new Date(now.getTime() - 30 * MIN), status: 'cancelada' });
    await compraDePrueba(db, { studentId: ana, typeKey: '3', now });
    await compraDePrueba(db, { studentId: bea, typeKey: '3', now });
    expect(await comprasUltimaHora(db, ana, now)).toBe(2);
  });

  // El mismo corte que el quinto rechazo de N1 (`created_at > now − VENTANA_TOPES_MS`, estricto): lo de hace justo una hora
  // ya no cuenta; un milisegundo después, sí.
  it('el borde: justo una hora no cuenta, un milisegundo menos sí', async () => {
    expect(VENTANA_TOPES_MS).toBe(60 * MIN);
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now: new Date(now.getTime() - VENTANA_TOPES_MS) });
    await intentoDePrueba(db, { paymentId: c.paymentId, studentId: ana, createdAt: new Date(now.getTime() - VENTANA_TOPES_MS) });
    expect([await rechazosUltimaHora(db, ana, now), await comprasUltimaHora(db, ana, now)]).toEqual([0, 0]);
    const d = await compraDePrueba(db, { studentId: ana, typeKey: '12', now: new Date(now.getTime() - VENTANA_TOPES_MS + 1), status: 'cancelada' });
    await intentoDePrueba(db, { paymentId: d.paymentId, studentId: ana, createdAt: new Date(now.getTime() - VENTANA_TOPES_MS + 1) });
    expect([await rechazosUltimaHora(db, ana, now), await comprasUltimaHora(db, ana, now)]).toEqual([1, 1]);
  });
});
