import { randomUUID } from 'node:crypto';
import { eq, getTableName, is, sql } from 'drizzle-orm';
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import * as schema from '@/db/schema';
import { ACUITY, BITACORA_QUE_SE_VA, CANDADOS, ErrorLimpieza, TABLAS, aplicarLimpieza, tablasSinClasificar, verSeco, type Opciones } from '@/lib/apertura/limpieza';
import type { ConsultarAvisos, ConsultarPagos, PagoPorConsultar, RespuestaAviso, RespuestaPago } from '@/lib/apertura/consulta-conekta';
import { PERMISO_DE_ENTIDAD } from '@/lib/equipo/inicio/ultimo';
import { recibirAviso } from '@/lib/pagos/aviso';
import { avisoDeConekta } from '@/lib/pagos/conekta-traduce';
import type * as Conductores from '@/lib/pagos/conductores';
import { avisoDe, cobroEs } from './helpers/avisos';
import { AHORA, NOMBRE_ALUMNA, baseConPruebas, cuenta } from './helpers/base-limpia';
import { SISTEMA, at, makeStudent } from './helpers/booking';
import { compraDePrueba } from './helpers/compra';
import { createTestDb } from './helpers/db';
import { avisoGuardadoDePrueba, pagoEnLineaPagadoDePrueba, ventaDeCajaDePrueba } from './helpers/dinero';
import { mensajeDe } from './helpers/dinero-filas';
import { nuevoConductorFalso } from './helpers/pagos-falso';
import { grantPackage } from '@/lib/booking/packages';
import { readState, writeState } from '@/lib/system-state';
import { publicTableNames } from './helpers/tablas';

/* La base limpia del 28: qué se va, qué se queda, y cuándo se niega. */

const h = vi.hoisted(() => ({ conductor: null as unknown }));
vi.mock('@/lib/pagos/conductores', async (importOriginal) => ({ ...(await importOriginal<typeof Conductores>()), conductorDe: vi.fn(() => h.conductor) }));

const SIN: Opciones = { conservar: [], pagosDePrueba: [], avisosDePrueba: [], otraVez: false };
const nunca = vi.fn(async (): Promise<RespuestaPago[]> => { throw new Error('no debía preguntar'); });
const contesta = (r: RespuestaPago): ConsultarPagos => async (pagos) => pagos.map(() => r);
const si = contesta({ sePuede: 'devuelto' });
const nadaCobrado = contesta({ sePuede: 'nunca_cobrado' });

let db: Db;
let e: Awaited<ReturnType<typeof baseConPruebas>>;
beforeEach(async () => {
  db = await createTestDb();
  e = await baseConPruebas(db);
});
afterEach(() => nunca.mockClear());

const seco = (o: Opciones = SIN, consultar: ConsultarPagos = nunca) => verSeco(db, o, AHORA, consultar);
const falla = async (p: Promise<unknown>) => {
  const err = await p.then(() => null, (x: unknown) => x);
  expect(err).toBeInstanceOf(ErrorLimpieza);
  return (err as ErrorLimpieza).message;
};
const corridaDeAcuity = async () => {
  await db.execute(sql`alter table acuity_import_run disable trigger user`);
  const cols = (await db.execute(sql`select column_name as c, data_type as d from information_schema.columns where table_name = 'acuity_import_run' and is_nullable = 'NO' and column_default is null`)).rows as { c: string; d: string }[];
  const valor = (d: string) => (d === 'jsonb' ? `'{}'` : d.startsWith('timestamp') || d === 'date' ? `'2026-12-29'` : d === 'integer' ? '0' : d === 'uuid' ? 'gen_random_uuid()' : `'x'`);
  await db.execute(sql.raw(`insert into acuity_import_run (${cols.map((x) => x.c).join(', ')}) values (${cols.map((x) => valor(x.d)).join(', ')})`));
};
/** Todos los conteos de la base, para comparar. */
const foto = async (d: Db = db) => Object.fromEntries(await Promise.all((await publicTableNames(d)).map(async (n) => [n, await cuenta(d, n)] as const)));

describe('la clasificación de las tablas', () => {
  const delEsquema = (Object.values(schema) as unknown[]).filter((x): x is PgTable => is(x, PgTable));

  it('toda tabla del esquema dice si se va o se queda (si falla: clasifica la nueva en TABLAS, src/lib/apertura/limpieza.ts)', () => {
    expect(TABLAS.map((x) => x.tabla).sort()).toEqual([...new Set(delEsquema.map((x) => getTableName(x)))].sort());
  });

  it('la base de verdad no tiene otras; con una nueva, se niega', async () => {
    expect(await tablasSinClasificar(db)).toEqual([]);
    await db.execute(sql`create table tabla_nueva (id int)`);
    expect(await tablasSinClasificar(db)).toEqual(['tabla_nueva']);
    expect((await seco()).impedimentos.join()).toContain('tabla_nueva');
    expect(await falla(aplicarLimpieza(db, SIN, 'x', AHORA, nunca))).toContain('tabla_nueva');
  });

  it('se borra primero lo que apunta y después lo apuntado', () => {
    const orden = TABLAS.filter((x) => x.que !== 'queda').map((x) => x.tabla);
    for (const tabla of delEsquema) {
      const de = orden.indexOf(getTableName(tabla));
      if (de < 0) continue;
      for (const fk of getTableConfig(tabla).foreignKeys) {
        const a = orden.indexOf(getTableName(fk.reference().foreignTable));
        if (a >= 0 && a !== de) expect(de, `${orden[de]} va antes que ${orden[a]}`).toBeLessThan(a);
      }
    }
  });

  it('cada candado que frena un borrado está en la lista, y ninguno de más', async () => {
    const { rows } = await db.execute(sql`select c.relname as tabla, g.tgname as candado from pg_trigger g join pg_class c on c.oid = g.tgrelid where not g.tgisinternal and (g.tgtype & 8) = 8 and (g.tgtype & 1) = 1`);
    const seVan = new Set(TABLAS.filter((x) => x.que !== 'queda').map((x) => x.tabla));
    const enBase = (rows as { tabla: string; candado: string }[]).filter((r) => seVan.has(r.tabla) && r.tabla !== 'folio_counter').map((r) => `${r.tabla}.${r.candado}`);
    const deEditar = ['cash_cut_line.cash_cut_line_no_editar', 'folio_counter.folio_counter_avanza'];
    expect(CANDADOS.map((c) => `${c.tabla}.${c.candado}`).sort()).toEqual([...enBase, ...deEditar].sort());
  });
});

it('cada tipo de renglón de la bitácora dice si se va o se queda (si falla: decide el nuevo en BITACORA_QUE_SE_VA o aquí)', () => {
  // `clase` va aparte: se van las de las clases que se borran.
  const seQuedan = ['clase', 'dia', 'equipo', 'estudio', 'galeria', 'horario', 'icono', 'nomina', 'paquete', 'politica', 'publicacion', 'puesto', 'reformer', 'solicitud', 'textos', 'user'];
  expect(Object.keys(PERMISO_DE_ENTIDAD).filter((x) => !BITACORA_QUE_SE_VA.includes(x) && !seQuedan.includes(x))).toEqual([]);
});

