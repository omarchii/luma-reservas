import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { booking, reformer, setting, studentPackage } from '@/db/schema';
import { SIN_CLASE_AL_TOMAR, YA_TOMADO, anotarme, anotarseResultado, loadEspera, loadFilas, loadOfertasAviso, ofertaCosto, ofertaUsa, salirDeLista, tomarLugar } from '@/lib/alumna/espera';
import { creditFor } from '@/lib/alumna/clase';
import { loadHorario } from '@/lib/alumna/horario';
import { loadMisClases } from '@/lib/alumna/mis-clases';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { expireOffers } from '@/lib/booking/clock';
import { loadPackages } from '@/lib/booking/core';
import type { PackageView } from '@/lib/booking/decide';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { acceptOffer, joinWaitlist, leaveWaitlist } from '@/lib/booking/waitlist';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Filled, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const pkg = (o: Partial<PackageView>): PackageView => ({ id: 'p1', classes: 8, startsOn: '2026-11-01', expiresOn: '2026-12-15', balance: 7, pauses: [], followsId: null, validityDays: 44, ...o });

describe('qué pasa con su saldo si toma el lugar', () => {
  it.each([
    ['le quedan 7', [pkg({})], 'Usas 1 clase de tu paquete y te quedan 6'],
    ['le quedan 2', [pkg({ balance: 2 })], 'Usas 1 clase de tu paquete y te queda 1'],
    ['le queda 1', [pkg({ balance: 1 })], 'Usas tu última clase'],
    ['con dos paquetes cuenta todas, como el saldo', [pkg({ balance: 1, expiresOn: '2026-12-10' }), pkg({ id: 'p2', balance: 8, expiresOn: '2026-12-30' })], 'Usas 1 clase de tu paquete y te quedan 8'],
    ['Ilimitado', [pkg({ classes: null, balance: 0 })], 'Va con tu Ilimitado'],
    ['sin clases: la frase de Elegir lugar', [pkg({ balance: 0 })], 'Ya no te quedan clases.'],
    ['ese día en pausa', [pkg({ pauses: [{ from: '2026-12-01', to: '2026-12-05' }] })], 'Ese día tu paquete está en pausa.'],
  ] as const)('%s', (_, pkgs, texto) => {
    expect(ofertaUsa([...pkgs], '2026-12-02', {}, { ilimitadoPorDia: 1 }, '2026-11-30')).toBe(texto);
  });

  it('sin clase para ese día: la frase de Elegir lugar, la marca y si va «Ver paquetes», del mismo cálculo (G17)', () => {
    const pkgs = [pkg({ balance: 0 })];
    const c = ofertaCosto(pkgs, '2026-12-02', {}, { ilimitadoPorDia: 1 }, '2026-11-30');
    const credit = creditFor(pkgs, '2026-12-02', {}, { ilimitadoPorDia: 1 }, '2026-11-30');
    expect(credit.kind).toBe('sin');
    expect(c).toEqual({ usa: 'Ya no te quedan clases.', sinClase: true, paquetes: credit.kind === 'sin' && credit.paquetes });
    expect(ofertaCosto([pkg({})], '2026-12-02', {}, { ilimitadoPorDia: 1 }, '2026-11-30')).toEqual({ usa: 'Usas 1 clase de tu paquete y te quedan 6', sinClase: false, paquetes: false });
  });
});

