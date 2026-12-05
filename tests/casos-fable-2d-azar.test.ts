import { and, eq, gt, inArray, sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, freezeRequest, packageType, setting, studentPackage, waitlistEntry } from '@/db/schema';
import { loadCambio } from '@/lib/alumna/cambiar-clase';
import { loadPausas, quitarPausa } from '@/lib/alumna/congelar';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { runBookingTick } from '@/lib/booking/clock';
import { HOLDING, loadPackages } from '@/lib/booking/core';
import { requestFreeze, resolveFreeze, withdrawFreeze } from '@/lib/booking/freeze';
import { moveBooking } from '@/lib/booking/move';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES, type BookingRules } from '@/lib/booking/rules';
import { addDays, studioDate } from '@/lib/booking/time';
import { acceptOffer, joinWaitlist, leaveWaitlist } from '@/lib/booking/waitlist';
import { UserFacingError } from '@/lib/errors';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { invariantesReservas } from './helpers/invariantes-reservas';

/*
 * Casos de Fable del 2d: una alumna hace cosas al azar (con semilla fija, así que cada corrida es la misma) y después
 * de cada paso se revisa lo que tiene que valer siempre (`invariantesReservas`), más:
 * - «Quitar la pausa» deja la fecha que le dijo la ventana (`venceSiQuita`) y nunca contesta `fecha_cambio` si nada cambió;
 * - cambiar de clase hace lo que decía el horario de «Elige tu nueva clase» (`loadCambio`);
 * - ninguna operación falla con algo que no sea un mensaje para ella, y ningún mensaje repite el texto de «Otro»;
 * - al final, ese texto solo está en la tabla de solicitudes.
 * Si una semilla falla, el error trae los últimos pasos: con eso se escribe el caso corto en `casos-fable-2d.test.ts`.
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

const SECRETO = 'XQZ-lumbalgia-en-reposo';
const HORA = 3_600_000;
const DIA0 = '2026-12-20';

async function camino(seed: number, pasos: number, cambios: Partial<BookingRules> = {}) {
  const rnd = azar(seed);
  const int = (n: number) => Math.floor(rnd() * n);
  const uno = <T>(xs: T[]): T | undefined => (xs.length ? xs[int(xs.length)] : undefined);
  const db: Db = await createTestDb();
  const studio = await makeStudio(db);
  // Paquetes cortos, para que venzan, se acaben y se alcancen entre sí dentro de la semana que abre el horario.
  await db.insert(packageType).values([
    { key: 'c3', name: '3 cortas', priceCents: 1, classes: 3, validityDays: 9, sortOrder: 10 },
    { key: 'c6', name: '6 cortas', priceCents: 1, classes: 6, validityDays: 12, sortOrder: 11 },
    { key: 'ci', name: 'Ilimitado corto', priceCents: 1, classes: null, validityDays: 10, sortOrder: 12 },
  ]);
  const rules = { ...DEFAULT_BOOKING_RULES, ...cambios };
  await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: rules });
  const s = await makeStudent(db);
  let now = at(DIA0, '10:00');
  for (let i = 0; i < 110; i++) {
    await makeClass(db, studio, addDays(DIA0, i), '08:00');
    await makeClass(db, studio, addDays(DIA0, i), '19:00');
  }
  const pasosHechos: string[] = [];
  const llenas = new Map<string, { studentId: string; bookingId: string }[]>();
  const falla = (m: string): never => {
    throw new Error(`[semilla ${seed}] ${m}\n${pasosHechos.slice(-25).join('\n')}`);
  };
  /** Corre una operación: un mensaje para ella es una respuesta normal; cualquier otro error es un fallo. */
  const hacer = async <T>(nombre: string, fn: () => Promise<T>): Promise<T | undefined> => {
    try {
      const r = await fn();
      pasosHechos.push(`${studioDate(now)} ${nombre} → hecho`);
      return r;
    } catch (err) {
      if (!(err instanceof UserFacingError)) {
        pasosHechos.push(`${studioDate(now)} ${nombre} → ${String(err)}`);
        return falla(`«${nombre}» falló con un error que no es para ella`);
      }
      if (err.message.includes(SECRETO)) return falla(`el mensaje de «${nombre}» repite el texto de «Otro»`);
      pasosHechos.push(`${studioDate(now)} ${nombre} → ${err.message}`);
      return undefined;
    }
  };
  const abiertas = async () => {
    const rows = await db
      .select({ id: classSession.id, date: classSession.localDate })
      .from(classSession)
      .where(and(eq(classSession.status, 'programada'), gt(classSession.startsAt, now)));
    return rows.filter((c) => c.date <= addDays(studioDate(now), rules.abreDias));
  };
  const enPie = () =>
    db
      .select({ id: booking.id, classId: booking.classId, date: classSession.localDate })
      .from(booking)
      .innerJoin(classSession, eq(classSession.id, booking.classId))
      .where(and(eq(booking.studentId, s), eq(booking.status, 'reservada'), gt(classSession.startsAt, now)));

  await grantPackage(db, SISTEMA, { studentId: s, typeKey: ['c3', 'c6', 'ci', '12'][seed % 4] }, now);
  for (let i = 0; i < pasos; i++) {
    const today = studioDate(now);
    const r = rnd();
    let nombre: string;
    if (r < 0.11) {
      const h = [1, 3, 7, 13, 24, 30, 50, 72, 120][int(9)];
      now = new Date(now.getTime() + h * HORA);
      nombre = `pasan ${h} horas`;
      pasosHechos.push(`${studioDate(now)} ${nombre}`);
      const reloj = await runBookingTick(db, now);
      if (Object.values(reloj).some((n) => n < 0)) falla(`el reloj falló: ${JSON.stringify(reloj)}`);
    } else if (r < 0.18) {
      const cuantos = await db.select({ id: studentPackage.id }).from(studentPackage).where(eq(studentPackage.studentId, s));
      if (cuantos.length >= 7) continue;
      const typeKey = ['3', 'c3', 'c3', 'c6', 'c6', 'ci', '12', 'ilimitado'][int(8)];
      nombre = `le dan ${typeKey}`;
      await hacer(nombre, () => grantPackage(db, SISTEMA, { studentId: s, typeKey }, now));
    } else if (r < 0.4) {
      const c = uno(await abiertas());
      if (!c) continue;
      nombre = `reserva el ${c.date}`;
      await hacer(nombre, () => book(db, alumna(s), { studentId: s, classId: c.id }, now));
    } else if (r < 0.48) {
      const b = uno(await enPie());
      if (!b) continue;
      nombre = `cancela la del ${b.date}`;
      await hacer(nombre, () => cancelBooking(db, alumna(s), { studentId: s, bookingId: b.id, expected: 'tarde' }, now));
    } else if (r < 0.56) {
      const b = uno(await enPie());
      const c = uno(await abiertas());
      if (!b || !c || c.id === b.classId) continue;
      nombre = `cambia la del ${b.date} al ${c.date}`;
      const cambio = await loadCambio(db, s, b.id, now);
      const hecho = await hacer(nombre, () => moveBooking(db, alumna(s), { studentId: s, bookingId: b.id, toClassId: c.id }, now));
      const dijo = pasosHechos.at(-1) ?? '';
      // Fuera de lo que decide el paquete: la clase nueva llena o donde ya tiene lugar.
      const otraCosa = /llena|Ya tienes lugar/.test(dijo);
      if (cambio && !cambio.cerrado && !otraCosa) {
        const sirve = cambio.fechas.includes(c.date);
        if (hecho && !sirve) falla(`se cambió al ${c.date} y el horario decía: ${cambio.fuera[c.date]}`);
        if (!hecho && sirve) falla(`el horario decía que el ${c.date} servía y no se cambió`);
        if (!hecho && !dijo.endsWith(cambio.fuera[c.date])) falla(`el horario decía «${cambio.fuera[c.date]}» y el cambio dijo otra cosa`);
      }
    } else if (r < 0.66) {
      const p = uno((await loadPackages(db, s)).filter((x) => x.expiresOn >= today));
      if (!p) continue;
      const from = addDays(today, int(9));
      const to = addDays(from, int(15));
      const otro = rnd() < 0.3;
      nombre = `pide pausa del ${from} al ${to}`;
      await hacer(nombre, () => requestFreeze(db, alumna(s), { studentId: s, packageId: p.id, fromDate: from, toDate: to, reason: otro ? 'otro' : 'viaje', reasonNote: otro ? SECRETO : null }, now));
    } else if (r < 0.75) {
      const abierta = uno(await db.select().from(freezeRequest).where(and(eq(freezeRequest.studentId, s), eq(freezeRequest.status, 'en_revision'))));
      if (!abierta) continue;
      const k = rnd();
      nombre = k < 0.75 ? `le aceptan la pausa del ${abierta.fromDate} al ${abierta.toDate}` : k < 0.9 ? 'no le aceptan la pausa' : 'retira la solicitud';
      await hacer(nombre, async () => {
        if (k < 0.9) await resolveFreeze(db, SISTEMA, { requestId: abierta.id, accept: k < 0.75, note: 'Nota del equipo.' }, now);
        else await withdrawFreeze(db, alumna(s), { studentId: s, requestId: abierta.id }, now);
      });
    } else if (r < 0.84) {
      const e = uno([...(await loadPausas(db, s, now)).entries()]);
      if (!e || e[1].estado !== 'pausa') continue;
      const [packageId, p] = e;
      nombre = `quita la pausa del ${p.from} al ${p.to} (la ventana dice ${p.venceSiQuita})`;
      const res = await hacer(nombre, () => quitarPausa(db, s, { requestId: p.requestId, expectedExpiry: p.venceSiQuita }, now));
      if (!res?.ok || res.newExpiry !== p.venceSiQuita) falla(`la ventana decía ${p.venceSiQuita} y quitar contestó ${JSON.stringify(res)}`);
      const [row] = await db.select({ e: studentPackage.expiresOn }).from(studentPackage).where(eq(studentPackage.id, packageId));
      if (row.e !== p.venceSiQuita) falla(`la ventana decía ${p.venceSiQuita} y se guardó ${row.e}`);
    } else if (r < 0.86) {
      const c = uno(await abiertas());
      if (!c) continue;
      nombre = `el estudio cancela la del ${c.date}`;
      await hacer(nombre, () => cancelClass(db, SISTEMA, { classId: c.id }, now));
    } else if (r < 0.94) {
      // La lista de espera: se anota en una clase que se llena, o una de las que la llenaban cancela y le apartan el lugar.
      const e = uno(await db.select().from(waitlistEntry).where(and(eq(waitlistEntry.studentId, s), eq(waitlistEntry.status, 'esperando'))));
      const f = e && rnd() < 0.6 ? llenas.get(e.classId)?.pop() : undefined;
      if (f) {
        nombre = 'una de la clase llena cancela';
        await hacer(nombre, () => cancelBooking(db, alumna(f.studentId), { studentId: f.studentId, bookingId: f.bookingId, expected: 'tarde' }, now));
      } else {
        const c = uno((await abiertas()).filter((x) => !llenas.has(x.id)));
        if (!c) continue;
        const ocupada = await db.select({ id: booking.id }).from(booking).where(and(eq(booking.classId, c.id), inArray(booking.status, HOLDING)));
        if (ocupada.length > 0) continue;
        nombre = `se anota en la lista del ${c.date}`;
        llenas.set(c.id, await fillClass(db, c.id, now));
        await hacer(nombre, () => joinWaitlist(db, alumna(s), { studentId: s, classId: c.id }, now));
      }
    } else {
      const e = uno(await db.select().from(waitlistEntry).where(and(eq(waitlistEntry.studentId, s), eq(waitlistEntry.status, 'ofrecida'))));
      if (!e) continue;
      const toma = rnd() < 0.8;
      nombre = toma ? 'toma el lugar apartado' : 'deja el lugar apartado';
      await hacer(nombre, async () => {
        if (toma) await acceptOffer(db, alumna(s), { studentId: s, entryId: e.id }, now);
        else await leaveWaitlist(db, alumna(s), { studentId: s, entryId: e.id }, now);
      });
    }
    const mal = await invariantesReservas(db, s, now);
    if (mal.length > 0) falla(`después de «${nombre}»: ${mal.join('; ')}`);
  }

  const tablas = (await db.execute(sql`select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'`)).rows as { table_name: string }[];
  const conElTexto: string[] = [];
  for (const { table_name } of tablas) {
    if (table_name === 'freeze_request') continue;
    const r = await db.execute(sql.raw(`select count(*)::int as n from "${table_name}" x where row_to_json(x)::text like '%${SECRETO}%'`));
    if ((r.rows[0] as { n: number }).n > 0) conElTexto.push(table_name);
  }
  return { pasos: pasosHechos, conElTexto };
}