describe('el seco', () => {
  it('la escena de la prueba trae algo en todas las tablas que se tocan', async () => {
    const f = await foto();
    expect(TABLAS.filter((x) => x.que !== 'queda' && !ACUITY.includes(x.tabla) && !f[x.tabla]).map((x) => x.tabla)).toEqual([]);
  });

  it('no cambia nada y corre en una transacción de solo lectura', async () => {
    const antes = await foto();
    const s = await seco();
    expect(s.soloLectura).toBe(true);
    expect(await foto()).toEqual(antes);
    expect(s.impedimentos).toEqual([]);
    expect(s.codigo).toMatch(/^[0-9a-f]{12}$/);
  });

  it('cuenta lo que se va y lo que se queda', async () => {
    const s = await seco();
    const de = (n: string) => s.tablas.find((x) => x.tabla === n)!;
    expect(de('student')).toMatchObject({ van: 2, quedan: 0 });
    expect(de('class_session')).toMatchObject({ van: 2, quedan: 4 });
    expect(de('cash_cut')).toMatchObject({ van: 1, quedan: 1 });
    expect(de('audit_log')).toMatchObject({ van: 7, quedan: 3 });
    expect(de('team_member')).toMatchObject({ van: 0, quedan: 2 });
    expect(s.folios).toEqual({ pago: 2, devolucion: 2 });
    expect(s.arranqueCents).toBe(210000);
  });

  it('enseña las clases futuras canceladas, movidas o con otra coach, sin el motivo que escribió el equipo', async () => {
    const s = await seco();
    expect(s.clasesPorVer).toEqual([
      'Mar 29 dic, 6:00 PM · Gaby · cancelada, con motivo escrito (léelo en el panel)',
      'Mar 29 dic, 7:00 PM · Gaby · movida (era a las 6:00 PM)',
      'Mié 30 dic, 6:00 PM · Cami · con otra coach (en el horario es Gaby)',
    ]);
  });

  it('enseña también las que traen nota del equipo y las que se abrieron solas, sin escribir la nota', async () => {
    await db.update(schema.classSession).set({ staffNote: `Hablar con ${NOMBRE_ALUMNA}`, abiertaSolaAt: AHORA }).where(eq(schema.classSession.id, e.futura));
    const s = await seco();
    expect(s.clasesPorVer[0]).toBe('Mar 29 dic, 8:00 AM · Gaby · con nota del equipo (léela en el panel), abierta sola');
    expect(s.clasesPorVer).toHaveLength(4);
    expect(s.clasesPorVer.join()).not.toContain(NOMBRE_ALUMNA.split(' ')[0]);
  });

  it('dice el dinero que se va, por forma de pago; lo que no se cobró va aparte', async () => {
    const { rows } = await db.execute(sql`select coalesce(sum(amount_cents), 0)::int as n from payment where method = 'efectivo' and status = 'pagado'`);
    const antes = Number((rows[0] as { n: number }).n);
    await ventaDeCajaDePrueba(db, { studentId: e.bea, typeKey: '12', pagos: [{ method: 'efectivo', amountCents: 10000 }, { method: 'terminal', amountCents: 200000 }], now: AHORA });
    await compraDePrueba(db, { studentId: e.ana, now: AHORA });
    await db.insert(schema.cashMovement).values({ kind: 'entrada', method: 'efectivo', amountCents: 50000, note: 'Fondo', createdAt: AHORA });
    const de = async (forma: string) => (await seco()).dinero.filter((x) => x.forma === forma);
    expect(await de('Efectivo')).toEqual([{ forma: 'Efectivo', cents: antes + 10000, pagos: expect.any(Number) }]);
    expect(await de('Terminal')).toEqual([{ forma: 'Terminal', cents: 200000, pagos: 1 }]);
    expect(await de('En línea, de mentira')).toHaveLength(1);
    expect(await de('En línea, de mentira (pendiente, no se cobró aquí)')).toHaveLength(1);
    expect(await de('Entradas de efectivo a la caja')).toEqual([{ forma: 'Entradas de efectivo a la caja', cents: 50000, pagos: 1 }]);
  });

  it('el código es el mismo si nada cambió, y otro si cambió un pago, una reserva o lo pedido', async () => {
    const a = await seco();
    expect((await verSeco(db, SIN, new Date(AHORA.getTime() + 60_000), nunca)).codigo).toBe(a.codigo);
    await db.update(schema.booking).set({ status: 'cancelada' });
    const b = await seco();
    expect(b.codigo).not.toBe(a.codigo);
    const [{ email }] = await db.select().from(schema.student).where(eq(schema.student.id, e.bea));
    expect((await seco({ ...SIN, conservar: [email] })).codigo).not.toBe(b.codigo);
  });
});

describe('aplicar', () => {
  it('se va todo lo de prueba, lo demás queda igual y los folios vuelven a 1', async () => {
    const antes = await foto();
    const fijas = await db.execute(sql`select * from package_type order by id`);
    const candados = () => db.execute(sql`select tgrelid::regclass::text as tabla, pg_get_triggerdef(oid) as definicion, tgenabled::text as estado from pg_trigger where not tgisinternal order by 1, 2`);
    const puestos = (await candados()).rows;
    expect(puestos.length).toBeGreaterThan(CANDADOS.length - 1);
    const s = await seco();
    const r = await aplicarLimpieza(db, SIN, s.codigo!, AHORA, nunca);
    const despues = await foto();
    for (const x of TABLAS) {
      const de = s.tablas.find((y) => y.tabla === x.tabla)!;
      const marca = x.tabla === 'system_state' ? 1 : 0; // la de que ya se hizo
      expect([x.tabla, despues[x.tabla]]).toEqual([x.tabla, de.quedan + marca]);
      if (x.que === 'queda') expect([x.tabla, despues[x.tabla]]).toEqual([x.tabla, antes[x.tabla] + marca]);
    }
    expect(r.tablas.every((x) => x.van === 0)).toBe(true);
    expect(await db.select().from(schema.folioCounter).orderBy(schema.folioCounter.kind)).toEqual([{ kind: 'devolucion', nextNumber: 1 }, { kind: 'pago', nextNumber: 1 }]);
    expect((await db.execute(sql`select * from package_type order by id`)).rows).toEqual(fijas.rows);
    expect((await candados()).rows).toEqual(puestos);
    expect(nunca).not.toHaveBeenCalled();
  });

  it('las clases futuras quedan tal como estaban y sin rastro de reservas; el arranque queda, en ceros', async () => {
    const futuras = () => db.execute(sql`select * from class_session where starts_at > ${AHORA.toISOString()}::timestamptz order by id`);
    const antes = (await futuras()).rows;
    await aplicarLimpieza(db, SIN, (await seco()).codigo!, AHORA, nunca);
    expect((await futuras()).rows).toEqual(antes);
    expect(antes).toHaveLength(4);
    const { rows } = await db.execute(sql`select c.number, c.kind, l.method, l.expected_cents, l.counted_cents, l.difference_cents from cash_cut c join cash_cut_line l on l.cut_id = c.id order by l.method`);
    expect(rows).toEqual(['efectivo', 'terminal', 'transferencia'].map((method) => ({ number: 1, kind: 'arranque', method, expected_cents: 0, counted_cents: 0, difference_cents: 0 })));
  });

  it('de la bitácora solo queda lo del equipo, sin ningún nombre de alumna', async () => {
    await aplicarLimpieza(db, SIN, (await seco()).codigo!, AHORA, nunca);
    const quedan = (await db.select({ s: schema.auditLog.summary }).from(schema.auditLog)).map((x) => x.s);
    expect(quedan).toHaveLength(3);
    expect(quedan.every((x) => x.startsWith('SE QUEDA'))).toBe(true);
  });

  it('los candados vuelven a frenar y la primera venta de verdad sale con el folio 1', async () => {
    await aplicarLimpieza(db, SIN, (await seco()).codigo!, AHORA, nunca);
    const { rows } = await db.execute(sql`select tgname from pg_trigger where not tgisinternal and tgenabled <> 'O'`);
    expect(rows).toEqual([]);
    const id = await makeStudent(db, 'De verdad');
    const v = await ventaDeCajaDePrueba(db, { studentId: id, typeKey: '12', conRecibo: true, now: AHORA });
    expect(v.recibo!.folio).toBe('L-0001');
    expect(mensajeDe(await db.execute(sql`delete from sale`).then(() => null, (x: unknown) => x))).toContain('El dinero no se borra');
  });

  it('con otro código, o si algo cambió después del seco, no toca nada', async () => {
    const s = await seco();
    expect(await falla(aplicarLimpieza(db, SIN, 'aaaaaaaaaaaa', AHORA, nunca))).toMatch(/código/);
    await grantPackage(db, SISTEMA, { studentId: e.bea, typeKey: '3' }, AHORA);
    const antes = await foto();
    expect(await falla(aplicarLimpieza(db, SIN, s.codigo!, AHORA, nunca))).toMatch(/cambió/);
    expect(await foto()).toEqual(antes);
  });

  it('si algo falla a la mitad, se deshace todo y los candados siguen puestos', async () => {
    const s = await seco();
    const antes = await foto();
    // Una llave nueva que la limpieza no conoce: el borrado de las alumnas no puede pasar.
    await db.execute(sql`alter table setting add column alumna text references student(id)`);
    await db.execute(sql`insert into setting (key, value, alumna) values ('x', '{}', ${e.ana})`);
    await expect(aplicarLimpieza(db, SIN, s.codigo!, AHORA, nunca)).rejects.toThrow();
    expect(await foto()).toEqual({ ...antes, setting: antes.setting + 1 });
    expect((await db.execute(sql`select 1 from pg_trigger where not tgisinternal and tgenabled <> 'O'`)).rows).toEqual([]);
  });
});

