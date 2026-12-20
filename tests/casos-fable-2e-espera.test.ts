import { randomUUID } from 'node:crypto';
import { and, eq, like } from 'drizzle-orm';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DayList } from '@/components/alumna/horario/day-list';
import type { Db } from '@/db';
import { booking, creditMovement, reformer, setting, studentNotification, studentSession, waitlistEntry } from '@/db/schema';
import { loadClase } from '@/lib/alumna/clase';
import { loadEspera, loadOfertasAviso, salirDeLista, tomarLugar } from '@/lib/alumna/espera';
import { SIN_CLASE_AL_TOMAR, metaEspera, pantallaEspera } from '@/lib/alumna/espera-textos';
import { loadHorario } from '@/lib/alumna/horario';
import { loadMisClases } from '@/lib/alumna/mis-clases';
import { savePushDevice } from '@/lib/avisos/aparatos';
import { deliverPending, type DeliveryDeps } from '@/lib/avisos/entrega';
import { savePrefs } from '@/lib/avisos/preferencias';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { expireOffers, offerFreePlacesTick } from '@/lib/booking/clock';
import { balanceOf, freeReformers } from '@/lib/booking/core';
import { requestFreeze, resolveFreeze } from '@/lib/booking/freeze';
import { moveBooking } from '@/lib/booking/move';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { TODAVIA_HAY_LUGAR, joinWaitlist } from '@/lib/booking/waitlist';
import type { EmailMessage } from '@/lib/email/drivers';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Filled, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { invariantesReservas } from './helpers/invariantes-reservas';

vi.mock('server-only', () => ({}));

/*
 * Casos para romper la lista de espera y sus avisos (2e-espera; spec 2A, regla 7 de la sección 4, «Lista de espera» de
 * la sección 5 y la tabla de la sección 7; lecturas del plan `2026-12-02-reservas-2e-espera.md`).
 * Un caso que pasa es un `it`; el que enseña un error va con `it.fails` y un comentario «ROMPE»; lo que la spec no deja
 * claro va con `it.todo` y un comentario «DUDA». Los dos ROMPE y las tres DUDAS los decidió el usuario el 2026-12-05 y
 * ya están arreglados: cada caso dice qué se decidió (informe `research\revisiones\fable-casos-2e-espera-2026-12-05.md`).
 * Todo corre con PGlite; lo de dos operaciones a la vez está en `tests/pg/casos-fable-2e-espera.pg.test.ts`.
 *
 * El lunes 23 de noviembre a las 10:00 se llenan las clases y se anotan. El martes 24 a las 9:00 (`T`) alguien cancela:
 * con las reglas de arranque la oferta dura 30 minutos (`FIN`, 9:30 AM) y va por turnos hasta una hora antes de la clase.
 */

let db: Db;
let studio: Studio;
let sofia: string;
let mariana: string;
let emails: EmailMessage[];
let pushes: { endpoint: string; payload: { title: string; body: string; href: string; tag: string }; ttl: number }[];
const MIN = 60_000;
const NOW = at('2026-11-23', '10:00');
const T = at('2026-11-24', '09:00');
const FIN = new Date(T.getTime() + 30 * MIN);
const storage = { url: (k: string) => k };

const clases = new Map<string, string>();
/** La clase de ese día y hora (una sola por hora: el salón es uno). */
async function clase(date: string, time: string): Promise<string> {
  const key = `${date} ${time}`;
  let id = clases.get(key);
  if (!id) {
    id = await makeClass(db, studio, date, time);
    clases.set(key, id);
  }
  return id;
}
const dar = (typeKey: string, who = sofia, now = NOW) => grantPackage(db, SISTEMA, { studentId: who, typeKey }, now);
const anotar = (who: string, classId: string, now = NOW) => joinWaitlist(db, alumna(who), { studentId: who, classId }, now);
/** Una de las que llenaban la clase cancela (el sistema por ella: a tiempo o tarde, según la hora). */
const soltar = (f: Pick<Filled, 'studentId' | 'bookingId'>, now = T) => cancelBooking(db, SISTEMA, { studentId: f.studentId, bookingId: f.bookingId }, now);
const tomar = (entryId: string, now = T, who = sofia) => tomarLugar(db, who, { entryId }, now);
const noLoQuiero = (entryId: string, now = T, who = sofia) => salirDeLista(db, who, { entryId }, now);
const fila = async (entryId: string) => (await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, entryId)))[0];
/** Cómo va su fila en esa clase (la última, si se anotó más de una vez). */
const estadoEn = async (classId: string, who = sofia) =>
  (
    await db
      .select({ s: waitlistEntry.status, p: waitlistEntry.position })
      .from(waitlistEntry)
      .where(and(eq(waitlistEntry.classId, classId), eq(waitlistEntry.studentId, who)))
  ).sort((a, b) => b.p - a.p)[0]?.s ?? null;
/** Los movimientos de su saldo, sin el alta del paquete: «reserva -1». */
const movimientos = async (who = sofia) =>
  (await db.select({ r: creditMovement.reason, d: creditMovement.delta }).from(creditMovement).where(eq(creditMovement.studentId, who)))
    .filter((m) => m.r !== 'alta')
    .map((m) => `${m.r} ${m.d}`)
    .sort();
/** Sus avisos de la lista de espera, por tipo. */
const avisos = async (who = sofia) =>
  (await db.select().from(studentNotification).where(eq(studentNotification.studentId, who))).filter((n) => ['lugar_liberado', 'lugar_para_todas', 'tiempo_acabado'].includes(n.kind));
const tipos = async (who = sofia) => (await avisos(who)).map((n) => n.kind).sort();
const reglas = (cambios: Partial<typeof DEFAULT_BOOKING_RULES>) => db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, ...cambios } });
const usar = (numero: number, inUse: boolean) => db.update(reformer).set({ inUse }).where(eq(reformer.number, numero));
/** Lo que tiene que valer siempre (ver `invariantesReservas`). */
const todoCuadra = async (now: Date, ...quienes: string[]) => {
  for (const who of quienes.length > 0 ? quienes : [sofia]) expect(await invariantesReservas(db, who, now)).toEqual([]);
};

type Caso = { cls: string; llena: Filled[]; entryId: string; reformer: number };
/**
 * Una clase llena con la alumna en la fila (y las que se pidan detrás); a la hora `libera` cancela la primera que
 * reservó y su lugar queda libre para la fila.
 */
async function conLista(date: string, time: string, opts: { who?: string; detras?: string[]; libera?: Date | null } = {}): Promise<Caso> {
  const cls = await clase(date, time);
  const llena = await fillClass(db, cls, NOW);
  const { entryId } = await anotar(opts.who ?? sofia, cls);
  for (const d of opts.detras ?? []) await anotar(d, cls);
  if (opts.libera !== null) await soltar(llena[0], opts.libera ?? T);
  return { cls, llena, entryId, reformer: llena[0].reformerNumber };
}

/** La misma oferta, como la traen la ventana al abrir la app, Mis clases, el horario y la clase (esta al final: vence lo vencido). */
async function vistas(classId: string, now: Date, who = sofia) {
  const ventana = (await loadOfertasAviso(db, who, now, { storage })).find((o) => o.classId === classId)?.oferta ?? null;
  const mis = (await loadMisClases(db, who, now)).espera.find((f) => f.classId === classId)?.oferta ?? null;
  const horario =
    (await loadHorario(db, who, now, { storage })).days
      .flatMap((d) => d.classes)
      .find((c) => c.id === classId)?.lista ?? null;
  const enClase = await loadEspera(db, classId, who, now, { storage });
  return { ventana, mis, horario, clase: enClase?.oferta ?? null, estado: enClase?.estado ?? null };
}

/** La pantalla que abre `/clase/[id]` para ella: lo de la lista de espera, o null si es Elegir lugar o la clase cerrada (lectura 20). */
async function pantalla(classId: string, now: Date, who = sofia) {
  const e = await loadEspera(db, classId, who, now, { storage });
  const c = await loadClase(db, classId, who, now, { storage });
  return pantallaEspera(e!.estado, { mine: c!.mine !== null, razon: c!.razon, hayLugar: c!.seats.some((s) => s.free) });
}

