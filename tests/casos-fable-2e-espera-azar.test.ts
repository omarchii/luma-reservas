import { and, eq, gt, inArray } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, setting, studentNotification, waitlistEntry } from '@/db/schema';
import { anotarseResultado, loadEspera, loadOfertasAviso, salirDeLista, tomarLugar } from '@/lib/alumna/espera';
import { loadHorario } from '@/lib/alumna/horario';
import { loadMisClases } from '@/lib/alumna/mis-clases';
import { book } from '@/lib/booking/book';
import { cancelBooking, changeReformer } from '@/lib/booking/cancel';
import { runBookingTick } from '@/lib/booking/clock';
import { HOLDING } from '@/lib/booking/core';
import { modoEspera } from '@/lib/booking/decide';
import { moveBooking } from '@/lib/booking/move';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES, type BookingRules } from '@/lib/booking/rules';
import { studioDate, studioTime } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { invariantesReservas } from './helpers/invariantes-reservas';

/*
 * Casos de Fable del 2e-espera: nueve alumnas reservan, cancelan, se anotan, toman, sueltan, se cambian y dejan pasar el
 * tiempo al azar (con semilla fija: cada corrida es la misma) sobre cuatro clases de cinco lugares que empiezan llenas.
 * Después de cada paso se revisa lo que tiene que valer siempre en la lista de espera (spec 2A, regla 7; lecturas 5, 11,
 * 13 y 17 del plan):
 * - un reformer apartado no lo tiene nadie más, y nadie tiene a la vez lugar y fila abierta en la misma clase;
 * - cada oferta trae su reformer y sus horas, no pasa del inicio de la clase ni de los minutos de la regla, y dejó su aviso;
 * - por turnos, no queda un lugar libre mientras alguien espera, y nunca se le ofrece a una que llegó después (todas
 *   tienen clases de sobra, así que a ninguna se la saltan);
 * - el saldo de cada alumna cuadra (`invariantesReservas`);
 * - la ventana al abrir la app, Mis clases y el horario dicen lo mismo que la tabla;
 * - ninguna operación falla con algo que no sea un mensaje para ella.
 * Si una semilla falla, el error trae los últimos pasos: con eso se escribe el caso corto en `casos-fable-2e-espera.test.ts`.
 */