describe('las marcas de «ya tomó la clase muestra» de cuentas de prueba borradas', () => {
  const MARCAS = { 'una-huella': { correos: ['a', 'b'], celulares: ['c'] }, otra: { correos: ['d'], celulares: [] } };
  const estado = async () => (await db.execute(sql`select key, value, updated_at from system_state where key not in ('muestra.borradas', 'apertura.base_limpia') order by key`)).rows;
  it('el seco dice cuántas se van, y se borran; del estado del sistema no cambia nada más', async () => {
    await writeState(db, 'muestra.borradas', MARCAS);
    const antes = await estado();
    expect(antes.length).toBeGreaterThan(0);
    const s = await seco();
    expect(s.marcasDeMuestra).toEqual({ correos: 3, celulares: 1 });
    expect(s.tablas.find((x) => x.tabla === 'system_state')).toMatchObject({ van: 1, quedan: antes.length });
    const r = await aplicarLimpieza(db, SIN, s.codigo!, AHORA, nunca);
    expect(r.marcasDeMuestra).toEqual({ correos: 0, celulares: 0 });
    expect(await readState(db, 'muestra.borradas')).toBeNull();
    expect(await estado()).toEqual(antes);
  });
  it('una marca nueva después del seco cambia el código', async () => {
    const { codigo } = await seco();
    await writeState(db, 'muestra.borradas', MARCAS);
    const b = await seco();
    expect(b.codigo).not.toBe(codigo);
    await writeState(db, 'muestra.borradas', { otra: MARCAS.otra });
    expect((await seco()).codigo).not.toBe(b.codigo);
  });
  it('si la limpieza no se termina, siguen ahí', async () => {
    await writeState(db, 'muestra.borradas', MARCAS);
    await falla(aplicarLimpieza(db, SIN, 'x', AHORA, nunca));
    expect(await readState(db, 'muestra.borradas')).toEqual(MARCAS);
  });
});

describe('--conservar', () => {
  it('la cuenta y sus datos se quedan; sus reservas, paquetes y compras de prueba se van', async () => {
    const [{ email }] = await db.select().from(schema.student).where(eq(schema.student.id, e.bea));
    const o: Opciones = { ...SIN, conservar: [email.toUpperCase()] };
    const s = await seco(o);
    await aplicarLimpieza(db, o, s.codigo!, AHORA, nunca);
    const quedan = await db.select().from(schema.student);
    expect(quedan).toHaveLength(1);
    expect(quedan[0]).toMatchObject({ id: e.bea, phone: '+52 998 000 1111', celebratedGoal: 0, noClassesNoticeAt: null });
    for (const n of ['student_session', 'student_account', 'student_health', 'student_note', 'student_notification_pref', 'push_subscription']) expect([n, await cuenta(db, n)]).toEqual([n, 1]);
    for (const n of ['booking', 'student_package', 'sale', 'payment', 'credit_movement', 'student_notification']) expect([n, await cuenta(db, n)]).toEqual([n, 0]);
  });

  it('una cuenta que no existe se dice sin escribir el correo', async () => {
    const s = await seco({ ...SIN, conservar: ['nadie@correo.mx'] });
    expect(s.codigo).toBeNull();
    expect(s.impedimentos.join()).toMatch(/--conservar/);
    expect(s.impedimentos.join()).not.toContain('nadie');
  });
});