const deps = (): DeliveryDeps => ({
  sendEmail: async (m) => {
    emails.push(m);
  },
  push: async (to, msg) => {
    pushes.push({ endpoint: to.endpoint, payload: JSON.parse(msg.payload), ttl: msg.ttl });
    return 'ok';
  },
  origin: 'https://reservas.lumapilates.mx',
  assetsBase: 'https://app.lumapilates.mx/correo',
});
const aparatoDe = (who: string) => `https://fcm.googleapis.com/fcm/send/${who}`;
/** Un celular con permiso para recibir avisos. */
async function conAparato(who: string) {
  const sid = randomUUID();
  await db.insert(studentSession).values({ id: sid, token: randomUUID(), userId: who, expiresAt: at('2026-12-31', '00:00') });
  await savePushDevice(db, { studentId: who, sessionId: sid, raw: { endpoint: aparatoDe(who), keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } }, userAgent: '', now: NOW });
}
const alCelular = (who: string) => pushes.filter((p) => p.endpoint === aparatoDe(who)).map((p) => p.payload);

beforeEach(async () => {
  clases.clear();
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db, 'Sofía');
  mariana = await makeStudent(db, 'Mariana');
  await dar('12', mariana);
  emails = [];
  pushes = [];
});

describe('lo que cuesta: anotarse no, tomar el lugar una clase (regla 7)', () => {
  // Tres listas y tres lugares liberados a la vez: toma uno, suelta otro y deja vencer el tercero. La spec (regla 7):
  // «anotarse no cuesta; la clase se descuenta al tomar el lugar». Se prueba en el saldo y en sus movimientos.
  it('tres lugares liberados a la vez: tomar uno, soltar otro y dejar vencer el tercero cobra una sola clase', async () => {
    const pkg = await dar('12');
    const a = await conLista('2026-11-25', '18:00');
    const b = await conLista('2026-11-26', '18:00');
    const c = await conLista('2026-11-27', '18:00');
    expect([await estadoEn(a.cls), await estadoEn(b.cls), await estadoEn(c.cls)]).toEqual(['ofrecida', 'ofrecida', 'ofrecida']);
    expect(await balanceOf(db, pkg)).toBe(12);
    expect(await movimientos()).toEqual([]);

    expect(await tomar(a.entryId)).toEqual({ kind: 'hecha', classId: a.cls, reformerNumber: a.reformer });
    expect(await noLoQuiero(b.entryId)).toEqual({ kind: 'fuera' });
    await expireOffers(db, FIN);
    expect([await estadoEn(a.cls), await estadoEn(b.cls), await estadoEn(c.cls)]).toEqual(['aceptada', 'retirada', 'vencida']);
    expect(await balanceOf(db, pkg)).toBe(11);
    expect(await movimientos()).toEqual(['reserva -1']);

    // Tocar tarde lo que ya se resolvió no cobra ni devuelve nada.
    expect(await tomar(a.entryId, FIN)).toEqual({ kind: 'hecha', classId: a.cls, reformerNumber: a.reformer });
    expect(await tomar(c.entryId, FIN)).toEqual({ kind: 'tiempo' });
    expect(await noLoQuiero(c.entryId, FIN)).toEqual({ kind: 'fuera' });
    expect(await noLoQuiero(a.entryId, FIN)).toEqual({ kind: 'ya_tomado', classId: a.cls, reformerNumber: a.reformer });
    expect(await movimientos()).toEqual(['reserva -1']);
    expect(await tipos()).toEqual(['lugar_liberado', 'lugar_liberado', 'lugar_liberado', 'tiempo_acabado']);
    await todoCuadra(FIN);
  });

  // Le queda una clase del paquete que corre y tiene otro en fila (regla 1): se le apartan dos lugares y cada uno sale
  // del paquete que toca. La spec (sección 5): «Usas 1 clase de tu paquete y te quedan N», con todas, como el saldo.
  it('con una clase y otro paquete en fila: dos lugares apartados, uno sale de cada paquete y el saldo cuadra', async () => {
    const a = await dar('3');
    const b = await dar('12');
    for (const dia of ['2026-11-24', '2026-11-25']) await book(db, alumna(sofia), { studentId: sofia, classId: await clase(dia, '07:00') }, NOW);
    expect(await balanceOf(db, a)).toBe(1);
    const x = await conLista('2026-11-26', '18:00');
    const z = await conLista('2026-11-27', '18:00');
    expect([await estadoEn(x.cls), await estadoEn(z.cls)]).toEqual(['ofrecida', 'ofrecida']);
    for (const o of [x, z]) expect((await vistas(o.cls, T)).clase).toMatchObject({ usa: 'Usas 1 clase de tu paquete y te quedan 12', sinClase: false });

    expect(await tomar(x.entryId)).toMatchObject({ kind: 'hecha' });
    // El otro lugar ya sale del paquete de la fila, que empezó hoy: lo que dice y lo que cobra.
    expect((await vistas(z.cls, T)).clase).toMatchObject({ usa: 'Usas 1 clase de tu paquete y te quedan 11', sinClase: false });
    expect(await tomar(z.entryId)).toMatchObject({ kind: 'hecha' });
    expect([await balanceOf(db, a), await balanceOf(db, b)]).toEqual([0, 11]);
    await todoCuadra(T);
  });

  // Se cambia («Cambiar a otra clase», regla 5) a la clase donde tiene su lugar apartado. El 2a: «si en la clase nueva
  // ya se le apartó un reformer, se queda con ese». No debe pagar otra clase y el lugar que deja pasa a su lista.
  it('se cambia a la clase donde tiene su lugar apartado: se queda con ese reformer, no paga otra clase y lo que deja pasa a la otra lista', async () => {
    const pkg = await dar('12');
    const carla = await makeStudent(db, 'Carla');
    await dar('12', carla);
    const origen = await clase('2026-11-27', '08:00');
    const suya = await book(db, alumna(sofia), { studentId: sofia, classId: origen }, NOW);
    for (let i = 0; i < 4; i++) {
      const otra = await makeStudent(db, `Otra ${i}`);
      await dar('12', otra);
      await book(db, alumna(otra), { studentId: otra, classId: origen }, NOW);
    }
    await anotar(carla, origen);
    const o = await conLista('2026-11-26', '18:00', { detras: [mariana] });
    expect(await balanceOf(db, pkg)).toBe(11);

    const r = await moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: suya.bookingId, toClassId: o.cls }, T);
    expect(r.reformerNumber).toBe(o.reformer);
    expect(await balanceOf(db, pkg)).toBe(11);
    expect((await fila(o.entryId)).status).toBe('aceptada');
    // No se liberó ningún lugar en la clase nueva: Mariana sigue esperando. El de la clase que dejó es de Carla.
    expect(await estadoEn(o.cls, mariana)).toBe('esperando');
    expect(await estadoEn(origen, carla)).toBe('ofrecida');
    // Un toque tardío a «Tomar mi lugar» dice lo mismo y no cobra.
    expect(await tomar(o.entryId)).toEqual({ kind: 'hecha', classId: o.cls, reformerNumber: o.reformer });
    expect(await balanceOf(db, pkg)).toBe(11);
    expect(await movimientos()).toEqual(['cambio -1', 'cambio 1', 'reserva -1']);
    await todoCuadra(T, sofia, carla, mariana);
  });

  // El estudio cancela la clase con su lugar apartado. El 2a: «la fila se cierra en silencio, no hay Se acabó el
  // tiempo». Se revisa que la oferta desaparezca de todas las vistas, que un toque tardío no cobre y que su aviso ya no salga.
  it('el estudio cancela la clase con su lugar apartado: sin «Se acabó el tiempo», la oferta desaparece de todos lados y un toque tardío no cobra', async () => {
    const pkg = await dar('12');
    await conAparato(sofia);
    const o = await conLista('2026-11-25', '18:00');
    const tarde = new Date(T.getTime() + 5 * MIN);
    await cancelClass(db, SISTEMA, { classId: o.cls }, tarde);
    expect(await vistas(o.cls, tarde)).toEqual({ ventana: null, mis: null, horario: null, clase: null, estado: 'nada' });
    expect(await pantalla(o.cls, tarde)).toBeNull();
    expect(await tomar(o.entryId, tarde)).toEqual({ kind: 'tiempo' });
    expect(await balanceOf(db, pkg)).toBe(12);
    expect(await tipos()).toEqual(['lugar_liberado']);
    // El aviso que no había salido ya no sale: la clase ya no existe para ella.
    await deliverPending(db, tarde, deps());
    expect(alCelular(sofia)).toEqual([]);
    // A las cuatro que tenían reserva sí les llega «Cancelamos tu clase»; a ella, nada.
    expect(emails.map((e) => e.subject)).toEqual(Array(4).fill(expect.stringMatching(/^Cancelamos tu clase (de hoy|de mañana|del \S+ \d+), \d{1,2}:\d{2} (AM|PM)$/)));
    await todoCuadra(tarde);
  });
});

