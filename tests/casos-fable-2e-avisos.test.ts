import { randomUUID } from 'node:crypto';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { booking, setting, student, studentNotification, studentSession, waitlistEntry } from '@/db/schema';
import { savePushDevice } from '@/lib/avisos/aparatos';
import { abrirBandeja, marcarVistos, unreadCount, type BandejaItem } from '@/lib/avisos/bandeja';
import { cuandoLlego, cuantosNuevos, quedaParaTomarlo } from '@/lib/avisos/bandeja-vista';
import { deliverPending, type DeliveryDeps } from '@/lib/avisos/entrega';
import type { PushSender } from '@/lib/avisos/push';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { expireOffers, sendReminders } from '@/lib/booking/clock';
import { notifyStudent } from '@/lib/booking/core';
import { moveBooking } from '@/lib/booking/move';
import { notices } from '@/lib/booking/notices';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES, bookingRulesSchema } from '@/lib/booking/rules';
import { settleDueOffers } from '@/lib/booking/offers';
import { acceptOffer, joinWaitlist, leaveWaitlist } from '@/lib/booking/waitlist';
import { consoleDriver, driverFromEnv, type EmailMessage } from '@/lib/email/drivers';
import { SESSION_CLOSED } from '@/lib/messages';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Filled, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

/*
 * Casos para romper los avisos del 2e: lo que sale por correo y al celular (el servidor) y lo que ve la alumna en la
 * campana y en Tus avisos (las pantallas 17 y 18). Las pruebas de cada pieza ya están en `avisos-*.test.ts`,
 * `alumna-avisos-acciones.test.ts` y `alumna-sw.test.ts`; aquí cada caso junta varias piezas: de la operación real
 * (reservar, cancelar, la lista de espera, el reloj) al aviso que sale y a lo que pinta la bandeja.
 * Un caso que pasa es un `it`. El que enseña un error va con `it.fails` y un comentario «FALLA»: dice lo que debería
 * pasar y hoy no pasa (cuando se arregle, vitest avisa y se le quita el `.fails`). Antes de cada `it.fails` hay un
 * `it` que arma lo mismo y comprueba cómo se llega ahí, para que un error al armarlo no se esconda. Lo que la spec no
 * deja claro va con `it.todo` y un comentario «DUDA».
 * Sin navegador: la cuenta del número de la campana vive en dos componentes (`avisos-contexto.tsx` y `bandeja.tsx`) y
 * está copiada aquí (`Pestana`), con las acciones de servidor de verdad detrás.
 * `created_at` lo pone la base con su propio reloj: `fechar` le da la hora del caso a los avisos que van entrando.
 */

const state = vi.hoisted(() => ({ alumna: null as null | { id: string; profileComplete: boolean } }));
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('@/lib/alumna/session', () => ({ getAlumna: async () => state.alumna, alumnaSessionId: async () => null }));

const g = globalThis as unknown as { __lumaDb?: Db };
const acciones = await import('@/app/alumna/_acciones/avisos');

let db: Db;
let studio: Studio;
let sofia: string;
let emails: EmailMessage[];
let pushes: { endpoint: string; title: string; body: string; unread: number }[];
let fechados: Set<string>;

const LUN = '2026-11-23';
const T0900 = at(LUN, '09:00');
const seg = (t: Date, s: number) => new Date(t.getTime() + s * 1000);

const deps = (over: Partial<DeliveryDeps> = {}): DeliveryDeps => ({
  sendEmail: async (m) => {
    emails.push(m);
  },
  push: (async (to, msg) => {
    const p = JSON.parse(msg.payload) as { title: string; body: string; unread: number };
    pushes.push({ endpoint: to.endpoint, title: p.title, body: p.body, unread: p.unread });
    return 'ok';
  }) satisfies PushSender,
  origin: 'https://reservas.lumapilates.mx',
  assetsBase: 'https://app.lumapilates.mx/correo',
  ...over,
});

/** Una vuelta de envíos a esa hora (antes, los avisos que entraron toman la hora del caso). */
async function entregar(now: Date, over: Partial<DeliveryDeps> = {}) {
  await fechar(now);
  return deliverPending(db, now, deps(over));
}

/** Los avisos que entraron desde la última vez quedan con esa hora de llegada. */
async function fechar(t: Date) {
  const nuevos = (await db.select({ id: studentNotification.id }).from(studentNotification)).map((r) => r.id).filter((id) => !fechados.has(id));
  if (nuevos.length) await db.update(studentNotification).set({ createdAt: t }).where(inArray(studentNotification.id, nuevos));
  for (const id of nuevos) fechados.add(id);
}

async function conAparato(studentId: string, endpoint = 'https://fcm.googleapis.com/fcm/send/sofia') {
  const sid = randomUUID();
  await db.insert(studentSession).values({ id: sid, token: randomUUID(), userId: studentId, expiresAt: at('2026-12-31', '00:00') });
  await savePushDevice(db, { studentId, sessionId: sid, raw: { endpoint, keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } }, userAgent: '', now: T0900 });
}

/** `n` avisos sueltos (solo de campana, ya «entregados»), uno por minuto desde `desde`; el último es el más nuevo. */
async function avisos(n: number, opts: { de?: string; desde?: Date; leidos?: boolean } = {}): Promise<string[]> {
  const desde = opts.desde ?? at(LUN, '08:00');
  const rows = await db
    .insert(studentNotification)
    .values(
      Array.from({ length: n }, (_, i) => ({
        studentId: opts.de ?? sofia,
        kind: 'meta',
        title: `Aviso ${i + 1}`,
        href: '/mis-clases',
        dedupeKey: `caso:${randomUUID()}`,
        createdAt: new Date(desde.getTime() + i * 60_000),
        deliveredAt: desde,
        readAt: opts.leidos ? desde : null,
      })),
    )
    .returning({ id: studentNotification.id });
  for (const r of rows) fechados.add(r.id);
  return rows.map((r) => r.id);
}

const delTipo = async (kind: string, de = sofia) => db.select().from(studentNotification).where(and(eq(studentNotification.studentId, de), eq(studentNotification.kind, kind)));
const sinVer = async (de = sofia) => (await db.select({ id: studentNotification.id }).from(studentNotification).where(and(eq(studentNotification.studentId, de), isNull(studentNotification.readAt)))).map((r) => r.id);
const reglas = (cambios: Partial<typeof DEFAULT_BOOKING_RULES>) =>
  db
    .insert(setting)
    .values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, ...cambios } })
    .onConflictDoUpdate({ target: setting.key, set: { value: { ...DEFAULT_BOOKING_RULES, ...cambios } } });

/**
 * La clase del lunes a las 6:00 PM llena, Sofía en su lista de espera y una alumna que cancela a `liberaA`: con las
 * reglas de arranque (por turnos, 30 minutos) el lugar se le aparta a Sofía y le entra «Se liberó tu lugar».
 */
async function conOferta(liberaA = at(LUN, '10:00')): Promise<{ cls: string; llenas: Filled[]; entryId: string }> {
  const cls = await makeClass(db, studio, LUN, '18:00');
  const llenas = await fillClass(db, cls, T0900);
  const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, at(LUN, '09:05'));
  // La cancela el equipo: así el caso no depende de cuántas horas falten para la clase (a la alumna se le preguntaría).
  await cancelBooking(db, SISTEMA, { studentId: llenas[0].studentId, bookingId: llenas[0].bookingId }, liberaA);
  await fechar(liberaA);
  return { cls, llenas, entryId };
}

