import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { receipt, receiptEmail, sale, student } from '@/db/schema';
import { anularVenta } from '@/lib/caja/anular';
import { corregirPago } from '@/lib/caja/corregir';
import { ventaAbierta } from '@/lib/caja/dia';
import { TEXTO_CAJA } from '@/lib/caja/errores';
import { mandarRecibo } from '@/lib/caja/recibo';
import { AlreadySentError, type EmailMessage } from '@/lib/email/drivers';
import type { ArmarReciboCaja, DatosReciboCaja } from '@/lib/email/recibo-caja';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { venderPaquete } from '@/lib/equipo/ventas';
import { at, makeStudent, makeStudio } from '../helpers/booking';
import { ventaDeCajaDePrueba } from '../helpers/dinero';
import { makeEquipo } from '../helpers/equipo';
import { vioDe } from '../helpers/vio';
import { startRealPostgres } from './helpers';

/* Mandar por correo el recibo vigente de una venta de caja (3c, S9; D18). Nada sale de verdad: `enviar` es de mentira. */
let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let recepcion: Equipo;
let gerencia: Equipo;
const NOW = at('2026-11-23', '10:00');
const NO_HAY = 'Esta venta no tiene un recibo que mandar.';

beforeAll(async () => {
  ctx = await startRealPostgres();
  await makeStudio(ctx.db);
  recepcion = await makeEquipo(ctx.db, 'recepcion');
  gerencia = await makeEquipo(ctx.db, 'duena');
  vi.spyOn(console, 'error').mockImplementation(() => {}); // las fallas a propósito
});
afterEach(async () => ctx?.closeExtras());
afterAll(async () => {
  vi.restoreAllMocks();
  await ctx?.stop();
});

const vender = async (studentId: string, typeKey: string, cents: number, now: Date) =>
  venderPaquete(ctx.db, recepcion, { studentId, ventaId: randomUUID(), typeKey, vio: await vioDe(ctx.db, typeKey), pago: { cortesia: false, precioVisto: cents, pagos: [{ method: 'efectivo', amountCents: cents }] } }, now);