describe('por turnos y para todas (lectura 17)', () => {
  // La oferta se hizo por turnos y sigue en pie cuando la clase ya entró a su última hora (para todas). Al vencer:
  // «Se acabó el tiempo» para ella y «Se liberó un lugar» para las que esperan; ella lo puede reservar como cualquiera.
  it('la oferta cruza a la última hora y se vence: aviso para todas a las demás, y ella todavía lo puede reservar', async () => {
    const pkg = await dar('12');
    const libera = at('2026-11-24', '16:55');
    const o = await conLista('2026-11-24', '18:00', { detras: [mariana], libera });
    const vence = at('2026-11-24', '17:25');
    expect((await fila(o.entryId)).offerExpiresAt).toEqual(vence);
    // A las 5:10 la clase ya es para todas, y su lugar sigue apartado.
    const a510 = at('2026-11-24', '17:10');
    expect((await loadEspera(db, o.cls, mariana, a510, { storage }))?.modo).toBe('todas');
    expect((await vistas(o.cls, a510)).clase).toMatchObject({ reformer: o.reformer, hasta: '5:25 PM' });

    await expireOffers(db, vence);
    expect(await tipos()).toEqual(['lugar_liberado', 'tiempo_acabado']);
    expect(await tipos(mariana)).toEqual(['lugar_para_todas']);
    expect(await estadoEn(o.cls, mariana)).toBe('esperando');
    // Ella: se le acabó el tiempo, pero la clase tiene lugar y abre Elegir lugar.
    const a526 = at('2026-11-24', '17:26');
    expect(await loadEspera(db, o.cls, sofia, a526, { storage })).toMatchObject({ estado: 'tiempo', noPuedeAnotarse: TODAVIA_HAY_LUGAR });
    expect(await pantalla(o.cls, a526)).toBeNull();
    await book(db, alumna(sofia), { studentId: sofia, classId: o.cls }, a526);
    expect(await balanceOf(db, pkg)).toBe(11);
    // Mariana llega tarde por su aviso: la clase otra vez llena y ella sigue en la lista.
    expect(await pantalla(o.cls, a526, mariana)).toBe('en_lista');
    await todoCuadra(a526, sofia, mariana);
  });

  // El estudio enciende «sin turnos» con una oferta en pie. La lectura 17 no habla de las ofertas ya hechas: lo
  // razonable es que la suya valga hasta su hora y lo siguiente que se libere ya sea para todas.
  it('el estudio enciende «sin turnos» con una oferta en pie: la suya sigue y se puede tomar; lo siguiente ya es para todas', async () => {
    const pkg = await dar('12');
    const o = await conLista('2026-11-25', '18:00', { detras: [mariana] });
    await reglas({ esperaSinTurnos: true });
    expect((await vistas(o.cls, T)).clase).toMatchObject({ reformer: o.reformer, sinClase: false });
    await soltar(o.llena[1], new Date(T.getTime() + MIN));
    expect(await estadoEn(o.cls, mariana)).toBe('esperando');
    expect(await tipos(mariana)).toEqual(['lugar_para_todas']);
    expect(await tomar(o.entryId, new Date(T.getTime() + 2 * MIN))).toEqual({ kind: 'hecha', classId: o.cls, reformerNumber: o.reformer });
    expect(await balanceOf(db, pkg)).toBe(11);
    await todoCuadra(T, sofia, mariana);
  });

  // Turnos hasta el inicio y la reserva cerrada 30 minutos antes (las dos reglas se pueden poner así). Antes (2a, lectura
  // 9.2) por turnos se apartaba aunque la reserva estuviera cerrada; desde el 2026-12-05 (decisión del usuario, ROMPE 1
  // opción b) la oferta no pasa del cierre: se toma hasta el último milisegundo antes de cerrar, y con la reserva ya
  // cerrada un lugar que se libera no se aparta.
  it('con turnos hasta el inicio y la reserva que cierra 30 minutos antes: el lugar apartado se toma hasta el cierre y ni uno más', async () => {
    await reglas({ esperaDejaDeOfrecerMinutos: 0, cierraMinutos: 30 });
    const pkg = await dar('12');
    const o = await conLista('2026-11-24', '18:00', { libera: at('2026-11-24', '17:20') });
    const cierre = at('2026-11-24', '17:30');
    const a525 = at('2026-11-24', '17:25');
    expect((await vistas(o.cls, a525)).clase).toMatchObject({ hasta: '5:30 PM', totalSeg: 10 * 60, expiresAt: cierre.toISOString() });
    expect(await pantalla(o.cls, a525)).toBe('ofrecida');
    expect(await tomar(o.entryId, new Date(cierre.getTime() - 1))).toEqual({ kind: 'hecha', classId: o.cls, reformerNumber: o.reformer });
    expect(await balanceOf(db, pkg)).toBe(11);

    // Otra clase igual, tocada justo al cierre: se acabó el tiempo y no se cobra.
    const p = await conLista('2026-11-25', '18:00', { libera: at('2026-11-25', '17:20') });
    expect(await tomar(p.entryId, at('2026-11-25', '17:30'))).toEqual({ kind: 'tiempo' });
    expect(await balanceOf(db, pkg)).toBe(11);
    expect(await tipos()).toEqual(['lugar_liberado', 'lugar_liberado', 'tiempo_acabado']);

    // Y una tercera, con el lugar liberado ya cerrada la reserva: no se aparta ni se avisa.
    const q = await conLista('2026-11-26', '18:00', { libera: at('2026-11-26', '17:40') });
    expect(await estadoEn(q.cls)).toBe('esperando');
    expect((await avisos()).filter((n) => n.href.includes(q.cls))).toEqual([]);
    await todoCuadra(at('2026-11-26', '17:41'));
  });
});

describe('el Ilimitado: una clase por día (regla 2 y G17)', () => {
  // Con su lugar apartado reserva otra clase de ese día: la oferta se apaga con la frase de Elegir lugar, igual en la
  // ventana, Mis clases y la clase (G17). Si cancela a tiempo la otra, vuelve a poder.
  it('con su lugar apartado reserva otra clase de ese día: la oferta se apaga igual en todas partes; si la cancela a tiempo, se vuelve a encender', async () => {
    await dar('ilimitado');
    const o = await conLista('2026-11-25', '18:00', { detras: [mariana] });
    const r = await book(db, alumna(sofia), { studentId: sofia, classId: await clase('2026-11-25', '08:00') }, T);
    const v = await vistas(o.cls, T);
    expect(v.clase).toMatchObject({ sinClase: true, usa: 'Con tu Ilimitado es una clase por día.', paquetes: false });
    expect(v.ventana).toEqual(v.clase);
    expect(v.mis).toEqual(v.clase);
    expect(v.horario).toBe('ofrecida');

    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: r.bookingId }, T);
    expect((await vistas(o.cls, T)).clase).toMatchObject({ sinClase: false, usa: 'Va con tu Ilimitado' });
    expect(await tomar(o.entryId)).toEqual({ kind: 'hecha', classId: o.cls, reformerNumber: o.reformer });
    expect(await estadoEn(o.cls, mariana)).toBe('esperando');
    await todoCuadra(T);
  });

  // Cancelar tarde otra clase de ese día gasta el día o no según el ajuste `ilimitadoTardeGastaDia` (H9). La oferta
  // tiene que decir lo mismo que hace «Tomar mi lugar» (G17 y lectura 14).
  for (const gasta of [true, false]) {
    it(`con su lugar apartado cancela tarde otra clase de ese día y «tarde gasta el día» ${gasta ? 'encendido: ya no lo puede tomar y pasa a la siguiente' : 'apagado: lo toma'}`, async () => {
      await reglas({ ilimitadoTardeGastaDia: gasta });
      const pkg = await dar('ilimitado');
      const libera = at('2026-11-24', '08:00');
      const o = await conLista('2026-11-24', '18:00', { detras: [mariana], libera });
      const r = await book(db, alumna(sofia), { studentId: sofia, classId: await clase('2026-11-24', '12:00') }, new Date(libera.getTime() + 5 * MIN));
      const a810 = new Date(libera.getTime() + 10 * MIN);
      expect(await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: r.bookingId, expected: 'tarde' }, a810)).toEqual({ kind: 'tarde' });
      const v = await vistas(o.cls, a810);
      expect(v.ventana).toEqual(v.clase);
      expect(v.mis).toEqual(v.clase);
      if (gasta) {
        expect(v.clase).toMatchObject({ sinClase: true, usa: 'Con tu Ilimitado es una clase por día.' });
        expect(await tomar(o.entryId, a810)).toEqual({ kind: 'sin_clase', text: SIN_CLASE_AL_TOMAR });
        expect(await estadoEn(o.cls, mariana)).toBe('ofrecida');
        expect(await db.select().from(booking).where(and(eq(booking.studentId, sofia), eq(booking.classId, o.cls)))).toHaveLength(0);
      } else {
        expect(v.clase).toMatchObject({ sinClase: false, usa: 'Va con tu Ilimitado' });
        expect(await tomar(o.entryId, a810)).toEqual({ kind: 'hecha', classId: o.cls, reformerNumber: o.reformer });
        expect(await estadoEn(o.cls, mariana)).toBe('esperando');
      }
      expect(await balanceOf(db, pkg)).toBe(0);
      await todoCuadra(a810, sofia, mariana);
    });
  }

  // Con dos clases por día (`ilimitadoPorDia` en 2): se le apartan dos lugares el mismo día y el tercero se lo saltan
  // (`couldTake` cuenta sus lugares apartados como ya reservados). Toma los dos.
  it('con dos clases por día: dos lugares apartados el mismo día sí; el tercero pasa a la siguiente', async () => {
    await reglas({ ilimitadoPorDia: 2 });
    await dar('ilimitado');
    const a = await conLista('2026-11-25', '08:00');
    const b = await conLista('2026-11-25', '09:00');
    const c = await conLista('2026-11-25', '18:00', { detras: [mariana] });
    expect([await estadoEn(a.cls), await estadoEn(b.cls), await estadoEn(c.cls)]).toEqual(['ofrecida', 'ofrecida', 'esperando']);
    expect(await estadoEn(c.cls, mariana)).toBe('ofrecida');
    expect(await tomar(a.entryId)).toMatchObject({ kind: 'hecha' });
    expect(await tomar(b.entryId)).toMatchObject({ kind: 'hecha' });
    await todoCuadra(T, sofia, mariana);
  });
});