beforeEach(async () => {
  db = await createTestDb();
  g.__lumaDb = db;
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, T0900);
  state.alumna = { id: sofia, profileComplete: true };
  emails = [];
  pushes = [];
  fechados = new Set();
});
afterAll(() => {
  g.__lumaDb = undefined;
});

/*
 * ---------------------------------------------------------------------------------------------------------------
 * EL SERVIDOR: lo que sale por correo y al celular
 * ---------------------------------------------------------------------------------------------------------------
 */

describe('servidor: la lista de espera, de la operación al aviso', () => {
  it('cómo se llega: el lugar se le aparta, le llega «Se liberó tu lugar» una sola vez y, si no lo toma, «Se acabó el tiempo» lo reemplaza', async () => {
    await conAparato(sofia);
    const { entryId } = await conOferta();
    await entregar(seg(at(LUN, '10:00'), 2));
    expect(pushes.map((p) => p.title)).toEqual(['Se liberó tu lugar']);
    // Con el aviso ya en el celular no sale correo, y otra vuelta (también la de 10 minutos después) no lo repite.
    await entregar(at(LUN, '10:01'));
    await entregar(at(LUN, '10:15'));
    expect(pushes).toHaveLength(1);
    expect(emails).toHaveLength(0);
    expect((await db.select({ s: waitlistEntry.status }).from(waitlistEntry).where(eq(waitlistEntry.id, entryId)))[0].s).toBe('ofrecida');
  });

  // Su oferta venció a las 10:30 y el reloj (cada minuto) todavía no pasa. A las 10:30:40 ella abre la clase desde el
  // horario y reserva: `book` vence la oferta ahí mismo (deja «Se acabó el tiempo» en la bandeja) y, como nadie más
  // espera, le da el lugar en la misma operación.
  async function reservaConLaOfertaRecienVencida() {
    await conAparato(sofia);
    const { cls } = await conOferta();
    await entregar(seg(at(LUN, '10:00'), 2));
    pushes = [];
    const r = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, seg(at(LUN, '10:30'), 40));
    return { cls, bookingId: r.bookingId };
  }

  it('cómo se llega: con la oferta recién vencida y el reloj sin pasar, reservar la clase le da el lugar', async () => {
    const { bookingId } = await reservaConLaOfertaRecienVencida();
    expect((await db.select({ s: booking.status }).from(booking).where(eq(booking.id, bookingId)))[0].s).toBe('reservada');
    expect(await delTipo('reserva_hecha')).toHaveLength(0);
  });

  // Arreglado el 2026-12-05: dos segundos después de reservar le llegaba al celular «Se acabó el tiempo · Lun 23 nov ·
  // 6:00 PM con Gaby», de la misma clase que acababa de reservar. `deliverableUntil` solo miraba que la clase siguiera
  // programada; ahora, si ella tiene una reserva en pie en esa clase, el aviso ya no sirve y queda «vencido» (eso lo
  // prueba `avisos-vigencia`). Aquí, además, la reserva borra el aviso (el caso que sigue).
  it('«Se acabó el tiempo» no le llega al celular de una clase que ya reservó', async () => {
    await reservaConLaOfertaRecienVencida();
    await entregar(seg(at(LUN, '10:30'), 42));
    expect(pushes.map((p) => p.title)).not.toContain('Se acabó el tiempo');
  });

  // Arreglado el 2026-12-05 (revisión de los arreglos): además del push, «Se acabó el tiempo» quedaba en la campana junto
  // a «Reserva confirmada». Si la misma operación vence su oferta y le da el lugar, el aviso ya no se queda.
  it('si la misma reserva vence su oferta y le da el lugar, en la campana no queda «Se acabó el tiempo»', async () => {
    await reservaConLaOfertaRecienVencida();
    expect(await delTipo('tiempo_acabado')).toHaveLength(0);
    const vista = await abrirBandeja(db, sofia, seg(at(LUN, '10:30'), 41));
    expect(vista.items.map((i) => i.title)).not.toContain('Se acabó el tiempo');
  });

  it('lo mismo si se cambia a esa clase desde otra reserva con la oferta recién vencida', async () => {
    await conAparato(sofia);
    const otra = await makeClass(db, studio, '2026-11-25', '08:00');
    const { bookingId } = await book(db, alumna(sofia), { studentId: sofia, classId: otra }, T0900);
    const { cls } = await conOferta();
    await moveBooking(db, alumna(sofia), { studentId: sofia, bookingId, toClassId: cls }, seg(at(LUN, '10:30'), 40));
    expect(await delTipo('tiempo_acabado')).toHaveLength(0);
  });

  it('si otra de la fila se queda con el lugar al vencer su oferta, a ella sí le queda «Se acabó el tiempo» (y no reserva)', async () => {
    const { cls } = await conOferta();
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, T0900);
    await joinWaitlist(db, alumna(ana), { studentId: ana, classId: cls }, at(LUN, '10:05'));
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: cls }, seg(at(LUN, '10:30'), 40))).rejects.toThrow();
    expect(await delTipo('tiempo_acabado')).toHaveLength(1);
  });

  // Decidido en la revisión (2026-12-05): cuando una reserva o un cambio la deja con lugar en la clase, se borran sus
  // «Se acabó el tiempo» de esa clase, sin mirar quién ni cuándo venció la oferta: la clase ya es suya.
  it('si el reloj ya le venció la oferta y después reserva el lugar libre, «Se acabó el tiempo» también se borra: la clase ya es suya', async () => {
    const { cls } = await conOferta();
    await expireOffers(db, at(LUN, '10:31'));
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, at(LUN, '10:35'));
    expect(await delTipo('tiempo_acabado')).toHaveLength(0);
  });

  it('con el reloj y la reserva a la misma hora, se borra igual (no depende de la hora)', async () => {
    const { cls } = await conOferta();
    const t = seg(at(LUN, '10:30'), 40);
    await expireOffers(db, t);
    expect(await delTipo('tiempo_acabado')).toHaveLength(1);
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, t);
    expect(await delTipo('tiempo_acabado')).toHaveLength(0);
  });

  it('si abre la lista (que vence la oferta) y luego reserva, en la campana no queda «Se acabó el tiempo»', async () => {
    const { cls } = await conOferta();
    // `loadEspera` (`src/lib/alumna/espera.ts`) vence con `settleDueOffers` al leer, en su propia operación.
    await settleDueOffers(db, cls, seg(at(LUN, '10:30'), 20));
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, seg(at(LUN, '10:30'), 50));
    expect(await delTipo('tiempo_acabado')).toHaveLength(0);
    const vista = await abrirBandeja(db, sofia, seg(at(LUN, '10:30'), 51));
    expect(vista.items.map((i) => i.title)).not.toContain('Se acabó el tiempo');
  });

  it('si se le acabó el tiempo, vuelve a anotarse y toma el siguiente lugar que se le aparta, «Se acabó el tiempo» de la primera vez se borra', async () => {
    const { cls, llenas } = await conOferta();
    await expireOffers(db, at(LUN, '10:31'));
    // Nadie más esperaba: el lugar quedó libre. Lo reserva otra y Sofía vuelve a la fila.
    const otra = await makeStudent(db, 'Otra');
    await grantPackage(db, SISTEMA, { studentId: otra, typeKey: '12' }, T0900);
    await book(db, alumna(otra), { studentId: otra, classId: cls }, at(LUN, '10:32'));
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, at(LUN, '10:33'));
    await cancelBooking(db, SISTEMA, { studentId: llenas[1].studentId, bookingId: llenas[1].bookingId }, at(LUN, '10:40'));
    expect(await delTipo('tiempo_acabado')).toHaveLength(1);
    const r = await acceptOffer(db, alumna(sofia), { studentId: sofia, entryId }, at(LUN, '10:41'));
    expect(r.ok).toBe(true);
    expect(await delTipo('tiempo_acabado')).toHaveLength(0);
  });

  it('el «Se acabó el tiempo» de otra clase no se toca', async () => {
    await conOferta();
    await expireOffers(db, at(LUN, '10:31'));
    const otra = await makeClass(db, studio, '2026-11-25', '08:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: otra }, at(LUN, '10:35'));
    expect(await delTipo('tiempo_acabado')).toHaveLength(1);
  });

  it('si el estudio cancela la clase con su lugar apartado, no le llega «Se acabó el tiempo» y la bandeja ya no cuenta minutos', async () => {
    await conAparato(sofia);
    const { cls } = await conOferta();
    await entregar(seg(at(LUN, '10:00'), 2));
    await cancelClass(db, SISTEMA, { classId: cls }, at(LUN, '10:10'));
    await entregar(at(LUN, '10:11'));
    await entregar(at(LUN, '10:31'));
    // Solo el primero: ni «Se acabó el tiempo» ni «Cancelamos tu clase» (no tenía reserva; ese va a las otras cuatro).
    expect(pushes.map((p) => p.title)).toEqual(['Se liberó tu lugar']);
    const correo = (await db.select().from(student).where(eq(student.id, sofia)))[0].email;
    expect(emails.map((e) => e.subject)).toEqual(Array(4).fill(expect.stringMatching(/^Cancelamos tu clase (de hoy|de mañana|del \S+ \d+), \d{1,2}:\d{2} (AM|PM)$/)));
    expect(emails.map((e) => e.to)).not.toContain(correo);
    const vista = await abrirBandeja(db, sofia, at(LUN, '10:12'));
    expect(vista.items.map((i) => [i.title, i.ofertaHasta])).toEqual([['Se liberó tu lugar', null]]);
  });

  // DUDA: a las 10:00 le llegó «Se liberó tu lugar. Tienes hasta las 10:30 AM para tomarlo.» y a las 10:10 el estudio
  // canceló la clase. La regla 10 cierra la fila en silencio, así que nada le dice que ese lugar ya no existe: lo
  // descubre al tocar el aviso. Para la sección 11 de la spec 2A.
  it.todo('DUDA: si el estudio cancela una clase con un lugar apartado a alguien de la lista de espera, ¿se le avisa?');

  // DUDA: con «Se liberó un lugar» apagado (o con los dos canales apagados) sigue en la lista de espera. Cuando le toca,
  // el lugar se le aparta los 30 minutos y solo queda en la campana: nadie más puede tomarlo y ella no se entera. La
  // pantalla de Elegir qué me avisan (tarea 19) podría decirlo, o la fila saltársela. Para la sección 11 de la spec 2A.
  it.todo('DUDA: con «Se liberó un lugar» apagado, ¿se le sigue apartando el lugar aunque nada le avise?');
});