describe('con la base', () => {
  const NOW = at('2026-11-23', '10:00');
  /** El momento en que alguien cancela y se libera un lugar. */
  const T = at('2026-11-24', '09:00');
  const MIN = 60_000;
  const storage = { url: (k: string) => k };
  let db: Db;
  let studio: Studio;
  let cls: string;
  let llena: Filled[];
  let sofia: string;
  let mariana: string;

  beforeEach(async () => {
    db = await createTestDb();
    studio = await makeStudio(db);
    cls = await makeClass(db, studio, '2026-11-25', '18:00');
    llena = await fillClass(db, cls, NOW);
    sofia = await makeStudent(db, 'Sofía');
    mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
  });

  const join = (id: string, now = NOW, classId = cls) => joinWaitlist(db, alumna(id), { studentId: id, classId }, now);
  const liberar = (now = T, quien = llena[0]) => cancelBooking(db, alumna(quien.studentId), { studentId: quien.studentId, bookingId: quien.bookingId }, now);
  const espera = (id: string, now = NOW) => loadEspera(db, cls, id, now, { storage });
  const ensenaLugar = () => db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, esperaEnsenaLugar: true } });

  describe('la lista de una clase', () => {
    it('llena y sin anotarse: se puede anotar, por turnos, con los minutos de la oferta (también como frase) y la hora del servidor', async () => {
      expect(await espera(sofia)).toMatchObject({ estado: 'nada', modo: 'turnos', entryId: null, lugar: null, oferta: null, noPuedeAnotarse: null, minutosOferta: 30, tiempoOferta: '30 minutos', ahora: NOW.toISOString() });
    });

    it('en la última hora: para todas, y se puede anotar', async () => {
      expect(await espera(sofia, at('2026-11-25', '17:30'))).toMatchObject({ estado: 'nada', modo: 'todas', noPuedeAnotarse: null });
    });

    it('anotada: en la lista, sin su lugar (el estudio no lo enseña) y sin otras clases', async () => {
      await join(mariana);
      const { entryId } = await join(sofia);
      expect(await espera(sofia)).toMatchObject({ estado: 'en_lista', entryId, lugar: null, otras: [] });
    });

    it('con esperaEnsenaLugar, su lugar cuenta a las que llegaron antes y siguen', async () => {
      await ensenaLugar();
      await join(mariana);
      await join(sofia);
      expect(await espera(sofia)).toMatchObject({ lugar: 2 });
      expect(await espera(mariana)).toMatchObject({ lugar: 1 });
    });

    it('se liberó: la oferta con su reformer, hasta cuándo y qué usa', async () => {
      const { entryId } = await join(sofia);
      await liberar();
      expect(await espera(sofia, new Date(T.getTime() + 5 * MIN))).toMatchObject({
        estado: 'ofrecida',
        entryId,
        oferta: { reformer: llena[0].reformerNumber, expiresAt: new Date(T.getTime() + 30 * MIN).toISOString(), hasta: 'las 9:30 AM', usa: 'Usas 1 clase de tu paquete y te quedan 11', sinClase: false, paquetes: false, totalSeg: 1800 },
      });
    });

    it('se le acabó el tiempo, aunque el reloj no haya pasado: lo vence al abrir y el lugar pasa a la siguiente', async () => {
      const { entryId } = await join(sofia);
      await join(mariana);
      await liberar();
      const tarde = new Date(T.getTime() + 31 * MIN);
      expect(await espera(sofia, tarde)).toMatchObject({ estado: 'tiempo', entryId, noPuedeAnotarse: null });
      expect(await espera(mariana, tarde)).toMatchObject({ estado: 'ofrecida' });
      // Con el reloj ya pasado, igual.
      await expireOffers(db, tarde);
      expect(await espera(sofia, tarde)).toMatchObject({ estado: 'tiempo' });
    });

    it('después de «Se acabó el tiempo» se anota otra vez: en la lista, con su fila nueva', async () => {
      const vieja = await join(sofia);
      await join(mariana);
      await liberar();
      const tarde = new Date(T.getTime() + 31 * MIN);
      expect(await espera(sofia, tarde)).toMatchObject({ estado: 'tiempo', entryId: vieja.entryId });
      // Mariana tiene el lugar apartado: la clase sigue llena y Sofía se puede anotar al final.
      const nueva = await join(sofia, tarde);
      expect(nueva.entryId).not.toBe(vieja.entryId);
      expect(await espera(sofia, tarde)).toMatchObject({ estado: 'en_lista', entryId: nueva.entryId, oferta: null, noPuedeAnotarse: null });
    });

    it('«Se acabó el tiempo» de un segundo toque después de «sin clase» no es el tiempo (lectura 19): la clase se ve llena', async () => {
      const { entryId } = await join(sofia);
      await join(mariana);
      await liberar();
      await db.update(studentPackage).set({ expiresOn: '2026-11-24' }).where(eq(studentPackage.studentId, sofia));
      const toque = new Date(T.getTime() + 5 * MIN);
      expect(await acceptOffer(db, alumna(sofia), { studentId: sofia, entryId }, toque)).toEqual({ ok: false, reason: 'sin_clase' });
      expect(await acceptOffer(db, alumna(sofia), { studentId: sofia, entryId }, toque)).toEqual({ ok: false, reason: 'se_acabo_el_tiempo' });
      // Sin aviso `tiempo:`: no está en la lista y, sin clase para ese día, no se puede anotar.
      expect(await espera(sofia, toque)).toMatchObject({ estado: 'nada', entryId: null, oferta: null, noPuedeAnotarse: 'Para anotarte necesitas tener una clase disponible para ese día.' });
      expect(await espera(mariana, toque)).toMatchObject({ estado: 'ofrecida' });
    });

    it('si vencer la oferta choca con otra operación, la página sale igual y dice que se acabó el tiempo', async () => {
      const { entryId } = await join(sofia);
      await liberar();
      const choque = vi.spyOn(db, 'transaction').mockImplementationOnce(async () => {
        throw new Error('choque');
      });
      expect(await espera(sofia, new Date(T.getTime() + 31 * MIN))).toMatchObject({ estado: 'tiempo', entryId });
      expect(choque).toHaveBeenCalled();
      choque.mockRestore();
    });

    it('«Se acabó el tiempo» solo si fue el tiempo: la clase cancelada por el estudio no lo es', async () => {
      await join(sofia);
      await liberar();
      await cancelClass(db, SISTEMA, { classId: cls }, new Date(T.getTime() + MIN));
      expect((await espera(sofia, new Date(T.getTime() + 2 * MIN)))!.estado).toBe('nada');
    });

    it('por qué no se puede anotar, con los textos de anotarse', async () => {
      const nueva = await makeStudent(db, 'Nueva');
      expect((await espera(nueva))!.noPuedeAnotarse).toBe('Para anotarte necesitas tener una clase disponible para ese día.');
      expect((await espera(sofia, at('2026-11-25', '18:05')))!.noPuedeAnotarse).toBe('Esta clase ya empezó.');
      // Nadie en la fila: el lugar que se libera queda libre en el horario.
      await liberar();
      expect(await espera(sofia, T)).toMatchObject({ noPuedeAnotarse: 'Esta clase todavía tiene lugar: resérvala.', otras: [], coaches: [] });
    });

    it('sin clase para ese día mientras el lugar la espera: la oferta lo dice (G17)', async () => {
      await join(sofia);
      await liberar();
      await db.update(studentPackage).set({ expiresOn: '2026-11-24' }).where(eq(studentPackage.studentId, sofia));
      const e = await espera(sofia, new Date(T.getTime() + 5 * MIN));
      expect(e).toMatchObject({ estado: 'ofrecida', oferta: { sinClase: true, usa: 'Tu paquete vence antes de esta clase.' } });
    });

    it('«Se acabó el tiempo» no se queda pegado si después tuvo una reserva en la clase', async () => {
      await join(sofia);
      await liberar();
      // Nadie más en la fila: al vencer, el lugar queda libre y ella lo reserva por su cuenta; luego cancela y otra lo toma.
      const vencio = new Date(T.getTime() + 31 * MIN);
      expect(await espera(sofia, vencio)).toMatchObject({ estado: 'tiempo' });
      const r = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, new Date(T.getTime() + 32 * MIN));
      await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: r.bookingId }, new Date(T.getTime() + 33 * MIN));
      const otra = await makeStudent(db, 'Otra');
      await grantPackage(db, SISTEMA, { studentId: otra, typeKey: '12' }, NOW);
      await book(db, alumna(otra), { studentId: otra, classId: cls }, new Date(T.getTime() + 34 * MIN));
      expect(await espera(sofia, new Date(T.getTime() + 35 * MIN))).toMatchObject({ estado: 'nada' });
    });

    it('tampoco si reservó en la misma operación que venció su oferta', async () => {
      await join(sofia);
      await liberar();
      // Nadie venció la oferta antes: `book` la vence y guarda la reserva con la misma hora.
      const vencio = new Date(T.getTime() + 31 * MIN);
      const r = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, vencio);
      await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: r.bookingId }, new Date(T.getTime() + 33 * MIN));
      const otra = await makeStudent(db, 'Otra');
      await grantPackage(db, SISTEMA, { studentId: otra, typeKey: '12' }, NOW);
      await book(db, alumna(otra), { studentId: otra, classId: cls }, new Date(T.getTime() + 34 * MIN));
      expect(await espera(sofia, new Date(T.getTime() + 35 * MIN))).toMatchObject({ estado: 'nada' });
    });

    it('una reserva de antes de anotarse no le quita «Se acabó el tiempo» (C2)', async () => {
      // Sofía reserva el lugar que se libera, cancela, otra lo toma y ella se anota; luego se le ofrece otro y no lo toma.
      await liberar();
      const r = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, new Date(T.getTime() + MIN));
      await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: r.bookingId }, new Date(T.getTime() + 2 * MIN));
      const otra = await makeStudent(db, 'Otra');
      await grantPackage(db, SISTEMA, { studentId: otra, typeKey: '12' }, NOW);
      await book(db, alumna(otra), { studentId: otra, classId: cls }, new Date(T.getTime() + 3 * MIN));
      await join(sofia, new Date(T.getTime() + 4 * MIN));
      await liberar(new Date(T.getTime() + 5 * MIN), llena[1]);
      expect(await espera(sofia, new Date(T.getTime() + 36 * MIN))).toMatchObject({ estado: 'tiempo' });
    });

    it('las clases de ese día que sí tienen lugar, sin esta, con sus coaches', async () => {
      const otra = await makeClass(db, studio, '2026-11-25', '19:00');
      const tambienLlena = await makeClass(db, studio, '2026-11-25', '08:00');
      await fillClass(db, tambienLlena, NOW);
      await makeClass(db, studio, '2026-11-26', '18:00');
      const e = await espera(sofia);
      expect(e!.otras.map((c) => c.id)).toEqual([otra]);
      expect(e!.coaches.map((c) => c.short)).toEqual(['Gaby']);
    });

    it('una clase que no existe no es nada', async () => {
      expect(await loadEspera(db, 'x', sofia, NOW, { storage })).toBeNull();
      expect(await loadEspera(db, '00000000-0000-4000-8000-000000000000', sofia, NOW, { storage })).toBeNull();
    });
  });

  describe('sus filas (Mis clases y al abrir la app)', () => {
    it('las que esperan y las que tienen oferta, por hora de la clase; solo las ofertas si se pide', async () => {
      const temprano = await makeClass(db, studio, '2026-11-25', '08:00');
      const llenaTemprano = await fillClass(db, temprano, NOW);
      const tarde = await join(sofia);
      const { entryId } = await join(sofia, NOW, temprano);
      await liberar(T, llenaTemprano[0]);
      const ahora = new Date(T.getTime() + MIN);
      const filas = await loadFilas(db, sofia, ahora);
      expect(filas.map((f) => [f.classId, f.estado])).toEqual([
        [temprano, 'ofrecida'],
        [cls, 'esperando'],
      ]);
      expect(filas[0]).toMatchObject({ entryId, date: '2026-11-25', time: '08:00', duration: 50, coachName: 'Gaby', lugar: null });
      expect(filas[0].oferta).toEqual({ reformer: llenaTemprano[0].reformerNumber, expiresAt: new Date(T.getTime() + 30 * MIN).toISOString(), hasta: 'las 9:30 AM', usa: 'Usas 1 clase de tu paquete y te quedan 11', sinClase: false, paquetes: false, totalSeg: 1800 });
      expect(filas[1]).toMatchObject({ entryId: tarde.entryId, oferta: null });
      expect((await loadFilas(db, sofia, ahora, { soloOfertas: true })).map((f) => f.classId)).toEqual([temprano]);
    });

    it('el aviso al abrir la app: sus ofertas en pie con su día y su coach, primero la que vence antes (G10)', async () => {
      const temprano = await makeClass(db, studio, '2026-11-25', '08:00');
      const llenaTemprano = await fillClass(db, temprano, NOW);
      await join(sofia);
      await join(sofia, NOW, temprano);
      // Se libera primero el de las 6:00 PM y diez minutos después el de las 8:00 AM: vence antes el de la tarde.
      await liberar();
      await cancelBooking(db, alumna(llenaTemprano[0].studentId), { studentId: llenaTemprano[0].studentId, bookingId: llenaTemprano[0].bookingId }, new Date(T.getTime() + 10 * MIN));
      const v = await loadOfertasAviso(db, sofia, new Date(T.getTime() + 11 * MIN), { storage });
      expect(v.map((o) => o.classId)).toEqual([cls, temprano]);
      expect(v[0]).toMatchObject({ time: '18:00', duration: 50, day: { date: '2026-11-25' }, coach: { short: 'Gaby' }, oferta: { sinClase: false } });
      expect(await loadOfertasAviso(db, mariana, new Date(T.getTime() + 11 * MIN), { storage })).toEqual([]);
    });

    it('sin la oferta que ya pasó de su hora, la fila de la que salió ni la de una clase cancelada', async () => {
      await join(sofia);
      await liberar();
      expect(await loadFilas(db, sofia, new Date(T.getTime() + 31 * MIN))).toEqual([]);
      const m = await join(mariana, T);
      await leaveWaitlist(db, alumna(mariana), { studentId: mariana, entryId: m.entryId }, T);
      expect(await loadFilas(db, mariana, T)).toEqual([]);
      const otra = await makeClass(db, studio, '2026-11-26', '18:00');
      await fillClass(db, otra, NOW);
      await join(mariana, NOW, otra);
      await cancelClass(db, SISTEMA, { classId: otra }, T);
      expect(await loadFilas(db, mariana, T)).toEqual([]);
    });

    it('con esperaEnsenaLugar, cada fila que espera trae su lugar', async () => {
      await ensenaLugar();
      await join(mariana);
      await join(sofia);
      expect((await loadFilas(db, sofia, NOW))[0]).toMatchObject({ estado: 'esperando', lugar: 2 });
    });

    it('con su Ilimitado ya usado ese día no se le ofrece (couldTake del 2a): su fila sigue esperando', async () => {
      const ili = await makeStudent(db, 'Ili');
      await grantPackage(db, SISTEMA, { studentId: ili, typeKey: 'ilimitado' }, NOW);
      const otra = await makeClass(db, studio, '2026-11-25', '19:00');
      const { entryId } = await join(ili);
      await book(db, alumna(ili), { studentId: ili, classId: otra }, NOW);
      await liberar();
      const [fila] = await loadFilas(db, ili, T);
      expect(fila).toMatchObject({ entryId, estado: 'esperando', oferta: null });
    });
  });

  describe('Mis clases y el horario', () => {
    it('Mis clases trae sus filas, como loadFilas, y la hora del servidor', async () => {
      await join(sofia);
      const m = await loadMisClases(db, sofia, NOW);
      expect(m.espera).toEqual(await loadFilas(db, sofia, NOW));
      expect(m.espera.map((f) => f.classId)).toEqual([cls]);
      expect(m.ahora).toBe(NOW.toISOString());
    });

    it('el horario dice en qué listas está: esperando u ofrecida; nada en las demás ni sin cuenta', async () => {
      const otra = await makeClass(db, studio, '2026-11-25', '19:00');
      await join(sofia);
      const de = async (id: string, now: Date, quien: string | null = sofia) =>
        (await loadHorario(db, quien, now, { storage })).days.flatMap((d) => d.classes).find((c) => c.id === id)!;
      expect(await de(cls, NOW)).toMatchObject({ state: 'llena', lista: 'esperando' });
      expect((await de(otra, NOW)).lista).toBeNull();
      expect((await de(cls, NOW, null)).lista).toBeNull();
      await liberar();
      // Su reformer apartado sigue contando como ocupado (lectura 11): la clase se ve llena, con su oferta.
      expect(await de(cls, new Date(T.getTime() + MIN))).toMatchObject({ state: 'llena', lista: 'ofrecida' });
      // Pasada su hora, ya no.
      expect((await de(cls, new Date(T.getTime() + 31 * MIN))).lista).toBeNull();
    });

    it('una clase que ya empezó no sale «en tu lista», aunque la fila siga abierta; con la reserva cerrada, sí', async () => {
      await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, cierraMinutos: 15 } });
      await join(sofia);
      const de = async (now: Date) => (await loadHorario(db, sofia, now, { storage })).days.flatMap((d) => d.classes).find((c) => c.id === cls)!;
      // Ya cerrada la reserva pero sin empezar: sigue en su lista (una oferta en pie se puede tomar).
      expect(await de(at('2026-11-25', '17:50'))).toMatchObject({ state: 'cerrada', lista: 'esperando' });
      // Ya empezó: el reloj aún no cierra su fila, pero el horario ya no la marca.
      expect(await de(at('2026-11-25', '18:05'))).toMatchObject({ state: 'paso', lista: null });
    });
  });

  describe('anotarse, salir y tomar el lugar', () => {
    const misReservas = async (id: string) => (await db.select().from(booking).where(and(eq(booking.classId, cls), eq(booking.studentId, id)))).filter((b) => b.status === 'reservada');
    const saldo = async (id: string) => (await loadPackages(db, id)).reduce((s, p) => s + p.balance, 0);

    it('anotarse no cuesta; sin clase elegida, en español', async () => {
      const { entryId } = await anotarme(db, sofia, { classId: cls }, NOW);
      expect((await espera(sofia))!.entryId).toBe(entryId);
      expect(await saldo(sofia)).toBe(12);
      await expect(anotarme(db, sofia, {}, NOW)).rejects.toThrow('Elige una clase.');
      await expect(anotarme(db, sofia, null, NOW)).rejects.toThrow('Elige una clase.');
    });

    it('anotarse con lugar libre: «hay_lugar», sin error y sin anotarla', async () => {
      await liberar();
      expect(await anotarseResultado(db, sofia, { classId: cls }, T)).toEqual({ kind: 'hay_lugar' });
      expect(await espera(sofia, T)).toMatchObject({ estado: 'nada' });
      // Mariana reserva el lugar libre: la clase vuelve a estar llena y Sofía sí se anota.
      await book(db, alumna(mariana), { studentId: mariana, classId: cls }, T);
      expect(await anotarseResultado(db, sofia, { classId: cls }, T)).toEqual({ kind: 'anotada', entryId: expect.any(String) });
    });

    it('tomar el lugar: descuenta una clase, reserva ese reformer y la fila ya no cuenta', async () => {
      const { entryId } = await anotarme(db, sofia, { classId: cls }, NOW);
      await liberar();
      const ahora = new Date(T.getTime() + 5 * MIN);
      expect(await tomarLugar(db, sofia, { entryId }, ahora)).toEqual({ kind: 'hecha', classId: cls, reformerNumber: llena[0].reformerNumber });
      expect(await saldo(sofia)).toBe(11);
      expect(await misReservas(sofia)).toHaveLength(1);
      // Su fila quedó «aceptada»: ya no está en la lista (la página enseña «Ya tienes lugar», lectura 9).
      expect((await espera(sofia, ahora))!.estado).toBe('nada');
    });

    it('el reformer apartado salió de uso y no queda otro: «fuera_de_uso», no descuenta y sigue en la lista (G18)', async () => {
      const { entryId } = await join(sofia);
      await liberar();
      await db.update(reformer).set({ inUse: false }).where(eq(reformer.id, llena[0].reformerId));
      expect(await tomarLugar(db, sofia, { entryId }, new Date(T.getTime() + 5 * MIN))).toEqual({ kind: 'fuera_de_uso' });
      expect(await espera(sofia, new Date(T.getTime() + 6 * MIN))).toMatchObject({ estado: 'en_lista', entryId });
    });

    it('tocar dos veces «Tomar mi lugar»: la segunda dice lo mismo y no descuenta otra vez', async () => {
      const { entryId } = await anotarme(db, sofia, { classId: cls }, NOW);
      await liberar();
      const a = await tomarLugar(db, sofia, { entryId }, new Date(T.getTime() + 5 * MIN));
      const b = await tomarLugar(db, sofia, { entryId }, new Date(T.getTime() + 6 * MIN));
      expect(b).toEqual(a);
      expect(await saldo(sofia)).toBe(11);
      expect(await misReservas(sofia)).toHaveLength(1);
    });

    it('tomarlo tarde: se acabó el tiempo y no descuenta nada', async () => {
      const { entryId } = await anotarme(db, sofia, { classId: cls }, NOW);
      await liberar();
      expect(await tomarLugar(db, sofia, { entryId }, new Date(T.getTime() + 31 * MIN))).toEqual({ kind: 'tiempo' });
      expect(await saldo(sofia)).toBe(12);
      expect(await misReservas(sofia)).toHaveLength(0);
    });

    it('sin clase para ese día al tomarlo: no descuenta y el lugar pasa a la siguiente', async () => {
      const una = await makeStudent(db, 'Una');
      await grantPackage(db, SISTEMA, { studentId: una, typeKey: 'muestra' }, NOW);
      const { entryId } = await anotarme(db, una, { classId: cls }, NOW);
      await anotarme(db, mariana, { classId: cls }, NOW);
      await liberar();
      // Mientras tanto usa su única clase en otra.
      const otra = await makeClass(db, studio, '2026-11-25', '19:00');
      await book(db, alumna(una), { studentId: una, classId: otra }, T);
      expect(await tomarLugar(db, una, { entryId }, new Date(T.getTime() + MIN))).toEqual({ kind: 'sin_clase', text: SIN_CLASE_AL_TOMAR });
      expect(await saldo(una)).toBe(0);
      expect((await espera(mariana, new Date(T.getTime() + MIN)))!.estado).toBe('ofrecida');
    });

    it('«No lo quiero»: suelta el lugar de una vez y pasa a la siguiente; tocar otra vez no es error', async () => {
      const { entryId } = await anotarme(db, sofia, { classId: cls }, NOW);
      await anotarme(db, mariana, { classId: cls }, NOW);
      await liberar();
      expect(await salirDeLista(db, sofia, { entryId }, new Date(T.getTime() + MIN))).toEqual({ kind: 'fuera' });
      expect((await espera(mariana, new Date(T.getTime() + MIN)))!.estado).toBe('ofrecida');
      expect(await salirDeLista(db, sofia, { entryId }, new Date(T.getTime() + 2 * MIN))).toEqual({ kind: 'fuera' });
      expect(await saldo(sofia)).toBe(12);
    });

    it('«No lo quiero» después de tomar el lugar en otro aparato: no suelta nada y se lo dice', async () => {
      const { entryId } = await anotarme(db, sofia, { classId: cls }, NOW);
      await liberar();
      await tomarLugar(db, sofia, { entryId }, new Date(T.getTime() + MIN));
      expect(await salirDeLista(db, sofia, { entryId }, new Date(T.getTime() + 2 * MIN))).toEqual({ kind: 'ya_tomado', classId: cls, reformerNumber: llena[0].reformerNumber });
      expect(await misReservas(sofia)).toHaveLength(1);
      expect(await saldo(sofia)).toBe(11);
      expect(YA_TOMADO).toBe('Ya tomaste este lugar. Si no puedes ir, cancélalo en Mis clases.');
    });

    it('«No lo quiero» después de reservar la clase por su cuenta con la oferta en pie: no suelta nada y se lo dice', async () => {
      const { entryId } = await anotarme(db, sofia, { classId: cls }, NOW);
      await liberar();
      const antes = await saldo(sofia);
      const r = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, new Date(T.getTime() + MIN));
      expect(await saldo(sofia)).toBe(antes - 1);
      expect(await salirDeLista(db, sofia, { entryId }, new Date(T.getTime() + 2 * MIN))).toEqual({ kind: 'ya_tomado', classId: cls, reformerNumber: r.reformerNumber });
      expect(await misReservas(sofia)).toHaveLength(1);
      expect(await saldo(sofia)).toBe(antes - 1);
    });

    it('«Tomar mi lugar» después de reservar la clase por su cuenta: «hecha» y una sola clase descontada', async () => {
      const { entryId } = await anotarme(db, sofia, { classId: cls }, NOW);
      await liberar();
      const antes = await saldo(sofia);
      const r = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, new Date(T.getTime() + MIN));
      expect(await tomarLugar(db, sofia, { entryId }, new Date(T.getTime() + 2 * MIN))).toEqual({ kind: 'hecha', classId: cls, reformerNumber: r.reformerNumber });
      expect(await misReservas(sofia)).toHaveLength(1);
      expect(await saldo(sofia)).toBe(antes - 1);
    });

    it('la fila de otra alumna no existe para ella', async () => {
      const { entryId } = await anotarme(db, mariana, { classId: cls }, NOW);
      await liberar();
      await expect(tomarLugar(db, sofia, { entryId }, T)).rejects.toThrow('Ya no estás en esa lista.');
      await expect(tomarLugar(db, sofia, {}, T)).rejects.toThrow('Ya no estás en esa lista.');
      // Salir de una fila ajena no hace nada (y no dice nada).
      expect(await salirDeLista(db, sofia, { entryId }, T)).toEqual({ kind: 'fuera' });
      expect((await espera(mariana, T))!.estado).toBe('ofrecida');
    });
  });
});