describe('la pausa con un lugar apartado (regla 8)', () => {
  /** Sofía pide la pausa el lunes para los días de la clase; el equipo la acepta a la hora que se pida. */
  async function pideLaPausa(pkg: string, from: string, to: string) {
    return (await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId: pkg, fromDate: from, toDate: to, reason: 'viaje' }, NOW)).requestId;
  }

  // Por turnos. El 2a: «la alumna sale de las listas de espera de esos días y cada lugar que deja se ofrece a su fila».
  it('le aceptan la pausa con su lugar apartado (por turnos): sale de la lista sin «Se acabó el tiempo» y el lugar pasa a la siguiente', async () => {
    const pkg = await dar('12');
    const requestId = await pideLaPausa(pkg, '2026-11-25', '2026-11-27');
    const o = await conLista('2026-11-25', '18:00', { detras: [mariana] });
    const a905 = new Date(T.getTime() + 5 * MIN);
    await resolveFreeze(db, SISTEMA, { requestId, accept: true }, a905);
    expect((await fila(o.entryId)).status).toBe('retirada');
    expect(await vistas(o.cls, a905)).toEqual({ ventana: null, mis: null, horario: null, clase: null, estado: 'nada' });
    expect(await tipos()).toEqual(['lugar_liberado']);
    expect(await estadoEn(o.cls, mariana)).toBe('ofrecida');
    expect(await tipos(mariana)).toEqual(['lugar_liberado']);
    expect(await tomar(o.entryId, a905).catch((e: Error) => e.message)).toBe('Ya no estás en esa lista.');
    expect(await balanceOf(db, pkg)).toBe(12);
    await todoCuadra(a905, sofia, mariana);
  });

  // Lo mismo cuando la clase ya entró a su última hora (para todas) con la oferta, hecha por turnos, todavía en pie. La
  // spec (regla 7 y lectura 17): para todas se avisa a cada una de la fila, uno por cada lugar que se libera. El lugar lo
  // puede soltar ella («No lo quiero») o la pausa que le aceptan: en los dos casos las que esperan reciben su aviso.
  it('para todas, su lugar apartado se suelta con «No lo quiero» o con la pausa aceptada: en los dos casos les llega «Se liberó un lugar» a las que esperan', async () => {
    const pkg = await dar('12');
    const requestId = await pideLaPausa(pkg, '2026-11-24', '2026-11-26');
    const a505 = at('2026-11-24', '17:05');
    const o = await conLista('2026-11-24', '18:00', { detras: [mariana], libera: at('2026-11-24', '16:55') });
    expect(await estadoEn(o.cls)).toBe('ofrecida');
    await resolveFreeze(db, SISTEMA, { requestId, accept: true }, a505);
    expect((await fila(o.entryId)).status).toBe('retirada');
    expect(await freeReformers(db, o.cls)).toHaveLength(1);
    expect(await estadoEn(o.cls, mariana)).toBe('esperando');
    expect(await tipos(mariana)).toEqual(['lugar_para_todas']);
    expect(await tipos()).toEqual(['lugar_liberado']);
    await todoCuadra(a505, sofia, mariana);

    // La clase de las 7: Carla suelta el suyo a las 6:05, ya en la última hora, y a Dora le llega su aviso.
    const [carla, dora] = [await makeStudent(db, 'Carla'), await makeStudent(db, 'Dora')];
    for (const who of [carla, dora]) await dar('12', who);
    const p = await conLista('2026-11-24', '19:00', { who: carla, detras: [dora], libera: at('2026-11-24', '17:55') });
    expect(await noLoQuiero(p.entryId, at('2026-11-24', '18:05'), carla)).toEqual({ kind: 'fuera' });
    expect(await estadoEn(p.cls, dora)).toBe('esperando');
    expect(await tipos(dora)).toEqual(['lugar_para_todas']);
  });
});

