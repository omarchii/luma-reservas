import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { booking, classSession, gatewayEvent, moneyReview, nominaBono, nominaCierre, nominaCierreRenglon, nominaClase, payment, refund, sale, saleLine, student, studentNote, studentNotification, studentPackage, waitlistEntry } from '@/db/schema';
import { saveProfile } from '@/lib/alumna/profile';
import { borrarAlumna, planBorrarAlumna } from '@/lib/apertura/borrar-alumna';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { runBookingTick } from '@/lib/booking/clock';
import { grantPackage } from '@/lib/booking/packages';
import { dayLabelShort, studioDate } from '@/lib/booking/time';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { guardarNotaAlumna } from '@/lib/equipo/nota-alumna';
import { CUENTA_BORRADA } from '@/lib/dinero/entrega';
import { pasarLista } from '@/lib/equipo/lista';
import { DEFAULT_LEGAL_TEXTS } from '@/lib/legal/texts';
import { REGLAS_NOMINA_KEY } from '@/lib/nomina/ajustes-guardados';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { AHORA, cuentaCompleta, ELLA, escenaCompleta, llenarY, rastros } from '../helpers/borrar-alumna';
import { cerrar, claseSuya, decide, ella, ENE1, escenaNomina, FEB2, todoLoDelPago } from '../helpers/borrar-nomina';
import { compraDePrueba, pagarCompraDePrueba } from '../helpers/compra';
import { avisoGuardadoDePrueba } from '../helpers/dinero';
import { mensajeDe } from '../helpers/dinero-filas';
import { makeEquipo } from '../helpers/equipo';
import { bono, empezado, quienCobra, tarifa } from '../helpers/nomina';
import { muestraTomada } from '@/lib/booking/muestra';
import { readState } from '@/lib/system-state';
import { startRealPostgres, type RealPostgres } from './helpers';

/*
 * Borrar a una alumna con Postgres de verdad: mientras alguien más usa la app. Un tercero detiene un candado, llegan las
 * demás, y al soltarlo todas terminan sin abrazo mortal (40P01) y sin nada a medias.
 */

let ctx: RealPostgres;
let studio: Studio;
beforeAll(async () => {
  ctx = await startRealPostgres();
});
// Cada caso usa a la misma alumna: empieza con la base vacía. El dinero no se deja vaciar sin quitar sus candados.
beforeEach(async () => {
  await ctx.db.transaction(async (tx) => {
    await tx.execute(sql`set local session_replication_role = replica`);
    await tx.execute(sql`truncate student, reformer, package_type, team_member, gateway_event, "user", student_rate_limit, student_verification, audit_log, nomina_cierre, nomina_regla cascade`);
    await tx.execute(sql`delete from setting where key = ${REGLAS_NOMINA_KEY}`);
  });
  studio = await makeStudio(ctx.db);
});
afterEach(async () => ctx.closeExtras());
afterAll(async () => ctx?.stop());

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const deadlocks = async () => {
  await ctx.db.execute(sql`select pg_stat_clear_snapshot()`);
  return ((await ctx.db.execute(sql`select deadlocks::int as n from pg_stat_database where datname = current_database()`)).rows[0] as { n: number }).n;
};
async function esperanCandado(n: number) {
  const hasta = Date.now() + 15_000;
  for (;;) {
    const r = await ctx.db.execute(sql`select count(*)::int as n from pg_stat_activity where wait_event_type = 'Lock' and datname = current_database()`);
    if ((r.rows[0] as { n: number }).n >= n) return;
    if (Date.now() > hasta) throw new Error(`No llegaron ${n} a esperar el candado`);
    await sleep(25);
  }
}
/** Detiene la fila de una clase o de una alumna hasta que se suelta. */
async function detener(que: { clase: string } | { alumna: string }) {
  let soltar!: () => void;
  const puerta = new Promise<void>((r) => (soltar = r));
  let listo!: () => void;
  const yaLaTiene = new Promise<void>((r) => (listo = r));
  const fin = ctx.newDb().transaction(async (tx) => {
    if ('clase' in que) await tx.select().from(classSession).where(eq(classSession.id, que.clase)).for('update');
    else await tx.select().from(student).where(eq(student.id, que.alumna)).for('update');
    listo();
    await puerta;
  });
  await yaLaTiene;
  return async () => {
    soltar();
    await fin;
  };
}
type Resultado = { ok: unknown } | { err: unknown };
const pronto = (p: Promise<unknown>): Promise<Resultado> => p.then((ok) => ({ ok }), (err: unknown) => ({ err }));
const codigo = async () => (await planBorrarAlumna(ctx.db, ELLA.email, AHORA, { renuncia: true }))!.codigo;
const borrar = (c: string) => pronto(borrarAlumna(ctx.newDb(), { correo: ELLA.email, codigo: c, renuncia: true }, AHORA));
const apagados = async () => (await ctx.db.execute(sql`select tgname from pg_trigger where not tgisinternal and tgenabled = 'D'`)).rows;

