import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { eq, sql, type SQL } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeDb, createDb, type Db } from '@/db';
import { runMigrations } from '@/db/migrate';
import * as schema from '@/db/schema';
import { consultarEnConekta, revisarPago, type ConsultarPagos, type PagoPorConsultar, type RespuestaPago } from '@/lib/apertura/consulta-conekta';
import { ErrorLimpieza, TABLAS, aplicarLimpieza, verSeco, type Opciones } from '@/lib/apertura/limpieza';
import { book } from '@/lib/booking/book';
import { runBookingTick } from '@/lib/booking/clock';
import { guardarMarca } from '@/lib/booking/muestra-marcas';
import { muestraTomada } from '@/lib/booking/muestra';
import { grantPackage } from '@/lib/booking/packages';
import { emitirReciboDevolucionTx, reciboVigente } from '@/lib/dinero/recibo';
import { recibirAviso } from '@/lib/pagos/aviso';
import type * as Conductores from '@/lib/pagos/conductores';
import { runPagosTick } from '@/lib/pagos/reloj';
import type { AvisoNormalizado } from '@/lib/pagos/tipos';
import { readState } from '@/lib/system-state';
import { avisoDe, cobroEs } from './helpers/avisos';
import { AHORA, baseConPruebas, cuenta } from './helpers/base-limpia';
import { SISTEMA, alumna, at, fillClass, idDeAlumna, makeClass, makeStudent } from './helpers/booking';
import { compraDePrueba, pagarCompraDePrueba } from './helpers/compra';
import { entornoConekta, llavesAvisoDePrueba } from './helpers/conekta-falso';
import { createTestDb, makeMember } from './helpers/db';
import { reembolsoPasarelaDePrueba, ventaDeCajaDePrueba } from './helpers/dinero';
import { nuevoConductorFalso } from './helpers/pagos-falso';
import { publicTableNames } from './helpers/tablas';

/*
 * Casos para romper `pnpm base:limpia` (Fable, 2026-12-22): lo que nadie pensó. Cada prueba dice lo que DEBE pasar; las
 * que hoy fallan están en research/revisiones/apertura-casos-fable-a.md, con su causa. Lo que necesita dos conexiones
 * de verdad va en tests/pg/casos-fable-apertura-a.pg.test.ts.
 */

const h = vi.hoisted(() => ({ conductor: null as unknown }));
vi.mock('@/lib/pagos/conductores', async (importOriginal) => ({ ...(await importOriginal<typeof Conductores>()), conductorDe: vi.fn(() => h.conductor) }));

const SIN: Opciones = { conservar: [], pagosDePrueba: [], avisosDePrueba: [], otraVez: false };
const nunca = vi.fn(async (): Promise<RespuestaPago[]> => {
  throw new Error('no debía preguntar');
});
const UN_RATO_ANTES = at('2026-12-28', '20:00');

let db: Db;
let e: Awaited<ReturnType<typeof baseConPruebas>>;
beforeEach(async () => {
  db = await createTestDb();
  e = await baseConPruebas(db);
});
afterEach(() => nunca.mockClear());

const seco = (o: Opciones = SIN, consultar: ConsultarPagos = nunca, base: Db = db) => verSeco(base, o, AHORA, consultar);
const limpiar = async (o: Opciones = SIN) => aplicarLimpieza(db, o, (await seco(o)).codigo!, AHORA, nunca);
const falla = async (p: Promise<unknown>) => {
  const err = await p.then(() => null, (x: unknown) => x);
  expect(err).toBeInstanceOf(ErrorLimpieza);
  return (err as ErrorLimpieza).message;
};
/** Todos los conteos de la base. */
const foto = async (d: Db = db): Promise<Record<string, number>> => Object.fromEntries(await Promise.all((await publicTableNames(d)).map(async (n) => [n, await cuenta(d, n)] as const)));
const loQueCambio = (antes: Record<string, number>, despues: Record<string, number>) => Object.fromEntries(Object.keys(despues).filter((k) => despues[k] !== antes[k]).map((k) => [k, despues[k] - antes[k]]));
const candadosQuitados = async (d: Db = db) => (await d.execute(sql`select tgname from pg_trigger where not tgisinternal and tgenabled <> 'O'`)).rows;
const correoDe = async (id: string) => (await db.select({ email: schema.student.email }).from(schema.student).where(eq(schema.student.id, id)))[0].email;
/** Los renglones de una consulta, enteros y en orden, para comparar el antes con el después. */
const renglones = async (q: SQL) => ((await db.execute(q)).rows as { r: unknown }[]).map((x) => JSON.stringify(x.r)).sort();