describe('los seguros', () => {
  const real = async (o: { pagado?: boolean; sinRef?: boolean } = {}) => {
    const c = await compraDePrueba(db, { studentId: e.ana, now: AHORA, pendiente: null });
    const [p] = await db.insert(schema.payment).values({ saleId: c.saleId, method: 'en_linea', amountCents: c.totalCents, status: 'pendiente', provider: 'conekta', providerRef: o.sinRef ? null : `ord_${c.saleId.slice(0, 8)}`, createdAt: AHORA }).returning();
    if (o.pagado ?? true) await pagoEnLineaPagadoDePrueba(db, { paymentId: p.id, now: AHORA });
    return p;
  };
  /** Se niega en el seco (sin código) y al aplicar, y no cambia nada. */
  const seNiega = async (o: Opciones, texto: RegExp, consultar: ConsultarPagos = nunca) => {
    const antes = await foto();
    const s = await seco(o, consultar);
    expect(s.codigo).toBeNull();
    expect(s.impedimentos.join('\n')).toMatch(texto);
    expect(await falla(aplicarLimpieza(db, o, 'x', AHORA, consultar))).toMatch(texto);
    expect(await foto()).toEqual(antes);
  };

  it('con una decisión del pago a coaches de una clase, o con un periodo cerrado, se niega', async () => {
    const [clase] = await db.select().from(schema.classSession).limit(1);
    const quien = { por: 'Ana', porId: 'u1', createdAt: AHORA };
    const [d] = await db.insert(schema.nominaClase).values({ claseId: clase.id, coachId: clase.coachId, tipo: 'suplencia', ...quien }).returning();
    await seNiega(SIN, /Ya hay pago a coaches: la limpieza no aplica\./);
    await db.delete(schema.nominaClase).where(eq(schema.nominaClase.id, d.id));
    expect((await seco()).impedimentos).toEqual([]);
    await db.insert(schema.nominaCierre).values({ id: randomUUID(), desde: '2026-12-16', hasta: '2026-12-31', cada: 'quincena', corto: false, totalCents: 0, contarFaltas: false, pagarVacias: true, reglas: [], ...quien });
    await seNiega(SIN, /Ya hay pago a coaches: la limpieza no aplica\./);
  });

  it('con una corrida de Acuity, se niega', async () => {
    await corridaDeAcuity();
    await seNiega(SIN, /Acuity/);
  });

  it('con un pago real que no se nombró, se niega y dice cuál, sin decir de quién', async () => {
    const p = await real();
    await seNiega(SIN, new RegExp(p.id));
    expect((await seco()).impedimentos.join()).not.toContain(NOMBRE_ALUMNA);
  });
  it('aunque ese pago no se haya cobrado', async () => {
    await real({ pagado: false });
    await seNiega(SIN, /Conekta/);
  });
  it('con uno nombrado y otro de más, se niega', async () => {
    const p = await real();
    const otro = await real();
    await seNiega({ ...SIN, pagosDePrueba: [p.id] }, new RegExp(otro.id), si);
  });
  it('nombrado y devuelto completo según Conekta: se borra con lo demás', async () => {
    const p = await real();
    await avisoGuardadoDePrueba(db, { proveedor: 'conekta', tipo: 'cobro.pagado', paymentId: p.id, processedAt: AHORA, result: 'aplicado' });
    const consultar = vi.fn(si);
    const o = { ...SIN, pagosDePrueba: [p.id.toUpperCase()] };
    const s = await seco(o, consultar);
    expect(s.impedimentos).toEqual([]);
    await aplicarLimpieza(db, o, s.codigo!, AHORA, consultar);
    expect(consultar).toHaveBeenCalledTimes(2); // una en el seco y otra al aplicar
    expect(consultar).toHaveBeenLastCalledWith([{ id: p.id, provider: 'conekta', providerRef: p.providerRef, amountCents: p.amountCents, status: 'pagado' }]);
    expect(await cuenta(db, 'payment')).toBe(0);
  });
  it('nombrado y Conekta dice otra cosa, o no contesta: se niega', async () => {
    const p = await real();
    const o = { ...SIN, pagosDePrueba: [p.id] };
    await seNiega(o, /sigue pendiente/, contesta({ sePuede: null, motivo: 'La devolución sigue pendiente.' }));
    await seNiega(o, /no contestó/, contesta({ sePuede: null, motivo: 'Conekta no contestó.' }));
  });
  it('varios nombrados, cada uno con su comprobación: se borran juntos', async () => {
    const devuelto = await real();
    const rechazado = await real({ pagado: false });
    await db.update(schema.payment).set({ status: 'vencido', closedAt: AHORA }).where(eq(schema.payment.id, rechazado.id));
    await avisoGuardadoDePrueba(db, { proveedor: 'conekta', tipo: 'cobro.fallido', paymentId: rechazado.id, processedAt: AHORA, result: 'aplicado' });
    const consultar: ConsultarPagos = async (pagos: readonly PagoPorConsultar[]) => pagos.map((p) => ({ sePuede: p.id === devuelto.id ? 'devuelto' : 'nunca_cobrado' }));
    const o = { ...SIN, pagosDePrueba: [rechazado.id, devuelto.id, devuelto.id.toUpperCase()] };
    const s = await seco(o, consultar);
    expect(s.impedimentos).toEqual([]);
    // Sin orden: los dos nacen a la misma hora y entonces los ordena su id, que es al azar.
    expect(s.pagos).toHaveLength(2);
    expect(s.pagos).toEqual(expect.arrayContaining([{ id: devuelto.id, sePuede: 'devuelto' }, { id: rechazado.id, sePuede: 'nunca_cobrado' }]));
    await aplicarLimpieza(db, o, s.codigo!, AHORA, consultar);
    expect(await cuenta(db, 'payment')).toBe(0);
  });
  it('varios nombrados y uno que no se puede: se niega y dice cuál', async () => {
    const [bien, mal] = [await real(), await real({ pagado: false })];
    const consultar: ConsultarPagos = async (pagos) => pagos.map((p) => (p.id === bien.id ? { sePuede: 'devuelto' } : { sePuede: null, motivo: 'Todavía se podría pagar.' }));
    await seNiega({ ...SIN, pagosDePrueba: [bien.id, mal.id] }, new RegExp(`${mal.id}.*Todavía se podría pagar`), consultar);
  });
  it('uno sin referencia también se pregunta', async () => {
    const p = await real({ pagado: false, sinRef: true });
    await db.update(schema.payment).set({ status: 'vencido', closedAt: AHORA }).where(eq(schema.payment.id, p.id));
    const consultar = vi.fn(nadaCobrado);
    expect((await seco({ ...SIN, pagosDePrueba: [p.id] }, consultar)).impedimentos).toEqual([]);
    expect(consultar).toHaveBeenCalledWith([expect.objectContaining({ id: p.id, providerRef: null, status: 'vencido' })]);
  });
  it('aquí está pagado y Conekta dice que nunca se cobró: no cuadra, se niega', async () => {
    const p = await real();
    await seNiega({ ...SIN, pagosDePrueba: [p.id] }, /aquí está pagado/, nadaCobrado);
  });
  it('si el pago cambió mientras se preguntaba, se niega', async () => {
    const p = await real({ pagado: false });
    const consultar: ConsultarPagos = async (pagos) => {
      await pagoEnLineaPagadoDePrueba(db, { paymentId: p.id, now: AHORA });
      return pagos.map(() => ({ sePuede: 'nunca_cobrado' }));
    };
    expect((await seco({ ...SIN, pagosDePrueba: [p.id] }, consultar)).impedimentos.join()).toMatch(/cambió mientras/);
  });
  it('uno que no existe, uno de caja, uno simulado o algo que no es un id: se niega sin preguntar', async () => {
    for (const id of ['4b1d6d0e-6f0c-4a3e-9d6a-0d8d1c9a7b11', e.caja.paymentIds[0], e.compra.paymentId!, 'hola']) await seNiega({ ...SIN, pagosDePrueba: [id] }, /--pago-de-prueba/);
    expect(nunca).not.toHaveBeenCalled();
  });
  it('un aviso real de dinero que no es de ese pago: se niega y dice cuál; los que la app ya sabe que no mueven dinero no estorban', async () => {
    await avisoGuardadoDePrueba(db, { proveedor: 'conekta', tipo: 'otro', raw: { type: 'order.created' }, processedAt: AHORA, result: 'ignorado' });
    expect((await seco()).impedimentos).toEqual([]);
    await avisoGuardadoDePrueba(db, { proveedor: 'conekta', tipo: 'cobro.pagado', eventoId: '637306fb5eeaad00015eeb6f', raw: { type: 'order.paid' }, receivedAt: at('2026-12-28', '20:15') });
    await seNiega(SIN, /637306fb5eeaad00015eeb6f · order\.paid · Lun 28 dic, 8:15 PM/);
  });
  it.each<[string, { processedAt: Date | null; result: 'no_cuadra' | 'error' | 'aplicado' | null }]>([
    ['está en «Por revisar»', { processedAt: AHORA, result: 'no_cuadra' }],
    ['falló', { processedAt: null, result: 'error' }],
    ['falló y después se aplicó', { processedAt: AHORA, result: 'aplicado' }],
    ['no se ha leído', { processedAt: null, result: null }],
  ])('un aviso de un tipo que la app no conoce y que %s: se niega y dice cuál', async (_n, como) => {
    await avisoGuardadoDePrueba(db, { proveedor: 'conekta', tipo: 'otro', eventoId: 'ev-raro', raw: { type: 'order.fraudulent' }, receivedAt: at('2026-12-28', '20:15'), ...como });
    await seNiega(SIN, /ev-raro · order\.fraudulent · Lun 28 dic, 8:15 PM/);
  });
  it('de un aviso solo se escribe lo que tiene forma de id y de tipo', async () => {
    await avisoGuardadoDePrueba(db, { proveedor: 'conekta', tipo: 'otro', eventoId: 'alguien@correo.mx', raw: { type: 'Nombre Secreto' }, processedAt: AHORA, result: 'no_cuadra' });
    const texto = (await seco()).impedimentos.join('\n');
    expect(texto).toMatch(/aviso/);
    expect(texto).not.toMatch(/@|Secreto/);
  });
  // El tipo está escrito en /docs/webhook (2026-07-29) como `webhook_ping` y en /reference/testwebhook (2026-04-22) como `webhook.ping`.
  it.each([['webhook_ping'], ['webhook.ping']])('la prueba que Conekta manda al webhook (%s), como la deja la app, no atora la limpieza, y se dice', async (type) => {
    const aviso = avisoDeConekta({ id: '637306fb5eeaad00015eeb70', type, livemode: true, data: { object: { id: '6386a1d71687bc002131cb6f', object: 'webhook' } } });
    expect(aviso).toMatchObject({ tipo: 'otro', mueveDinero: false });
    await avisoGuardadoDePrueba(db, { proveedor: 'conekta', tipo: aviso.tipo, eventoId: aviso.eventoId, raw: { type }, processedAt: AHORA, result: 'ignorado' });
    const s = await seco();
    expect(s.impedimentos).toEqual([]);
    expect(s.avisosDePrueba).toBe(1);
    await aplicarLimpieza(db, SIN, s.codigo!, AHORA, nunca);
    expect(await cuenta(db, 'gateway_event')).toBe(0);
  });
  it.each([['webhook.created'], ['webhook_ping.paid'], ['WEBHOOK_PING']])('%s no es esa prueba: se niega', async (type) => {
    await avisoGuardadoDePrueba(db, { proveedor: 'conekta', tipo: 'otro', raw: { type }, processedAt: AHORA, result: 'no_cuadra' });
    expect((await seco()).avisosDePrueba).toBe(0);
    await seNiega(SIN, /aviso/);
  });
  it('aunque su tipo crudo diga que es esa prueba, uno que la app leyó como dinero, o ligado a un pago, se niega', async () => {
    const id = await avisoGuardadoDePrueba(db, { proveedor: 'conekta', tipo: 'cobro.pagado', raw: { type: 'webhook_ping' } });
    await seNiega(SIN, /aviso/);
    await sinAviso(id);
    await avisoGuardadoDePrueba(db, { proveedor: 'conekta', tipo: 'otro', raw: { type: 'webhook_ping' }, paymentId: e.compra.paymentId, processedAt: AHORA, result: 'no_cuadra' });
    await seNiega(SIN, /aviso/);
  });
  const sinAviso = async (id: string) => {
    await db.execute(sql`alter table gateway_event disable trigger user`);
    await db.execute(sql`delete from gateway_event where id = ${id}`);
    await db.execute(sql`alter table gateway_event enable trigger user`);
  };

  describe('--aviso-de-prueba: un aviso de dinero ajeno', () => {
    const EVENTO = '637306fb5eeaad00015eeb6f';
    const PAGO_ID = '9c0f7f55-2f0b-4f0c-8f7e-3c1f0a5b2d22';
    const o: Opciones = { ...SIN, avisosDePrueba: [EVENTO] };
    const crudo = (objeto: Record<string, unknown> = {}, type = 'order.paid', mas: Record<string, unknown> = {}) => ({ id: EVENTO, type, livemode: false, data: { object: { id: 'ord_2tAjena', object: 'order', livemode: false, ...objeto } }, ...mas });
    const llego = (como: Parameters<typeof avisoGuardadoDePrueba>[1] = {}) => avisoGuardadoDePrueba(db, { proveedor: 'conekta', tipo: 'cobro.pagado', eventoId: EVENTO, raw: crudo(), receivedAt: at('2026-12-28', '20:15'), processedAt: AHORA, result: 'no_cuadra', ...como });
    const dice = (r: RespuestaAviso) => vi.fn<ConsultarAvisos>(async (avisos) => avisos.map(() => r));
    const noExiste = dice({ sePuede: 'no_existe', pagoId: null });
    const noPregunta = vi.fn<ConsultarAvisos>(async () => { throw new Error('no debía preguntar'); });
    const secoCon = (avisos: ConsultarAvisos, op: Opciones = o, pagos: ConsultarPagos = nunca) => verSeco(db, op, AHORA, pagos, avisos);
    const niega = async (texto: RegExp, avisos: ConsultarAvisos = noPregunta, op: Opciones = o, pagos: ConsultarPagos = nunca) => {
      const antes = await foto();
      const s = await secoCon(avisos, op, pagos);
      expect(s.codigo).toBeNull();
      expect(s.impedimentos.join('\n')).toMatch(texto);
      expect(await falla(aplicarLimpieza(db, op, 'x', AHORA, pagos, avisos))).toMatch(texto);
      expect(await foto()).toEqual(antes);
    };

    it('el mensaje de hoy enseña el id que se nombra y cómo', async () => {
      await llego();
      await seNiega(SIN, /--aviso-de-prueba[\s\S]*637306fb5eeaad00015eeb6f · order\.paid/);
    });
    it.each<[RespuestaAviso['sePuede'] & string]>([['no_existe'], ['devuelto']])('Conekta confirma «%s»: el seco lo lista, y se borra con lo demás; se pregunta en el seco y otra vez al aplicar', async (sePuede) => {
      await llego();
      const consultar = dice({ sePuede, pagoId: null });
      const s = await secoCon(consultar);
      expect(s.impedimentos).toEqual([]);
      expect(s.avisosNombrados).toEqual([{ id: EVENTO, tipo: 'order.paid', sePuede }]);
      await aplicarLimpieza(db, o, s.codigo!, AHORA, nunca, consultar);
      expect(consultar).toHaveBeenCalledTimes(2);
      expect(consultar).toHaveBeenLastCalledWith([{ id: EVENTO, eventoId: EVENTO, tipo: 'order.paid', orden: 'ord_2tAjena', pagoId: null, livemode: false }]);
      expect(await cuenta(db, 'gateway_event')).toBe(0);
    });
    it('de un cargo, la orden es la de su order_id', async () => {
      await llego({ tipo: 'cobro.rechazado', raw: crudo({ id: 'ch_1', object: 'charge', order_id: 'ord_2tAjena' }, 'charge.declined') });
      await secoCon(noExiste);
      expect(noExiste).toHaveBeenLastCalledWith([expect.objectContaining({ tipo: 'charge.declined', orden: 'ord_2tAjena' })]);
    });
    it('el código es de todos los nombrados, en cualquier orden y aunque se repitan; con uno de menos no sirve', async () => {
      await avisoGuardadoDePrueba(db, { proveedor: 'conekta', tipo: 'otro', eventoId: 'ev-2', raw: crudo({ id: 'ord_2tDos' }, 'order.fraud_check'), processedAt: AHORA, result: 'no_cuadra' });
      await llego();
      const dos = { ...SIN, avisosDePrueba: [EVENTO, 'ev-2'] };
      const s = await secoCon(noExiste, dos);
      expect(s.avisosNombrados).toHaveLength(2);
      expect((await secoCon(noExiste, { ...SIN, avisosDePrueba: ['ev-2', ` ${EVENTO} `, 'ev-2'] })).codigo).toBe(s.codigo);
      // Con uno solo, ni ese código sirve ni el seco da otro: el que no se nombró sigue deteniendo.
      expect(await falla(aplicarLimpieza(db, o, s.codigo!, AHORA, nunca, noExiste))).toMatch(/ev-2/);
      expect((await secoCon(noExiste)).impedimentos.join('\n')).toMatch(/Hay 1 aviso[\s\S]*ev-2/);
    });
    it('si al aplicar Conekta ya no lo confirma, no se borra nada', async () => {
      await llego();
      const { codigo } = await secoCon(noExiste);
      const antes = await foto();
      expect(await falla(aplicarLimpieza(db, o, codigo!, AHORA, nunca, dice({ sePuede: null, motivo: 'Conekta no contestó.' })))).toMatch(/no contestó/);
      expect(await foto()).toEqual(antes);
    });
    it('Conekta tiene duda, o no hubo respuesta por ese: se niega con su motivo', async () => {
      await llego();
      await niega(/637306fb5eeaad00015eeb6f: ese aviso no se puede pasar\. Todavía se podría pagar/, dice({ sePuede: null, motivo: 'Todavía se podría pagar.' }));
      await niega(/No hubo respuesta/, async () => []);
      // Sin quien pregunte, también.
      expect((await verSeco(db, o, AHORA, nunca)).codigo).toBeNull();
    });
    it('el aviso habla de dinero y Conekta dice que esa orden nunca se cobró: no cuadra, se niega; si solo dice que venció, pasa', async () => {
      const id = await llego();
      const consultar = dice({ sePuede: 'nunca_cobrado', pagoId: null });
      await niega(/No cuadra/, consultar);
      await sinAviso(id);
      await llego({ tipo: 'cobro.vencido', raw: crudo({}, 'order.expired') });
      expect((await secoCon(consultar)).impedimentos).toEqual([]);
    });
    it.each<[string, Parameters<typeof avisoGuardadoDePrueba>[1], RegExp]>([
      ['sin objeto', { raw: { id: EVENTO, type: 'order.paid', livemode: false } }, /una sola orden/],
      ['sin orden', { raw: crudo({ id: null }) }, /una sola orden/],
      ['un cargo sin orden', { raw: crudo({ id: 'ch_1' }, 'charge.declined') }, /una sola orden/],
      ['con algo que no es una orden', { raw: crudo({ id: '../customers' }) }, /una sola orden/],
      ['de otra cosa', { raw: crudo({}, 'payout.created') }, /una sola orden/],
      ['de dos órdenes', { raw: crudo({ order_id: 'ord_2tOtra' }) }, /una sola orden/],
      ['un cargo cuyo id es otra orden', { raw: crudo({ id: 'ord_2tOtra', order_id: 'ord_2tAjena' }, 'charge.declined') }, /una sola orden/],
      ['con otra orden más adentro', { raw: crudo({ charges: { data: [{ id: 'ch_1', order_id: 'ord_2tOtra' }] } }) }, /una sola orden/],
      ['una consulta guardada, que no es un aviso de Conekta', { eventoId: EVENTO, raw: { lumaConsulta: { referencia: 'ord_2tAjena' } } }, /una sola orden/],
      ['un texto que no es JSON', { raw: { cuerpo: 'ord_2tAjena' } }, /una sola orden/],
      ['que dice ser de dos pagos', { raw: crudo({ metadata: { pago_id: PAGO_ID }, external_reference: '4b1d6d0e-6f0c-4a3e-9d6a-0d8d1c9a7b11' }) }, /de qué pago/],
      ['con un pago_id que no se entiende', { raw: crudo({ metadata: { pago_id: 7 } }) }, /de qué pago/],
      ['un contracargo', { tipo: 'contracargo', raw: crudo({}, 'order.charged_back') }, /disputa/],
      ['un contracargo del cargo', { tipo: 'otro', raw: crudo({ id: 'ch_1', order_id: 'ord_2tAjena' }, 'charge.chargeback.created') }, /disputa/],
      ['un fraude', { tipo: 'otro', raw: crudo({}, 'order.fraudulent') }, /disputa/],
      ['una devolución que se echó para atrás', { tipo: 'reembolso.revertido' }, /disputa/],
      ['una devolución que falló', { tipo: 'reembolso.fallido' }, /disputa/],
      ['de otra pasarela', { proveedor: 'stripe' }, /no es de Conekta/],
    ])('%s: se niega sin preguntar', async (_n, como, texto) => {
      await llego(como);
      await niega(texto);
      expect(noPregunta).not.toHaveBeenCalled();
    });
    it('el modo que dice el aviso se manda tal cual; si se contradice o no lo dice, va sin modo (y la consulta se niega)', async () => {
      for (const [raw, livemode] of [[crudo({ livemode: true }, 'order.paid', { livemode: true }), true], [crudo({ livemode: true }), null], [crudo({}, 'order.paid', { livemode: undefined }), null]] as const) {
        const id = await llego({ raw });
        await secoCon(noExiste);
        expect(noExiste).toHaveBeenLastCalledWith([expect.objectContaining({ livemode })]);
        await sinAviso(id);
      }
    });

    it('uno que no existe, mal escrito, el id de aquí de uno que se enseña con el de Conekta, o un correo: se niega con un mensaje claro y sin repetir lo que no es un id', async () => {
      const deAqui = await llego();
      for (const id of ['637306fb5eeaad00015eeb70', EVENTO.toUpperCase(), deAqui]) await niega(new RegExp(`${id}: ese --aviso-de-prueba no es un aviso de esta base: revisa el id`), noPregunta, { ...SIN, avisosDePrueba: [id] });
      const s = await secoCon(noPregunta, { ...SIN, avisosDePrueba: ['alguien@correo.mx'] });
      expect(s.impedimentos.join()).toMatch(/Un --aviso-de-prueba no es un aviso de esta base/);
      expect(s.impedimentos.join()).not.toContain('alguien');
    });
    it('si su id de Conekta no tiene forma de id, se nombra con el de aquí', async () => {
      const deAqui = await llego({ eventoId: 'alguien@correo.mx' });
      const consultar = dice({ sePuede: 'devuelto', pagoId: null });
      expect((await secoCon(consultar, { ...SIN, avisosDePrueba: [deAqui] })).impedimentos).toEqual([]);
      expect(consultar).toHaveBeenCalledWith([expect.objectContaining({ id: deAqui, eventoId: null })]);
    });
    it('el mismo id en dos pasarelas: no se sabe cuál, se niega', async () => {
      await llego();
      await llego({ proveedor: 'stripe' });
      await niega(/más de un aviso/);
    });
    it('uno que no detiene la limpieza no se nombra', async () => {
      await llego({ tipo: 'otro', raw: crudo({}, 'order.created'), result: 'ignorado' });
      expect((await seco()).impedimentos).toEqual([]);
      await niega(/no detiene la limpieza/);
    });
    it('el id de un pago no es el de un aviso', async () => {
      const p = await real();
      await niega(/es un pago, no un aviso[\s\S]*--pago-de-prueba/, noPregunta, { ...SIN, avisosDePrueba: [p.id] });
    });
    it.each([[false], [true]])('un aviso de un pago (nombrado: %s): se niega, va con su pago', async (nombrado) => {
      const p = await real();
      const op = { ...o, pagosDePrueba: nombrado ? [p.id] : [] };
      const texto = /es de un pago de esta base[\s\S]*--pago-de-prueba/;
      const pasos: Parameters<typeof avisoGuardadoDePrueba>[1][] = [
        { paymentId: p.id },
        { raw: crudo({ id: p.providerRef }) },
        { raw: crudo({ metadata: { pago_id: p.id } }) },
        { raw: crudo({ external_reference: p.id.toUpperCase() }) },
      ];
      for (const como of pasos) {
        const id = await llego(como);
        await niega(texto, noPregunta, op, si);
        await sinAviso(id);
      }
      // El aviso de un cargo no dice de qué pago es: lo dice la orden, al preguntar.
      await llego({ tipo: 'cobro.rechazado', raw: crudo({ id: 'ch_1', order_id: 'ord_2tAjena' }, 'charge.declined') });
      await niega(texto, dice({ sePuede: 'devuelto', pagoId: p.id }), op, si);
    });
    it('si el pago ya se nombró y su aviso sigue sin ligar, dice qué hacer, no que lo nombre otra vez', async () => {
      const p = await real();
      await llego({ raw: crudo({ id: p.providerRef }) });
      await niega(/si ya lo nombraste[\s\S]*espera unos minutos[\s\S]*«Por revisar»/, noPregunta, { ...o, pagosDePrueba: [p.id] }, si);
    });
    it.each<[string, Parameters<typeof avisoGuardadoDePrueba>[1]]>([
      ['un contracargo', { tipo: 'contracargo', raw: crudo({}, 'order.charged_back') }],
      ['un contracargo que la app no reconoció', { tipo: 'otro', raw: crudo({ id: 'ch_1' }, 'charge.chargeback.created') }],
      ['una devolución que se echó para atrás', { tipo: 'reembolso.revertido', raw: crudo({}, 'order.refunded') }],
    ])('un pago nombrado con %s ya ligado a él: se niega aunque Conekta diga que se devolvió', async (_n, como) => {
      const p = await real();
      await llego({ ...como, paymentId: p.id });
      await niega(new RegExp(`${p.id}[^\\n]*disputa`), noPregunta, { ...SIN, pagosDePrueba: [p.id] }, si);
    });
    it('un pago nombrado con su aviso de pagado ligado, sin disputa, sí pasa', async () => {
      const p = await real();
      await llego({ paymentId: p.id });
      expect((await secoCon(noPregunta, { ...SIN, pagosDePrueba: [p.id] }, si)).impedimentos).toEqual([]);
    });
    it('un pago real sin nombrar sigue deteniendo, aunque el aviso pase', async () => {
      const p = await real();
      await llego();
      await niega(new RegExp(p.id), noExiste);
    });
    it('si mientras se preguntaba el aviso quedó ligado a un pago, se niega', async () => {
      const id = await llego();
      const consultar: ConsultarAvisos = async (avisos) => {
        await db.execute(sql`alter table gateway_event disable trigger user`);
        await db.execute(sql`update gateway_event set payment_id = ${e.compra.paymentId} where id = ${id}`);
        await db.execute(sql`alter table gateway_event enable trigger user`);
        return avisos.map(() => ({ sePuede: 'no_existe', pagoId: null }));
      };
      expect((await secoCon(consultar)).impedimentos.join()).toMatch(/es de un pago de esta base/);
    });
    it('repetir el comando ya hecho dice que ese aviso ya se borró y cuándo', async () => {
      await llego();
      await aplicarLimpieza(db, o, (await secoCon(noExiste)).codigo!, AHORA, nunca, noExiste);
      expect((await secoCon(noPregunta)).impedimentos.join()).toMatch(/ya no está en esta base[\s\S]*ya se hizo el Lun 28 dic, 9:00 PM/);
    });
  });

  describe('un aviso que la app no reconoce, de la orden de un pago nombrado', () => {
    const ORDEN = 'ord_2tPrueba';
    type Crudo = Record<string, unknown>;
    const deCargo = (o: Crudo = {}, type = 'charge.score_updated'): Crudo => ({ type, data: { object: { id: 'ch_1', object: 'charge', order_id: ORDEN, ...o } } });
    const deOrden = (o: Crudo = {}, type = 'order.under_fraud_review'): Crudo => ({ type, data: { object: { id: ORDEN, object: 'order', ...o } } });
    const nombrado = async () => {
      const p = await real();
      await db.execute(sql`alter table payment disable trigger user`);
      await db.update(schema.payment).set({ providerRef: ORDEN }).where(eq(schema.payment.id, p.id));
      await db.execute(sql`alter table payment enable trigger user`);
      return p.id;
    };
    // Por la puerta de verdad: así se guarda como lo guarda la app, sin ligarlo a su pago.
    const llega = async (raw: Crudo) => {
      const falso = nuevoConductorFalso('conekta');
      falso.leerAviso.mockImplementation(() => avisoDeConekta({ id: 'ev-suyo', ...raw }));
      h.conductor = falso;
      expect(await recibirAviso(db, { proveedor: 'conekta', cuerpo: JSON.stringify({ id: 'ev-suyo', ...raw }), encabezados: new Headers() }, AHORA)).toEqual({ status: 200 });
      expect((await db.select().from(schema.gatewayEvent).where(eq(schema.gatewayEvent.eventId, 'ev-suyo')))[0]).toMatchObject({ type: 'otro', result: 'no_cuadra', paymentId: null });
    };

    it.each<[string, Crudo]>([
      ['charge.score_updated', deCargo()],
      ['charge.pending_confirmation', deCargo({}, 'charge.pending_confirmation')],
      ['order.under_fraud_review', deOrden({ charges: { has_more: false, data: [] } })],
    ])('%s: no detiene, el seco dice cuántos y de qué tipo, y se borra', async (type, raw) => {
      const id = await nombrado();
      await llega(raw);
      const o = { ...SIN, pagosDePrueba: [id] };
      const s = await seco(o, si);
      expect(s.impedimentos).toEqual([]);
      expect(s.avisosDelPago).toEqual([{ tipo: type, avisos: 1 }]);
      await aplicarLimpieza(db, o, s.codigo!, AHORA, si);
      expect(await cuenta(db, 'gateway_event')).toBe(0);
    });
    it.each<[string, Crudo]>([
      ['un cargo de otra orden', deCargo({ order_id: 'ord_2tOtra' })],
      ['un cargo sin orden', deCargo({ order_id: null })],
      ['una orden parecida', deCargo({ order_id: `${ORDEN}x` })],
      ['la orden con otra letra', deCargo({ order_id: ORDEN.toUpperCase() })],
      ['la orden en una lista', deCargo({ order_id: [ORDEN] })],
      ['otra orden', deOrden({ id: 'ord_2tOtra' })],
      ['dos órdenes', deOrden({ order_id: 'ord_2tOtra' })],
      ['dos órdenes en un cargo', deCargo({ id: 'ord_2tOtra' })],
      ['su orden, y dice que es de otro pago', deOrden({ metadata: { pago_id: '4b1d6d0e-6f0c-4a3e-9d6a-0d8d1c9a7b11' } })],
      ['otra forma de aviso', deCargo({}, 'payout.created')],
      ['charge.fraudulent: es dinero en disputa', deCargo({}, 'charge.fraudulent')],
      ['charge.chargeback.created: es dinero en disputa', deCargo({}, 'charge.chargeback.created')],
      ['order.charged_back: es dinero en disputa', deOrden({}, 'order.charged_back')],
      ['un aviso sin objeto', { type: 'charge.score_updated', order_id: ORDEN }],
    ])('%s: se niega', async (_n, raw) => {
      const id = await nombrado();
      await avisoGuardadoDePrueba(db, { proveedor: 'conekta', tipo: 'otro', eventoId: 'ev-suyo', raw, processedAt: AHORA, result: 'no_cuadra' });
      await seNiega({ ...SIN, pagosDePrueba: [id] }, /ev-suyo/, si);
    });
    it('si ese pago no pasó la consulta, no cuadra o no se nombró, el aviso también detiene', async () => {
      const id = await nombrado();
      await llega(deCargo());
      await seNiega({ ...SIN, pagosDePrueba: [id] }, /ev-suyo/, contesta({ sePuede: null, motivo: 'No.' }));
      await seNiega({ ...SIN, pagosDePrueba: [id] }, /ev-suyo/, nadaCobrado);
      await seNiega(SIN, /ev-suyo/);
    });
  });
});