describe('borrar a una alumna con Postgres real', () => {
  it('no queda nada de ella y los candados del dinero vuelven a su lugar', async () => {
    const e = await escenaCompleta(ctx.db, studio);
    expect(await borrar(await codigo())).toMatchObject({ ok: { reservasCanceladas: 2 } });
    expect(await rastros(ctx.db)).toEqual(['receipt: quiroz', 'receipt: xiomara', 'receipt: zarzuela']);
    expect(await apagados()).toEqual([]);
    expect((await ctx.db.select().from(refund)).map((r) => r.note)).toEqual(['[borrado]']);
    const nota = await pronto(ctx.db.update(refund).set({ note: 'otra' }));
    expect(mensajeDe((nota as { err: unknown }).err)).toMatch(/refund|reembolso/i);
    const cambiar = await pronto(ctx.db.update(gatewayEvent).set({ raw: {} }).where(eq(gatewayEvent.id, e.avisoId)));
    expect(mensajeDe((cambiar as { err: unknown }).err)).toMatch(/gateway_event|aviso/i);
  });

  it.each(['clase', 'alumna'] as const)('con otras reservando, cancelando y el reloj a la vez (detenidas en la %s), nadie se traba y el lugar es de la fila', async (donde) => {
    const e = await escenaCompleta(ctx.db, studio);
    const [otra] = await llenarY(ctx.db, e.lunes, 4, AHORA);
    const sig: string[] = [];
    for (const n of ['Una', 'Dos']) {
      const s = await makeStudent(ctx.db, n);
      await grantPackage(ctx.db, SISTEMA, { studentId: s, typeKey: '12' }, AHORA);
      sig.push(s);
    }
    await joinWaitlist(ctx.db, alumna(sig[0]), { studentId: sig[0], classId: e.lunes }, AHORA);
    const [suya] = await ctx.db.select({ id: booking.id }).from(booking).where(and(eq(booking.studentId, otra), eq(booking.classId, e.lunes)));
    const c = await codigo();
    const antes = await deadlocks();
    const soltar = await detener(donde === 'clase' ? { clase: e.lunes } : { alumna: e.id });
    const borrada = borrar(c);
    await esperanCandado(1);
    const demas = [
      pronto(joinWaitlist(ctx.newDb(), alumna(sig[1]), { studentId: sig[1], classId: e.lunes }, AHORA)),
      pronto(cancelBooking(ctx.newDb(), alumna(otra), { studentId: otra, bookingId: suya.id }, AHORA)),
      // Ella misma, desde su celular.
      pronto(cancelBooking(ctx.newDb(), alumna(e.id), { studentId: e.id, bookingId: e.reservas[1] }, AHORA)),
      pronto(runBookingTick(ctx.newDb(), AHORA)),
    ];
    await esperanCandado(3);
    await soltar();
    const r = await borrada;
    const otras = await Promise.all(demas);
    for (const x of [r, ...otras]) if ('err' in x) expect(mensajeDe(x.err)).not.toMatch(/deadlock|lock timeout/i);
    // Si ella alcanzó a cancelar antes, el código ya no es el del seco y no se borra; si no, se borró completa.
    const [fila] = await ctx.db.select().from(student).where(eq(student.id, e.id));
    if ('ok' in r) expect(fila.name).toBe('Alumna borrada');
    else {
      expect(mensajeDe(r.err)).toContain('Algo cambió');
      expect(fila.name).toBe(ELLA.name);
      expect(await borrar(await codigo())).toHaveProperty('ok');
    }
    // Se soltaron dos lugares (el suyo y el de la otra) y había dos en la fila: cada una con su aviso.
    const fila2 = await ctx.db.select({ s: waitlistEntry.status, de: waitlistEntry.studentId }).from(waitlistEntry).where(eq(waitlistEntry.classId, e.lunes));
    expect(fila2.filter((x) => x.s === 'ofrecida').map((x) => x.de)).toContain(sig[0]);
    expect((await ctx.db.select().from(studentNotification).where(eq(studentNotification.studentId, sig[0]))).length).toBeGreaterThan(0);
    expect(await ctx.db.select().from(booking).where(and(eq(booking.studentId, e.id), eq(booking.status, 'reservada')))).toEqual([]);
    expect(await apagados()).toEqual([]);
    await sleep(1_500);
    expect(await deadlocks()).toBe(antes);
  });

  it('si reserva otra clase mientras se borra, no se borra nada y se pide otro seco', async () => {
    const e = await escenaCompleta(ctx.db, studio);
    const nueva = await makeClass(ctx.db, studio, '2026-12-23', '07:00');
    const c = await codigo();
    const soltar = await detener({ clase: e.lunes });
    const borrada = borrar(c);
    await esperanCandado(1);
    await book(ctx.newDb(), alumna(e.id), { studentId: e.id, classId: nueva }, AHORA);
    await soltar();
    expect(mensajeDe(((await borrada) as { err: unknown }).err)).toContain('Algo cambió');
    expect((await ctx.db.select().from(student).where(eq(student.id, e.id)))[0].name).toBe(ELLA.name);
    expect(await borrar(await codigo())).toMatchObject({ ok: { reservasCanceladas: 3 } });
  });

  it('si empieza una compra mientras se borra, se detiene', async () => {
    const e = await escenaCompleta(ctx.db, studio);
    const c = await codigo();
    const soltar = await detener({ clase: e.lunes });
    const borrada = borrar(c);
    await esperanCandado(1);
    const compra = await compraDePrueba(ctx.newDb(), { studentId: e.id, now: AHORA });
    await soltar();
    expect(mensajeDe(((await borrada) as { err: unknown }).err)).toMatch(/compra sin terminar/);
    expect((await ctx.db.select().from(sale).where(eq(sale.id, compra.saleId)))[0].status).toBe('abierta');
    expect((await ctx.db.select().from(student).where(eq(student.id, e.id)))[0].name).toBe(ELLA.name);
  });

  // Los dos caminos toman el candado de la alumna antes que el de su venta: decide quién lo pasa primero. Nunca queda un
  // paquete entregado a una borrada ni un pago sin entregar de alguien que sigue ahí.
  it.each(['el borrado', 'el pago'] as const)('si a la vez llega el pago tardío de una compra vencida y pasa primero %s, no queda un paquete entregado a una borrada', async (primero) => {
    const id = await makeStudent(ctx.db, ELLA.name);
    await ctx.db.update(student).set(ELLA).where(eq(student.id, id));
    const compra = await compraDePrueba(ctx.db, { studentId: id, now: at('2026-12-18', '09:00'), status: 'vencida' });
    await ctx.db.update(payment).set({ status: 'vencido', closedAt: at('2026-12-18', '09:30') }).where(eq(payment.id, compra.paymentId));
    const c = await codigo();
    const antes = await deadlocks();
    const pagar = () => pronto(pagarCompraDePrueba(ctx.newDb(), compra, AHORA));
    const soltar = await detener({ alumna: id });
    const uno = primero === 'el borrado' ? borrar(c) : pagar();
    await esperanCandado(1);
    const dos = primero === 'el borrado' ? pagar() : borrar(c);
    await esperanCandado(2);
    await soltar();
    const [r1, r2] = await Promise.all([uno, dos]);
    const [borrado, pago] = primero === 'el borrado' ? [r1, r2] : [r2, r1];

    // El dinero entra igual en los dos órdenes.
    expect(pago).toEqual({ ok: { result: 'aplicado', paymentId: compra.paymentId } });
    expect((await ctx.db.select().from(payment).where(eq(payment.id, compra.paymentId)))[0].status).toBe('pagado');
    expect((await ctx.db.select().from(sale).where(eq(sale.id, compra.saleId)))[0].status).toBe('pagada');
    const [ella] = await ctx.db.select().from(student).where(eq(student.id, id));
    const [renglon] = await ctx.db.select().from(saleLine).where(eq(saleLine.id, compra.saleLineId));
    const paquetes = await ctx.db.select().from(studentPackage).where(eq(studentPackage.studentId, id));
    const revisiones = await ctx.db.select({ kind: moneyReview.kind }).from(moneyReview).where(eq(moneyReview.saleId, compra.saleId));
    if (primero === 'el borrado') {
      expect(borrado).toHaveProperty('ok');
      expect(ella.name).toBe('Alumna borrada');
      expect(renglon).toMatchObject({ packageId: null, deliveryIssue: CUENTA_BORRADA });
      expect(paquetes).toEqual([]);
      expect(revisiones).toEqual([{ kind: 'sin_entregar' }]);
      expect(await ctx.db.select().from(studentNotification).where(eq(studentNotification.studentId, id))).toEqual([]);
      expect(await rastros(ctx.db)).toEqual([]);
    } else {
      // Se le entregó antes: el seco ya no vale y sigue siendo ella.
      expect(mensajeDe((borrado as { err: unknown }).err)).toContain('Algo cambió');
      expect(ella.name).toBe(ELLA.name);
      expect(paquetes).toHaveLength(1);
      expect(renglon).toMatchObject({ packageId: paquetes[0].id, deliveryIssue: null });
      expect(revisiones).toEqual([]);
    }
    await sleep(1_500);
    expect(await deadlocks()).toBe(antes);
  });

  it('dos que ya tomaron la muestra se borran a la vez y quedan las dos marcas', async () => {
    vi.stubEnv('BETTER_AUTH_SECRET', 'una-clave-de-prueba');
    try {
      const correos = ['uno@ejemplo.mx', 'dos@ejemplo.mx', 'tres@ejemplo.mx'];
      const crear = async (email: string, i: number) => {
        const id = await makeStudent(ctx.db, 'Ana');
        await ctx.db.update(student).set({ email, phone: `+52 998 000 000${i}` }).where(eq(student.id, id));
        return id;
      };
      const planes = await Promise.all(correos.map(async (correo, i) => {
        await grantPackage(ctx.db, SISTEMA, { studentId: await crear(correo, i), typeKey: 'muestra' }, AHORA);
        return { correo, codigo: (await planBorrarAlumna(ctx.db, correo, AHORA, { renuncia: true }))!.codigo };
      }));
      await ctx.db.execute(sql`delete from system_state where key = 'muestra.borradas'`);
      const r = await Promise.all(planes.map((p) => pronto(borrarAlumna(ctx.newDb(), { ...p, renuncia: true }, AHORA))));
      expect(r.map((x) => 'ok' in x)).toEqual([true, true, true]);
      const [m] = Object.values((await readState<Record<string, { correos: string[]; celulares: string[] }>>(ctx.db, 'muestra.borradas'))!);
      expect([m.correos.length, m.celulares.length]).toEqual([3, 3]);
      for (const [i, c] of correos.entries()) expect(await muestraTomada(ctx.db, await crear(c, i))).toBe(true);
    } finally {
      vi.unstubAllEnvs();
      await ctx.db.execute(sql`delete from system_state where key = 'muestra.borradas'`);
    }
  });

  it.each(['la nota del equipo', 'Tus datos'] as const)('si a la vez se guarda %s, espera y después no se escribe nada', async (que) => {
    const e = await escenaCompleta(ctx.db, studio);
    const recepcion = await makeEquipo(ctx.db, 'recepcion');
    const c = await codigo();
    // El borrado ya tiene su fila y espera sus devoluciones, que un tercero detiene.
    let soltar!: () => void;
    const puerta = new Promise<void>((r) => (soltar = r));
    let listo!: () => void;
    const tomadas = new Promise<void>((r) => (listo = r));
    const tercero = ctx.newDb().transaction(async (tx) => {
      await tx.execute(sql`select id from refund for update`);
      listo();
      await puerta;
    });
    await tomadas;
    const borrada = borrar(c);
    await esperanCandado(1);
    const guardar = pronto(
      que === 'Tus datos'
        ? saveProfile(ctx.newDb(), e.id, { ...ELLA, birthDate: '1994-05-06', aceptaTerminos: true, versionVista: DEFAULT_LEGAL_TEXTS.version }, AHORA)
        : guardarNotaAlumna(ctx.newDb(), recepcion, { studentId: e.id, text: 'SECRETONOTA' }, AHORA),
    );
    await esperanCandado(2);
    soltar();
    await tercero;
    expect(await borrada).toHaveProperty('ok');
    expect(mensajeDe(((await guardar) as { err: unknown }).err)).toMatch(/No encontramos/);
    expect(await ctx.db.select().from(studentNote)).toEqual([]);
    expect(await rastros(ctx.db)).toEqual(['receipt: quiroz', 'receipt: xiomara', 'receipt: zarzuela']);
  });

  it('si no consigue un candado, se rinde en 10 segundos y no borra nada', async () => {
    const e = await escenaCompleta(ctx.db, studio);
    const c = await codigo();
    const soltar = await detener({ alumna: e.id });
    const r = await borrar(c);
    await soltar();
    expect(mensajeDe((r as { err: unknown }).err)).toContain('La app está ocupada');
    expect((await ctx.db.select().from(student).where(eq(student.id, e.id)))[0].name).toBe(ELLA.name);
  });
});