describe('lo que se queda no se pierde', () => {
  it('cada renglón de lo que se queda sale idéntico, no solo en la cuenta: ajustes, equipo, horario, clases futuras, bitácora del equipo y la cuenta que se conserva (que además es del equipo)', async () => {
    // Bea también trabaja en el estudio: una cuenta del equipo con su mismo correo.
    const correo = await correoDe(e.bea);
    const deEquipo = await makeMember(db, { name: 'Bea, del equipo', permissions: [] });
    await db.update(schema.user).set({ email: correo }).where(eq(schema.user.id, deEquipo.id));
    await db.execute(sql`insert into setting (key, value) values ('casos.fable', '{"precio": 2100}')`);

    const loQueSeQueda = async () => {
      const out: Record<string, string[]> = {};
      for (const t of TABLAS.filter((x) => x.que === 'queda' && x.tabla !== 'folio_counter')) {
        out[t.tabla] = await renglones(sql`select to_jsonb(x) as r from ${sql.identifier(t.tabla)} x ${t.tabla === 'system_state' ? sql`where key <> 'apertura.base_limpia'` : sql``}`);
      }
      out.clases_futuras = await renglones(sql`select to_jsonb(x) as r from class_session x where starts_at > ${AHORA.toISOString()}::timestamptz`);
      out.bitacora_del_equipo = await renglones(sql`select to_jsonb(x) as r from audit_log x where summary like 'SE QUEDA%'`);
      out.arranque = await renglones(sql`select to_jsonb(x) as r from cash_cut x where kind = 'arranque'`);
      out.arranque_renglones = await renglones(sql`select jsonb_build_object('id', l.id, 'cut_id', l.cut_id, 'method', l.method) as r from cash_cut_line l join cash_cut c on c.id = l.cut_id where c.kind = 'arranque'`);
      // De la cuenta conservada cambian, a propósito, solo la meta celebrada y el aviso de «sin clases».
      out.alumna = await renglones(sql`select to_jsonb(x) - 'celebrated_goal' - 'no_classes_notice_at' as r from student x where id = ${e.bea}`);
      for (const tabla of ['student_health', 'student_note', 'student_account', 'student_session', 'student_notification_pref', 'push_subscription']) {
        out[`${tabla} de ella`] = await renglones(sql`select to_jsonb(x) as r from ${sql.identifier(tabla)} x where student_id = ${e.bea}`);
      }
      return out;
    };

    const antes = await loQueSeQueda();
    for (const k of ['user', 'team_member', 'package_type', 'reformer', 'schedule_slot', 'setting', 'clases_futuras', 'bitacora_del_equipo', 'alumna', 'student_health de ella']) expect([k, antes[k].length]).not.toEqual([k, 0]);
    const o: Opciones = { ...SIN, conservar: [correo] };
    await aplicarLimpieza(db, o, (await seco(o)).codigo!, AHORA, nunca);
    expect(await loQueSeQueda()).toEqual(antes);
    // Y la del equipo sigue entrando con su correo.
    expect(await db.select({ id: schema.user.id }).from(schema.user).where(eq(schema.user.email, correo))).toEqual([{ id: deEquipo.id }]);
  });

  it('ninguna tabla que se queda apunta a una que se borra con «al borrar, borra también» o «al borrar, deja vacío» (se llevaría o cambiaría lo del estudio sin avisar)', async () => {
    const que = new Map(TABLAS.map((t) => [t.tabla, t.que]));
    const { rows } = await db.execute(sql`
      select a.relname as de, b.relname as a, c.confdeltype::text as accion
        from pg_constraint c join pg_class a on a.oid = c.conrelid join pg_class b on b.oid = c.confrelid
       where c.contype = 'f' and c.connamespace = 'public'::regnamespace`);
    const peligrosas = (rows as { de: string; a: string; accion: string }[])
      .filter((f) => que.get(f.de) !== 'va' && que.get(f.a) !== 'queda' && !['r', 'a'].includes(f.accion))
      .map((f) => `${f.de} → ${f.a} (${f.accion})`);
    expect(peligrosas).toEqual([]);
  });

  it('después de limpiar, ningún renglón de ninguna tabla trae el id ni el correo de quien se fue, ni el id de sus ventas, sus pagos o sus reservas', async () => {
    const [reserva] = await db.select({ id: schema.booking.id }).from(schema.booking).limit(1);
    const agujas: [string, string][] = [
      ['el id de una alumna', e.ana],
      ['el id de la otra alumna', e.bea],
      ['el correo de una alumna', await correoDe(e.ana)],
      ['el correo de la otra alumna', await correoDe(e.bea)],
      ['el id de su compra en línea', e.compra.saleId],
      ['el id de su pago', e.compra.paymentId!],
      ['el id de su venta de caja', e.caja.saleId],
      ['el id de una reserva', reserva.id],
    ];
    await limpiar();
    const rastros: string[] = [];
    for (const tabla of await publicTableNames(db)) {
      for (const [que, aguja] of agujas) {
        const { rows } = await db.execute(sql`select count(*)::int as n from ${sql.identifier(tabla)} x where position(${aguja} in to_jsonb(x)::text) > 0`);
        if (Number((rows[0] as { n: number }).n) > 0) rastros.push(`${tabla}: ${que}`);
      }
    }
    expect(rastros).toEqual([]);
  });

  it('una base recién creada, sin nada que borrar: el seco y la limpieza corren sin tropezar', async () => {
    const vacia = await createTestDb();
    const s = await seco(SIN, nunca, vacia);
    expect(s.impedimentos).toEqual([]);
    expect(s.tablas.every((t) => t.van === 0)).toBe(true);
    await aplicarLimpieza(vacia, SIN, s.codigo!, AHORA, nunca);
    expect(await candadosQuitados(vacia)).toEqual([]);
  });
});