describe('el reformer fuera de uso (G18)', () => {
  // Después de «Ese reformer salió de uso»: vuelve a esperar con su turno. Se revisa lo que ve (ya sin oferta en la
  // ventana ni en Mis clases; su renglón de «Lista de espera» sí) y que el siguiente lugar sea para ella, con su hora nueva.
  it('después de «salió de uso» vuelve a su fila en todas las vistas, y el siguiente lugar es para ella con su hora nueva', async () => {
    const pkg = await dar('12');
    const o = await conLista('2026-11-25', '18:00', { detras: [mariana] });
    await usar(o.reformer, false);
    const a901 = new Date(T.getTime() + MIN);
    expect(await tomar(o.entryId, a901)).toEqual({ kind: 'fuera_de_uso' });
    expect(await vistas(o.cls, a901)).toEqual({ ventana: null, mis: null, horario: 'esperando', clase: null, estado: 'en_lista' });
    expect((await loadMisClases(db, sofia, a901)).espera.map((f) => f.estado)).toEqual(['esperando']);
    expect(await pantalla(o.cls, a901)).toBe('en_lista');

    const a902 = new Date(T.getTime() + 2 * MIN);
    await soltar(o.llena[1], a902);
    const v = await vistas(o.cls, a902);
    expect(v.clase).toMatchObject({ reformer: o.llena[1].reformerNumber, hasta: '9:32 AM', totalSeg: 1800 });
    expect(v.ventana).toEqual(v.clase);
    expect(v.mis).toEqual(v.clase);
    expect(await estadoEn(o.cls, mariana)).toBe('esperando');
    expect(await tomar(o.entryId, a902)).toEqual({ kind: 'hecha', classId: o.cls, reformerNumber: o.llena[1].reformerNumber });
    expect(await balanceOf(db, pkg)).toBe(11);
    await todoCuadra(a902, sofia, mariana);
  });

  // DUDA 1, decidida el 2026-12-05 (sí): el reformer apartado sale de uso y ella no toca nada. Al vencer la oferta no
  // hubo lugar que tomar: vuelve a esperar con su turno, sin «Se acabó el tiempo», como si hubiera tocado (G18). El
  // siguiente lugar que se libera es para ella antes que para Mariana. Si toca tarde, «No se pudo tomar el lugar».
  it('DUDA 1: con el reformer apartado fuera de uso, si no toca nada vuelve a esperar con su turno, sin aviso, y el siguiente lugar es para ella', async () => {
    const pkg = await dar('12');
    const o = await conLista('2026-11-25', '18:00', { detras: [mariana] });
    await usar(o.reformer, false);
    await expireOffers(db, FIN);
    expect((await fila(o.entryId)).status).toBe('esperando');
    expect(await tipos()).toEqual(['lugar_liberado']);
    expect(await estadoEn(o.cls, mariana)).toBe('esperando');
    expect(await vistas(o.cls, FIN)).toEqual({ ventana: null, mis: null, horario: 'esperando', clase: null, estado: 'en_lista' });
    expect(await tomar(o.entryId, FIN)).toEqual({ kind: 'fuera_de_uso' });

    const a940 = new Date(T.getTime() + 40 * MIN);
    await soltar(o.llena[1], a940);
    expect(await estadoEn(o.cls)).toBe('ofrecida');
    expect(await estadoEn(o.cls, mariana)).toBe('esperando');
    expect(await tomar(o.entryId, a940)).toEqual({ kind: 'hecha', classId: o.cls, reformerNumber: o.llena[1].reformerNumber });
    expect(await balanceOf(db, pkg)).toBe(11);
    await todoCuadra(a940, sofia, mariana);
  });

  // Control de la DUDA 1: si su reformer salió de uso pero queda otro libre, sí se le acabó el tiempo (pudo tomar ese, G18).
  it('DUDA 1 (control): si queda otro reformer libre, al vencer sí se le acaba el tiempo', async () => {
    await dar('12');
    const o = await conLista('2026-11-25', '18:00');
    await usar(o.reformer, false);
    await soltar(o.llena[1], new Date(T.getTime() + MIN));
    expect(await freeReformers(db, o.cls)).toHaveLength(1);
    await expireOffers(db, FIN);
    expect((await fila(o.entryId)).status).toBe('vencida');
    expect(await tipos()).toEqual(['lugar_liberado', 'tiempo_acabado']);
  });

  // DUDA 1 con otra en la fila: el lugar que se liberó mientras tanto se le apartó a Mariana (Sofía ya tenía oferta).
  // Al vencer la de Sofía no queda lugar libre: vuelve a esperar primera. Al vencer la de Mariana, el lugar es de Sofía.
  it('DUDA 1 con otra en la fila: vuelve a esperar primera y, al vencer la oferta de la siguiente, el lugar es suyo', async () => {
    await dar('12');
    const o = await conLista('2026-11-25', '18:00', { detras: [mariana] });
    await usar(o.reformer, false);
    await soltar(o.llena[1], new Date(T.getTime() + MIN));
    expect(await estadoEn(o.cls, mariana)).toBe('ofrecida');
    await expireOffers(db, FIN);
    expect((await fila(o.entryId)).status).toBe('esperando');
    await expireOffers(db, new Date(T.getTime() + 31 * MIN));
    expect([await estadoEn(o.cls), await estadoEn(o.cls, mariana)]).toEqual(['ofrecida', 'vencida']);
    expect(await tipos()).toEqual(['lugar_liberado', 'lugar_liberado']);
    await todoCuadra(new Date(T.getTime() + 31 * MIN), sofia, mariana);
  });

  // Revisión del 2026-12-05, hallazgo 3: dos ofertas vencen a la vez y la de atrás tenía su reformer fuera de uso. Esa
  // vuelve a esperar primero, así que el lugar que suelta la de adelante le llega con su turno, antes que a Carla.
  it('dos ofertas vencen a la vez y una tenía su reformer fuera de uso: el lugar de la otra le llega a ella con su turno', async () => {
    await dar('12');
    const carla = await makeStudent(db, 'Carla');
    await dar('12', carla);
    const o = await conLista('2026-11-25', '18:00', { detras: [mariana, carla], libera: null });
    await soltar(o.llena[0]);
    await soltar(o.llena[1]);
    expect([await estadoEn(o.cls), await estadoEn(o.cls, mariana), await estadoEn(o.cls, carla)]).toEqual(['ofrecida', 'ofrecida', 'esperando']);
    await usar(o.llena[1].reformerNumber, false);
    await expireOffers(db, FIN);
    expect([await estadoEn(o.cls), await estadoEn(o.cls, mariana), await estadoEn(o.cls, carla)]).toEqual(['vencida', 'ofrecida', 'esperando']);
    expect((await vistas(o.cls, FIN, mariana)).clase).toMatchObject({ reformer: o.llena[0].reformerNumber });
    await todoCuadra(FIN, sofia, mariana, carla);
  });

  // DUDA 2, decidida el 2026-12-05 (sí, igual que una cancelación): el estudio vuelve a poner en uso un reformer en una
  // clase llena con lista. A más tardar en la vuelta del reloj (cada minuto) se aparta para la primera de la fila, con
  // su aviso; nadie de fuera de la lista se lo gana.
  it('DUDA 2: un reformer vuelve a estar en uso y la vuelta del reloj se lo aparta a la primera de la fila, con su aviso', async () => {
    await dar('12');
    const o = await conLista('2026-11-25', '18:00', { detras: [mariana] });
    await usar(o.reformer, false);
    const a901 = new Date(T.getTime() + MIN);
    expect(await tomar(o.entryId, a901)).toEqual({ kind: 'fuera_de_uso' });
    await usar(o.reformer, true);
    const a910 = new Date(T.getTime() + 10 * MIN);
    expect(await offerFreePlacesTick(db, a910)).toBe(1);
    expect([await estadoEn(o.cls), await estadoEn(o.cls, mariana)]).toEqual(['ofrecida', 'esperando']);
    expect(await tipos()).toEqual(['lugar_liberado', 'lugar_liberado']);
    expect((await vistas(o.cls, a910)).clase).toMatchObject({ reformer: o.reformer, hasta: '9:40 AM' });
    // La vuelta siguiente no repite nada.
    expect(await offerFreePlacesTick(db, new Date(a910.getTime() + MIN))).toBe(0);
    expect(await tipos()).toEqual(['lugar_liberado', 'lugar_liberado']);
    // Alguien de fuera ya no se lo gana.
    const ajena = await makeStudent(db, 'Ajena');
    await dar('12', ajena);
    await expect(book(db, alumna(ajena), { studentId: ajena, classId: o.cls }, new Date(a910.getTime() + MIN))).rejects.toThrow();
  });

  // DUDA 2 para todas (cerca de la clase): el reformer que vuelve avisa «Se liberó un lugar» a la fila que no lo sabía.
  it('DUDA 2 para todas: cerca de la clase, el reformer que vuelve a estar en uso le avisa a la fila «Se liberó un lugar»', async () => {
    await dar('12');
    const o = await conLista('2026-11-24', '19:00', { detras: [mariana], libera: null });
    // El estudio deja de usar un reformer reservado y esa reserva se cancela: no hay lugar libre, nadie recibe nada.
    await usar(o.reformer, false);
    await soltar(o.llena[0], at('2026-11-24', '18:05'));
    expect([await tipos(), await tipos(mariana)]).toEqual([[], []]);
    await usar(o.reformer, true);
    await offerFreePlacesTick(db, at('2026-11-24', '18:10'));
    expect([await tipos(), await tipos(mariana)]).toEqual([['lugar_para_todas'], ['lugar_para_todas']]);
    // Sin repetir en la vuelta siguiente.
    await offerFreePlacesTick(db, at('2026-11-24', '18:11'));
    expect([await tipos(), await tipos(mariana)]).toEqual([['lugar_para_todas'], ['lugar_para_todas']]);
    expect([await estadoEn(o.cls), await estadoEn(o.cls, mariana)]).toEqual(['esperando', 'esperando']);
  });
});