describe('servidor: una vuelta lenta', () => {
  // A las 10:29 empieza una vuelta con dos avisos en fila: uno de Ana, que sale por correo, y «Se liberó tu lugar» de
  // Sofía, al que le queda un minuto (vence a las 10:30). `segundos`: lo que tarda en salir el correo de Ana.
  async function vueltaConUnCorreoDe(segundos: number) {
    const ana = await makeStudent(db, 'Ana');
    // Un aviso de Ana que sale por correo: «El estudio canceló tu reserva» (desde la crítica del panel, F8, «No se pudo
    // pausar» ya no va por correo). Reserva ella misma: no deja «Reserva confirmada» en la bandeja (G4).
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, at(LUN, '09:00'));
    const cls = await makeClass(db, studio, LUN, '19:00');
    const { bookingId } = await book(db, alumna(ana), { studentId: ana, classId: cls }, at(LUN, '09:00'));
    await db.update(booking).set({ status: 'cancelada' }).where(eq(booking.id, bookingId));
    await notifyStudent(db, ana, notices.reservaCancelada(bookingId, { when: 'Lun 23 nov · 7:00 PM', time: '7:00 PM', coach: 'Gaby' }, 'a_tiempo', false, false));
    await fechar(at(LUN, '09:59'));
    await conAparato(sofia);
    await conOferta();
    let reloj = 0;
    await deliverPending(
      db,
      at(LUN, '10:29'),
      deps({
        clock: () => reloj,
        sendEmail: async (m) => {
          emails.push(m);
          reloj += segundos * 1000;
        },
      }),
    );
  }

  it('cómo se llega: si el correo de antes sale rápido, a «Se liberó tu lugar» todavía le queda tiempo y sale', async () => {
    await vueltaConUnCorreoDe(1);
    expect(emails.map((e) => e.subject)).toEqual(['El estudio canceló tu reserva']);
    expect(pushes.map((p) => p.title)).toEqual(['Se liberó tu lugar']);
  });

  // Arreglado el 2026-12-05: el correo de Ana tarda 3 minutos (Resend lento). Cuando le toca al aviso de Sofía ya son
  // las 10:32 y su oferta venció a las 10:30, y salía igual: toda la vuelta juzgaba «¿todavía sirve?» con la hora en que
  // empezó. Ahora la vigencia (y el tiempo de vida del push) se cuentan con la hora de arranque más lo que lleva la
  // vuelta, y queda «vencido» (lectura 4). Además, `resendDriver` corta a los 15 s.
  it('una vuelta lenta no manda «Se liberó tu lugar» de una oferta que venció mientras salían los correos de antes', async () => {
    await vueltaConUnCorreoDe(180);
    expect(emails).toHaveLength(1);
    expect(pushes.map((p) => p.title)).not.toContain('Se liberó tu lugar');
    expect((await delTipo('lugar_liberado'))[0]).toMatchObject({ pushResult: 'vencido' });
  });
});