describe('el código del seco, usado donde no toca', () => {
  it('el de un seco con --conservar no sirve si al aplicar se olvida la opción (ni al revés): la cuenta que iba a quedarse no se borra', async () => {
    const correo = await correoDe(e.bea);
    const conserva = await seco({ ...SIN, conservar: [correo] });
    const todo = await seco();
    expect(conserva.codigo).not.toBeNull();
    expect(conserva.codigo).not.toBe(todo.codigo);
    const antes = await foto();
    expect(await falla(aplicarLimpieza(db, SIN, conserva.codigo!, AHORA, nunca))).toMatch(/código/);
    expect(await falla(aplicarLimpieza(db, { ...SIN, conservar: [correo] }, todo.codigo!, AHORA, nunca))).toMatch(/código/);
    expect(await foto()).toEqual(antes);
  });

  it('el de ayer no sirve hoy si ya empezó otra clase: no se borra una clase que el seco daba por futura', async () => {
    const s = await seco();
    const antes = await foto();
    // La de las 8 del 29 ya empezó: el seco del 28 a las 9 de la noche la contaba entre las que se quedan.
    expect(await falla(aplicarLimpieza(db, SIN, s.codigo!, at('2026-12-29', '09:00'), nunca))).toMatch(/código/);
    expect(await foto()).toEqual(antes);
    expect(await db.select({ id: schema.classSession.id }).from(schema.classSession).where(eq(schema.classSession.id, e.futura))).toHaveLength(1);
  });

  it('el de una base no sirve en otra que tiene otra gente', async () => {
    const otra = await createTestDb();
    await baseConPruebas(otra);
    const s = await seco();
    expect(await falla(aplicarLimpieza(otra, SIN, s.codigo!, AHORA, nunca))).toMatch(/código/);
    expect(await cuenta(otra, 'student')).toBe(2);
    expect(await readState(otra, 'apertura.base_limpia')).toBeNull();
  });
});

