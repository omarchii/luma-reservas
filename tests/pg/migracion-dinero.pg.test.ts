import { randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';
import { eq, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, createDb, type Db, type Tx } from '@/db';
import { cashCut, cashCutLine, cashMovement, folioCounter, gatewayEvent, payment, receipt, refund, sale, saleLine } from '@/db/schema';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import {
  FLECHAS_AVISO,
  FLECHAS_PAGO,
  FLECHAS_RECIBO,
  FLECHAS_REEMBOLSO,
  FLECHAS_VENTA,
  puedePasar,
  type EstadoPago,
  type EstadoRecibo,
  type EstadoReembolso,
  type EstadoVenta,
  type Flechas,
  type ResultadoDeAviso,
} from '@/lib/dinero/estados';
import { formatoFolio } from '@/lib/dinero/folio';
import { ivaDe } from '@/lib/dinero/iva';
import { reciboSnapshotSchema } from '@/lib/dinero/recibo-esquema';
import { fullAddress, splitAddress, type Address } from '@/lib/settings/address';
import { makeStudent, makeStudio } from '../helpers/booking';
import { AHORA, intento, mensajeDe, pagoDePrueba, reembolsoDePrueba, tipoId, ventaDePrueba } from '../helpers/dinero-filas';
import { CARPETA_MIGRACIONES, carpetaAntesDe, carpetaHastaCon, migracionesDelDiario } from '../helpers/migraciones';
import { startRealPostgres } from './helpers';

/*
 * La migración del dinero sobre datos del 2 (spec §16 y §18), con Postgres real. Cada base nace con las migraciones de
 * antes (`carpetaAntesDe('dinero-base')`), se le cargan ventas del 2 con SQL (las tablas de Drizzle ya traen columnas
 * nuevas) y luego corre la carpeta de verdad. Al final, las flechas que deja la base contra src/lib/dinero/estados.ts.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let antes: string;
let ana: string;
let tipo: string;
const carpetas: string[] = [];
const abiertas: Db[] = [];

beforeAll(async () => {
  ctx = await startRealPostgres();
  antes = carpetaAntesDe('dinero-base');
  carpetas.push(antes);
  await makeStudio(ctx.db);
  ana = await makeStudent(ctx.db, 'Ana');
  tipo = await tipoId(ctx.db, '12');
});
afterAll(async () => {
  await Promise.allSettled(abiertas.map((d) => closeDb(d)));
  await ctx?.stop();
  for (const c of carpetas) rmSync(c, { recursive: true, force: true });
});

async function baseCon(nombre: string, carpeta: string): Promise<Db> {
  await ctx.db.execute(sql.raw(`create database "${nombre}"`));
  const db = createDb(ctx.url.replace(/\/luma$/, `/${nombre}`));
  abiertas.push(db);
  await migrate(db, { migrationsFolder: carpeta });
  return db;
}
const existe = async (db: Db, tabla: string) =>
  (await db.execute<{ t: string | null }>(sql`select to_regclass(${`public.${tabla}`})::text as t`)).rows[0].t !== null;
const cuenta = async (db: Db, tabla: string) => (await db.execute<{ n: number }>(sql.raw(`select count(*)::int as n from ${tabla}`))).rows[0].n;
const falla = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);

// Datos del 2, con SQL: así estaban las tablas antes del 3a.
async function tipoDel2(db: Db, key: string, nombre: string, precio: number, clases: number | null, muestra = false): Promise<string> {
  const id = randomUUID();
  await db.execute(sql`
    insert into package_type (id, key, name, price_cents, classes, validity_days, is_trial, sort_order)
    values (${id}, ${key}, ${nombre}, ${precio}, ${clases}, 30, ${muestra}, 1)`);
  return id;
}
async function alumnaDel2(db: Db, id: string, nombre: string, apellido: string) {
  await db.execute(sql`insert into student (id, name, last_name, email) values (${id}, ${nombre}, ${apellido}, ${`${id}@prueba.mx`})`);
}
type PaqueteDel2 = { id: string; alumna: string; tipo: string; nombre: string; clases: number | null; desde: string; hasta: string; sigue?: string };
async function paqueteDel2(db: Db, p: PaqueteDel2) {
  await db.execute(sql`
    insert into student_package (id, student_id, type_id, name, classes, starts_on, expires_on, validity_days, follows_id, origin, created_at)
    values (${p.id}, ${p.alumna}, ${p.tipo}, ${p.nombre}, ${p.clases}, ${p.desde}, ${p.hasta}, 30, ${p.sigue ?? null}, 'recepcion', ${'2026-11-20T15:00:00Z'})`);
}
type VentaDel2 = { id: string; paquete: string; alumna: string; total: number; lista: number; cortesia?: boolean; vendio: string | null; hora: string; pagos: [string, number][] };
async function ventaDel2(db: Db, v: VentaDel2) {
  await db.execute(sql`
    insert into package_sale (id, package_id, student_id, total_cents, list_price_cents, cortesia, sold_by, created_at)
    values (${v.id}, ${v.paquete}, ${v.alumna}, ${v.total}, ${v.lista}, ${v.cortesia ?? false}, ${v.vendio}, ${v.hora})`);
  for (const [forma, monto] of v.pagos) {
    await db.execute(sql`
      insert into package_sale_payment (id, sale_id, method, amount_cents, created_at)
      values (${randomUUID()}, ${v.id}, ${forma}, ${monto}, ${v.hora})`);
  }
}
async function direccionDel2(db: Db, valor: unknown) {
  await db.execute(sql`insert into setting (key, value) values ('direccion', ${JSON.stringify(valor)}::jsonb)`);
}
/** Una venta del 2 (12 clases, en efectivo) y un paquete más de la misma alumna, sin venta. */
async function unaVenta2(db: Db): Promise<{ alumna: string; paqueteLibre: string }> {
  const doce = await tipoDel2(db, '12', '12 clases', 210000, 12);
  await alumnaDel2(db, 'ana', 'Ana', 'López');
  const p1 = randomUUID();
  const libre = randomUUID();
  await paqueteDel2(db, { id: p1, alumna: 'ana', tipo: doce, nombre: '12 clases', clases: 12, desde: '2026-11-20', hasta: '2026-12-19' });
  await paqueteDel2(db, { id: libre, alumna: 'ana', tipo: doce, nombre: '12 clases', clases: 12, desde: '2026-12-20', hasta: '2027-01-18', sigue: p1 });
  await ventaDel2(db, { id: randomUUID(), paquete: p1, alumna: 'ana', total: 210000, lista: 210000, vendio: 'gaby', hora: '2026-11-20T15:00:00Z', pagos: [['efectivo', 210000]] });
  return { alumna: 'ana', paqueteLibre: libre };
}

const V = {
  v1: 'a0000000-0000-4000-8000-000000000001',
  v2: 'a0000000-0000-4000-8000-000000000002',
  v3: 'a0000000-0000-4000-8000-000000000003',
  v4: 'a0000000-0000-4000-8000-000000000004',
};
const P = {
  p1: 'b0000000-0000-4000-8000-000000000001',
  p2: 'b0000000-0000-4000-8000-000000000002',
  p3: 'b0000000-0000-4000-8000-000000000003',
  p4: 'b0000000-0000-4000-8000-000000000004',
};

/** Cuatro ventas del 2: pagos mixtos, una en fila, una cortesía vista, una de otra alumna sin apellido y sin quién vendió. */
async function sembrar2(db: Db) {
  const doce = await tipoDel2(db, '12', '12 clases', 210000, 12);
  const muestra = await tipoDel2(db, 'muestra', 'Clase muestra', 15000, 1, true);
  const ilimitado = await tipoDel2(db, 'ilimitado', 'Ilimitado', 340000, null);
  await alumnaDel2(db, 'ana', 'Ana', 'López');
  await alumnaDel2(db, 'bea', 'Bea', 'Ruiz');
  await alumnaDel2(db, 'caro', 'Caro', '');
  await paqueteDel2(db, { id: P.p1, alumna: 'ana', tipo: doce, nombre: '12 clases', clases: 12, desde: '2026-11-20', hasta: '2026-12-19' });
  await paqueteDel2(db, { id: P.p2, alumna: 'ana', tipo: doce, nombre: '12 clases', clases: 12, desde: '2026-12-20', hasta: '2027-01-18', sigue: P.p1 });
  await paqueteDel2(db, { id: P.p3, alumna: 'bea', tipo: muestra, nombre: 'Clase muestra', clases: 1, desde: '2026-11-22', hasta: '2026-12-21' });
  await paqueteDel2(db, { id: P.p4, alumna: 'caro', tipo: ilimitado, nombre: 'Ilimitado', clases: null, desde: '2026-11-23', hasta: '2026-12-22' });
  await ventaDel2(db, { id: V.v1, paquete: P.p1, alumna: 'ana', total: 210000, lista: 210000, vendio: 'gaby', hora: '2026-11-20T15:00:00Z', pagos: [['efectivo', 100000], ['tarjeta', 110000]] });
  // 20:30 en Cancún del 20: su recibo dice 2026-11-20 aunque en UTC ya sea el 21.
  await ventaDel2(db, { id: V.v2, paquete: P.p2, alumna: 'ana', total: 210000, lista: 210000, vendio: 'rosa-borrada', hora: '2026-11-21T01:30:00Z', pagos: [['transferencia', 210000]] });
  await ventaDel2(db, { id: V.v3, paquete: P.p3, alumna: 'bea', total: 0, lista: 15000, cortesia: true, vendio: 'gaby', hora: '2026-11-22T16:00:00Z', pagos: [] });
  await ventaDel2(db, { id: V.v4, paquete: P.p4, alumna: 'caro', total: 340000, lista: 340000, vendio: null, hora: '2026-11-23T14:00:00Z', pagos: [['tarjeta', 340000]] });
  if (await existe(db, 'cortesia_vista')) await db.execute(sql`insert into cortesia_vista (sale_id, student_id, seen_at) values (${V.v3}, 'bea', ${'2026-11-22T16:05:00Z'})`);
  await direccionDel2(db, { direccion: 'Av. Nichupté 19, SM.523', cp: '77535', ciudad: 'Cancún', estado: 'Quintana Roo', enlaceMapa: 'https://maps.app.goo.gl/x' });
}

const SIN_TARJETA = { marca: null, ultimos4: null, cartera: null, meses: null };

describe('la migración del dinero sobre datos del 2 (spec §16; §18)', () => {
  it('copia las ventas con sus mismos ids, deja el arranque cuadrado, folia en orden y no toca las tablas del 2', async () => {
    const db = await baseCon('con_ventas', antes);
    await sembrar2(db);
    await migrate(db, { migrationsFolder: CARPETA_MIGRACIONES });
    expect(await cuenta(db, 'drizzle.__drizzle_migrations')).toBe(migracionesDelDiario());

    expect(await db.select().from(sale).orderBy(sale.createdAt, sale.id)).toMatchObject([
      {
        id: V.v1,
        studentId: 'ana',
        buyerName: null,
        channel: 'caja',
        status: 'pagada',
        listTotalCents: 210000,
        discountCents: 0,
        totalCents: 210000,
        cortesia: false,
        expiresAt: null,
        createdBy: 'gaby',
        createdAt: new Date('2026-11-20T15:00:00Z'),
        paidAt: new Date('2026-11-20T15:00:00Z'),
        closedAt: null,
        voidedAt: null,
        replacedBy: null,
        migrated: true,
      },
      { id: V.v2, createdBy: 'rosa-borrada', totalCents: 210000, migrated: true },
      { id: V.v3, studentId: 'bea', cortesia: true, listTotalCents: 15000, discountCents: 15000, totalCents: 0, migrated: true },
      { id: V.v4, studentId: 'caro', createdBy: null, totalCents: 340000, migrated: true },
    ]);

    const lineas = (await db.select().from(saleLine)).sort((x, y) => x.saleId.localeCompare(y.saleId));
    expect(lineas).toMatchObject([
      { saleId: V.v1, position: 1, kind: 'paquete', name: '12 clases', classes: 12, validityDays: 30, isTrial: false, listPriceCents: 210000, discountCents: 0, totalCents: 210000, cortesia: false, packageId: P.p1, deliveryIssue: null },
      { saleId: V.v2, packageId: P.p2, classes: 12 },
      { saleId: V.v3, name: 'Clase muestra', classes: 1, isTrial: true, listPriceCents: 15000, discountCents: 15000, totalCents: 0, cortesia: true, packageId: P.p3 },
      { saleId: V.v4, name: 'Ilimitado', classes: null, packageId: P.p4 },
    ]);

    const del2 = (await db.execute<{ id: string; sale_id: string; method: string; amount_cents: number }>(sql`select id, sale_id, method, amount_cents from package_sale_payment order by id`)).rows;
    const pagos = await db.select().from(payment).orderBy(payment.id);
    expect(pagos.map((p) => [p.id, p.saleId, p.method, p.amountCents, p.status, p.excess, p.provider, p.providerRef])).toEqual(
      del2.map((p) => [p.id, p.sale_id, p.method === 'tarjeta' ? 'terminal' : p.method, p.amount_cents, 'pagado', false, null, null]),
    );
    expect(pagos.find((p) => p.saleId === V.v2)).toMatchObject({ registeredBy: 'rosa-borrada', paidAt: new Date('2026-11-21T01:30:00Z') });

    // El arranque: uno, cuadrado, con fondo 0, y todos los cobros dentro (spec §16, paso 5).
    const cortes = await db.select().from(cashCut);
    expect(cortes).toMatchObject([{ number: 1, kind: 'arranque', openingFloatCents: 0, floatLeftCents: 0, note: null, createdBy: null }]);
    const lineasCorte = await db.select().from(cashCutLine).orderBy(cashCutLine.method);
    expect(lineasCorte.map((l) => [l.cutId, l.method, l.expectedCents, l.countedCents, l.differenceCents])).toEqual([
      [cortes[0].id, 'efectivo', 100000, 100000, 0],
      [cortes[0].id, 'terminal', 450000, 450000, 0],
      [cortes[0].id, 'transferencia', 210000, 210000, 0],
    ]);
    const movimientos = await db.select().from(cashMovement);
    expect(movimientos).toHaveLength(4);
    for (const x of movimientos) {
      const p = pagos.find((y) => y.id === x.paymentId);
      expect(x).toMatchObject({ kind: 'cobro', cutId: cortes[0].id, method: p?.method, amountCents: p?.amountCents, saleId: p?.saleId, refundId: null });
    }

    // Los folios: a las de más de $0, en orden; la cortesía no lleva (spec §10).
    const recibos = await db.select().from(receipt).orderBy(receipt.number);
    expect(recibos.map((r) => [r.kind, r.prefix, r.number, r.saleId, r.refundId, r.status, r.replacedBy])).toEqual([
      ['pago', 'L-', 1, V.v1, null, 'vigente', null],
      ['pago', 'L-', 2, V.v2, null, 'vigente', null],
      ['pago', 'L-', 3, V.v4, null, 'vigente', null],
    ]);
    expect(recibos[1].issuedAt).toEqual(new Date('2026-11-21T01:30:00Z'));
    const leidos = recibos.map((r) => reciboSnapshotSchema.parse(r.snapshot));
    const estudio = { nombre: 'LÜMA Pilates', direccion: 'Av. Nichupté 19, SM.523, CP 77535, Cancún, Quintana Roo', razonSocial: null, rfc: null };
    expect(leidos[0]).toEqual({
      v: 1,
      tipo: 'pago',
      folio: formatoFolio('L-', 1),
      fecha: '2026-11-20',
      estudio,
      cliente: 'Ana López',
      renglones: [{ nombre: '12 clases', listaCents: 210000, descuentoCents: 0, totalCents: 210000, cortesia: false }],
      pagos: [
        { forma: 'efectivo', montoCents: 100000, ...SIN_TARJETA },
        { forma: 'terminal', montoCents: 110000, ...SIN_TARJETA },
      ],
      iva: { modo: 'incluido', tasa: 16, ...ivaDe(210000, 16) },
      totalCents: 210000,
    });
    expect(leidos[1]).toMatchObject({ folio: 'L-0002', fecha: '2026-11-20', estudio, cliente: 'Ana López', pagos: [{ forma: 'transferencia', montoCents: 210000 }] });
    expect(leidos[2]).toMatchObject({ folio: 'L-0003', fecha: '2026-11-23', cliente: 'Caro', pagos: [{ forma: 'terminal', montoCents: 340000 }], iva: ivaDe(340000, 16) });
    expect(ivaDe(340000, 16)).toEqual({ baseCents: 293103, ivaCents: 46897 });
    expect(await db.select().from(folioCounter).orderBy(folioCounter.kind)).toEqual([
      { kind: 'devolucion', nextNumber: 1 },
      { kind: 'pago', nextNumber: 4 },
    ]);

    // Las tablas del 2 se quedan como estaban (spec §16, paso 8).
    expect(await cuenta(db, 'package_sale')).toBe(4);
    expect(await cuenta(db, 'package_sale_payment')).toBe(4);

    // La cortesía vista (0028) sigue siendo de su venta; una venta que no es cortesía no se marca.
    if (await existe(db, 'cortesia_vista')) {
      expect(await cuenta(db, 'cortesia_vista')).toBe(1);
      const noEsCortesia = await falla(db.execute(sql`insert into cortesia_vista (sale_id, student_id, seen_at) values (${V.v1}, 'ana', now())`));
      expect(mensajeDe(noEsCortesia)).toContain('Solo se marca vista una cortesía, con su misma alumna');
    }
  });

  it('la dirección del recibo es la de Ajustes como la escribe fullAddress, también en el formato de antes y sin fila', async () => {
    const vieja = { direccion: 'Av. Las Torres MZA.30 Lote 01, Local 1 Altos, SM.523, C.P. 77535, Cancún' };
    const conVieja = await baseCon('direccion_vieja', antes);
    await unaVenta2(conVieja);
    await direccionDel2(conVieja, vieja);
    await migrate(conVieja, { migrationsFolder: CARPETA_MIGRACIONES });
    const [r1] = await conVieja.select().from(receipt);
    expect(reciboSnapshotSchema.parse(r1.snapshot).estudio.direccion).toBe(fullAddress(splitAddress(vieja) as Address));

    const sinFila = await baseCon('direccion_sin', antes);
    await unaVenta2(sinFila);
    await migrate(sinFila, { migrationsFolder: CARPETA_MIGRACIONES });
    const [r2] = await sinFila.select().from(receipt);
    expect(reciboSnapshotSchema.parse(r2.snapshot).estudio.direccion).toBe(fullAddress(SEED_SETTINGS.direccion));
  });

  it('dos ventas a la misma hora: el folio menor es de la de menor id, aunque se haya guardado después', async () => {
    const db = await baseCon('misma_hora', antes);
    const doce = await tipoDel2(db, '12', '12 clases', 210000, 12);
    await alumnaDel2(db, 'ana', 'Ana', 'López');
    await alumnaDel2(db, 'bea', 'Bea', 'Ruiz');
    await paqueteDel2(db, { id: P.p2, alumna: 'bea', tipo: doce, nombre: '12 clases', clases: 12, desde: '2026-11-20', hasta: '2026-12-19' });
    await paqueteDel2(db, { id: P.p1, alumna: 'ana', tipo: doce, nombre: '12 clases', clases: 12, desde: '2026-11-20', hasta: '2026-12-19' });
    const hora = '2026-11-20T15:00:00Z';
    await ventaDel2(db, { id: V.v2, paquete: P.p2, alumna: 'bea', total: 210000, lista: 210000, vendio: 'gaby', hora, pagos: [['efectivo', 210000]] });
    await ventaDel2(db, { id: V.v1, paquete: P.p1, alumna: 'ana', total: 210000, lista: 210000, vendio: 'gaby', hora, pagos: [['efectivo', 210000]] });
    await migrate(db, { migrationsFolder: CARPETA_MIGRACIONES });
    const recibos = await db.select().from(receipt).orderBy(receipt.number);
    expect(recibos.map((r) => [r.number, r.saleId, reciboSnapshotSchema.parse(r.snapshot).folio])).toEqual([
      [1, V.v1, 'L-0001'],
      [2, V.v2, 'L-0002'],
    ]);
  });

  it('una venta del 2 que no cuadra frena la migración, con su id; no queda nada a medias', async () => {
    const db = await baseCon('con_malas', antes);
    const doce = await tipoDel2(db, '12', '12 clases', 210000, 12);
    await alumnaDel2(db, 'ana', 'Ana', 'López');
    await paqueteDel2(db, { id: P.p1, alumna: 'ana', tipo: doce, nombre: '12 clases', clases: 12, desde: '2026-11-20', hasta: '2026-12-19' });
    await paqueteDel2(db, { id: P.p2, alumna: 'ana', tipo: doce, nombre: '12 clases', clases: 12, desde: '2026-12-20', hasta: '2027-01-18', sigue: P.p1 });
    await ventaDel2(db, { id: V.v1, paquete: P.p1, alumna: 'ana', total: 210000, lista: 210000, vendio: 'gaby', hora: '2026-11-20T15:00:00Z', pagos: [['efectivo', 100000]] });
    await ventaDel2(db, { id: V.v2, paquete: P.p2, alumna: 'ana', total: 0, lista: 210000, cortesia: true, vendio: 'gaby', hora: '2026-11-21T15:00:00Z', pagos: [['efectivo', 15000]] });
    // Cobró $2,500 por un paquete de $2,100, y sus pagos sí suman su total.
    await paqueteDel2(db, { id: P.p3, alumna: 'ana', tipo: doce, nombre: '12 clases', clases: 12, desde: '2027-01-19', hasta: '2027-02-17', sigue: P.p2 });
    await ventaDel2(db, { id: V.v3, paquete: P.p3, alumna: 'ana', total: 250000, lista: 210000, vendio: 'gaby', hora: '2026-11-22T15:00:00Z', pagos: [['efectivo', 250000]] });
    // La venta es de Ana, pero el paquete que dio es de Bea.
    await alumnaDel2(db, 'bea', 'Bea', 'Ruiz');
    await paqueteDel2(db, { id: P.p4, alumna: 'bea', tipo: doce, nombre: '12 clases', clases: 12, desde: '2026-11-23', hasta: '2026-12-22' });
    await ventaDel2(db, { id: V.v4, paquete: P.p4, alumna: 'ana', total: 210000, lista: 210000, vendio: 'gaby', hora: '2026-11-23T15:00:00Z', pagos: [['tarjeta', 210000]] });
    const aplicadas = await cuenta(db, 'drizzle.__drizzle_migrations');
    const err = await falla(migrate(db, { migrationsFolder: CARPETA_MIGRACIONES }));
    expect(mensajeDe(err)).toContain(
      `Ventas del 2 que no cuadran (la migración no se aplica): ${V.v1} (sus pagos no suman su total), ${V.v2} (cortesía con pagos), ${V.v3} (cobró más que su precio de lista), ${V.v4} (su paquete es de otra alumna)`,
    );
    expect(await existe(db, 'sale')).toBe(false);
    expect(await cuenta(db, 'drizzle.__drizzle_migrations')).toBe(aplicadas);
  });

  it('sobre una base sin ventas del 2: un arranque en ceros y los contadores en 1', async () => {
    expect(await ctx.db.select().from(cashCut)).toMatchObject([{ number: 1, kind: 'arranque', openingFloatCents: 0, floatLeftCents: 0 }]);
    const lineas = await ctx.db.select().from(cashCutLine).orderBy(cashCutLine.method);
    expect(lineas.map((l) => [l.method, l.expectedCents, l.countedCents, l.differenceCents])).toEqual([
      ['efectivo', 0, 0, 0],
      ['terminal', 0, 0, 0],
      ['transferencia', 0, 0, 0],
    ]);
    expect(await ctx.db.select().from(folioCounter).orderBy(folioCounter.kind)).toEqual([
      { kind: 'devolucion', nextNumber: 1 },
      { kind: 'pago', nextNumber: 1 },
    ]);
    expect(await ctx.db.select().from(receipt)).toEqual([]);
  });
});

describe('la comprobación final de la copia (spec §16, paso 7)', () => {
  it('frena una copia mala, dice qué falla y no deja nada', async () => {
    // Se estropea la copia a propósito: los cobros de caja dejan fuera las transferencias. El texto que se cambia es el
    // del INSERT INTO "cash_movement" de A3 (paso 5 de su SQL); si cambia el SQL, se cambia aquí.
    let cambios = 0;
    const sinTransferencias = (s: string) =>
      s.replace('WHERE s.migrated;', () => {
        cambios++;
        return "WHERE s.migrated AND p.method <> 'transferencia';";
      });
    const carpeta = carpetaHastaCon('dinero-base', [], sinTransferencias);
    carpetas.push(carpeta);
    expect(cambios).toBe(1);
    const db = await baseCon('copia_mala', antes);
    await sembrar2(db);
    const [t] = (await db.execute<{ id: string }>(sql`select id from package_sale_payment where method = 'transferencia'`)).rows;
    const err = await falla(migrate(db, { migrationsFolder: carpeta }));
    expect(mensajeDe(err)).toContain('La copia de las ventas del 2 no cuadra (la migración no se aplica):');
    expect(mensajeDe(err)).toContain(`pagos mal copiados: ${t.id}`);
    expect(mensajeDe(err)).toContain('sumas por forma distintas: transferencia');
    expect(await existe(db, 'sale')).toBe(false);
  });

  it('frena una venta cobrada de una alumna sin nombre: su recibo no tendría cliente (reciboSnapshotSchema)', async () => {
    const db = await baseCon('sin_nombre', antes);
    const doce = await tipoDel2(db, '12', '12 clases', 210000, 12);
    // Solo blancos, también el de no separar: trim() de JS los quita y el recibo quedaría sin cliente.
    await alumnaDel2(db, 'nadie', ' \u00a0', '');
    await paqueteDel2(db, { id: P.p1, alumna: 'nadie', tipo: doce, nombre: '12 clases', clases: 12, desde: '2026-11-20', hasta: '2026-12-19' });
    await ventaDel2(db, { id: V.v1, paquete: P.p1, alumna: 'nadie', total: 210000, lista: 210000, vendio: 'gaby', hora: '2026-11-20T15:00:00Z', pagos: [['efectivo', 210000]] });
    const err = await falla(migrate(db, { migrationsFolder: CARPETA_MIGRACIONES }));
    expect(mensajeDe(err)).toContain('La copia de las ventas del 2 no cuadra (la migración no se aplica):');
    expect(mensajeDe(err)).toContain(`recibos sin cliente o sin pagos (sus ventas): ${V.v1}`);
    expect(await existe(db, 'sale')).toBe(false);
  });
});

describe('I6: otra migración del mismo lote que cambia `sale`', () => {
  const ALTER = 'ALTER TABLE "sale" ADD COLUMN "prueba_i6" text;';

  it('entra: lo copiado ya se revisó con SET CONSTRAINTS … IMMEDIATE y no quedan eventos pendientes', async () => {
    const carpeta = carpetaHastaCon('dinero-base', [ALTER]);
    carpetas.push(carpeta);
    const db = await baseCon('i6_con', antes);
    await unaVenta2(db);
    await migrate(db, { migrationsFolder: carpeta });
    const r = await db.execute<{ n: number }>(sql`select count(*)::int as n from information_schema.columns where table_name = 'sale' and column_name = 'prueba_i6'`);
    expect(r.rows[0].n).toBe(1);
  });

  it('sin el SET CONSTRAINTS, el mismo lote falla con «pending trigger events» y no deja nada', async () => {
    let quitados = 0;
    const sinRevisar = (s: string) =>
      s.replace(/^SET CONSTRAINTS .*\r?\n?/gm, () => {
        quitados++;
        return '';
      });
    const carpeta = carpetaHastaCon('dinero-base', [ALTER], sinRevisar);
    carpetas.push(carpeta);
    expect(quitados).toBe(2);
    const db = await baseCon('i6_sin', antes);
    await unaVenta2(db);
    const err = await falla(migrate(db, { migrationsFolder: carpeta }));
    expect(mensajeDe(err)).toMatch(/pending trigger events/);
    expect(await existe(db, 'sale')).toBe(false);
  });
});

const parejas = <E extends string>(f: Flechas<E>): [E, E][] => {
  const es = Object.keys(f) as E[];
  return es.flatMap((de) => es.filter((a) => a !== de).map((a): [E, E] => [de, a]));
};
/** Lo que dice la base al rechazar una flecha: el aviso ya aplicado no cambia nada; los demás nombran la flecha. */
const dice = (de: string, a: string) => `de «${de}» a «${a}»`;

const ventaEn = async (tx: Tx, de: EstadoVenta) => (await ventaDePrueba(tx, { studentId: ana, typeId: tipo, status: de, channel: 'en_linea' })).saleId;
const aVenta = (a: EstadoVenta): Partial<typeof sale.$inferInsert> =>
  a === 'pagada'
    ? { status: a, paidAt: AHORA }
    : a === 'vencida' || a === 'cancelada'
      ? { status: a, closedAt: AHORA }
      : a === 'anulada'
        ? { status: a, voidedAt: AHORA, voidKind: 'anulada' }
        : { status: a };

/** Un pago en `de`: de caja si sale de anulado o va de pagado a anulado (solo uno de caja se anula); si no, en línea. */
async function pagoEn(tx: Tx, de: EstadoPago, a: EstadoPago) {
  const v = await ventaDePrueba(tx, { studentId: ana, typeId: tipo, status: 'abierta' });
  const caja = de === 'anulado' || (de === 'pagado' && a === 'anulado');
  return pagoDePrueba(tx, { saleId: v.saleId, amountCents: 1000, method: caja ? 'efectivo' : 'en_linea', status: de });
}
const aPago = (a: EstadoPago): Partial<typeof payment.$inferInsert> =>
  a === 'pagado'
    ? { status: a, paidAt: AHORA, providerRef: `r-${randomUUID()}` }
    : a === 'fallido'
      ? { status: a, closedAt: AHORA, failureCode: 'fondos' }
      : a === 'vencido'
        ? { status: a, closedAt: AHORA }
        : a === 'anulado'
          ? { status: a, closedAt: AHORA, correctionId: randomUUID() }
          : { status: a };

async function reembolsoEn(tx: Tx, de: EstadoReembolso) {
  const v = await ventaDePrueba(tx, { studentId: ana, typeId: tipo, channel: 'en_linea' });
  const p = await pagoDePrueba(tx, { saleId: v.saleId, amountCents: 210000, method: 'en_linea' });
  return reembolsoDePrueba(tx, { saleId: v.saleId, amountCents: 1000, method: 'pasarela', paymentId: p, status: de });
}
const aReembolso = (a: EstadoReembolso): Partial<typeof refund.$inferInsert> =>
  a === 'hecho' ? { status: a, doneAt: AHORA, providerRef: `rf-${randomUUID()}` } : a === 'fallido' ? { status: a, failureCode: 'rechazado' } : { status: a };

let folio = 700000;
async function reciboEn(tx: Tx, de: EstadoRecibo) {
  const v = await ventaDePrueba(tx, { studentId: ana, typeId: tipo });
  const nuevo = async (status: EstadoRecibo, replacedBy: string | null) =>
    (await tx.insert(receipt).values({ kind: 'pago', prefix: 'L-', number: folio++, saleId: v.saleId, issuedAt: AHORA, snapshot: {}, status, replacedBy }).returning({ id: receipt.id }))[0].id;
  const otro = await nuevo('vigente', null);
  return { id: await nuevo(de, de === 'sustituido' ? otro : null), otro };
}

async function avisoEn(tx: Tx, de: ResultadoDeAviso) {
  const [a] = await tx
    .insert(gatewayEvent)
    .values({ provider: 'simulado', eventId: `ev-${randomUUID()}`, type: 'cobro.pagado', raw: {}, receivedAt: AHORA, result: de, processedAt: de === 'error' ? null : AHORA })
    .returning({ id: gatewayEvent.id });
  return a.id;
}

describe('la base deja pasar exactamente las flechas de src/lib/dinero/estados.ts (spec §4)', () => {
  it.each(parejas(FLECHAS_VENTA))('venta: %s → %s', async (de, a) => {
    const err = await intento(ctx.db, (tx) => ventaEn(tx, de), (tx, id) => tx.update(sale).set(aVenta(a)).where(eq(sale.id, id)));
    expect(err === null, mensajeDe(err)).toBe(puedePasar(FLECHAS_VENTA, de, a));
    if (err !== null) expect(mensajeDe(err)).toContain(dice(de, a));
  });

  it.each(parejas(FLECHAS_PAGO))('pago: %s → %s', async (de, a) => {
    const err = await intento(ctx.db, (tx) => pagoEn(tx, de, a), (tx, id) => tx.update(payment).set(aPago(a)).where(eq(payment.id, id)));
    expect(err === null, mensajeDe(err)).toBe(puedePasar(FLECHAS_PAGO, de, a));
    if (err !== null) expect(mensajeDe(err)).toContain(dice(de, a));
  });

  it.each(parejas(FLECHAS_REEMBOLSO))('reembolso: %s → %s', async (de, a) => {
    const err = await intento(ctx.db, (tx) => reembolsoEn(tx, de), (tx, id) => tx.update(refund).set(aReembolso(a)).where(eq(refund.id, id)));
    expect(err === null, mensajeDe(err)).toBe(puedePasar(FLECHAS_REEMBOLSO, de, a));
    if (err !== null) expect(mensajeDe(err)).toContain(dice(de, a));
  });

  it.each(parejas(FLECHAS_RECIBO))('recibo: %s → %s', async (de, a) => {
    const err = await intento(
      ctx.db,
      (tx) => reciboEn(tx, de),
      (tx, r) => tx.update(receipt).set(a === 'sustituido' ? { status: a, replacedBy: r.otro } : { status: a }).where(eq(receipt.id, r.id)),
    );
    expect(err === null, mensajeDe(err)).toBe(puedePasar(FLECHAS_RECIBO, de, a));
    if (err !== null) expect(mensajeDe(err)).toContain(dice(de, a));
  });

  it.each(parejas(FLECHAS_AVISO))('aviso: %s → %s', async (de, a) => {
    const err = await intento(
      ctx.db,
      (tx) => avisoEn(tx, de),
      (tx, id) => tx.update(gatewayEvent).set(a === 'error' ? { result: a } : { result: a, processedAt: AHORA }).where(eq(gatewayEvent.id, id)),
    );
    expect(err === null, mensajeDe(err)).toBe(puedePasar(FLECHAS_AVISO, de, a));
    if (err !== null) expect(mensajeDe(err)).toContain(de === 'error' ? dice(de, a) : 'El aviso ya se aplicó: no cambia.');
  });
});

/** Espera a que haya `n` conexiones de esa base detenidas por un candado (overlap.ts cuenta todo el servidor). */
async function esperanCandado(base: string, n: number) {
  const hasta = Date.now() + 15_000;
  for (;;) {
    const r = await ctx.db.execute<{ n: number }>(sql`select count(*)::int as n from pg_stat_activity where wait_event_type = 'Lock' and datname = ${base}`);
    if (r.rows[0].n >= n) return;
    if (Date.now() > hasta) throw new Error(`En ${base} no llegaron ${n} a esperar un candado`);
    await new Promise((listo) => setTimeout(listo, 25));
  }
}

describe('B6: las ventas del 2 se congelan antes de copiarse (A4)', () => {
  const CAJA = 'La caja cambió: vuelve a abrir «Vender paquete».';
  const NO_SE_EDITAN = 'Las ventas y sus pagos no se editan ni se borran';
  const insertarDel2 = (db: Db, alumna: string, paquete: string) =>
    db.execute(sql`
      insert into package_sale (id, package_id, student_id, total_cents, list_price_cents, cortesia, sold_by, created_at)
      values (${randomUUID()}, ${paquete}, ${alumna}, 210000, 210000, false, 'gaby', now())`);

  it('después de migrar, las tablas del 2 no aceptan altas; editar y borrar siguen sin dejarse', async () => {
    const db = await baseCon('b6_despues', antes);
    const { alumna, paqueteLibre } = await unaVenta2(db);
    await migrate(db, { migrationsFolder: CARPETA_MIGRACIONES });
    expect(mensajeDe(await falla(insertarDel2(db, alumna, paqueteLibre)))).toContain(CAJA);
    const [vieja] = (await db.execute<{ id: string }>(sql`select id from package_sale`)).rows;
    const pago = falla(db.execute(sql`insert into package_sale_payment (id, sale_id, method, amount_cents, created_at) values (${randomUUID()}, ${vieja.id}, 'tarjeta', 1000, now())`));
    expect(mensajeDe(await pago)).toContain(CAJA);
    expect(mensajeDe(await falla(db.execute(sql`update package_sale set sold_by = 'otra'`)))).toContain(NO_SE_EDITAN);
    expect(mensajeDe(await falla(db.execute(sql`update package_sale_payment set amount_cents = 1`)))).toContain(NO_SE_EDITAN);
    expect(mensajeDe(await falla(db.execute(sql`delete from package_sale`)))).toContain(NO_SE_EDITAN);
    expect(mensajeDe(await falla(db.execute(sql`delete from package_sale_payment`)))).toContain(NO_SE_EDITAN);
    expect(await cuenta(db, 'package_sale')).toBe(1);
    expect(await cuenta(db, 'package_sale_payment')).toBe(1);
  });

  it('una venta, un cambio o un borrado del servidor viejo a media migración esperan el candado y después se rechazan', async () => {
    const db = await baseCon('b6_media', antes);
    const { alumna, paqueteLibre } = await unaVenta2(db);
    const url = ctx.url.replace(/\/luma$/, '/b6_media');
    const sostiene = createDb(url);
    const viejo = createDb(url);
    const edita = createDb(url);
    const borra = createDb(url);
    abiertas.push(sostiene, viejo, edita, borra);
    let tomado!: () => void;
    const yaTomado = new Promise<void>((listo) => (tomado = listo));
    let soltar!: () => void;
    const suelta = new Promise<void>((listo) => (soltar = listo));
    // Otra conexión toma `setting`: la migración se detiene al armar los recibos (lee la dirección), cuando ya tiene
    // bloqueadas las tablas del 2 desde el principio. `setting` se suelta en milisegundos, lejos del lock_timeout de 15 s.
    const h = sostiene.transaction(async (tx) => {
      await tx.execute(sql`lock table "setting" in access exclusive mode`);
      tomado();
      await suelta;
    });
    await yaTomado;
    const migrando = falla(migrate(db, { migrationsFolder: CARPETA_MIGRACIONES }));
    let vieja!: Promise<unknown>;
    let cambio!: Promise<unknown>;
    let borrado!: Promise<unknown>;
    // Si algo no llega a esperar, `setting` se suelta igual: ninguna transacción se queda abierta y afterAll cierra.
    try {
      await esperanCandado('b6_media', 1);
      vieja = falla(insertarDel2(viejo, alumna, paqueteLibre));
      await esperanCandado('b6_media', 2);
      cambio = falla(edita.execute(sql`update package_sale_payment set amount_cents = 1`));
      await esperanCandado('b6_media', 3);
      borrado = falla(borra.execute(sql`delete from package_sale`));
      await esperanCandado('b6_media', 4);
    } finally {
      soltar();
    }
    await h;
    expect(await migrando).toBeNull();
    expect(mensajeDe(await vieja)).toContain(CAJA);
    expect(mensajeDe(await cambio)).toContain(NO_SE_EDITAN);
    expect(mensajeDe(await borrado)).toContain(NO_SE_EDITAN);
    expect(await cuenta(db, 'package_sale')).toBe(1);
    expect(await cuenta(db, 'sale')).toBe(1);
    expect((await db.execute<{ n: number }>(sql`select sum(amount_cents)::int as n from payment`)).rows[0].n).toBe(210000);
  });

  it('una venta vieja que ya leyó student_package cuando empieza la migración: la migración la espera entera, sin abrazo mortal', async () => {
    const db = await baseCon('b6_leyo', antes);
    const { alumna } = await unaVenta2(db);
    const viejo = createDb(ctx.url.replace(/\/luma$/, '/b6_leyo'));
    abiertas.push(viejo);
    let leido!: () => void;
    const yaLeyo = new Promise<void>((listo) => (leido = listo));
    let seguir!: () => void;
    const sigue = new Promise<void>((listo) => (seguir = listo));
    // Como la venta del 2 (grantPackageTx): primero lee los paquetes de la alumna; después da de alta paquete, venta y pago.
    const venta = falla(
      viejo.transaction(async (tx) => {
        const [uno] = (await tx.execute<{ type_id: string }>(sql`select type_id from student_package where student_id = ${alumna} limit 1`)).rows;
        leido();
        await sigue;
        const paquete = randomUUID();
        const id = randomUUID();
        await tx.execute(sql`
          insert into student_package (id, student_id, type_id, name, classes, starts_on, expires_on, validity_days, origin, created_at)
          values (${paquete}, ${alumna}, ${uno.type_id}, '12 clases', 12, '2027-01-19', '2027-02-17', 30, 'recepcion', now())`);
        await tx.execute(sql`
          insert into package_sale (id, package_id, student_id, total_cents, list_price_cents, cortesia, sold_by, created_at)
          values (${id}, ${paquete}, ${alumna}, 210000, 210000, false, 'gaby', now())`);
        await tx.execute(sql`insert into package_sale_payment (id, sale_id, method, amount_cents, created_at) values (${randomUUID()}, ${id}, 'efectivo', 210000, now())`);
      }),
    );
    await yaLeyo;
    const migrando = falla(migrate(db, { migrationsFolder: CARPETA_MIGRACIONES }));
    // La migración espera en su candado de arriba a que la venta termine, no a media migración. Si no llega, la venta
    // sigue igual: así su transacción no se queda abierta y afterAll puede cerrar la conexión.
    try {
      await esperanCandado('b6_leyo', 1);
    } finally {
      seguir();
    }
    expect(await venta).toBeNull();
    expect(await migrando).toBeNull();
    // La venta entró antes del congelado: se copió con la otra.
    expect(await cuenta(db, 'package_sale')).toBe(2);
    expect(await cuenta(db, 'sale')).toBe(2);
    expect(await cuenta(db, 'receipt')).toBe(2);
  });

  it('una venta a alumna nueva que ya dio de alta a la alumna cuando empieza la migración: termina ella, sin abrazo mortal', async () => {
    const db = await baseCon('b6_nueva', antes);
    await unaVenta2(db);
    const viejo = createDb(ctx.url.replace(/\/luma$/, '/b6_nueva'));
    abiertas.push(viejo);
    let dioDeAlta!: () => void;
    const yaDioDeAlta = new Promise<void>((listo) => (dioDeAlta = listo));
    let seguir!: () => void;
    const sigue = new Promise<void>((listo) => (seguir = listo));
    // Como darDeAltaConPaquete del 2: crearAlumnaEnTx da de alta a la alumna y después venderEnTx lee sus paquetes y
    // da de alta paquete, venta y pago, todo en una transacción. Sin el candado de student al principio, la migración
    // toma student_package y en el ALTER de sale espera a student: abrazo mortal y una de las dos se cae con 40P01.
    const venta = falla(
      viejo.transaction(async (tx) => {
        await tx.execute(sql`insert into student (id, name, last_name, email) values ('nueva', 'Nora', 'Paz', 'nueva@prueba.mx')`);
        dioDeAlta();
        await sigue;
        const [tipo12] = (await tx.execute<{ id: string }>(sql`select id from package_type where key = '12'`)).rows;
        await tx.execute(sql`select id from student_package where student_id = 'nueva'`);
        const paquete = randomUUID();
        const id = randomUUID();
        await tx.execute(sql`
          insert into student_package (id, student_id, type_id, name, classes, starts_on, expires_on, validity_days, origin, created_at)
          values (${paquete}, 'nueva', ${tipo12.id}, '12 clases', 12, '2026-12-17', '2027-01-15', 30, 'recepcion', now())`);
        await tx.execute(sql`
          insert into package_sale (id, package_id, student_id, total_cents, list_price_cents, cortesia, sold_by, created_at)
          values (${id}, ${paquete}, 'nueva', 210000, 210000, false, 'gaby', now())`);
        await tx.execute(sql`insert into package_sale_payment (id, sale_id, method, amount_cents, created_at) values (${randomUUID()}, ${id}, 'efectivo', 210000, now())`);
      }),
    );
    await yaDioDeAlta;
    const [{ oid: oidAlumna }] = (await db.execute<{ oid: number }>(sql`select 'student'::regclass::oid::int as oid`)).rows;
    const migrando = falla(migrate(db, { migrationsFolder: CARPETA_MIGRACIONES }));
    // La migración espera en su candado de arriba (student) a que la venta termine, y no otra espera. Si no llega, la
    // venta sigue igual: así su transacción no se queda abierta y afterAll puede cerrar la conexión.
    try {
      await esperanCandado('b6_nueva', 1);
      const espera = await ctx.db.execute<{ mode: string }>(sql`
        select l.mode from pg_locks l
         where not l.granted and l.locktype = 'relation' and l.relation = ${oidAlumna}
           and l.database = (select d.oid from pg_database d where d.datname = 'b6_nueva')`);
      expect(espera.rows.map((r) => r.mode)).toEqual(['ShareRowExclusiveLock']);
    } finally {
      seguir();
    }
    const [errVenta, errMigracion] = await Promise.all([venta, migrando]);
    expect(errVenta, mensajeDe(errVenta)).toBeNull();
    expect(errMigracion, mensajeDe(errMigracion)).toBeNull();
    // La venta entró antes del congelado: se copió con la otra.
    expect(await cuenta(db, 'package_sale')).toBe(2);
    expect(await cuenta(db, 'sale')).toBe(2);
    expect((await db.execute<{ n: number }>(sql`select count(*)::int as n from sale where student_id = 'nueva'`)).rows[0].n).toBe(1);
  });

  it('cortesia_vista queda ligada a sale: la vista del 2 se queda y una cortesía nueva de sale se marca', async () => {
    const db = await baseCon('cortesia_sale', antes);
    const muestra = await tipoDel2(db, 'muestra', 'Clase muestra', 15000, 1, true);
    await alumnaDel2(db, 'bea', 'Bea', 'Ruiz');
    const p = randomUUID();
    const v = randomUUID();
    await paqueteDel2(db, { id: p, alumna: 'bea', tipo: muestra, nombre: 'Clase muestra', clases: 1, desde: '2026-11-22', hasta: '2026-12-21' });
    await ventaDel2(db, { id: v, paquete: p, alumna: 'bea', total: 0, lista: 15000, cortesia: true, vendio: 'gaby', hora: '2026-11-22T16:00:00Z', pagos: [] });
    await db.execute(sql`insert into cortesia_vista (sale_id, student_id, seen_at) values (${v}, 'bea', now())`);
    await migrate(db, { migrationsFolder: CARPETA_MIGRACIONES });
    const llave = await db.execute<{ t: string }>(sql`select confrelid::regclass::text as t from pg_constraint where conname = 'cortesia_vista_sale_id_sale_id_fk'`);
    expect(llave.rows).toEqual([{ t: 'sale' }]);
    const funcion = await db.execute<{ src: string }>(sql`select prosrc as src from pg_proc where proname = 'cortesia_vista_de_su_venta'`);
    expect(funcion.rows[0].src).not.toContain('package_sale');
    expect(await cuenta(db, 'cortesia_vista')).toBe(1);
    const nueva = randomUUID();
    await db.transaction(async (tx) => {
      await tx.execute(sql`
        insert into sale (id, student_id, channel, status, list_total_cents, discount_cents, total_cents, cortesia, created_at, paid_at)
        values (${nueva}, 'bea', 'caja', 'pagada', 15000, 15000, 0, true, now(), now())`);
      await tx.execute(sql`
        insert into sale_line (sale_id, position, kind, package_type_id, name, classes, validity_days, is_trial, list_price_cents, discount_cents, total_cents, cortesia)
        values (${nueva}, 1, 'paquete', ${muestra}, 'Clase muestra', 1, 30, true, 15000, 15000, 0, true)`);
    });
    await db.execute(sql`insert into cortesia_vista (sale_id, student_id, seen_at) values (${nueva}, 'bea', now())`);
    expect(await cuenta(db, 'cortesia_vista')).toBe(2);
  });
});