describe('servidor: el recordatorio, de la reserva al celular', () => {
  it('si cambia de clase, le llega un solo recordatorio y es el de la clase nueva', async () => {
    await conAparato(sofia);
    const tarde = await makeClass(db, studio, '2026-11-25', '18:00');
    const manana = await makeClass(db, studio, '2026-11-25', '08:00');
    const { bookingId } = await book(db, alumna(sofia), { studentId: sofia, classId: tarde }, at(LUN, '10:00'));
    await moveBooking(db, alumna(sofia), { studentId: sofia, bookingId, toClassId: manana }, at(LUN, '11:00'));
    await entregar(at(LUN, '11:01'));
    expect(pushes).toHaveLength(0); // lo que hizo ella ya no deja aviso (G4)

    // El reloj pasa a las horas de las dos clases (3 horas antes de cada una) y varias veces.
    for (const hora of ['05:00', '05:01', '15:00', '15:01']) {
      await sendReminders(db, at('2026-11-25', hora));
      await entregar(seg(at('2026-11-25', hora), 2));
    }
    expect(await delTipo('recordatorio')).toHaveLength(1);
    expect(pushes).toHaveLength(1);
    expect(pushes[0]).toMatchObject({ title: 'Tu clase es hoy', unread: 1 });
    expect(pushes[0].body).toContain('8:00 AM');
    expect(emails).toHaveLength(0);
  });

  it('si cancela y vuelve a reservar la misma clase, un solo recordatorio', async () => {
    await conAparato(sofia);
    const cls = await makeClass(db, studio, '2026-11-24', '18:00');
    const primera = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, at(LUN, '09:00'));
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: primera.bookingId }, at(LUN, '09:10'));
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, at(LUN, '09:20'));
    for (const hora of ['15:00', '15:01', '16:30']) {
      await sendReminders(db, at('2026-11-24', hora));
      await entregar(seg(at('2026-11-24', hora), 2));
    }
    expect(pushes.map((p) => p.title)).toEqual(['Tu clase es hoy']);
  });

  it('si el estudio cambia las horas del recordatorio (de 24 a 3), no le llega otra vez', async () => {
    await conAparato(sofia);
    await reglas({ recordatorioHoras: 24 });
    const cls = await makeClass(db, studio, '2026-11-25', '18:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, at(LUN, '10:00'));
    await sendReminders(db, at('2026-11-24', '18:00'));
    await entregar(seg(at('2026-11-24', '18:00'), 2));
    expect(pushes.map((p) => p.title)).toEqual(['Tu clase es mañana']);
    await reglas({ recordatorioHoras: 3 });
    await sendReminders(db, at('2026-11-25', '15:00'));
    await entregar(seg(at('2026-11-25', '15:00'), 2));
    expect(pushes).toHaveLength(1);
  });

  it('si el estudio cancela la clase entre el recordatorio y su envío, solo le llega la cancelación (al celular y por correo)', async () => {
    await conAparato(sofia);
    const cls = await makeClass(db, studio, LUN, '18:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, T0900);
    await entregar(seg(T0900, 2));
    expect(await sendReminders(db, at(LUN, '15:00'))).toBe(1);
    await fechar(at(LUN, '15:00'));
    await cancelClass(db, SISTEMA, { classId: cls }, seg(at(LUN, '15:00'), 1));
    await entregar(seg(at(LUN, '15:00'), 2));
    expect(pushes.map((p) => p.title)).toEqual(['El estudio canceló tu clase']);
    expect(emails.map((e) => e.subject)).toEqual(['Cancelamos tu clase de hoy, 6:00 PM']);
    expect((await delTipo('recordatorio'))[0]).toMatchObject({ emailResult: 'no_aplica', pushResult: 'vencido' });
    // Y a su correo, no a otro.
    expect(emails[0].to).toBe((await db.select().from(student).where(eq(student.id, sofia)))[0].email);
  });
});