describe('el dinero que no se nombró', () => {
  it('un pago por SPEI de Conekta sin nombrar también detiene la limpieza, aunque nadie lo haya pagado', async () => {
    const c = await compraDePrueba(db, { studentId: e.ana, now: AHORA, pendiente: null });
    const [p] = await db.insert(schema.payment).values({ saleId: c.saleId, method: 'spei', amountCents: c.totalCents, status: 'pendiente', provider: 'conekta', providerRef: 'ord_spei1', createdAt: AHORA }).returning();
    const s = await seco();
    expect(s.codigo).toBeNull();
    expect(s.impedimentos.join('\n')).toContain(p.id);
  });

  it('un aviso de Conekta de un tipo que la app no conoce, que mueve dinero y quedó en «Por revisar», detiene la limpieza: no se borra sin que alguien lo mire', async () => {
    // Como lo deja la app (`recibirAviso`): un `order.*` nuevo o `order.pre_authorized` llega como `otro` que mueve dinero.
    h.conductor = nuevoConductorFalso('conekta');
    const cuerpo = JSON.stringify(avisoDe({ eventoId: 'ev-desconocido', tipo: 'otro', referencia: 'ord_2tDesconocida', montoCents: 210000, mueveDinero: true }));
    expect(await recibirAviso(db, { proveedor: 'conekta', cuerpo, encabezados: new Headers() }, AHORA)).toEqual({ status: 200 });
    const [g] = await db.select().from(schema.gatewayEvent).where(eq(schema.gatewayEvent.eventId, 'ev-desconocido'));
    expect(g).toMatchObject({ provider: 'conekta', type: 'otro', result: 'no_cuadra', paymentId: null });
    expect(await db.select().from(schema.moneyReview).where(eq(schema.moneyReview.gatewayEventId, g.id))).toHaveLength(1);

    const s = await seco();
    expect(s.impedimentos.join('\n')).toMatch(/aviso/);
    expect(s.codigo).toBeNull();
  });
});