describe('correrla otra vez', () => {
  const OTRA: Opciones = { ...SIN, otraVez: true };
  const marca = () => readState<{ en: string; codigo: string }>(db, 'apertura.base_limpia');
  const limpiar = async (o: Opciones = SIN) => {
    const s = await seco(o);
    await aplicarLimpieza(db, o, s.codigo!, AHORA, nunca);
    return s.codigo!;
  };
  /** Una alumna de confianza que entró después, con su reserva y su compra. */
  const entraAlguien = async () => {
    const id = await makeStudent(db);
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '3' }, AHORA);
    await compraDePrueba(db, { studentId: id, now: AHORA });
    return id;
  };

  it('deja su marca, con la hora y el código, solo si de verdad se aplicó', async () => {
    await seco();
    await falla(aplicarLimpieza(db, SIN, 'aaaaaaaaaaaa', AHORA, nunca));
    expect(await marca()).toBeNull();
    const codigo = await limpiar();
    expect(await marca()).toEqual({ en: AHORA.toISOString(), codigo });
  });
  it('sin nada nuevo no hace daño, ni con las cuentas que se conservaron', async () => {
    const [{ email }] = await db.select().from(schema.student).where(eq(schema.student.id, e.bea));
    const o = { ...SIN, conservar: [email] };
    await limpiar(o);
    const antes = await foto();
    expect((await seco(o)).yaSeHizo).toMatchObject({ alumnas: 0, ventas: 0, reservas: 0, paquetes: 0 });
    await limpiar(o);
    expect(await foto()).toEqual(antes);
  });
  it('sin --conservar, la cuenta que se conservó la primera vez también cuenta', async () => {
    const [{ email }] = await db.select().from(schema.student).where(eq(schema.student.id, e.bea));
    await limpiar({ ...SIN, conservar: [email] });
    expect((await seco()).impedimentos.join()).toMatch(/1 alumna/);
    expect(await falla(aplicarLimpieza(db, SIN, 'x', AHORA, nunca))).toMatch(/1 alumna/);
    expect(await cuenta(db, 'student')).toBe(1);
  });
  it('con alguien nuevo se niega, en el seco y al aplicar, y dice cuántas hay sin decir quién', async () => {
    await limpiar();
    await entraAlguien();
    const antes = await foto();
    const s = await seco();
    expect(s.codigo).toBeNull();
    expect(s.yaSeHizo).toEqual({ en: AHORA.toISOString(), alumnas: 1, ventas: antes.sale, reservas: 0, paquetes: antes.student_package, movimientos: 0, cortes: 0 });
    expect(antes.sale).toBeGreaterThan(0);
    const texto = s.impedimentos.join('\n');
    expect(texto).toMatch(/ya se hizo/);
    expect(texto).toMatch(/1 alumna, \d+ ventas?, 0 reservas, \d+ paquetes?/);
    expect(texto).toMatch(/--otra-vez/);
    expect(await falla(aplicarLimpieza(db, SIN, 'x', AHORA, nunca))).toMatch(/--otra-vez/);
    expect(await foto()).toEqual(antes);
  });
  it('una compra nueva de una cuenta que se conserva también la detiene', async () => {
    await limpiar();
    const id = await entraAlguien();
    const [{ email }] = await db.select().from(schema.student).where(eq(schema.student.id, id));
    const s = await seco({ ...SIN, conservar: [email] });
    expect(s.codigo).toBeNull();
    expect(s.yaSeHizo).toMatchObject({ alumnas: 0 });
  });
  it('con --otra-vez sí se puede, con un código que no sirve sin él, y la marca se renueva', async () => {
    const primero = await limpiar();
    await entraAlguien();
    const s = await seco(OTRA);
    expect(s.impedimentos).toEqual([]);
    expect(await falla(aplicarLimpieza(db, SIN, s.codigo!, AHORA, nunca))).toMatch(/--otra-vez/);
    const despues = new Date(AHORA.getTime() + 3_600_000);
    await aplicarLimpieza(db, OTRA, s.codigo!, despues, nunca);
    expect(await cuenta(db, 'student')).toBe(0);
    expect(await marca()).toEqual({ en: despues.toISOString(), codigo: s.codigo });
    expect(s.codigo).not.toBe(primero);
  });
  it('con --otra-vez, una venta de caja con dinero la detiene: en la segunda no se espera ninguna', async () => {
    await limpiar();
    const id = await makeStudent(db);
    await ventaDeCajaDePrueba(db, { studentId: id, typeKey: '12', pagos: [{ method: 'transferencia', amountCents: 210000 }], conRecibo: true, now: AHORA });
    const antes = await foto();
    const s = await seco(OTRA);
    expect(s.codigo).toBeNull();
    expect(s.impedimentos.join('\n')).toMatch(/dinero de caja[\s\S]*Transferencia: \$2100\.00/);
    expect(await falla(aplicarLimpieza(db, OTRA, 'x', AHORA, nunca))).toMatch(/dinero de caja/);
    expect(await foto()).toEqual(antes);
  });
  it('con --otra-vez, un regalo en $0 no la detiene', async () => {
    await limpiar();
    await ventaDeCajaDePrueba(db, { studentId: await makeStudent(db), typeKey: '3', cortesia: true, now: AHORA });
    expect((await seco(OTRA)).impedimentos).toEqual([]);
  });
  it('un movimiento de caja o un corte nuevo cuentan como lo de después; con dinero, ni --otra-vez los borra', async () => {
    await limpiar();
    const [vacio] = await db.insert(schema.cashCut).values({ number: 2, kind: 'corte', openingFloatCents: 0, floatLeftCents: 0, createdAt: AHORA }).returning();
    await db.insert(schema.cashCutLine).values({ cutId: vacio.id, method: 'efectivo', expectedCents: 0, countedCents: 0, differenceCents: 0 });
    expect((await seco()).impedimentos.join()).toMatch(/ya se hizo[\s\S]*1 corte de caja/);
    expect((await seco(OTRA)).impedimentos).toEqual([]);
    const [conFondo] = await db.insert(schema.cashCut).values({ number: 3, kind: 'corte', openingFloatCents: 0, floatLeftCents: 50000, createdAt: AHORA }).returning();
    await db.insert(schema.cashCutLine).values({ cutId: conFondo.id, method: 'efectivo', expectedCents: 0, countedCents: 0, differenceCents: 0 });
    expect((await seco(OTRA)).impedimentos.join()).toMatch(/dinero de caja[\s\S]*1 corte/);
    await db.insert(schema.cashMovement).values({ kind: 'entrada', method: 'efectivo', amountCents: 50000, note: 'Fondo', createdAt: AHORA });
    expect((await seco()).impedimentos.join()).toMatch(/1 movimiento de caja, 2 cortes de caja/);
    expect((await seco(OTRA)).impedimentos.join()).toMatch(/Entradas de efectivo a la caja: \$500\.00/);
  });
  it('dice la hora de alta (de Cancún) de cada alumna que se iría, sin su nombre; la que se conserva no sale', async () => {
    await limpiar();
    const [una, dos] = [await makeStudent(db, NOMBRE_ALUMNA), await makeStudent(db)];
    await db.update(schema.student).set({ createdAt: at('2026-12-28', '21:40') }).where(eq(schema.student.id, una));
    await db.update(schema.student).set({ createdAt: at('2026-12-28', '21:10') }).where(eq(schema.student.id, dos));
    expect((await seco(OTRA)).altas).toEqual(['Lun 28 dic, 9:10 PM', 'Lun 28 dic, 9:40 PM']);
    const [{ email }] = await db.select().from(schema.student).where(eq(schema.student.id, dos));
    expect((await seco({ ...OTRA, conservar: [email] })).altas).toEqual(['Lun 28 dic, 9:40 PM']);
  });
  it('repetir el comando de la segunda, ya hecha, dice que ese pago ya se borró y cuándo, no que el id está mal', async () => {
    await limpiar();
    const c = await compraDePrueba(db, { studentId: await makeStudent(db), now: AHORA, pendiente: null });
    const [p] = await db.insert(schema.payment).values({ saleId: c.saleId, method: 'en_linea', amountCents: c.totalCents, status: 'pendiente', provider: 'conekta', providerRef: 'ord_1', createdAt: AHORA }).returning();
    await pagoEnLineaPagadoDePrueba(db, { paymentId: p.id, now: AHORA });
    const o = { ...OTRA, pagosDePrueba: [p.id] };
    await aplicarLimpieza(db, o, (await seco(o, si)).codigo!, at('2026-12-28', '22:15'), si);
    const texto = (await seco(o)).impedimentos.join('\n');
    expect(texto).toMatch(/ya no está en esta base[\s\S]*ya se hizo el Lun 28 dic, 10:15 PM/);
    expect(texto).not.toContain('revisa el id');
    // Uno que sí está y no es de Conekta sigue siendo un id mal puesto.
    const v = await ventaDeCajaDePrueba(db, { studentId: await makeStudent(db), typeKey: '3', now: AHORA });
    expect((await seco({ ...OTRA, pagosDePrueba: [v.paymentIds[0]] })).impedimentos.join()).toContain('revisa el id');
  });
  it('--otra-vez la primera vez no va', async () => {
    expect((await seco(OTRA)).impedimentos.join()).toMatch(/primera vez/);
  });
  it('una marca que no se entiende cuenta como hecha', async () => {
    await writeState(db, 'apertura.base_limpia', 'x');
    expect((await seco()).impedimentos.join()).toMatch(/ya se hizo/);
  });
  it('un pago real sin nombrar se niega también con --otra-vez', async () => {
    await limpiar();
    const id = await makeStudent(db);
    const c = await compraDePrueba(db, { studentId: id, now: AHORA, pendiente: null });
    const [p] = await db.insert(schema.payment).values({ saleId: c.saleId, method: 'en_linea', amountCents: c.totalCents, status: 'pendiente', provider: 'conekta', createdAt: AHORA }).returning();
    expect((await seco(OTRA)).impedimentos.join()).toContain(p.id);
  });
  it('con Acuity se niega también con --otra-vez', async () => {
    await limpiar();
    await corridaDeAcuity();
    expect((await seco(OTRA)).impedimentos.join()).toMatch(/Acuity/);
    expect(await falla(aplicarLimpieza(db, OTRA, 'x', AHORA, nunca))).toMatch(/Acuity/);
  });
});