describe('una alumna al azar: después de cada paso todo cuadra', () => {
  const PASOS = 150;
  for (const seed of [3, 11, 22, 37, 41, 58]) {
    it(`con las reglas de arranque, semilla ${seed}`, async () => {
      const { pasos, conElTexto } = await camino(seed, PASOS);
      expect(conElTexto).toEqual([]);
      // Que el camino sí hizo cosas (si algo cambia y todo empieza a rechazarse, esto avisa).
      expect(pasos.filter((p) => p.endsWith('→ hecho')).length).toBeGreaterThan(40);
    });
  }

  for (const seed of [104, 127]) {
    it(`con el horario abierto 25 días, cancelar 48 horas antes y dos clases por día con Ilimitado, semilla ${seed}`, async () => {
      const { pasos, conElTexto } = await camino(seed, PASOS, { abreDias: 25, cancelarHoras: 48, ilimitadoPorDia: 2, ilimitadoTardeGastaDia: false });
      expect(conElTexto).toEqual([]);
      expect(pasos.filter((p) => p.endsWith('→ hecho')).length).toBeGreaterThan(40);
    });
  }

  it('con la lista de espera sin turnos y la reserva cerrada 30 minutos antes, semilla 205', async () => {
    const { conElTexto } = await camino(205, PASOS, { esperaSinTurnos: true, cierraMinutos: 30 });
    expect(conElTexto).toEqual([]);
  });
});