describe('ya limpia, y después', () => {
  it('después de la primera limpieza, un movimiento de caja nuevo (el fondo, sin ninguna alumna todavía) también es «lo de después»: repetirla se niega sin --otra-vez', async () => {
    await limpiar();
    await db.insert(schema.cashMovement).values({ kind: 'entrada', method: 'efectivo', amountCents: 50000, note: 'Fondo de caja del primer día', createdAt: new Date(AHORA.getTime() + 3_600_000) });
    const s = await seco();
    expect(s.tablas.find((t) => t.tabla === 'cash_movement')).toMatchObject({ van: 1 });
    expect(s.impedimentos.join('\n')).toMatch(/ya se hizo/);
    expect(s.codigo).toBeNull();
  });

  // Fable pedía quitarlas (F7) y el usuario dijo que sí (2026-12-22): las de antes de abrir son todas de cuentas de prueba.
  it('las marcas de «ya tomó la clase muestra» se van al limpiar, y el seco dice cuántas', async () => {
    const antes = process.env.BETTER_AUTH_SECRET;
    process.env.BETTER_AUTH_SECRET = 'una-clave-solo-de-esta-prueba-0123456789';
    try {
      // Antes del 28 alguien probó `alumna:borrar` con una cuenta de prueba que ya había tomado la muestra: queda su marca.
      const persona = { email: 'de.confianza@prueba.mx', phone: '+52 998 555 0101' };
      await db.transaction((tx) => guardarMarca(tx, persona));
      const dePrueba = idDeAlumna();
      await db.insert(schema.student).values({ id: dePrueba, name: 'De prueba', email: persona.email });
      expect(await muestraTomada(db, dePrueba)).toBe(true);

      expect((await seco()).marcasDeMuestra).toEqual({ correos: 1, celulares: 1 });
      await limpiar();
      // La misma persona abre su cuenta de verdad, con su mismo correo.
      const deVerdad = idDeAlumna();
      await db.insert(schema.student).values({ id: deVerdad, name: 'De verdad', email: persona.email });
      expect(await muestraTomada(db, deVerdad)).toBe(false);
      expect((await seco({ ...SIN, otraVez: true })).marcasDeMuestra).toEqual({ correos: 0, celulares: 0 });
    } finally {
      if (antes === undefined) delete process.env.BETTER_AUTH_SECRET;
      else process.env.BETTER_AUTH_SECRET = antes;
    }
  });

  it('una vuelta de cada reloj después de limpiar termina sin fallas y no revive nada de lo borrado', async () => {
    await limpiar();
    const unMinuto = new Date(AHORA.getTime() + 60_000);
    const vueltas = { ...(await runBookingTick(db, unMinuto)), ...(await runPagosTick(db, unMinuto)) };
    expect(Object.entries(vueltas).filter(([, n]) => n < 0)).toEqual([]);
    const despues = await foto();
    expect(TABLAS.filter((t) => t.que === 'va' && despues[t.tabla] !== 0).map((t) => t.tabla)).toEqual([]);
    expect(await candadosQuitados()).toEqual([]);
  });

  it('con los folios altísimos y una clase futura llena de alumnas de prueba (con fila): la primera compra en línea de verdad sale con L-0001 y el lugar que pidió, la clase se vuelve a llenar, y la primera devolución es D-0001', async () => {
    const llena = await makeClass(db, e.studio, '2026-12-30', '08:00');
    const dePrueba = await fillClass(db, llena, UN_RATO_ANTES);
    await db.insert(schema.waitlistEntry).values({ classId: llena, studentId: e.ana });
    await db.execute(sql`alter table folio_counter disable trigger user`);
    await db.execute(sql`update folio_counter set next_number = 2000000000`);
    await db.execute(sql`alter table folio_counter enable trigger user`);

    const s = await seco();
    expect(s.folios).toEqual({ pago: 2_000_000_000, devolucion: 2_000_000_000 });
    await aplicarLimpieza(db, SIN, s.codigo!, AHORA, nunca);

    // La primera de verdad paga en línea y pide el reformer que tenía una de prueba.
    const primera = await makeStudent(db, 'Primera');
    const c = await compraDePrueba(db, { studentId: primera, now: AHORA, classId: llena, reformerId: dePrueba[0].reformerId });
    expect(await pagarCompraDePrueba(db, c, AHORA)).toMatchObject({ result: 'aplicado' });
    expect(await reciboVigente(db, { saleId: c.saleId })).toMatchObject({ folio: 'L-0001' });
    const suyas = await db.select().from(schema.booking).where(eq(schema.booking.studentId, primera));
    expect(suyas).toHaveLength(1);
    expect(suyas[0]).toMatchObject({ classId: llena, reformerId: dePrueba[0].reformerId, status: 'reservada' });

    // Caben otras cuatro y ni una más: los cinco lugares quedaron libres, y solo cinco.
    for (let i = 2; i <= 5; i++) {
      const id = await makeStudent(db, `De verdad ${i}`);
      await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, AHORA);
      await book(db, alumna(id), { studentId: id, classId: llena }, AHORA);
    }
    const sexta = await makeStudent(db, 'Sexta');
    const v = await ventaDeCajaDePrueba(db, { studentId: sexta, typeKey: '12', conRecibo: true, now: AHORA });
    expect(v.recibo!.folio).toBe('L-0002');
    await expect(book(db, alumna(sexta), { studentId: sexta, classId: llena }, AHORA)).rejects.toThrow();
    expect(await cuenta(db, 'booking')).toBe(5);

    const reembolso = await reembolsoPasarelaDePrueba(db, { saleId: c.saleId, paymentId: c.paymentId, montoCents: 1000, referencia: 're_primera', now: AHORA });
    const d = await db.transaction(async (tx) => {
      await tx.update(schema.refund).set({ status: 'hecho', doneAt: AHORA }).where(eq(schema.refund.id, reembolso));
      return emitirReciboDevolucionTx(tx, reembolso, AHORA);
    });
    expect(d.folio).toBe('D-0001');
    expect(await candadosQuitados()).toEqual([]);
  });
});