describe('su nombre en el pago a coaches, con Postgres real', () => {
  const codigoFeb = async () => (await planBorrarAlumna(ctx.db, ELLA.email, FEB2, { renuncia: true }))!.codigo;
  const borrarFeb = (c: string) => pronto(borrarAlumna(ctx.newDb(), { correo: ELLA.email, codigo: c, renuncia: true }, FEB2));
  const EL20 = at('2027-01-20', '10:00');
  const enFoto = async () => (await ctx.db.select().from(nominaCierreRenglon)).flatMap(({ datos: d }) => (d.tipo === 'bono' ? [d.motivo] : d.tipo === 'clase' && d.clase.decision ? [d.clase.decision.motivo] : []));

  it('un periodo cerrado de verdad queda igual salvo su nombre, y sigue sin dejarse editar', async () => {
    await escenaNomina(ctx.db, studio);
    const antes = await todoLoDelPago(ctx.db);
    expect(antes.nomina_cierre_renglon.filter((f) => f.includes(ELLA.name))).toHaveLength(5);
    expect(await borrarFeb(await codigoFeb())).toHaveProperty('ok');
    const orden = (x: Record<string, string[]>, de = '\u0000') => Object.entries(x).map(([t, f]) => [t, f.map((y) => y.replaceAll(de, 'Alumna borrada')).sort()]);
    expect(orden(await todoLoDelPago(ctx.db))).toEqual(orden(antes, ELLA.name));
    expect(await rastros(ctx.db)).toEqual([]);
    expect(await apagados()).toEqual([]);
    for (const que of [sql`update nomina_cierre_renglon set datos = datos`, sql`delete from nomina_cierre_renglon`, sql`update nomina_cierre_coach set nombre = nombre`, sql`update nomina_cierre set por = por`]) {
      expect(mensajeDe(((await pronto(ctx.db.execute(que))) as { err: unknown }).err)).toContain('Un periodo cerrado no cambia');
    }
  });

  /** Una clase suya sin nadie, con su decisión, y un bono: los dos la nombran y el periodo sigue abierto. */
  async function abierto() {
    const id = await ella(ctx.db);
    const e = await quienCobra(ctx.db);
    await empezado(ctx.db);
    await tarifa(ctx.db, studio.coachId, 25000);
    const suya = await claseSuya(ctx.db, studio, id, '2027-01-05', '08:00');
    await decide(ctx.db, e, suya, studio.coachId, `${ELLA.name} no avisó`);
    await bono(ctx.db, studio.coachId, '2027-01-05', 100, `Apoyó a ${ELLA.name}`);
    return { id, e, suya };
  }

  it('el cierre que llega mientras se borra espera, y su foto nace sin el nombre', async () => {
    const { id, e } = await abierto();
    const c = await codigoFeb();
    const antes = await deadlocks();
    const soltar = await detener({ alumna: id });
    const borrada = borrarFeb(c);
    await esperanCandado(1);
    const cierre = pronto(cerrar(ctx.newDb(), e, ENE1, EL20));
    await esperanCandado(2);
    await soltar();
    expect(await borrada).toHaveProperty('ok');
    expect(await cierre).toHaveProperty('ok');
    expect((await enFoto()).sort()).toEqual(['Alumna borrada no avisó', 'Apoyó a Alumna borrada']);
    await sleep(1_500);
    expect(await deadlocks()).toBe(antes);
  });

  it('con un cierre en curso, el borrado espera y ve su foto: pide otro seco y luego la limpia', async () => {
    const { e } = await abierto();
    const c = await codigoFeb();
    let soltar!: () => void;
    const puerta = new Promise<void>((r) => (soltar = r));
    let listo!: () => void;
    const tomado = new Promise<void>((r) => (listo = r));
    // Un tercero detiene al cierre a la mitad: ya tiene el candado del pago y le falta escribir la foto.
    const tercero = ctx.newDb().transaction(async (tx) => {
      await tx.execute(sql`lock table nomina_cierre_coach in share row exclusive mode`);
      listo();
      await puerta;
    });
    await tomado;
    const cierre = pronto(cerrar(ctx.newDb(), e, ENE1, EL20));
    await esperanCandado(1);
    const borrada = borrarFeb(c);
    await esperanCandado(2);
    soltar();
    await tercero;
    expect(await cierre).toHaveProperty('ok');
    expect(mensajeDe(((await borrada) as { err: unknown }).err)).toContain('Algo cambió');
    expect(await enFoto()).toContain(`Apoyó a ${ELLA.name}`);
    expect(await borrarFeb(await codigoFeb())).toHaveProperty('ok');
    expect((await enFoto()).sort()).toEqual(['Alumna borrada no avisó', 'Apoyó a Alumna borrada']);
  });

  it('corregir a la vez la lista de esa clase, que anula lo decidido, no se traba con el borrado', async () => {
    const { id, suya } = await abierto();
    const recepcion = await makeEquipo(ctx.db, 'recepcion', { permissions: ['clases.ver_todas', 'lista.corregir'] });
    const [r] = await ctx.db.select({ id: booking.id }).from(booking).where(eq(booking.classId, suya));
    const c = await codigoFeb();
    const antes = await deadlocks();
    const soltar = await detener({ clase: suya });
    const borrada = borrarFeb(c);
    await esperanCandado(1);
    const lista = pronto(pasarLista(ctx.newDb(), recepcion, { bookingId: r.id, mark: 'llego' }, EL20));
    await esperanCandado(2);
    await soltar();
    expect(await borrada).toHaveProperty('ok');
    expect(await lista).toHaveProperty('ok');
    expect(await ctx.db.select().from(nominaClase)).toMatchObject([{ motivo: 'Alumna borrada no avisó', anuladaAt: expect.any(Date) as Date }]);
    expect((await ctx.db.select().from(student).where(eq(student.id, id)))[0].name).toBe('Alumna borrada');
    await sleep(1_500);
    expect(await deadlocks()).toBe(antes);
  });
});