describe('servidor: el correo, el proveedor y el registro', () => {
  const PROD = { NODE_ENV: 'production', RESEND_API_KEY: 're_prueba', EMAIL_FROM: 'LÜMA Pilates <hola@lumapilates.mx>' };

  it('cómo se llega: `resend` bien escrito y la variable vacía en producción ya se cuidan; con el proveedor de consola, el correo de un aviso va entero al registro y queda como «enviado»', async () => {
    expect(() => driverFromEnv({ ...PROD, EMAIL_PROVIDER: 'resend' })).not.toThrow();
    expect(() => driverFromEnv({ ...PROD, EMAIL_PROVIDER: undefined })).toThrow('Falta EMAIL_PROVIDER en producción');

    const registro: string[] = [];
    const consola = consoleDriver((...args) => registro.push(args.join(' ')));
    const cls = await makeClass(db, studio, LUN, '18:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, T0900);
    await cancelClass(db, SISTEMA, { classId: cls }, at(LUN, '12:00'));
    await entregar(seg(at(LUN, '12:00'), 2), { sendEmail: (m) => consola.send(m) });
    const correo = (await db.select().from(student).where(eq(student.id, sofia)))[0].email;
    expect(registro.join('\n')).toContain(correo);
    expect(registro.join('\n')).toContain('Cancelamos tu clase de hoy');
    // Para el sistema, el correo «salió»: nadie se entera de que no le llegó.
    expect((await delTipo('clase_cancelada'))[0].emailResult).toBe('enviado');
  });

  // Arreglado el 2026-12-05: `EMAIL_PROVIDER=Resend` (con mayúscula), `resend ` (con un espacio) o cualquier otro valor
  // que no fuera `resend` caía, sin decir nada, en el proveedor de consola, también en producción: ningún correo de
  // aviso salía (ni los códigos para entrar), todos quedaban «enviado» y el registro se llenaba con el correo de cada
  // alumna. Ahora `driverFromEnv` lanza con un valor desconocido, como `PUBLISH_PROVIDER`, y `checkEnv` no deja arrancar.
  it('en producción, un `EMAIL_PROVIDER` mal escrito no deja arrancar (antes mandaba los correos al registro)', () => {
    for (const malo of ['Resend', 'resend ', 'consola']) {
      expect(() => driverFromEnv({ ...PROD, EMAIL_PROVIDER: malo })).toThrow(`EMAIL_PROVIDER no válido: "${malo}"`);
    }
  });

  it('una vuelta en la que todo falla (el correo, el celular) no deja en el registro su nombre, su correo, su aparato ni el texto del aviso, por ningún nivel', async () => {
    const niveles = (['error', 'warn', 'log', 'info'] as const).map((n) => vi.spyOn(console, n).mockImplementation(() => undefined));
    await conAparato(sofia, 'https://web.push.apple.com/aparato-de-sofia');
    const { email, name } = (await db.select().from(student).where(eq(student.id, sofia)))[0];
    const cls = await makeClass(db, studio, LUN, '18:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, T0900);
    await cancelClass(db, SISTEMA, { classId: cls }, at(LUN, '12:00'));
    await entregar(seg(at(LUN, '12:00'), 2), {
      sendEmail: async (m) => {
        throw Object.assign(new Error(`Resend respondió 422: {"to":"${m.to}","subject":"${m.subject}"}`), { to: m.to });
      },
      push: async (to) => {
        throw new Error(`socket hang up ${to.endpoint} ${to.p256dh} para ${name}`);
      },
    });
    const dicho = niveles.flatMap((n) => n.mock.calls.flat()).map((x) => (x instanceof Error ? `${x.name} ${x.message} ${x.stack}` : String(x))).join('\n');
    for (const n of niveles) n.mockRestore();
    expect((await delTipo('clase_cancelada'))[0]).toMatchObject({ emailResult: 'fallo', pushResult: 'fallo' });
    expect(dicho).not.toBe('');
    for (const dato of [email, name, 'aparato-de-sofia', 'B'.repeat(20), 'El estudio canceló tu clase', 'Gaby', sofia]) expect(dicho).not.toContain(dato);
  });
});

describe('servidor: el texto de los avisos', () => {
  it('cómo se llega: un lugar que se libera a las 12:45 se aparta hasta la 1:15 PM, y el aviso dice la hora', async () => {
    await conOferta(at(LUN, '12:45'));
    const [aviso] = await delTipo('lugar_liberado');
    expect(aviso.body).toContain('1:15 PM para tomarlo.');
  });

  // Arreglado el 2026-12-05: decía «Tienes hasta las 1:15 PM para tomarlo.». Va en el aviso del celular, en el correo
  // de respaldo y en la campana. Ahora `notices.ts` usa `laOLas` (`src/lib/booking/time.ts`), la misma de «a la 1:00 PM»
  // del aviso de la clase cancelada tarde y de las pantallas. Pasaba con cualquier lugar que se liberara entre las 12:30
  // y la 1:29 PM con la regla de 30 min.
  it('«Se liberó tu lugar» dice «hasta la 1:15 PM», no «hasta las 1:15 PM»', async () => {
    await conOferta(at(LUN, '12:45'));
    const [aviso] = await delTipo('lugar_liberado');
    expect(aviso.body).toContain('Tienes hasta la 1:15 PM para tomarlo.');
  });

  it('a las demás horas, «hasta las»: 12:59 PM y 2:00 PM', () => {
    const c = { when: 'Lun 23 nov · 6:00 PM', time: '6:00 PM', coach: 'Gaby' };
    const cuerpo = (hora: string) => notices.lugarLiberado(randomUUID(), randomUUID(), c, at(LUN, hora), at(LUN, '12:00')).body;
    expect(cuerpo('12:59')).toContain('Tienes hasta las 12:59 PM para tomarlo.');
    expect(cuerpo('14:00')).toContain('Tienes hasta las 2:00 PM para tomarlo.');
  });

  it('de madrugada también: «hasta la 1:15 AM», y «hasta las 12:30 AM» y «hasta las 2:00 AM»', () => {
    const c = { when: 'Lun 23 nov · 6:00 PM', time: '6:00 PM', coach: 'Gaby' };
    const cuerpo = (hora: string) => notices.lugarLiberado(randomUUID(), randomUUID(), c, at(LUN, hora), at(LUN, '00:00')).body;
    expect(cuerpo('01:15')).toContain('Tienes hasta la 1:15 AM para tomarlo.');
    expect(cuerpo('00:30')).toContain('Tienes hasta las 12:30 AM para tomarlo.');
    expect(cuerpo('02:00')).toContain('Tienes hasta las 2:00 AM para tomarlo.');
  });
});

/*
 * ---------------------------------------------------------------------------------------------------------------
 * LAS PANTALLAS: la bandeja y la campana
 * ---------------------------------------------------------------------------------------------------------------
 */

describe('la bandeja: qué queda visto', () => {
  it('con el corte en dos avisos que solo se distinguen en microsegundos, queda visto el que no cabe y sigue nuevo el que llegó en medio', async () => {
    // 49 de la 1:00 PM en adelante y tres del mismo milisegundo de las 12:00: A (.000500), B (.000100) y, después de
    // leer, C (.000900). Para JavaScript las tres fechas son iguales; para la base, C > A > B.
    await avisos(49, { desde: at(LUN, '13:00') });
    const [a, b] = await avisos(2, { desde: at(LUN, '12:00') });
    const hora = (id: string, micros: string) => db.execute(sql`update student_notification set created_at = ${`2026-11-23 17:00:00.${micros}+00`}::timestamptz where id = ${id}`);
    await hora(a, '000500');
    await hora(b, '000100');
    const vista = await abrirBandeja(db, sofia, at(LUN, '14:00'));
    expect(vista.items).toHaveLength(50);
    expect(vista.items[49].id).toBe(a);
    const [c] = await avisos(1, { desde: at(LUN, '12:00') });
    await hora(c, '000900');
    const fechas = await db.select({ t: studentNotification.createdAt }).from(studentNotification).where(inArray(studentNotification.id, [a, b, c]));
    expect(new Set(fechas.map((f) => f.t.getTime())).size).toBe(1);

    await marcarVistos(db, sofia, vista, at(LUN, '14:00'));
    expect(await sinVer()).toEqual([c]);
  });

  it('abrir la bandeja llena no toca los avisos de otra alumna, aunque sean más viejos que su corte', async () => {
    const ana = await makeStudent(db, 'Ana');
    await avisos(55, { desde: at(LUN, '08:00') });
    const deAna = await avisos(3, { de: ana, desde: at('2026-11-20', '08:00') });
    const r = await acciones.abrirAvisosAction({ marcar: true });
    expect(r.ok && r.data.items.every((i) => i.title.startsWith('Aviso'))).toBe(true);
    expect(await sinVer()).toEqual([]);
    expect((await sinVer(ana)).sort()).toEqual([...deAna].sort());
  });

  it('lo que la bandeja le manda al navegador es solo lo que pinta: sin la clave interna, sin de quién es y sin cómo salió el envío', async () => {
    await conOferta();
    const r = await acciones.abrirAvisosAction({});
    expect(r.ok && r.data.items.map((i) => Object.keys(i).sort().join(' '))).toEqual(['body createdAt href id kind ofertaHasta read title']);
  });

  // DUDA: abrir la bandeja marca en el servidor antes de saber si la lista llegó a pintarse. Si la respuesta se pierde
  // (sin red a la mitad) y ella toca «Reintentar», o si cierra el panel de la campana antes de que conteste y lo vuelve
  // a abrir, sus avisos ya salen bajo «Ya los viste», sin punto: nunca los vio como «Nuevos». El caso «cerrar el panel
  // antes de la respuesta», más abajo, enseña cómo queda. Arreglarlo pide que el navegador confirme lo que pintó.
  it.todo('DUDA: si la bandeja no llegó a pintarse (se perdió la respuesta o cerró antes), ¿sus avisos deben seguir como «Nuevos»?');
});

describe('la bandeja: «Se liberó tu lugar» y los minutos que le quedan', () => {
  const laOferta = (items: BandejaItem[]) => items.find((i) => i.kind === 'lugar_liberado') as BandejaItem;

  it('cuenta hasta la hora del servidor, al segundo, y se apaga en el instante en que vence aunque el reloj no haya pasado', async () => {
    await conOferta();
    const a = (hora: Date) => abrirBandeja(db, sofia, hora).then((v) => quedaParaTomarlo(laOferta(v.items).ofertaHasta, hora)?.reloj ?? null);
    expect(await a(at(LUN, '10:03'))).toBe('27:00');
    expect(await a(seg(at(LUN, '10:29'), 1))).toBe('0:59');
    expect(await a(new Date(at(LUN, '10:30').getTime() - 1))).toBe('0:01');
    expect(await a(at(LUN, '10:30'))).toBeNull();
    // Lo que dice el aviso es la misma hora que cuenta la bandeja.
    expect((await delTipo('lugar_liberado'))[0].body).toContain('Tienes hasta las 10:30 AM para tomarlo.');
  });

  it('si dice «No lo quiero» o toma el lugar por otro lado, la bandeja deja de contar', async () => {
    const { entryId } = await conOferta();
    expect(laOferta((await abrirBandeja(db, sofia, at(LUN, '10:05'))).items).ofertaHasta).toEqual(at(LUN, '10:30'));
    await leaveWaitlist(db, alumna(sofia), { studentId: sofia, entryId }, at(LUN, '10:06'));
    expect(laOferta((await abrirBandeja(db, sofia, at(LUN, '10:07'))).items).ofertaHasta).toBeNull();
  });

  it('cerca de la clase la oferta termina cuando empieza la clase: el aviso y la bandeja dicen esa hora', async () => {
    // Por turnos hasta 10 minutos antes; el lugar se libera 20 minutos antes de la clase de las 6:00 PM.
    await reglas({ esperaDejaDeOfrecerMinutos: 10, cancelarHoras: 0 });
    await conOferta(at(LUN, '17:40'));
    const vista = await abrirBandeja(db, sofia, at(LUN, '17:41'));
    expect(laOferta(vista.items).ofertaHasta).toEqual(at(LUN, '18:00'));
    expect(laOferta(vista.items).body).toContain('Tienes hasta las 6:00 PM para tomarlo.');
    expect(quedaParaTomarlo(laOferta(vista.items).ofertaHasta, at(LUN, '17:41'))?.voz).toBe('Te quedan 19 minutos para tomarlo');
  });

  it('con la regla más larga (240 min) la cuenta sigue hasta el final; una oferta de 24 horas o más no se puede guardar (la bandeja no la contaría)', async () => {
    await reglas({ esperaMinutosOferta: 240 });
    await conOferta();
    const vista = await abrirBandeja(db, sofia, at(LUN, '13:59'));
    expect(laOferta(vista.items).ofertaHasta).toEqual(at(LUN, '14:00'));
    // `abrirBandeja` no consulta las ofertas de avisos de más de 24 h (`src/lib/avisos/bandeja.ts:76`): solo vale
    // mientras la regla no pueda pasar de ahí. Si alguien sube el tope de `esperaMinutosOferta`, este caso avisa.
    expect(bookingRulesSchema.safeParse({ esperaMinutosOferta: 241 }).success).toBe(false);
    expect(bookingRulesSchema.shape.esperaMinutosOferta.safeParse(24 * 60).success).toBe(false);
  });

  // Deuda aceptada: la cuenta usa el reloj del aparato. Estos dos casos cuidan que, con ese reloj mal, mande el servidor.
  it('con el reloj del aparato 5 minutos atrasado, la bandeja sigue contando una oferta vencida, pero el servidor ya no deja tomarla', async () => {
    const { entryId } = await conOferta();
    const hasta = laOferta((await abrirBandeja(db, sofia, at(LUN, '10:20'))).items).ofertaHasta;
    // Son las 10:31 de verdad; su celular dice 10:26.
    expect(quedaParaTomarlo(hasta, at(LUN, '10:26'))?.reloj).toBe('4:00');
    expect(await acceptOffer(db, alumna(sofia), { studentId: sofia, entryId }, at(LUN, '10:31'))).toEqual({ ok: false, reason: 'se_acabo_el_tiempo' });
  });

  it('con el reloj del aparato 15 minutos adelantado, la bandeja ya no cuenta ni ofrece «Tomar mi lugar», pero el lugar todavía es suyo', async () => {
    const { entryId } = await conOferta();
    const hasta = laOferta((await abrirBandeja(db, sofia, at(LUN, '10:20'))).items).ofertaHasta;
    // Son las 10:20 de verdad; su celular dice 10:35. El texto del aviso sí dice «hasta las 10:30 AM».
    expect(quedaParaTomarlo(hasta, at(LUN, '10:35'))).toBeNull();
    expect(await acceptOffer(db, alumna(sofia), { studentId: sofia, entryId }, at(LUN, '10:20'))).toMatchObject({ ok: true });
  });

  // Resuelta con D-63: la bandeja lleva el mismo reloj que la ventana, así que con 100 minutos o más va en horas (G25).
  it('con ofertas de más de una hora, la cuenta va como en la ventana: «3 h 7 min», no «187 min»', async () => {
    await reglas({ esperaMinutosOferta: 240 });
    await conOferta();
    const vista = await abrirBandeja(db, sofia, at(LUN, '10:53'));
    expect(quedaParaTomarlo(laOferta(vista.items).ofertaHasta, at(LUN, '10:53'))).toEqual({ reloj: '3 h 7 min', voz: 'Te quedan 3 horas 7 minutos para tomarlo' });
  });
});

describe('la bandeja: cuándo llegó', () => {
  it('los bordes: 59 s es «Ahora», una hora justa es «Hace 1 h», y el día es el de Cancún, no el de UTC', () => {
    const t = at(LUN, '19:30'); // 00:30 del martes en UTC
    expect(cuandoLlego(seg(t, -59), t)).toBe('Ahora');
    expect(cuandoLlego(seg(t, -60), t)).toBe('Hace 1 min');
    expect(cuandoLlego(seg(t, -3599), t)).toBe('Hace 59 min');
    expect(cuandoLlego(seg(t, -3600), t)).toBe('Hace 1 h');
    // 6:50 PM del lunes (23:50 UTC) visto a las 7:30 PM (00:30 UTC del martes): mismo día de Cancún.
    expect(cuandoLlego(at(LUN, '18:50'), t)).toBe('Hace 40 min');
    expect(cuandoLlego(at(LUN, '00:00'), at(LUN, '23:59'))).toBe('Hace 23 h');
    expect(cuandoLlego(at('2026-11-22', '23:59'), at(LUN, '23:59'))).toBe('Ayer');
    // Seis días atrás, el día de la semana; siete, la fecha (así «Lun 16» nunca se confunde con hoy lunes).
    expect(cuandoLlego(at('2026-11-17', '23:59'), at(LUN, '00:01'))).toBe('Mar 17');
    expect(cuandoLlego(at('2026-11-16', '23:59'), at(LUN, '00:01'))).toBe('16 nov');
  });

  it('cómo se llega: la hora del aviso es la del servidor y «ahora» es la del aparato; con el aparato atrasado en el mismo día dice «Ahora»', () => {
    // El aviso entró a las 10:00:20 del servidor; el reloj del celular va 30 segundos atrás.
    expect(cuandoLlego(seg(at(LUN, '10:00'), 20), seg(at(LUN, '10:00'), -10))).toBe('Ahora');
    // Con el aparato 10 minutos atrás, igual.
    expect(cuandoLlego(at(LUN, '10:00'), at(LUN, '09:50'))).toBe('Ahora');
  });

  // FALLA: «Tu paquete vence» entra a la medianoche (lectura 3 del plan) y el celular va unos segundos atrás: para el
  // aparato el aviso es «de mañana», los días salen en −1 y `cuandoLlego` cae en la rama del día de la semana
  // (`src/lib/avisos/bandeja-vista.ts:10-13`): un aviso recién llegado dice «Mar 24». Lo mismo con cualquier aparato
  // con la fecha atrasada. Debería decir «Ahora» siempre que el aviso sea «del futuro» para el aparato.
  it.fails('FALLA: un aviso de la medianoche, visto en un aparato unos segundos atrasado, dice «Ahora» y no «Mar 24»', () => {
    expect(cuandoLlego(seg(at('2026-11-24', '00:00'), 5), seg(at('2026-11-24', '00:00'), -10))).toBe('Ahora');
  });

  // DUDA: el dibujo dice «Hace 5 h» para lo del mismo día y «Ayer» para lo del día anterior. A las 12:01 AM, un aviso
  // de las 11:58 PM (hace 3 minutos) dice «Ayer». Con las clases de 8 a 10 AM y de 6 a 8 PM casi no pasa; sí con «Tu
  // paquete vence», que entra a la medianoche, vista al otro lado.
  it.todo('DUDA: un aviso de hace 3 minutos, al cruzar la medianoche, ¿dice «Ayer» o «Hace 3 min»?');

  // DUDA: la bandeja no borra avisos viejos (plan, «No entra»). Uno del 23 de noviembre del año pasado dice «23 nov»,
  // igual que uno de hace una semana. Hoy nadie tiene avisos de un año; dentro de un año, sí.
  it.todo('DUDA: un aviso de hace más de un año, ¿lleva el año («23 nov 2025»)?');
});

/*
 * El número de la campana. Copia de `AvisosProvider` (`src/components/alumna/avisos/avisos-contexto.tsx:16-81`), de lo
 * que `Bandeja` le hace al número (`bandeja.tsx:52-86`) y de `CampanaPc` (`campana.tsx:83-88` y `:124-128`). Cada
 * pestaña manda sus acciones de servidor en fila, una tras otra (así las manda Next). Las acciones son las de verdad.
 */
class Pestana {
  /** El número de la campana cerrada (`unread` del contexto) y el del ícono de la app (`setBadge`). */
  n: number;
  icono: number | null = null;
  lecturas = 0;
  montado = true;
  private visto: number;
  private enCurso = false;
  private otraVez = false;
  private ultimaAlVolver = 0;
  private fila: Promise<unknown> = Promise.resolve();

  constructor(unread: number) {
    this.n = unread;
    this.visto = unread;
  }

  private poner<T>(fn: () => Promise<T>): Promise<T> {
    const p = this.fila.then(fn, fn);
    this.fila = p.catch(() => undefined);
    return p;
  }

  /** El layout se vuelve a pintar con el número del servidor (`avisos-contexto.tsx:20-23`). */
  layout(unread: number) {
    if (this.visto !== unread) {
      this.visto = unread;
      this.n = unread;
    }
  }

  /** `pedir` (`avisos-contexto.tsx:43-63`). */
  private pedir() {
    if (this.enCurso) {
      this.otraVez = true;
      return;
    }
    this.enCurso = true;
    this.lecturas++;
    void this.poner(() => acciones.avisosNuevosAction())
      .then((r) => {
        if (!this.montado || !r.ok) return;
        this.n = r.data;
        this.icono = r.data;
      })
      .catch(() => undefined)
      .finally(() => {
        this.enCurso = false;
        if (this.otraVez && this.montado) {
          this.otraVez = false;
          this.pedir();
        }
      });
  }

  cambiaDePagina() {
    this.pedir();
  }

  /** `alVolver` (`avisos-contexto.tsx:70-74`): como mucho una lectura cada 30 s. `ahora`: el reloj del aparato, en ms. */
  vuelve(ahora: number) {
    if (ahora - this.ultimaAlVolver < 30_000) return;
    this.ultimaAlVolver = ahora;
    this.pedir();
  }

  /**
   * Una bandeja con `marcar` (la página de avisos o el panel de la campana). Lo que dice su título arranca con el número
   * de la campana y toma el de la respuesta (`campana.tsx:127`, `avisos-pagina.tsx:29`). `cerrar`: se desmonta.
   */
  abre() {
    const panel = { vivo: true, estado: 'cargando' as 'cargando' | 'lista' | 'error' | 'sin-sesion', nuevos: this.n, items: [] as BandejaItem[] };
    const respuesta = this.poner(() => acciones.abrirAvisosAction({ marcar: true })).then((r) => {
      if (r.ok) {
        this.n = 0;
        this.icono = 0;
      }
      if (!panel.vivo) return;
      if (!r.ok) {
        panel.nuevos = 0;
        panel.estado = r.message === SESSION_CLOSED ? 'sin-sesion' : 'error';
        return;
      }
      panel.estado = 'lista';
      panel.items = r.data.items;
      panel.nuevos = r.data.nuevos;
    });
    return {
      panel,
      respuesta,
      cerrar: () => {
        panel.vivo = false;
      },
    };
  }

  /** Espera a que no quede ninguna acción en camino. */
  async quieta() {
    let antes: Promise<unknown>;
    do {
      antes = this.fila;
      await antes;
      await new Promise((r) => setTimeout(r, 0));
    } while (antes !== this.fila || this.enCurso);
  }
}

/** El nombre de la campana para el lector de pantalla (`campana.tsx:21`). */
const nombreCampana = (n: number) => (n ? `Tus avisos, ${cuantosNuevos(n)}` : 'Tus avisos');

describe('el número de la campana', () => {
  it('singular y plural en lo que dice la campana, la página y la oferta', () => {
    expect(nombreCampana(0)).toBe('Tus avisos');
    expect(nombreCampana(1)).toBe('Tus avisos, 1 nuevo');
    expect(nombreCampana(21)).toBe('Tus avisos, 21 nuevos');
    expect(quedaParaTomarlo(new Date(60_000), new Date(0))?.voz).toBe('Te queda 1 minuto para tomarlo');
    expect(quedaParaTomarlo(new Date(60_001), new Date(0))?.voz).toBe('Te quedan 2 minutos para tomarlo');
    expect(cuandoLlego(at(LUN, '09:00'), at(LUN, '10:59'))).toBe('Hace 1 h');
  });

  it('dos pestañas: al abrir la bandeja en una, la otra baja a 0 cuando vuelve a ella o cambia de página', async () => {
    await avisos(3);
    const a = new Pestana(3);
    const b = new Pestana(3);
    const c = new Pestana(3);
    await a.abre().respuesta;
    expect([a.n, a.icono]).toEqual([0, 0]);
    // Las otras no se enteran solas.
    expect([b.n, c.n]).toEqual([3, 3]);
    b.vuelve(1_000_000);
    c.cambiaDePagina();
    await Promise.all([b.quieta(), c.quieta()]);
    expect([b.n, c.n]).toEqual([0, 0]);
  });

  // Va y viene entre dos pestañas de LÜMA en la computadora: vuelve a B (lee: 3), pasa a A, abre la campana (quedan
  // vistos) y regresa a B antes de 30 segundos.
  async function idaYVuelta(regresaALos: number) {
    await avisos(3);
    const a = new Pestana(3);
    const b = new Pestana(3);
    b.vuelve(1_000_000);
    await b.quieta();
    await a.abre().respuesta;
    b.vuelve(1_000_000 + regresaALos);
    await b.quieta();
    return b;
  }

  it('cómo se llega: si regresa a la otra pestaña pasados 30 s, el número ya es 0', async () => {
    const b = await idaYVuelta(31_000);
    expect(b.lecturas).toBe(2);
    expect(b.n).toBe(0);
  });

  // FALLA: la lectura «al volver» se salta si hubo otra hace menos de 30 s (`avisos-contexto.tsx:71`), así que la
  // pestaña B sigue con el punto y «Tus avisos, 3 nuevos» aunque ya los vio en la A; al abrir ahí la campana, el panel
  // dice «3 nuevos» un instante y luego «Ya los viste». Se corrige solo al cambiar de página o al volver pasados los
  // 30 s. Arreglo: avisar entre pestañas (`BroadcastChannel` o el evento `storage`) cuando una deja todo visto.
  it.fails('FALLA: si regresa a la otra pestaña antes de 30 s, la campana ya no dice «3 nuevos»', async () => {
    const b = await idaYVuelta(20_000);
    expect(b.n).toBe(0);
  });

  it('cerrar el panel antes de la respuesta: el número baja igual y ya quedaron vistos sin haberse pintado', async () => {
    await avisos(3);
    const t = new Pestana(3);
    const { panel, respuesta, cerrar } = t.abre();
    cerrar();
    await respuesta;
    expect([t.n, t.icono]).toEqual([0, 0]);
    expect(panel.estado).toBe('cargando'); // nunca llegó a pintar la lista
    expect(await unreadCount(db, sofia)).toBe(0);
    // Al volver a abrirlo ya no hay «Nuevos» (la duda está arriba, en «qué queda visto»).
    const otra = t.abre();
    await otra.respuesta;
    expect(otra.panel.nuevos).toBe(0);
    expect(otra.panel.items.every((i) => i.read)).toBe(true);
  });

  it('navegar rápido: cuatro cambios de página con una lectura en camino dan dos lecturas, y el número final es el del servidor', async () => {
    await avisos(3);
    const t = new Pestana(3);
    for (let i = 0; i < 4; i++) t.cambiaDePagina();
    await avisos(1, { desde: at(LUN, '12:00') }); // llega uno mientras navega
    await t.quieta();
    expect(t.lecturas).toBe(2);
    expect(t.n).toBe(4);
    expect(t.icono).toBe(4);
  });

  it('un aviso que llega con la bandeja ya abierta no se marca: prende el punto al volver y sale como nuevo al abrir otra vez', async () => {
    await avisos(3);
    const t = new Pestana(3);
    const primera = t.abre();
    await primera.respuesta;
    expect(primera.panel.nuevos).toBe(3);
    const [nuevo] = await avisos(1, { desde: at(LUN, '12:00') });
    t.vuelve(1_000_000);
    await t.quieta();
    expect(t.n).toBe(1);
    const segunda = t.abre();
    await segunda.respuesta;
    expect(segunda.panel.items.filter((i) => !i.read).map((i) => i.id)).toEqual([nuevo]);
    expect(await sinVer()).toEqual([]);
  });

  it('sesión cerrada en otra pestaña: el número no cambia, la bandeja dice que entre y nada queda visto', async () => {
    await avisos(3);
    const t = new Pestana(3);
    state.alumna = null;
    t.cambiaDePagina();
    t.vuelve(1_000_000);
    await t.quieta();
    expect(t.n).toBe(3);
    expect(t.icono).toBeNull();
    const { panel, respuesta } = t.abre();
    await respuesta;
    expect(panel).toMatchObject({ estado: 'sin-sesion', nuevos: 0, items: [] });
    expect(t.n).toBe(3);
    expect(await sinVer()).toHaveLength(3);
  });

  it('sin sesión y con otra alumna en la base, ninguna acción de avisos lee ni cambia nada', async () => {
    const ana = await makeStudent(db, 'Ana');
    await avisos(2, { de: ana });
    state.alumna = null;
    const cerrada = { ok: false, message: SESSION_CLOSED };
    expect(await acciones.abrirAvisosAction({ marcar: true })).toEqual(cerrada);
    expect(await acciones.avisosNuevosAction()).toEqual(cerrada);
    expect(await acciones.markAllNoticesReadAction()).toEqual(cerrada);
    expect(await acciones.savePrefsAction({ email: false })).toEqual(cerrada);
    expect(await sinVer(ana)).toHaveLength(2);
  });

  it('`/avisos` en computadora, la página y la campana a la vez: la página enseña los nuevos, el panel ya no, y lo que llega después lo enseña y lo marca el panel', async () => {
    await avisos(3);
    const t = new Pestana(3);
    // La página pide su bandeja al montarse y ella toca la campana antes de que conteste: dos peticiones en fila.
    const pagina = t.abre();
    const campana = t.abre();
    await Promise.all([pagina.respuesta, campana.respuesta]);
    expect(pagina.panel.nuevos).toBe(3);
    expect(pagina.panel.items.filter((i) => !i.read)).toHaveLength(3);
    // Deuda aceptada: el panel dice «Ya los viste» mientras la página sigue con «Nuevos».
    expect(campana.panel.nuevos).toBe(0);
    expect(t.n).toBe(0);
    expect(await sinVer()).toEqual([]);
    campana.cerrar();

    // Llega uno con la página abierta: la página no se vuelve a pedir; el punto de la campana sí se prende al volver.
    const [nuevo] = await avisos(1, { desde: at(LUN, '12:00') });
    t.vuelve(1_000_000);
    await t.quieta();
    expect(t.n).toBe(1);
    expect(pagina.panel.items.map((i) => i.id)).not.toContain(nuevo);
    const otraVez = t.abre();
    await otraVez.respuesta;
    expect(otraVez.panel.nuevos).toBe(1);
    expect(otraVez.panel.items.find((i) => i.id === nuevo)?.read).toBe(false);
    expect(await sinVer()).toEqual([]);
  });

  // Una alumna que nunca abre la campana junta más de 50 sin ver en un par de meses (la reserva y el recordatorio de
  // cada clase). La bandeja enseña 50.
  async function sesentaSinVer() {
    await avisos(60);
    const t = new Pestana(await unreadCount(db, sofia));
    const antes = nombreCampana(t.n);
    const { panel, respuesta } = t.abre();
    const alAbrir = panel.nuevos;
    await respuesta;
    return { t, antes, alAbrir, panel };
  }

  it('cómo se llega: con 60 sin ver, la campana dice 60, la bandeja enseña 50 y al abrirla quedan vistos los 60', async () => {
    const { t, antes, alAbrir, panel } = await sesentaSinVer();
    expect(antes).toBe('Tus avisos, 60 nuevos');
    expect(alAbrir).toBe(60);
    expect(panel.items).toHaveLength(50);
    expect(t.n).toBe(0);
    expect(await unreadCount(db, sofia)).toBe(0);
  });

  // Arreglado el 2026-12-05: el título arrancaba con el número de la campana («60 nuevos») y, al llegar la lista,
  // brincaba a «50 nuevos», porque `abrirBandeja` contaba solo los nuevos de las 50 que enseña. Ahora suma los sin ver
  // de más abajo (los mismos que `marcarVistos` deja vistos), así que dice lo mismo que `unreadCount`. Los otros 10
  // siguen quedando vistos sin haberse enseñado (eso sí está decidido).
  it('con más de 50 sin ver, la bandeja dice el mismo número que anunció la campana', async () => {
    const { alAbrir, panel } = await sesentaSinVer();
    expect(panel.nuevos).toBe(alAbrir);
  });
});