describe('un aviso que Conekta manda (o repite) después de borrado su pago', () => {
  const TARDIOS: AvisoNormalizado['tipo'][] = ['cobro.fallido', 'cobro.rechazado', 'cobro.en_proceso', 'cobro.vencido', 'spei.recibido', 'reembolso.hecho', 'reembolso.fallido', 'reembolso.revertido', 'contracargo'];
  const pasarelaQueDicePagado = () => {
    const pasarela = nuevoConductorFalso('conekta');
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pagado', referencia: 'ord_1', montoCents: 210000 }));
    h.conductor = pasarela;
    return pasarela;
  };
  const tardio = (tipo: AvisoNormalizado['tipo'], pagoId: string) =>
    JSON.stringify(avisoDe({ eventoId: `ev-tarde-${tipo}`, tipo, referencia: 'ord_1', pagoId, reembolsoId: tipo.startsWith('reembolso.') ? randomUUID() : null, montoCents: 210000 }));

  it.each(TARDIOS)('%s: contesta 200, no crea venta, pago, paquete ni recibo, no se queda atorado, y repetido no suma nada', async (tipo) => {
    await limpiar();
    const antes = await foto();
    pasarelaQueDicePagado();
    const mandar = () => recibirAviso(db, { proveedor: 'conekta', cuerpo: tardio(tipo, e.compra.paymentId!), encabezados: new Headers() }, AHORA);
    expect(await mandar()).toEqual({ status: 200 });
    const unaVez = await foto();
    expect(await mandar()).toEqual({ status: 200 });
    expect(await foto()).toEqual(unaVez);

    const cambio = loQueCambio(antes, unaVez);
    expect(cambio.gateway_event).toBe(1);
    expect(Object.keys(cambio).filter((k) => !['gateway_event', 'money_review', 'audit_log'].includes(k))).toEqual([]);
    expect(cambio.money_review ?? 0).toBeLessThanOrEqual(1);
    const [g] = await db.select().from(schema.gatewayEvent);
    expect(g.processedAt).not.toBeNull();
    expect(g.paymentId).toBeNull();
    expect(['no_cuadra', 'ignorado']).toContain(g.result);
  });

  it('un cobro.pagado tardío con Conekta caída: 500 para que lo repita y nada más; cuando contesta, queda uno solo en «Por revisar»', async () => {
    await limpiar();
    const antes = await foto();
    const pasarela = pasarelaQueDicePagado();
    pasarela.consultarCobro.mockRejectedValueOnce(new Error('Conekta no contesta'));
    const mandar = () => recibirAviso(db, { proveedor: 'conekta', cuerpo: tardio('cobro.pagado', e.compra.paymentId!), encabezados: new Headers() }, AHORA);
    const errores = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await mandar()).toEqual({ status: 500 });
    } finally {
      errores.mockRestore();
    }
    expect(loQueCambio(antes, await foto())).toEqual({ gateway_event: 1 });
    expect(await mandar()).toEqual({ status: 200 });
    expect(loQueCambio(antes, await foto())).toEqual({ gateway_event: 1, money_review: 1, audit_log: 1 });
  });
});

/* ---- Conekta contesta algo que sus páginas no traen (sin red). ---- */

type Obj = Record<string, unknown>;
const PAGO: PagoPorConsultar = { id: '4b1d6d0e-6f0c-4a3e-9d6a-0d8d1c9a7b11', provider: 'conekta', providerRef: 'ord_2tPrueba', amountCents: 15000, status: 'pagado' };
const devoluciones = (...montos: unknown[]): Obj => ({ object: 'list', has_more: false, data: montos.map((amount) => ({ object: 'refund', amount })) });
const cargo = (p: Obj = {}): Obj => ({ id: 'ch_1', status: 'refunded', amount: 15000, refunds: devoluciones(-15000), ...p });
const cargos = (...data: Obj[]): Obj => ({ charges: { object: 'list', has_more: false, data } });
/** La orden devuelta completa, como el ejemplo de /docs/reembolsar-orden. */
/** Su formulario: `GET /checkouts/{id}` dice «Finalized» en una que se pagó (Q4a, 2026-12-28). Venció hace más de una hora. */
const FORMULARIO: Obj = { id: '01a20000-0000-7000-8000-0000000000d1', livemode: false, status: 'Finalized', can_not_expire: false, expires_at: Math.floor(AHORA.getTime() / 1000) - 3660 };
const orden = (p: Obj = {}): Obj => ({ checkout: FORMULARIO, id: PAGO.providerRef, livemode: false, currency: 'MXN', amount: 15000, amount_refunded: 15000, payment_status: 'refunded', metadata: { pago_id: PAGO.id }, ...cargos(cargo()), ...p });