describe('a quien se saltaron porque no podía, y después ya puede', () => {
  // DUDA 3, decidida el 2026-12-05 (sí): con una sola clase tiene dos listas. Se libera un lugar en cada una: se le
  // aparta el primero y el segundo se lo saltan (bien: no aparta dos con una clase). Suelta el primero («No lo quiero»)
  // y ya puede tomar el segundo, que sigue libre: a más tardar en la vuelta del reloj se le aparta, con su aviso.
  it('DUDA 3: se la saltaron por tener su única clase apartada en otra lista; al soltar esa oferta, la vuelta del reloj le aparta el lugar que quedó libre', async () => {
    const pkg = await dar('muestra');
    const x = await conLista('2026-11-25', '18:00');
    const z = await conLista('2026-11-26', '18:00');
    expect([await estadoEn(x.cls), await estadoEn(z.cls)]).toEqual(['ofrecida', 'esperando']);
    expect(await freeReformers(db, z.cls)).toHaveLength(1);

    const a901 = new Date(T.getTime() + MIN);
    expect(await noLoQuiero(x.entryId, a901)).toEqual({ kind: 'fuera' });
    const a902 = new Date(T.getTime() + 2 * MIN);
    expect(await offerFreePlacesTick(db, a902)).toBe(1);
    expect(await estadoEn(z.cls)).toBe('ofrecida');
    expect((await avisos()).filter((n) => n.href.includes(z.cls)).map((n) => n.kind)).toEqual(['lugar_liberado']);
    const v = await vistas(z.cls, a902);
    expect(v.clase).toMatchObject({ reformer: z.reformer, hasta: '9:32 AM' });
    expect(v.mis).toEqual(v.clase);
    expect(await tomar(z.entryId, a902)).toEqual({ kind: 'hecha', classId: z.cls, reformerNumber: z.reformer });
    expect(await balanceOf(db, pkg)).toBe(0);
    await todoCuadra(a902);
  });

  // DUDA 3 con la oferta que se le vence (no la suelta): al vencer, la vuelta del mismo minuto le aparta la otra.
  it('DUDA 3: al vencerse la oferta que la bloqueaba, la vuelta del reloj le aparta el lugar de la otra lista', async () => {
    await dar('muestra');
    const x = await conLista('2026-11-25', '18:00');
    const z = await conLista('2026-11-26', '18:00');
    await expireOffers(db, FIN);
    expect(await offerFreePlacesTick(db, FIN)).toBe(1);
    expect([await estadoEn(x.cls), await estadoEn(z.cls)]).toEqual(['vencida', 'ofrecida']);
    expect(await tipos()).toEqual(['lugar_liberado', 'lugar_liberado', 'tiempo_acabado']);
  });

  // DUDA 3 para todas (revisión del 2026-12-05, hallazgo 1): ya le había llegado «Se liberó un lugar» por un lugar
  // anterior; al liberarse otro se la saltan porque gastó su única clase ese día. Compra un paquete: la vuelta del reloj
  // le avisa del lugar nuevo (le faltaba el último aviso de la clase), sin repetírselo a la que ya lo tenía.
  it('DUDA 3 para todas: a la que se saltaron en el último aviso y ya puede, la vuelta del reloj le avisa aunque tuviera uno anterior', async () => {
    await reglas({ esperaSinTurnos: true });
    await dar('muestra');
    const o = await conLista('2026-11-25', '18:00', { who: mariana, detras: [sofia] });
    expect([await tipos(), await tipos(mariana)]).toEqual([['lugar_para_todas'], ['lugar_para_todas']]);
    const ajena = await makeStudent(db, 'Ajena');
    await dar('12', ajena);
    await book(db, alumna(ajena), { studentId: ajena, classId: o.cls }, new Date(T.getTime() + MIN));
    await book(db, alumna(sofia), { studentId: sofia, classId: await clase('2026-11-25', '20:00') }, new Date(T.getTime() + 2 * MIN));
    await soltar(o.llena[1], new Date(T.getTime() + 3 * MIN));
    expect([await tipos(), await tipos(mariana)]).toEqual([['lugar_para_todas'], ['lugar_para_todas', 'lugar_para_todas']]);
    await dar('12', sofia, new Date(T.getTime() + 4 * MIN));
    await offerFreePlacesTick(db, new Date(T.getTime() + 5 * MIN));
    expect([await tipos(), await tipos(mariana)]).toEqual([['lugar_para_todas', 'lugar_para_todas'], ['lugar_para_todas', 'lugar_para_todas']]);
    await offerFreePlacesTick(db, new Date(T.getTime() + 6 * MIN));
    expect([await tipos(), await tipos(mariana)]).toEqual([['lugar_para_todas', 'lugar_para_todas'], ['lugar_para_todas', 'lugar_para_todas']]);
  });

  // Control: si sigue sin poder, la vuelta del reloj no le aparta nada ni le avisa, minuto tras minuto.
  it('DUDA 3 (control): si sigue sin poder, la vuelta del reloj no le aparta nada ni le avisa', async () => {
    await dar('muestra');
    const x = await conLista('2026-11-25', '18:00');
    const z = await conLista('2026-11-26', '18:00');
    for (let m = 1; m <= 3; m++) expect(await offerFreePlacesTick(db, new Date(T.getTime() + m * MIN))).toBe(0);
    expect([await estadoEn(x.cls), await estadoEn(z.cls)]).toEqual(['ofrecida', 'esperando']);
    expect((await avisos()).filter((n) => n.href.includes(z.cls))).toEqual([]);
  });
});

