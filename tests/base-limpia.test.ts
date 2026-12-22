import { eq, getTableName, is, sql } from 'drizzle-orm';
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import * as schema from '@/db/schema';
import { ACUITY, BITACORA_QUE_SE_VA, CANDADOS, ErrorLimpieza, TABLAS, aplicarLimpieza, tablasSinClasificar, verSeco, type Opciones } from '@/lib/apertura/limpieza';
import type { ConsultarPagos, PagoPorConsultar, RespuestaPago } from '@/lib/apertura/consulta-conekta';
import { PERMISO_DE_ENTIDAD } from '@/lib/equipo/inicio/ultimo';
import { recibirAviso } from '@/lib/pagos/aviso';
import type * as Conductores from '@/lib/pagos/conductores';
import { avisoDe, cobroEs } from './helpers/avisos';
import { AHORA, NOMBRE_ALUMNA, baseConPruebas, cuenta } from './helpers/base-limpia';
import { SISTEMA, makeStudent } from './helpers/booking';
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

const SIN: Opciones = { conservar: [], pagosDePrueba: [], otraVez: false };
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
  const seQuedan = ['clase', 'dia', 'equipo', 'estudio', 'galeria', 'horario', 'icono', 'paquete', 'politica', 'publicacion', 'puesto', 'reformer', 'solicitud', 'textos', 'user'];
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
      'Mar 29 dic, 6:00 PM · Gaby · cancelada',
      'Mar 29 dic, 7:00 PM · Gaby · movida (era a las 6:00 PM)',
      'Mié 30 dic, 6:00 PM · Cami · con otra coach (en el horario es Gaby)',
    ]);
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
  it('un aviso real de dinero que no es de ese pago: se niega; los que no son de dinero no estorban', async () => {
    await avisoGuardadoDePrueba(db, { proveedor: 'conekta', tipo: 'otro' });
    expect((await seco()).impedimentos).toEqual([]);
    await avisoGuardadoDePrueba(db, { proveedor: 'conekta', tipo: 'cobro.pagado' });
    await seNiega(SIN, /aviso/);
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
    expect(s.yaSeHizo).toEqual({ en: AHORA.toISOString(), alumnas: 1, ventas: antes.sale, reservas: 0, paquetes: antes.student_package });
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
  it.each(['cobro.pagado', 'reembolso.externo'] as const)('%s: no crea venta, dinero ni clases; queda uno en «Por revisar»', async (tipo) => {
    await aplicarLimpieza(db, SIN, (await seco()).codigo!, AHORA, nunca);
    const antes = await foto();
    const pagoId = e.compra.paymentId!;
    const pasarela = nuevoConductorFalso('conekta');
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pagado', referencia: 'ord_1', montoCents: 210000 }));
    h.conductor = pasarela;
    const mandar = () => recibirAviso(db, { proveedor: 'conekta', cuerpo: JSON.stringify(avisoDe({ eventoId: 'ev-tarde', tipo, referencia: 'ord_1', pagoId, montoCents: 210000 })), encabezados: new Headers() }, AHORA);
    expect(await mandar()).toEqual({ status: 200 }); // 200: Conekta deja de mandarlo
    expect(await mandar()).toEqual({ status: 200 }); // y repetido no suma nada
    const despues = await foto();
    const cambio = Object.fromEntries(Object.keys(despues).filter((k) => despues[k] !== antes[k]).map((k) => [k, despues[k] - antes[k]]));
    expect(cambio).toEqual({ gateway_event: 1, money_review: 1, audit_log: 1 });
    const [g] = await db.select().from(schema.gatewayEvent);
    expect(g).toMatchObject({ result: 'no_cuadra', paymentId: null });
    expect(g.processedAt).not.toBeNull();
  });
});