/** Números al azar que siempre salen igual con la misma semilla (mulberry32). */
function azar(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MIN = 60_000;
const DIAS = ['2026-11-24', '2026-11-25'];
const storage = { url: (k: string) => k };
const hora = (d: Date) => `${studioDate(d).slice(5)} ${studioTime(d)}`;

async function camino(seed: number, pasos: number, cambios: Partial<BookingRules> = {}) {
  const rnd = azar(seed);
  const int = (n: number) => Math.floor(rnd() * n);
  const uno = <T>(xs: T[]): T | undefined => (xs.length ? xs[int(xs.length)] : undefined);
  const db: Db = await createTestDb();
  const studio = await makeStudio(db);
  const rules = { ...DEFAULT_BOOKING_RULES, ...cambios };
  await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: rules });
  let now = at('2026-11-23', '10:00');
  const alumnas: string[] = [];
  for (let i = 0; i < 9; i++) {
    const s = await makeStudent(db, `Alumna ${i + 1}`);
    // Dos paquetes de 12 (el segundo en fila): clases de sobra, para que a ninguna se la salten por no tener.
    for (let k = 0; k < 2; k++) await grantPackage(db, SISTEMA, { studentId: s, typeKey: '12' }, now);
    alumnas.push(s);
  }
  const clases: { id: string; startsAt: Date }[] = [];
  for (const d of DIAS) for (const t of ['08:00', '18:00']) clases.push({ id: await makeClass(db, studio, d, t), startsAt: at(d, t) });
  // Cada clase empieza llena, con cinco de las nueve: así la lista de espera trabaja desde el primer paso.
  for (const c of clases) {
    const orden = alumnas.map((s) => ({ s, k: rnd() })).sort((x, y) => x.k - y.k);
    for (const { s } of orden.slice(0, 5)) await book(db, alumna(s), { studentId: s, classId: c.id }, now);
  }
  const nombre = (s: string) => `A${alumnas.indexOf(s) + 1}`;
  const cual = (c: string) => `C${clases.findIndex((x) => x.id === c) + 1}`;

  const hechos: string[] = [];
  const cuenta = { ofertas: 0, tomadas: 0, tiempos: 0, paraTodas: 0 };
  const falla = (m: string): never => {
    throw new Error(`[semilla ${seed}] ${m}\n${hechos.slice(-30).join('\n')}`);
  };
  /** Corre una operación: un mensaje para ella es una respuesta normal; cualquier otro error es un fallo. */
  const hacer = async <T>(que: string, fn: () => Promise<T>): Promise<T | undefined> => {
    try {
      const r = await fn();
      hechos.push(`${hora(now)} ${que} → ${typeof r === 'object' && r && 'kind' in r ? String((r as { kind: unknown }).kind) : 'hecho'}`);
      return r;
    } catch (err) {
      if (!(err instanceof UserFacingError)) {
        hechos.push(`${hora(now)} ${que} → ${String(err)}`);
        return falla(`«${que}» falló con un error que no es para ella`);
      }
      hechos.push(`${hora(now)} ${que} → ${err.message}`);
      return undefined;
    }
  };

  const porEmpezar = () => clases.filter((c) => c.startsAt.getTime() > now.getTime());
  const enPie = (s: string) =>
    db
      .select({ id: booking.id, classId: booking.classId, reformerId: booking.reformerId })
      .from(booking)
      .innerJoin(classSession, eq(classSession.id, booking.classId))
      .where(and(eq(booking.studentId, s), eq(booking.status, 'reservada'), gt(classSession.startsAt, now)));
  const filasDe = (s: string) => db.select().from(waitlistEntry).where(eq(waitlistEntry.studentId, s));

  /** Lo que tiene que valer en cada clase. */
  async function revisarClases(paso: string) {
    for (const c of clases) {
      const reservas = await db
        .select({ studentId: booking.studentId, reformerId: booking.reformerId })
        .from(booking)
        .where(and(eq(booking.classId, c.id), inArray(booking.status, HOLDING)));
      const filas = await db.select().from(waitlistEntry).where(eq(waitlistEntry.classId, c.id));
      const ofertas = filas.filter((f) => f.status === 'ofrecida');
      const esperando = filas.filter((f) => f.status === 'esperando');
      const donde = `después de «${paso}», en ${cual(c.id)}`;
      if (ofertas.some((o) => reservas.some((r) => r.reformerId === o.reformerId))) falla(`${donde}: un reformer apartado está reservado por otra`);
      if ([...ofertas, ...esperando].some((f) => reservas.some((r) => r.studentId === f.studentId))) falla(`${donde}: una alumna tiene lugar y fila abierta a la vez`);
      for (const o of ofertas) {
        if (!o.reformerId || !o.offeredAt || !o.offerExpiresAt) return falla(`${donde}: una oferta sin reformer o sin horas`);
        if (o.offerExpiresAt.getTime() > c.startsAt.getTime()) falla(`${donde}: una oferta pasa del inicio de la clase`);
        if (o.offerExpiresAt.getTime() - o.offeredAt.getTime() > rules.esperaMinutosOferta * MIN) falla(`${donde}: una oferta dura más que la regla`);
        const [aviso] = await db
          .select({ id: studentNotification.id })
          .from(studentNotification)
          .where(and(eq(studentNotification.studentId, o.studentId), eq(studentNotification.dedupeKey, `liberado:${o.id}:${o.offeredAt.getTime()}`)));
        if (!aviso) falla(`${donde}: una oferta sin su aviso «Se liberó tu lugar»`);
      }
      if (c.startsAt.getTime() <= now.getTime()) continue;
      if (modoEspera(c.startsAt, now, rules) === 'turnos') {
        const libres = 5 - reservas.length - ofertas.length;
        if (libres > 0 && esperando.length > 0) falla(`${donde}: hay ${libres} lugar libre y ${esperando.length} esperando por turnos`);
      }
      if (ofertas.some((o) => esperando.some((e) => e.position < o.position))) falla(`${donde}: se le ofreció a una que llegó después de otra que sigue esperando`);
    }
  }

  /** Lo que tiene que valer para una alumna: su saldo y que las tres vistas digan lo que hay en la tabla. */
  async function revisarAlumna(s: string, paso: string) {
    const quien = `después de «${paso}», ${nombre(s)}`;
    const mal = await invariantesReservas(db, s, now);
    if (mal.length > 0) falla(`${quien}: ${mal.join('; ')}`);
    const abiertas = (await filasDe(s)).filter((f) => {
      const c = clases.find((x) => x.id === f.classId)!;
      return c.startsAt.getTime() > now.getTime() && (f.status === 'esperando' || (f.status === 'ofrecida' && f.offerExpiresAt!.getTime() > now.getTime()));
    });
    const conOferta = abiertas.filter((f) => f.status === 'ofrecida');
    const ids = (xs: { id: string }[]) => xs.map((x) => x.id).sort().join(',');
    const ventana = await loadOfertasAviso(db, s, now, { storage });
    if (ventana.map((o) => o.entryId).sort().join(',') !== ids(conOferta)) falla(`${quien}: la ventana al abrir la app no trae sus ofertas en pie`);
    const mis = (await loadMisClases(db, s, now)).espera;
    if (mis.map((f) => f.entryId).sort().join(',') !== ids(abiertas)) falla(`${quien}: Mis clases no trae sus filas abiertas`);
    for (const o of ventana) {
      const suya = mis.find((f) => f.entryId === o.entryId);
      if (JSON.stringify(suya?.oferta) !== JSON.stringify(o.oferta)) falla(`${quien}: la ventana y Mis clases no dicen lo mismo de su oferta`);
      const fila = conOferta.find((f) => f.id === o.entryId)!;
      if (o.oferta.expiresAt !== fila.offerExpiresAt!.toISOString()) falla(`${quien}: la oferta no vence a la hora de la tabla`);
    }
    const horario = (await loadHorario(db, s, now, { storage })).days.flatMap((d) => d.classes);
    for (const c of horario) {
      const fila = abiertas.find((f) => f.classId === c.id);
      const debe = c.state === 'paso' ? null : (fila?.status ?? null);
      if (c.lista !== debe) falla(`${quien}: el horario dice «${c.lista}» en ${cual(c.id)} y la tabla dice «${debe}»`);
    }
  }

  /** Las reservas en pie y las filas de todas, de las clases que no han empezado. */
  const todasEnPie = () =>
    db
      .select({ id: booking.id, classId: booking.classId, studentId: booking.studentId })
      .from(booking)
      .innerJoin(classSession, eq(classSession.id, booking.classId))
      .where(and(eq(booking.status, 'reservada'), gt(classSession.startsAt, now)));
  const todasLasFilas = () => db.select().from(waitlistEntry);
  /** De las clases por empezar, cuáles están llenas (contando los lugares apartados). */
  async function llenas() {
    const reservas = await todasEnPie();
    const filas = await todasLasFilas();
    return porEmpezar().filter((c) => reservas.filter((x) => x.classId === c.id).length + filas.filter((f) => f.classId === c.id && f.status === 'ofrecida').length >= 5);
  }

  /** Casi siempre, una alumna que no tiene lugar en esa clase. */
  async function sinLugar(classId: string) {
    const reservas = await todasEnPie();
    const sin = alumnas.filter((a) => !reservas.some((x) => x.classId === classId && x.studentId === a));
    return uno(sin.length > 0 && rnd() < 0.85 ? sin : alumnas);
  }

  for (let i = 0; i < pasos; i++) {
    let s = alumnas[int(alumnas.length)];
    const r = rnd();
    let paso: string;
    if (r < 0.11) {
      const m = [3, 10, 31, 55, 120, 200, 300][int(7)];
      now = new Date(now.getTime() + m * MIN);
      paso = `pasan ${m} minutos`;
      hechos.push(`${hora(now)} ${paso}`);
      const reloj = await runBookingTick(db, now);
      if (Object.values(reloj).some((n) => n < 0)) falla(`el reloj falló: ${JSON.stringify(reloj)}`);
    } else if (r < 0.25) {
      // Casi siempre donde hay lugar y alguien que no lo tiene: así las clases se vuelven a llenar.
      const full = new Set((await llenas()).map((x) => x.id));
      const libres = porEmpezar().filter((x) => !full.has(x.id));
      const c = uno(libres.length > 0 && rnd() < 0.8 ? libres : porEmpezar());
      if (!c) continue;
      s = (await sinLugar(c.id)) ?? s;
      paso = `${nombre(s)} reserva ${cual(c.id)}`;
      await hacer(paso, () => book(db, alumna(s), { studentId: s, classId: c.id }, now));
    } else if (r < 0.47) {
      // Casi siempre en una clase llena: ahí es donde hay lista.
      const full = await llenas();
      const c = uno(full.length > 0 && rnd() < 0.85 ? full : porEmpezar());
      if (!c) continue;
      s = (await sinLugar(c.id)) ?? s;
      paso = `${nombre(s)} se anota en ${cual(c.id)}`;
      await hacer(paso, () => anotarseResultado(db, s, { classId: c.id }, now));
    } else if (r < 0.65) {
      // Casi siempre cancela alguien de una clase con gente esperando: así se libera un lugar para la fila.
      const reservas = await todasEnPie();
      const esperan = new Set((await todasLasFilas()).filter((f) => f.status === 'esperando').map((f) => f.classId));
      const conFila = reservas.filter((x) => esperan.has(x.classId));
      const b = uno(conFila.length > 0 ? (rnd() < 0.9 ? conFila : reservas) : rnd() < 0.3 ? reservas : []);
      if (!b) continue;
      s = b.studentId;
      paso = `${nombre(s)} cancela ${cual(b.classId)}`;
      await hacer(paso, () => cancelBooking(db, alumna(s), { studentId: s, bookingId: b.id, expected: 'tarde' }, now));
    } else if (r < 0.79) {
      // «Tomar mi lugar»: casi siempre en una oferta (en pie o ya pasada de su hora); a veces en una fila vieja.
      const filas = await todasLasFilas();
      const ofrecidas = filas.filter((f) => f.status === 'ofrecida');
      const f = uno(ofrecidas.length > 0 && rnd() < 0.75 ? ofrecidas : filas);
      if (!f) continue;
      s = f.studentId;
      paso = `${nombre(s)} toma ${cual(f.classId)} (${f.status})`;
      const res = await hacer(paso, () => tomarLugar(db, s, { entryId: f.id }, now));
      if (res?.kind === 'hecha') cuenta.tomadas++;
    } else if (r < 0.86) {
      const filas = await todasLasFilas();
      const abiertas = filas.filter((f) => f.status === 'ofrecida' || f.status === 'esperando');
      const f = uno(abiertas.length > 0 && rnd() < 0.75 ? abiertas : filas);
      if (!f) continue;
      s = f.studentId;
      paso = `${nombre(s)} sale de ${cual(f.classId)} (${f.status})`;
      await hacer(paso, () => salirDeLista(db, s, { entryId: f.id }, now));
    } else if (r < 0.91) {
      const b = uno(await enPie(s));
      const c = uno(porEmpezar());
      if (!b || !c || c.id === b.classId) continue;
      paso = `${nombre(s)} cambia ${cual(b.classId)} por ${cual(c.id)}`;
      await hacer(paso, () => moveBooking(db, alumna(s), { studentId: s, bookingId: b.id, toClassId: c.id }, now));
    } else if (r < 0.94) {
      const b = uno(await enPie(s));
      if (!b) continue;
      const otro = studio.reformers[int(studio.reformers.length)];
      paso = `${nombre(s)} se cambia al reformer ${otro.number} en ${cual(b.classId)}`;
      await hacer(paso, () => changeReformer(db, alumna(s), { studentId: s, bookingId: b.id, reformerId: otro.id }, now));
    } else {
      // Abre la clase: vence lo vencido, como el reloj (lectura 5).
      const c = uno(clases);
      if (!c) continue;
      paso = `${nombre(s)} abre ${cual(c.id)}`;
      await hacer(paso, () => loadEspera(db, c.id, s, now, { storage }));
    }
    await revisarClases(paso);
    await revisarAlumna(s, paso);
    if (i % 20 === 19) for (const a of alumnas) await revisarAlumna(a, paso);
  }
  for (const a of alumnas) await revisarAlumna(a, 'el final');

  const avisos = await db.select({ kind: studentNotification.kind }).from(studentNotification);
  cuenta.ofertas = avisos.filter((a) => a.kind === 'lugar_liberado').length;
  cuenta.tiempos = avisos.filter((a) => a.kind === 'tiempo_acabado').length;
  cuenta.paraTodas = avisos.filter((a) => a.kind === 'lugar_para_todas').length;
  return cuenta;
}

describe('nueve alumnas al azar en cuatro clases llenas: después de cada paso la lista de espera cuadra', () => {
  const PASOS = 260;
  for (const seed of [5, 17, 29, 61]) {
    it(`con las reglas de arranque, semilla ${seed}`, async () => {
      const c = await camino(seed, PASOS);
      // Que el camino sí pasó por la lista de espera (si algo cambia y deja de ofrecerse, esto avisa).
      expect(c.ofertas).toBeGreaterThan(8);
      expect(c.tomadas).toBeGreaterThan(2);
      expect(c.tiempos).toBeGreaterThan(0);
    });
  }

  it('con ofertas de 2 horas, turnos hasta el inicio y cancelar 2 horas antes, semilla 112', async () => {
    const c = await camino(112, PASOS, { esperaMinutosOferta: 120, esperaDejaDeOfrecerMinutos: 0, cancelarHoras: 2 });
    expect(c.ofertas).toBeGreaterThan(3);
  });

  it('con la lista sin turnos (siempre para todas), semilla 201', async () => {
    const c = await camino(201, PASOS, { esperaSinTurnos: true });
    expect(c.ofertas).toBe(0);
    expect(c.paraTodas).toBeGreaterThan(3);
  });
});