describe('los avisos (sección 7; lecturas 3, 4, 15 y 18)', () => {
  // La cadena completa con los envíos de verdad: «Se liberó tu lugar» una vez al celular y sin correo; al vencer,
  // «Se acabó el tiempo» con la misma etiqueta (lo reemplaza en el celular) y sin correo; la siguiente recibe el suyo
  // con su hora. Pasar el reloj y los envíos dos veces no repite nada (lectura 15).
  it('la cadena completa: cada aviso sale una vez, «Se acabó el tiempo» reemplaza al de la oferta, y el reloj y los envíos repetidos no duplican', async () => {
    await dar('12');
    await conAparato(sofia);
    await conAparato(mariana);
    const o = await conLista('2026-11-25', '18:00', { detras: [mariana] });
    await deliverPending(db, T, deps());
    await deliverPending(db, T, deps());
    expect(alCelular(sofia).map((p) => p.title)).toEqual(['Se liberó tu lugar']);
    expect(alCelular(sofia)[0].body).toBe('Mié 25 nov · 6:00 PM con Gaby. Tienes hasta las 9:30 AM para tomarlo.');
    expect(alCelular(sofia)[0].href).toBe(`/clase/${o.cls}`);

    await expireOffers(db, FIN);
    await expireOffers(db, FIN);
    await deliverPending(db, FIN, deps());
    await deliverPending(db, FIN, deps());
    expect(alCelular(sofia).map((p) => p.title)).toEqual(['Se liberó tu lugar', 'Se acabó el tiempo']);
    expect(new Set(alCelular(sofia).map((p) => p.tag)).size).toBe(1);
    expect(alCelular(mariana).map((p) => `${p.title}: ${p.body}`)).toEqual(['Se liberó tu lugar: Mié 25 nov · 6:00 PM con Gaby. Tienes hasta las 10:00 AM para tomarlo.']);
    expect(emails).toEqual([]);
    expect(await tipos()).toEqual(['lugar_liberado', 'tiempo_acabado']);
    expect(await tipos(mariana)).toEqual(['lugar_liberado']);
    // La hora del aviso es la de la oferta que ve Mariana en la app.
    expect((await vistas(o.cls, FIN, mariana)).clase).toMatchObject({ hasta: '10:00 AM' });
  });

  // Sin aparato: desde la crítica del panel (F8) la oferta ya no sale por correo, ni de respaldo; «Se acabó el tiempo»
  // tampoco. Queda en la campana con su hora, y una oferta ya vencida no sale tarde.
  it('sin aparato: la oferta ya no sale por correo; «Se acabó el tiempo» tampoco; y una oferta ya vencida no se manda tarde', async () => {
    await dar('12');
    const a = await conLista('2026-11-25', '18:00');
    await deliverPending(db, T, deps());
    expect(emails).toEqual([]);
    expect((await avisos()).find((n) => n.kind === 'lugar_liberado')).toMatchObject({ emailResult: 'no_aplica', pushResult: 'sin_aparato' });
    expect((await avisos()).find((n) => n.kind === 'lugar_liberado')?.body).toContain('Tienes hasta las 9:30 AM para tomarlo.');
    await expireOffers(db, FIN);
    await deliverPending(db, FIN, deps());
    expect(emails).toEqual([]);
    expect((await avisos()).find((n) => n.kind === 'tiempo_acabado')).toMatchObject({ emailResult: 'no_aplica', pushResult: 'sin_aparato' });

    // Otra oferta: los envíos corren hasta un segundo después de su hora y el reloj todavía no pasa.
    const b = await conLista('2026-11-26', '18:00', { libera: at('2026-11-24', '11:00') });
    await deliverPending(db, at('2026-11-24', '11:30'), deps());
    expect(emails).toEqual([]);
    expect((await avisos()).find((n) => n.href === `/clase/${b.cls}`)).toMatchObject({ emailResult: 'no_aplica', pushResult: 'vencido' });
    expect(a.cls).not.toBe(b.cls);
  });

  // De noche no hay silencio (lectura 15; la duda ya está en la sección 11 de la spec): alguien cancela a las 2:00 AM y el
  // aviso suena a esa hora, con 30 minutos para tomarlo; a las 2:30 AM le suena «Se acabó el tiempo» y a la siguiente su
  // oferta, que vence a las 3:00 AM. Para la mañana las dos perdieron su turno sin haberlo visto.
  it('de noche: la oferta, «Se acabó el tiempo» y la oferta de la siguiente suenan a las 2:00 y 2:30 AM, sin esperar a la mañana', async () => {
    await dar('12');
    await conAparato(sofia);
    await conAparato(mariana);
    const a200 = at('2026-11-25', '02:00');
    const a230 = at('2026-11-25', '02:30');
    const o = await conLista('2026-11-25', '18:00', { detras: [mariana], libera: a200 });
    await deliverPending(db, a200, deps());
    expect(alCelular(sofia).map((p) => p.body)).toEqual(['Mié 25 nov · 6:00 PM con Gaby. Tienes hasta las 2:30 AM para tomarlo.']);
    await expireOffers(db, a230);
    await deliverPending(db, a230, deps());
    expect(alCelular(sofia).map((p) => p.title)).toEqual(['Se liberó tu lugar', 'Se acabó el tiempo']);
    expect(alCelular(mariana).map((p) => p.body)).toEqual(['Mié 25 nov · 6:00 PM con Gaby. Tienes hasta las 3:00 AM para tomarlo.']);
    await expireOffers(db, at('2026-11-25', '03:00'));
    expect([await estadoEn(o.cls), await estadoEn(o.cls, mariana)]).toEqual(['vencida', 'vencida']);
    // A las 8:00 AM el lugar está libre en el horario, para quien llegue.
    expect(await freeReformers(db, o.cls)).toHaveLength(1);
    expect(emails).toEqual([]);
  });

  // «De qué: Lugar liberado» apagado (sección 7): no sale nada por ningún canal, pero los avisos quedan en la campana y
  // la oferta sigue en la app.
  it('con «Lugar liberado» apagado: nada sale al celular ni por correo, y la oferta sigue en la campana y en la app', async () => {
    await dar('12');
    await conAparato(sofia);
    await savePrefs(db, sofia, { lugar: false }, NOW);
    const o = await conLista('2026-11-25', '18:00');
    await deliverPending(db, T, deps());
    await expireOffers(db, FIN);
    await deliverPending(db, FIN, deps());
    expect(alCelular(sofia)).toEqual([]);
    expect(emails).toEqual([]);
    expect((await avisos()).map((n) => [n.kind, n.emailResult, n.pushResult]).sort()).toEqual([
      // Desde la crítica del panel (F8) la oferta ya no va por correo: no hay correo que apagar.
      ['lugar_liberado', 'no_aplica', 'apagado'],
      ['tiempo_acabado', 'no_aplica', 'apagado'],
    ]);
    expect(o.entryId).toBeTruthy();
  });

  // G18 con los envíos: vuelve a esperar y le toca otro lugar antes de que saliera el aviso del primero. El de la
  // primera oferta ya no sale (su hora sería otra) y el de la segunda sí, una vez, con la hora de la segunda.
  it('vuelve a esperar (G18) y le toca otro lugar: el aviso de la primera oferta ya no sale y el de la segunda sí, con su hora', async () => {
    await dar('12');
    await conAparato(sofia);
    const o = await conLista('2026-11-25', '18:00');
    await usar(o.reformer, false);
    expect(await tomar(o.entryId, new Date(T.getTime() + MIN))).toEqual({ kind: 'fuera_de_uso' });
    const a902 = new Date(T.getTime() + 2 * MIN);
    await soltar(o.llena[1], a902);
    await deliverPending(db, a902, deps());
    expect(alCelular(sofia).map((p) => p.body)).toEqual(['Mié 25 nov · 6:00 PM con Gaby. Tienes hasta las 9:32 AM para tomarlo.']);
    const claves = (await avisos()).map((n) => n.dedupeKey).sort();
    expect(claves).toEqual([`liberado:${o.entryId}:${T.getTime()}`, `liberado:${o.entryId}:${a902.getTime()}`]);
    expect((await avisos()).map((n) => n.pushResult).sort()).toEqual(['enviado', 'vencido']);
  });

  // Para todas: «Se liberó un lugar» sale mientras siga en la fila; a quien ya reservó ese lugar o salió de la lista
  // antes de que saliera, ya no (vigencia, lectura 17).
  it('para todas: el aviso ya no le sale a quien reservó el lugar ni a quien salió de la lista', async () => {
    await dar('12');
    const carla = await makeStudent(db, 'Carla');
    await dar('12', carla);
    const o = await conLista('2026-11-24', '18:00', { detras: [mariana, carla], libera: at('2026-11-24', '17:30') });
    expect([await tipos(), await tipos(mariana), await tipos(carla)]).toEqual([['lugar_para_todas'], ['lugar_para_todas'], ['lugar_para_todas']]);
    const a531 = at('2026-11-24', '17:31');
    await book(db, alumna(sofia), { studentId: sofia, classId: o.cls }, a531);
    const deCarla = (await db.select().from(waitlistEntry).where(and(eq(waitlistEntry.classId, o.cls), eq(waitlistEntry.studentId, carla))))[0];
    expect(await noLoQuiero(deCarla.id, a531, carla)).toEqual({ kind: 'fuera' });
    await deliverPending(db, at('2026-11-24', '17:32'), deps());
    // Desde la crítica del panel (F8) «Se liberó un lugar» ya no va por correo.
    expect((await avisos())[0]).toMatchObject({ emailResult: 'no_aplica', pushResult: 'vencido' });
    expect((await avisos(carla))[0]).toMatchObject({ emailResult: 'no_aplica', pushResult: 'vencido' });
    const [s, c] = await Promise.all([db.select().from(studentNotification).where(and(eq(studentNotification.studentId, sofia), like(studentNotification.dedupeKey, 'todas:%'))), avisos(carla)]);
    expect(s).toHaveLength(1);
    expect(c).toHaveLength(1);
  });

  // Era ROMPE (texto), arreglado el 2026-12-05 con el OK del usuario: una oferta que vence entre la 1:00 y la 1:59 PM
  // decía «Tienes hasta las 1:10 PM para tomarlo.» en el aviso (campana, celular y correo) y «Te lo guardamos hasta las
  // 1:10 PM» en la ventana. Ahora «la 1», como el resto de la app (`laOLas`).
  it('el aviso de una oferta que vence a la 1 dice «hasta la 1:10 PM»', async () => {
    await dar('12');
    const o = await conLista('2026-11-25', '18:00', { libera: at('2026-11-24', '12:40') });
    expect((await vistas(o.cls, at('2026-11-24', '12:41'))).clase).toMatchObject({ hasta: '1:10 PM' });
    const [n] = await avisos();
    expect(n.body).toBe('Mié 25 nov · 6:00 PM con Gaby. Tienes hasta la 1:10 PM para tomarlo.');
  });
});