const envios = (saleId: string) => ctx.db.select({ e: receiptEmail }).from(receiptEmail).innerJoin(receipt, eq(receipt.id, receiptEmail.receiptId)).where(eq(receipt.saleId, saleId)).then((r) => r.map((x) => x.e));
const vio = async (saleId: string) => (await ventaAbierta(ctx.db, gerencia, saleId, NOW)).vio;
const corregir = async (saleId: string) => corregirPago(ctx.db, recepcion, { saleId, correctionId: randomUUID(), pagos: [{ method: 'terminal', amountCents: 60000 }], vio: await vio(saleId) }, NOW);
const anular = async (saleId: string) => anularVenta(ctx.db, gerencia, { saleId, nota: 'Prueba', regreso: null, vio: await vio(saleId) }, NOW);
/** Un correo de mentira que cuenta lo que sale y falla cuando se le dice. */
const correo = (falla: () => boolean = () => false) => {
  const salieron: EmailMessage[] = [];
  return { salieron, enviar: async (m: EmailMessage) => { if (falla()) throw new Error('Resend respondió 500: x'); salieron.push(m); } };
};
/** Un correo que no termina hasta que se le suelta: el primero se queda saliendo; los demás salen de inmediato. */
const correoDetenido = (falla = false) => {
  let [suelta, empezo] = [() => {}, () => {}];
  const [puerta, saliendo] = [new Promise<void>((r) => (suelta = r)), new Promise<void>((r) => (empezo = r))];
  const intentos: EmailMessage[] = [];
  const enviar = async (m: EmailMessage) => {
    intentos.push(m);
    if (intentos.length > 1) return;
    empezo();
    await puerta;
    if (falla) throw new Error('Resend respondió 500: x');
  };
  return { intentos, enviar, saliendo, suelta: () => suelta() };
};
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('mandar el recibo desde Caja (D18)', () => {
  it('al correo que se escoja, las veces que se pida, con una fila por envío; el automático no se toca', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Correo');
    const v = await vender(ana, '12', 210000, NOW);
    const c = correo();
    expect(await mandarRecibo(ctx.db, recepcion, { saleId: v.ventaId, correo: ' Mama@Prueba.mx ', envioId: randomUUID() }, NOW, { enviar: c.enviar })).toEqual({ correo: 'mama@prueba.mx' });
    await mandarRecibo(ctx.db, recepcion, { saleId: v.ventaId, correo: 'ana@prueba.mx', envioId: randomUUID() }, NOW, { enviar: c.enviar });
    expect(c.salieron.map((m) => m.to)).toEqual(['mama@prueba.mx', 'ana@prueba.mx']);
    expect((await envios(v.ventaId)).map((e) => [e.toEmail, e.sentBy, e.sentAt !== null, e.error]).sort()).toEqual([['ana@prueba.mx', recepcion.id, true, null], ['mama@prueba.mx', recepcion.id, true, null]]);
    expect((await ctx.db.select().from(receipt).where(eq(receipt.saleId, v.ventaId)))[0]).toMatchObject({ emailedAt: null, emailAttempts: 0 });
  });

  it('el mismo envío repetido sale una vez; si falló, se puede repetir y sale; con otro correo y el mismo id, no', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Repite');
    const v = await vender(ana, '3', 60000, NOW);
    let falla = true;
    const c = correo(() => falla);
    const input = { saleId: v.ventaId, correo: 'ana@prueba.mx', envioId: randomUUID() };
    await expect(mandarRecibo(ctx.db, recepcion, input, NOW, { enviar: c.enviar })).rejects.toThrow('No se pudo mandar el recibo. La venta sí quedó.');
    expect((await envios(v.ventaId))[0]).toMatchObject({ sentAt: null, error: 'Error' });
    falla = false;
    await mandarRecibo(ctx.db, recepcion, input, NOW, { enviar: c.enviar });
    await mandarRecibo(ctx.db, recepcion, input, NOW, { enviar: c.enviar });
    // El mismo id, escrito en mayúsculas, es el mismo.
    await mandarRecibo(ctx.db, recepcion, { ...input, envioId: input.envioId.toUpperCase() }, NOW, { enviar: c.enviar });
    expect(c.salieron.map((m) => m.idempotencyKey)).toEqual([`recibo-caja:${input.envioId}`]);
    await expect(mandarRecibo(ctx.db, recepcion, { ...input, correo: 'otra@prueba.mx' }, NOW, { enviar: c.enviar })).rejects.toThrow('Revisa los datos.');
    expect(await envios(v.ventaId)).toHaveLength(1);
  });

  it('un envío de otra venta no se repite aquí, aunque lleve el mismo id y el mismo correo', async () => {
    const [ana, bea] = [await makeStudent(ctx.db, 'Ana Suya'), await makeStudent(ctx.db, 'Bea Suya')];
    const [a, b] = [await vender(ana, '3', 60000, NOW), await vender(bea, '3', 60000, NOW)];
    const c = correo();
    const envioId = randomUUID();
    await mandarRecibo(ctx.db, recepcion, { saleId: a.ventaId, correo: 'ana@prueba.mx', envioId }, NOW, { enviar: c.enviar });
    await expect(mandarRecibo(ctx.db, recepcion, { saleId: b.ventaId, correo: 'ana@prueba.mx', envioId }, NOW, { enviar: c.enviar })).rejects.toThrow('Revisa los datos.');
    expect(c.salieron).toHaveLength(1);
    expect(await envios(b.ventaId)).toEqual([]);
  });

  it('el mismo envío dos veces a la vez sale una sola vez y los dos contestan lo mismo; si el primero falla, el otro lo retoma', async () => {
    const ana = await makeStudent(ctx.db, 'Ana A La Vez');
    const v = await vender(ana, '3', 60000, NOW);
    /** Dos envíos iguales: el segundo se lanza con el primero todavía saliendo. `falla`: el primero no sale. */
    const dos = async (falla: boolean) => {
      const input = { saleId: v.ventaId, correo: 'ana@prueba.mx', envioId: randomUUID() };
      const c = correoDetenido(falla);
      const uno = mandarRecibo(ctx.newDb(), recepcion, input, NOW, { enviar: c.enviar }).then(() => 'salió', () => 'no');
      await c.saliendo;
      const otro = mandarRecibo(ctx.newDb(), recepcion, input, NOW, { enviar: c.enviar }).then(() => 'salió', () => 'no');
      await espera(400); // el segundo ya está esperando
      expect(c.intentos).toHaveLength(1);
      c.suelta();
      const contestan = await Promise.all([uno, otro]);
      const [fila] = (await envios(v.ventaId)).filter((x) => x.id === input.envioId);
      expect(fila).toMatchObject({ sentAt: NOW, error: null });
      return [contestan, c.intentos.length];
    };
    expect(await dos(false)).toEqual([['salió', 'salió'], 1]);
    expect(await dos(true)).toEqual([['no', 'salió'], 2]);
  });

  it('si quien lo mandaba se cayó a la mitad, el reintento lo retoma al pasar el límite, con la misma clave', async () => {
    const ana = await makeStudent(ctx.db, 'Ana A Medias');
    const v = await vender(ana, '3', 60000, NOW);
    const [r] = await ctx.db.select().from(receipt).where(eq(receipt.saleId, v.ventaId));
    const envioId = randomUUID();
    await ctx.db.insert(receiptEmail).values({ id: envioId, receiptId: r.id, toEmail: 'ana@prueba.mx', sentBy: recepcion.id, createdAt: NOW });
    const c = correo();
    await mandarRecibo(ctx.db, recepcion, { saleId: v.ventaId, correo: 'ana@prueba.mx', envioId }, NOW, { enviar: c.enviar, esperaMs: 0 });
    expect(c.salieron.map((m) => m.idempotencyKey)).toEqual([`recibo-caja:${envioId}`]);
    expect((await envios(v.ventaId))[0].sentAt).toEqual(NOW);
  });

  it('si el proveedor dice que con esa clave ya salió, cuenta como mandado', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Ya Salió');
    const v = await vender(ana, '3', 60000, NOW);
    const enviar = async () => { throw new AlreadySentError(); };
    expect(await mandarRecibo(ctx.db, recepcion, { saleId: v.ventaId, correo: 'ana@prueba.mx', envioId: randomUUID() }, NOW, { enviar })).toEqual({ correo: 'ana@prueba.mx' });
    expect((await envios(v.ventaId))[0]).toMatchObject({ sentAt: NOW, error: null });
  });

  it('queda anotado antes de mandar, y mientras sale no hay candados ni transacción abierta', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Sin Candado');
    const v = await vender(ana, '3', 60000, NOW);
    const visto: unknown[] = [];
    const enviar = async () => {
      visto.push((await envios(v.ventaId)).map((e) => [e.sentAt, e.error]));
      const abiertas = await ctx.db.execute(sql`select count(*)::int as n from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid() and state like 'idle in transaction%'`);
      visto.push((abiertas.rows[0] as { n: number }).n);
      await ctx.newDb().transaction(async (tx) => {
        await tx.select().from(sale).where(eq(sale.id, v.ventaId)).for('update', { noWait: true });
        await tx.select().from(receipt).where(eq(receipt.saleId, v.ventaId)).for('update', { noWait: true });
        await tx.select().from(student).where(eq(student.id, ana)).for('update', { noWait: true });
      });
    };
    await mandarRecibo(ctx.db, recepcion, { saleId: v.ventaId, correo: 'ana@prueba.mx', envioId: randomUUID() }, NOW, { enviar });
    expect(visto).toEqual([[[null, null]], 0]);
  });

  it('corregida, manda el recibo nuevo; anulada, cortesía, correo mal escrito u otro día sin permiso: no', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Vigente');
    const v = await vender(ana, '3', 60000, NOW);
    const r = await corregir(v.ventaId);
    const c = correo();
    const manda = (saleId: string, x: { correo?: string; e?: Equipo; now?: Date } = {}) => mandarRecibo(ctx.db, x.e ?? recepcion, { saleId, correo: x.correo ?? 'ana@prueba.mx', envioId: randomUUID() }, x.now ?? NOW, { enviar: c.enviar });
    await manda(v.ventaId);
    expect(c.salieron[0].html).toContain(r.folio!);
    await expect(manda(v.ventaId, { correo: 'ana@' })).rejects.toMatchObject({ message: 'Revisa el correo.', field: 'correo' });
    const soloHoy = await makeEquipo(ctx.db, 'recepcion', { permissions: ['caja.hoy'] });
    await expect(manda(v.ventaId, { e: soloHoy, now: at('2026-11-24', '09:00') })).rejects.toThrow(SIN_PERMISO);
    await anular(v.ventaId);
    const cort = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '3', cortesia: true, now: NOW });
    for (const id of [v.ventaId, cort.saleId]) await expect(manda(id)).rejects.toThrow(NO_HAY);
    expect(c.salieron).toHaveLength(1);
    expect(await envios(v.ventaId)).toHaveLength(1);
  });

  it('si ya había salido y la venta se corrigió o se anuló, el reintento contesta igual y no manda otro', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Respuesta Cortada');
    const v = await vender(ana, '3', 60000, NOW);
    const c = correo();
    const input = { saleId: v.ventaId, correo: 'ana@prueba.mx', envioId: randomUUID() };
    await mandarRecibo(ctx.db, recepcion, input, NOW, { enviar: c.enviar });
    await corregir(v.ventaId);
    expect(await mandarRecibo(ctx.db, recepcion, input, NOW, { enviar: c.enviar })).toEqual({ correo: 'ana@prueba.mx' });
    await anular(v.ventaId);
    expect(await mandarRecibo(ctx.db, recepcion, input, NOW, { enviar: c.enviar })).toEqual({ correo: 'ana@prueba.mx' });
    expect(c.salieron).toHaveLength(1);
  });

  it('si no había salido y la venta se corrigió, el recibo de antes ya no se manda: ni al repetir ni a quien esperaba', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Corregida En Medio');
    const v = await vender(ana, '3', 60000, NOW);
    const input = { saleId: v.ventaId, correo: 'ana@prueba.mx', envioId: randomUUID() };
    // El primero está saliendo, el segundo lo espera, alguien corrige la venta y el primero falla.
    const c = correoDetenido(true);
    const uno = mandarRecibo(ctx.newDb(), recepcion, input, NOW, { enviar: c.enviar }).then(() => 'salió', (e: Error) => e.message);
    await c.saliendo;
    const otro = mandarRecibo(ctx.newDb(), recepcion, input, NOW, { enviar: c.enviar }).then(() => 'salió', (e: Error) => e.message);
    await espera(400);
    await corregir(v.ventaId);
    c.suelta();
    expect(await Promise.all([uno, otro])).toEqual(['No se pudo mandar el recibo. La venta sí quedó.', TEXTO_CAJA.CAMBIO]);
    await expect(mandarRecibo(ctx.db, recepcion, input, NOW, { enviar: c.enviar })).rejects.toMatchObject({ code: 'CAMBIO' });
    expect(c.intentos).toHaveLength(1);
    expect((await envios(v.ventaId))[0]).toMatchObject({ sentAt: null, error: expect.any(String) });
    // Con un envío nuevo sí sale, y es el recibo de ahora.
    await mandarRecibo(ctx.db, recepcion, { ...input, envioId: randomUUID() }, NOW, { enviar: c.enviar });
    expect(c.intentos).toHaveLength(2);
    expect(c.intentos[1].html).toContain((await ventaAbierta(ctx.db, gerencia, v.ventaId, NOW)).folio!);
  });

  it('quien no puede ver las alumnas lo manda al correo que escribe y no recibe el de ella; la falla no guarda el correo', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Privada');
    const [{ email }] = await ctx.db.select({ email: student.email }).from(student).where(eq(student.id, ana));
    const v = await vender(ana, '3', 60000, NOW);
    const soloHoy = await makeEquipo(ctx.db, 'recepcion', { permissions: ['caja.hoy'] });
    const c = correo();
    expect(await mandarRecibo(ctx.db, soloHoy, { saleId: v.ventaId, correo: 'mama@prueba.mx', envioId: randomUUID() }, NOW, { enviar: c.enviar })).toEqual({ correo: 'mama@prueba.mx' });
    const enviar = async (m: EmailMessage) => { throw new Error(`Resend respondió 422: ${m.to} ${email}`); };
    const err = await mandarRecibo(ctx.db, soloHoy, { saleId: v.ventaId, correo: 'otra@prueba.mx', envioId: randomUUID() }, NOW, { enviar }).catch((e: Error) => e);
    expect(JSON.stringify([String(err), (await envios(v.ventaId)).map((e) => e.error), vi.mocked(console.error).mock.calls.map((x) => x.map(String))])).not.toContain('@prueba.mx');
  });

  it('le pasa al correo lo que la foto del recibo no guarda: su nombre, hasta cuándo, si espera a otro paquete y quién cobró', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Datos');
    await vender(ana, '12', 210000, NOW);
    const v = await vender(ana, '3', 60000, NOW); // espera a que se acabe el primero
    const [{ name }] = await ctx.db.select({ name: student.name }).from(student).where(eq(student.id, ana));
    const datos: DatosReciboCaja[] = [];
    const c = correo();
    const armar: ArmarReciboCaja = (d) => {
      datos.push(d);
      return { to: d.correo, subject: 'Prueba', html: 'Prueba', text: 'Prueba' };
    };
    await mandarRecibo(ctx.db, recepcion, { saleId: v.ventaId, correo: 'ana@prueba.mx', envioId: randomUUID() }, NOW, { enviar: c.enviar, armar });
    const abierta = await ventaAbierta(ctx.db, gerencia, v.ventaId, NOW);
    expect(datos).toEqual([expect.objectContaining({ nombre: name, correo: 'ana@prueba.mx', emitido: NOW, clases: 3, vence: abierta.vence, enFila: true, cobro: recepcion.name })]);
    expect(datos[0].snapshot).toMatchObject({ tipo: 'pago', totalCents: 60000 });
    expect(c.salieron).toHaveLength(1);
  });
});