/** El comando completo contra esta base, con la hora de hoy: nada de la escena depende del día. */
describe('pnpm alumna:borrar de principio a fin', () => {
  const RAIZ = path.resolve(__dirname, '../..');
  const correr = (args: string[], entrada: string) =>
    new Promise<{ code: number | null; out: string; err: string }>((resolve, reject) => {
      const env = { ...process.env, DATABASE_URL: ctx.url, BETTER_AUTH_SECRET: 'una-clave-de-prueba' };
      delete (env as Record<string, string | undefined>).USAR_URL_PUBLICA;
      const h = spawn(process.execPath, [path.join(RAIZ, 'node_modules/tsx/dist/cli.mjs'), 'scripts/alumna-borrar.ts', ...args], { cwd: RAIZ, env });
      let out = '';
      let err = '';
      h.stdout.on('data', (d: Buffer) => (out += d.toString()));
      h.stderr.on('data', (d: Buffer) => (err += d.toString()));
      h.on('error', reject);
      h.on('close', (code) => resolve({ code, out, err }));
      h.stdin.end(entrada);
    });

  it('seco, se detiene por sus clases, pide SI, borra y a la segunda dice que ya no está', async () => {
    const id = await makeStudent(ctx.db, ELLA.name);
    await cuentaCompleta(ctx.db, id);
    await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '12' }, new Date());
    await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: 'muestra' }, new Date());
    const con = ['--correo', ELLA.email];
    const sin = await correr(con, '');
    expect(sin).toMatchObject({ code: 1 });
    expect(sin.err).toContain('--renuncia-a-clases');
    expect(sin.out).not.toContain('Código:');

    const seco = await correr([...con, '--renuncia-a-clases'], '');
    expect(seco).toMatchObject({ code: 0, err: '' });
    expect(seco.out + sin.out + sin.err).not.toMatch(/SECRETO/);
    expect(seco.out).toContain('Ya tomó la clase muestra: se guarda una marca sin su nombre.');
    const elCodigo = /Código: (\w+)/.exec(seco.out)![1];

    const aplicar = [...con, '--renuncia-a-clases', '--aplicar', '--codigo', elCodigo];
    expect(await correr(aplicar, 'no\n')).toMatchObject({ code: 1, err: expect.stringContaining('No se borró nada') as string });
    expect(await correr([...con, '--renuncia-a-clases', '--aplicar', '--codigo', 'otro'], 'SI\n')).toMatchObject({ code: 1, err: expect.stringContaining('Algo cambió') as string });
    expect((await ctx.db.select().from(student).where(eq(student.id, id)))[0].name).toBe(ELLA.name);

    const r = await correr(aplicar, 'SI\n');
    expect(r).toMatchObject({ code: 0, err: '' });
    expect(r.out).toContain('Se buscó en toda la base y no quedó su correo, su celular ni su nombre completo.');
    expect(seco.out + r.out).not.toContain('Avisos de dinero');
    expect(r.out).toMatch(/borrarla en Acuity mismo[\s\S]*un archivo nuevo la traería otra vez/);
    expect(seco.out + r.out).not.toContain('escrito a mano');
    expect(await rastros(ctx.db)).toEqual([]);
    expect(await readState(ctx.db, 'muestra.borradas')).not.toBeNull();
    expect(await correr(aplicar, 'SI\n')).toMatchObject({ code: 0, out: expect.stringContaining('No hay ninguna alumna con ese correo') as string });
  });

  /** El seco y su código, y el borrado con ese código. */
  async function secoYAplicar(entreMedio: () => Promise<unknown> = async () => undefined) {
    const con = ['--correo', ELLA.email, '--renuncia-a-clases'];
    const seco = await correr(con, '');
    expect(seco).toMatchObject({ code: 0, err: '' });
    await entreMedio();
    return { seco, r: await correr([...con, '--aplicar', '--codigo', /Código: (\w+)/.exec(seco.out)![1]], 'SI\n') };
  }
  /** Un disparador de prueba en `student`, que se quita al terminar. */
  async function conDisparador(cuerpo: string, cuando: string, hacer: () => Promise<void>) {
    await ctx.db.execute(sql.raw(`create function de_prueba() returns trigger language plpgsql as $$ begin ${cuerpo} return null; end $$`));
    await ctx.db.execute(sql.raw(`create constraint trigger de_prueba after update on student ${cuando} for each row when (new.name = 'Alumna borrada') execute function de_prueba()`));
    try {
      await hacer();
    } finally {
      await ctx.db.execute(sql`drop function de_prueba cascade`);
    }
  }

  it('con algo escrito a mano, dice dónde leerlo y no que no quedó nada; nunca enseña el texto', async () => {
    const id = await makeStudent(ctx.db, ELLA.name);
    await cuentaCompleta(ctx.db, id);
    const hoy = new Date();
    const dia = studioDate(new Date(hoy.getTime() + 3 * 86_400_000));
    await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '12' }, hoy);
    const classId = await makeClass(ctx.db, studio, dia, '08:00');
    await book(ctx.db, alumna(id), { studentId: id, classId }, hoy);
    await ctx.db.update(classSession).set({ staffNote: 'xiomara embarazada, cuidar' }).where(eq(classSession.id, classId));
    await avisoGuardadoDePrueba(ctx.db, { tipo: 'cobro.pagado', proveedor: 'conekta', eventoId: 'evt_ajeno1', raw: { type: 'order.paid' }, receivedAt: at('2026-12-19', '18:30') });
    const { seco, r } = await secoYAplicar();
    for (const x of [seco, r]) {
      expect(x.out).toContain('no se sabe de quién son');
      expect(x.out).toContain('- evt_ajeno1 · order.paid · Sáb 19 dic · 6:30 PM');
    }
    // Lo que hay que hacer a mano sale antes de comprobar: si ahí se corta la conexión, ya se imprimió.
    const orden = ['Sí se borró.', '- La nota de una clase', 'evt_ajeno1', 'Falta a mano', 'Listo:'].map((x) => r.out.lastIndexOf(x));
    expect(orden).toEqual([...orden].sort((a, b) => a - b));
    for (const x of [seco, r]) expect(x.out).toContain(`- La nota de una clase · ${dayLabelShort(dia)} · 8:00 AM`);
    expect(r).toMatchObject({ code: 0, err: '' });
    expect(r.out).toMatch(/Listo: .*Falta leer/);
    expect(r.out).not.toMatch(/no quedó nada/);
    expect(seco.out + r.out).not.toMatch(/embarazada/);
  });

  it('del pago a coaches cuenta los textos, dice dónde están los que cambian y los que no, y solo con --ver-motivos enseña cómo quedan', async () => {
    await cuentaCompleta(ctx.db, await makeStudent(ctx.db, ELLA.name));
    await empezado(ctx.db);
    await makeStudent(ctx.db, 'Xiomara Ruiz');
    await bono(ctx.db, studio.coachId, '2027-01-05', 12300, `Apoyó a ${ELLA.name} ${ELLA.lastName}, SECRETOCAMBIA`);
    await bono(ctx.db, studio.coachId, '2027-01-06', 12300, `Apoyó a ${ELLA.name}`);
    await bono(ctx.db, studio.coachId, '2027-01-20', 12300, `Apoyó a ${ELLA.name}, SECRETOQUEDA`);
    await ctx.db.insert(nominaCierre).values({ id: randomUUID(), desde: '2027-01-01', hasta: '2027-01-15', cada: 'quincena', corto: false, totalCents: 0, contarFaltas: false, pagarVacias: true, reglas: [], por: 'Ana', porId: 'prueba', createdAt: AHORA });
    const con = ['--correo', ELLA.email, '--renuncia-a-clases', '--ver-motivos'];
    const ver = await correr(con, '');
    expect(ver).toMatchObject({ code: 0, err: '' });
    const { seco, r } = await secoYAplicar();
    expect(seco.out).toContain('- Su nombre en 1 texto del pago a coaches (motivos, notas y bitácora), también de periodos ya cerrados. Ninguna cantidad ni fecha cambia.');
    const [quitado, abierto, cerrado] = ['- El motivo de un bono · Mar 5 ene', '- El motivo de un bono · Mié 20 ene', '- El motivo de un bono · Mié 6 ene (en un periodo ya cerrado: ahí ya no se puede corregir desde el panel)'];
    // Lo que se queda va aparte de «léelos en el panel», antes de aplicar.
    expect(seco.out).toContain(`léelos en el panel.\n`);
    expect(seco.out).toContain(`Su nombre se queda en estos textos del pago a coaches, porque no es seguro que sea ella: puede ser de otra persona, un lugar, una fecha o una palabra cualquiera.\n${cerrado}\n${abierto}\nSi alguno es de ella y no dice que ya no se puede, corrígelo en el panel antes de aplicar`);
    expect(r).toMatchObject({ code: 0, err: '' });
    expect(r.out).toContain(`${quitado}\nSu nombre puede seguir en estos textos del pago a coaches: puede ser de otra persona, un lugar, una fecha o una palabra cualquiera.\n${cerrado}\n${abierto}\n`);
    // Sin pedirlo, nada de lo escrito a mano sale: solo cuántos cambian, dónde están y cómo leerlos.
    expect(seco.out).toContain(`Cambia 1 motivo del pago a coaches, y después no se puede regresar:\n${quitado}\nPara leer cómo está y cómo queda, corre lo mismo sin --aplicar y con --ver-motivos. Puede enseñar en la consola algo de salud.\n`);
    expect(seco.out + seco.err + r.out + r.err).not.toMatch(/SECRETO|Apoyó|está:  «|queda: «|\$123/);
    // Pidiéndolo, solo lo que cambia. El código es el mismo.
    expect(ver.out).toContain(`${quitado}\n    está:  «Apoyó a ${ELLA.name} ${ELLA.lastName}, SECRETOCAMBIA»\n    queda: «Apoyó a Alumna borrada, SECRETOCAMBIA»\nSi alguno no habla de ella, no apliques.`);
    expect(ver.out).not.toMatch(/SECRETOQUEDA|\$123/);
    const codigoDe = (x: string) => /Código: (\w+)/.exec(x)![1];
    expect(codigoDe(ver.out)).toBe(codigoDe(seco.out));
    const no = await correr([...con, '--aplicar', '--codigo', codigoDe(ver.out)], 'SI\n');
    expect(no).toMatchObject({ code: 1, out: '' });
    expect(no.err).toContain('--ver-motivos es solo para el seco: quítalo para aplicar.');
    expect((await ctx.db.select().from(nominaBono).orderBy(nominaBono.dia)).map((x) => x.motivo)).toEqual(['Apoyó a Alumna borrada, SECRETOCAMBIA', `Apoyó a ${ELLA.name}`, `Apoyó a ${ELLA.name}, SECRETOQUEDA`]);
  });

  it('si la conexión se corta justo al confirmar, no asegura que no se borró', async () => {
    await cuentaCompleta(ctx.db, await makeStudent(ctx.db, ELLA.name));
    await conDisparador('perform pg_terminate_backend(pg_backend_pid());', 'deferrable initially deferred', async () => {
      const { r } = await secoYAplicar();
      expect(r.code).toBe(1);
      expect(r.err).toContain('No se sabe si se borró: corre otra vez sin --aplicar para verlo');
      expect(r.err + r.out).not.toMatch(/no se borró nada|Listo/i);
    });
  });

  it('si después de confirmar algo suyo sigue ahí, lo dice y sale con error, sin decir que quedó limpio', async () => {
    await cuentaCompleta(ctx.db, await makeStudent(ctx.db, ELLA.name));
    await conDisparador("insert into student_note (student_id, text) values (new.id, 'SECRETONOTA');", '', async () => {
      const { r } = await secoYAplicar();
      expect(r.code).toBe(1);
      expect(r.out + r.err).toContain('Sí se borró, pero no quedó limpio');
      expect(r.out + r.err).toContain('- La nota del equipo.');
      expect(r.out).toMatch(/Su fila en `student`: \w+/);
      expect(r.out + r.err).not.toMatch(/no quedó nada|SECRETONOTA|Listo/);
    });
  });
});