describe('la misma oferta se ve igual en todas partes (lecturas 5, 8 y 13)', () => {
  // La ventana al abrir la app, la clase, Mis clases y el horario leen la misma fila: tienen que traer el mismo
  // reformer, la misma hora y la misma frase, del primer al último milisegundo; y en el instante en que vence, ninguna.
  it('ventana, clase, Mis clases y horario dicen lo mismo hasta el último milisegundo, y en el instante en que vence ya ninguna la trae', async () => {
    await dar('12');
    const o = await conLista('2026-11-25', '18:00');
    for (const now of [T, new Date(T.getTime() + 29 * MIN), new Date(FIN.getTime() - 1)]) {
      const v = await vistas(o.cls, now);
      expect(v.clase).toEqual({ reformer: o.reformer, expiresAt: FIN.toISOString(), hasta: '9:30 AM', usa: 'Usas 1 clase de tu paquete y te quedan 11', sinClase: false, paquetes: false, totalSeg: 1800 });
      expect(v.ventana).toEqual(v.clase);
      expect(v.mis).toEqual(v.clase);
      expect(v.horario).toBe('ofrecida');
      expect(v.estado).toBe('ofrecida');
      // La hora del servidor que usa el reloj es la de la lectura, en las tres.
      expect((await loadMisClases(db, sofia, now)).ahora).toBe(now.toISOString());
      expect((await loadEspera(db, o.cls, sofia, now, { storage }))?.ahora).toBe(now.toISOString());
    }
    // El aviso dice la misma hora que la app.
    expect((await avisos())[0].body).toContain('hasta las 9:30 AM');
    expect(await vistas(o.cls, FIN)).toEqual({ ventana: null, mis: null, horario: null, clase: null, estado: 'tiempo' });
    expect(await tomar(o.entryId, FIN)).toEqual({ kind: 'tiempo' });
  });

  // Dos lugares liberados a la vez (G10): la ventana y Mis clases los traen en el mismo orden, primero el que vence antes,
  // aunque su clase sea después. Y «primero el lugar, después la meta»: la meta espera mientras alguno tenga tiempo.
  it('dos lugares a la vez: el mismo orden en la ventana y en Mis clases (primero el que vence antes), y la meta espera mientras alguno corra', async () => {
    await dar('12');
    const lejos = await conLista('2026-11-27', '18:00');
    const cerca = await conLista('2026-11-25', '18:00', { libera: new Date(T.getTime() + 10 * MIN) });
    const a915 = new Date(T.getTime() + 15 * MIN);
    const ventana = await loadOfertasAviso(db, sofia, a915, { storage });
    expect(ventana.map((o) => o.classId)).toEqual([lejos.cls, cerca.cls]);
    const mis = (await loadMisClases(db, sofia, a915)).espera;
    expect(mis.map((f) => f.classId)).toEqual([cerca.cls, lejos.cls]);
    expect([...mis].sort((x, y) => x.oferta!.expiresAt.localeCompare(y.oferta!.expiresAt)).map((f) => f.oferta)).toEqual(ventana.map((o) => o.oferta));
    expect(metaEspera(ventana, a915.getTime())).toBe(true);
    // Con la página abierta de antes: la primera ya venció y la segunda sigue; la meta sigue esperando.
    expect(metaEspera(ventana, FIN.getTime())).toBe(true);
    expect(metaEspera(ventana, FIN.getTime() + 10 * MIN)).toBe(false);
    expect(metaEspera(await loadOfertasAviso(db, sofia, new Date(FIN.getTime() + 10 * MIN), { storage }), FIN.getTime() + 10 * MIN)).toBe(false);
  });
});

describe('el lugar apartado y el cierre de la reserva (G3; decidido el 2026-12-05: la oferta no pasa del cierre)', () => {
  /** Lo que dice el renglón de esa clase en el horario por día, ya dibujado. */
  async function renglon(classId: string, now: Date) {
    const h = await loadHorario(db, sofia, now, { storage });
    const day = h.days.find((d) => d.classes.some((c) => c.id === classId))!;
    const c = day.classes.find((x) => x.id === classId)!;
    const html = renderToStaticMarkup(createElement(DayList, { day, coaches: h.coaches, coach: null, href: (id: string) => `/clase/${id}`, onVerTodas: () => {}, lista: true }));
    return { state: c.state, lista: c.lista, marca: html.includes('Tu lugar te espera'), abre: html.includes(`href="/clase/${classId}"`), cerradas: html.includes('Reservas cerradas') };
  }

  // Control: con las reglas de arranque (la reserva cierra al empezar la clase), el renglón de su clase trae la marca y se toca.
  it('con la reserva abierta, el renglón de su clase dice «Tu lugar te espera» y abre la clase', async () => {
    await dar('12');
    const o = await conLista('2026-11-24', '18:00', { libera: at('2026-11-24', '16:55') });
    expect(await renglon(o.cls, at('2026-11-24', '17:20'))).toEqual({ state: 'llena', lista: 'ofrecida', marca: true, abre: true, cerradas: false });
  });

  // Era ROMPE (lo que ve). Decidido por el usuario el 2026-12-05 (opción b): la oferta nunca dura más allá del cierre de
  // la reserva. Con «la reserva cierra 45 minutos antes», un lugar que se libera a las 4:55 PM de la clase de las 6:00 PM
  // dura hasta las 5:15 PM, no hasta las 5:25 PM: el horario nunca enseña «Reservas cerradas» con un lugar apartado.
  it('con la reserva que cierra 45 minutos antes, la oferta dura hasta el cierre, y después se acabó el tiempo en todas las vistas', async () => {
    await reglas({ cierraMinutos: 45 });
    await dar('12');
    const o = await conLista('2026-11-24', '18:00', { libera: at('2026-11-24', '16:55') });
    const a510 = at('2026-11-24', '17:10');
    expect((await vistas(o.cls, a510)).ventana).toMatchObject({ reformer: o.reformer, hasta: '5:15 PM', totalSeg: 20 * 60 });
    expect(await renglon(o.cls, a510)).toMatchObject({ lista: 'ofrecida', marca: true, abre: true, cerradas: false });
    const [aviso] = await avisos();
    expect(aviso.body).toContain('Tienes hasta las 5:15 PM para tomarlo.');
    const a520 = at('2026-11-24', '17:20');
    expect(await tomar(o.entryId, a520)).toEqual({ kind: 'tiempo' });
    expect(await vistas(o.cls, a520)).toMatchObject({ ventana: null, mis: null, clase: null, estado: 'tiempo' });
    expect(await tipos()).toEqual(['lugar_liberado', 'tiempo_acabado']);
  });

  // Con la reserva ya cerrada, un lugar que se libera no se aparta ni se avisa: nadie podría tomarlo.
  it('con la reserva ya cerrada, el lugar que se libera no se aparta ni se avisa', async () => {
    await reglas({ cierraMinutos: 45 });
    await dar('12');
    const o = await conLista('2026-11-24', '18:00', { detras: [mariana], libera: at('2026-11-24', '17:20') });
    expect([await estadoEn(o.cls), await estadoEn(o.cls, mariana)]).toEqual(['esperando', 'esperando']);
    expect([await tipos(), await tipos(mariana)]).toEqual([[], []]);
    expect(await offerFreePlacesTick(db, at('2026-11-24', '17:21'))).toBe(0);
    expect(await tipos()).toEqual([]);
  });

  // Revisión del 2026-12-05, hallazgo 5: con el cierre ya pasado y su reformer fuera de uso, al tocar se acabó el tiempo
  // (no vuelve a esperar: con la reserva cerrada nadie le avisaría).
  it('con el cierre ya pasado y su reformer fuera de uso, al tocar se acabó el tiempo y sale de la lista', async () => {
    const pkg = await dar('12');
    const o = await conLista('2026-11-24', '18:00', { libera: at('2026-11-24', '16:55') });
    await usar(o.reformer, false);
    await reglas({ cierraMinutos: 45 });
    expect(await tomar(o.entryId, at('2026-11-24', '17:20'))).toEqual({ kind: 'tiempo' });
    expect((await fila(o.entryId)).status).toBe('vencida');
    expect(await balanceOf(db, pkg)).toBe(12);
  });

  // Si el estudio sube `cierraMinutos` con una oferta ya en pie, el cierre también la vence al tocar.
  it('si el estudio sube el cierre con una oferta en pie, al tocar después del cierre se acabó el tiempo y no cobra', async () => {
    const pkg = await dar('12');
    const o = await conLista('2026-11-24', '18:00', { libera: at('2026-11-24', '16:55') });
    await db.delete(setting).where(eq(setting.key, BOOKING_RULES_KEY));
    await reglas({ cierraMinutos: 45 });
    expect(await tomar(o.entryId, at('2026-11-24', '17:20'))).toEqual({ kind: 'tiempo' });
    expect(await balanceOf(db, pkg)).toBe(12);
  });

  // Lo que sí funciona en ese mismo momento: tomar el lugar con la reserva cerrada (lectura 20).
  it('antes del cierre, su lugar apartado se toma y cobra una clase', async () => {
    await reglas({ cierraMinutos: 45 });
    const pkg = await dar('12');
    const o = await conLista('2026-11-24', '18:00', { libera: at('2026-11-24', '16:55') });
    expect(await tomar(o.entryId, at('2026-11-24', '17:14'))).toEqual({ kind: 'hecha', classId: o.cls, reformerNumber: o.reformer });
    expect(await balanceOf(db, pkg)).toBe(11);
    await todoCuadra(at('2026-11-24', '17:14'));
  });
});