describe('revisarPago: lo que Conekta no explica no se da por bueno', () => {
  it('la escena de estas pruebas sí pasa cuando todo cuadra', () => {
    expect(revisarPago(orden(), PAGO, false, AHORA)).toEqual({ sePuede: 'devuelto' });
  });

  it.each<[string, Obj]>([
    ['el monto de la orden', orden({ amount: '15000' })],
    ['lo devuelto de la orden', orden({ amount_refunded: '15000' })],
    ['el monto del cobro', orden(cargos(cargo({ amount: '15000' })))],
    ['el monto de la devolución', orden(cargos(cargo({ refunds: devoluciones('-15000') })))],
    ['una devolución con decimales', orden(cargos(cargo({ refunds: devoluciones(-14999.5, -0.5) })))],
  ])('%s llega como texto o con decimales: no', (_n, o) => {
    expect(revisarPago(o, PAGO, false, AHORA).sePuede).toBeNull();
  });

  it('devuelta completa, pero otro cobro de la orden dice «vencido» y trae hora de pago: no se sabe si se cobró, no', () => {
    // Del lado de «nunca se cobró» esto ya se niega («trae hora de pago aunque dice que no se cobró»); del de «devuelto», debe igual.
    const raro = { id: 'ch_2', status: 'expired', amount: 15000, paid_at: 1766900000 };
    expect(revisarPago(orden(cargos(cargo(), raro)), PAGO, false, AHORA).sePuede).toBeNull();
  });

  it('dos cobros «devueltos» que solo cuadran sumados (uno sin ninguna devolución, el otro devuelto de más): no', () => {
    const sinDevolver = cargo({ id: 'ch_1', amount: 5000, refunds: devoluciones() });
    const deMas = cargo({ id: 'ch_2', amount: 10000, refunds: devoluciones(-15000) });
    expect(revisarPago(orden(cargos(sinDevolver, deMas)), PAGO, false, AHORA).sePuede).toBeNull();
  });
});