describe('un aviso que Conekta manda después de la limpieza, de ese pago ya borrado', () => {
  /** Un pago de Conekta, borrado de verdad con --pago-de-prueba: la app busca los pagos por pasarela, así que el simulado de la escena no probaba nada. */
  const pagoYaBorrado = async () => {
    const c = await compraDePrueba(db, { studentId: e.ana, now: AHORA, pendiente: null });
    const [p] = await db.insert(schema.payment).values({ saleId: c.saleId, method: 'en_linea', amountCents: c.totalCents, status: 'pendiente', provider: 'conekta', providerRef: 'ord_1', createdAt: AHORA }).returning();
    await pagoEnLineaPagadoDePrueba(db, { paymentId: p.id, now: AHORA });
    const o = { ...SIN, pagosDePrueba: [p.id] };
    await aplicarLimpieza(db, o, (await seco(o, si)).codigo!, AHORA, si);
    expect(await cuenta(db, 'payment')).toBe(0);
    return p;
  };
  it.each([
    ['cobro.pagado', 'pagado'],
    ['cobro.rechazado', 'fallido'],
    ['cobro.en_proceso', 'en_proceso'],
    ['reembolso.externo', 'pagado'],
  ] as const)('%s, y Conekta contesta «%s»: no crea venta, dinero ni clases, y repetido no suma', async (tipo, estado) => {
    const { id: pagoId } = await pagoYaBorrado();
    const antes = await foto();
    const pasarela = nuevoConductorFalso('conekta');
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado, referencia: 'ord_1', montoCents: 210000 }));
    h.conductor = pasarela;
    const mandar = () => recibirAviso(db, { proveedor: 'conekta', cuerpo: JSON.stringify(avisoDe({ eventoId: 'ev-tarde', tipo, referencia: 'ord_1', pagoId, montoCents: 210000 })), encabezados: new Headers() }, AHORA);
    expect(await mandar()).toEqual({ status: 200 }); // 200: Conekta deja de mandarlo
    expect(await mandar()).toEqual({ status: 200 }); // y repetido no suma nada
    const despues = await foto();
    const cambio = Object.fromEntries(Object.keys(despues).filter((k) => despues[k] !== antes[k]).map((k) => [k, despues[k] - antes[k]]));
    // Lo que dice que hay dinero siempre llega a «Por revisar»; un rechazo puede quedar solo anotado.
    if (tipo === 'cobro.pagado' && estado === 'pagado') expect(cambio).toEqual({ gateway_event: 1, money_review: 1, audit_log: 1 });
    else expect(Object.keys(cambio).filter((k) => !['gateway_event', 'money_review', 'audit_log'].includes(k))).toEqual([]);
    const [g] = await db.select().from(schema.gatewayEvent);
    expect(g.paymentId).toBeNull();
    expect(['no_cuadra', 'ignorado']).toContain(g.result);
    expect(g.processedAt).not.toBeNull();
  });
});