describe('consultarEnConekta: la búsqueda y el tope de tiempo', () => {
  const env = entornoConekta(llavesAvisoDePrueba().publica);
  /** Conekta de mentira: las órdenes por id y lo que contesta la búsqueda de cada pago. */
  const conekta = (ordenes: Obj[], busquedas: Record<string, unknown> = {}) =>
    vi.fn<typeof fetch>(async (u) => {
      const url = new URL(String(u));
      if (url.pathname === `/checkouts/${FORMULARIO.id}`) return Response.json(FORMULARIO);
      const ref = url.searchParams.get('external_reference');
      if (ref) return Response.json(busquedas[ref] ?? { has_more: false, data: ordenes.filter((o) => (o.metadata as Obj).pago_id === ref) });
      const o = ordenes.find((x) => url.pathname === `/orders/${String(x.id)}`);
      return o ? Response.json(o) : Response.json({}, { status: 404 });
    });
  const preguntar = (f: typeof fetch, ...pagos: PagoPorConsultar[]) => consultarEnConekta(env, f, () => AHORA)(pagos);

  it('toda petición lleva su tope de tiempo: si Conekta tarda, la consulta termina en «no» y no se queda esperando', async () => {
    const f = conekta([orden()]);
    expect(await preguntar(f, PAGO)).toEqual([{ sePuede: 'devuelto' }]);
    expect(f.mock.calls.length).toBeGreaterThan(0);
    for (const [, init] of f.mock.calls) expect(init?.signal).toBeInstanceOf(AbortSignal);
    // Y si la petición se corta por ese tope, es «no».
    const cortada = vi.fn<typeof fetch>(async () => Promise.reject(new DOMException('The operation was aborted due to timeout', 'TimeoutError')));
    expect((await preguntar(cortada, PAGO))[0].sePuede).toBeNull();
  });

  it('la búsqueda devuelve dos veces la misma orden: se revisa una vez y vale', async () => {
    const f = conekta([orden()], { [PAGO.id]: { has_more: false, data: [orden(), orden()] } });
    expect(await preguntar(f, PAGO)).toEqual([{ sePuede: 'devuelto' }]);
    // Una vez es la orden, su formulario y la orden otra vez.
    const veces = (r: string) => f.mock.calls.filter(([u]) => String(u).endsWith(r)).length;
    expect([veces(`/orders/${PAGO.providerRef}`), veces(`/checkouts/${FORMULARIO.id}`)]).toEqual([2, 1]);
  });

  it('la búsqueda no encuentra ni la orden que ya se conoce de ese pago: no prueba que no haya otra orden cobrada, no', async () => {
    // Con un pago sin referencia esto ya se niega («no hay … con el que comprobar que la búsqueda sirve»). Con referencia,
    // la misma búsqueda es lo único que dice que el pago no tiene otra orden: si no ve la conocida, no dice nada.
    const noLaVe = conekta([orden()], { [PAGO.id]: { has_more: false, data: [] } });
    expect((await preguntar(noLaVe, PAGO))[0].sePuede).toBeNull();
  });
});

/* ---- La consola, contra una base PGlite en una carpeta temporal. Ninguna corre contra otra base. ---- */

describe('la consola, sin nadie que conteste', () => {
  const RAIZ = path.resolve(__dirname, '..');
  const TSX = path.join(RAIZ, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  type Salida = { code: number | null; stdout: string; stderr: string };
  let dir = '';
  let url = '';

  function correr(args: string[], entrada: string): Promise<Salida> {
    const base = { ...process.env };
    for (const k of Object.keys(base)) if (/^(DATABASE_|USAR_URL_PUBLICA|CONEKTA_|PAYMENTS_|PAGOS_)/.test(k)) delete base[k];
    return new Promise((resolve, reject) => {
      const hijo = spawn(process.execPath, [TSX, path.join('scripts', 'base-limpia.ts'), ...args], { cwd: RAIZ, env: { ...base, DATABASE_URL: url } });
      let stdout = '';
      let stderr = '';
      hijo.stdout.on('data', (d: Buffer) => (stdout += d.toString()));
      hijo.stderr.on('data', (d: Buffer) => (stderr += d.toString()));
      hijo.on('error', reject);
      hijo.on('close', (code) => resolve({ code, stdout, stderr }));
      hijo.stdin.end(entrada);
    });
  }

  beforeAll(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'luma-casos-a-'));
    url = `pglite:${path.join(dir, 'base')}`;
    const d = createDb(url);
    await runMigrations(d, url);
    await baseConPruebas(d);
    await closeDb(d);
  }, 120_000);
  afterAll(() => rm(dir, { recursive: true, force: true, maxRetries: 5 }));

  it('al pedir el SI con la entrada cerrada (sin terminal, o se cerró la ventana): sale con error, dice que no cambió nada y no borra', async () => {
    const s = await correr([], '');
    expect(s.code).toBe(0);
    const codigo = /Código: ([0-9a-f]{12})/.exec(s.stdout)![1];

    const r = await correr(['--aplicar', '--codigo', codigo], '');
    expect(r.stdout).toContain('Esto no se puede deshacer');
    expect(r.stdout).not.toContain('Listo');
    // No borró (eso ya pasa hoy)…
    const despues = await correr([], '');
    expect(despues.stdout).toContain('Alumnas: 2');
    // …y lo dice: no puede salir callado y con 0, como si hubiera terminado bien.
    expect([r.code, r.stderr.trim()]).toEqual([1, 'No se cambió nada.']);
  }, 180_000);
});
