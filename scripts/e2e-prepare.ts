import './_env';
import { randomUUID } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { and, asc, desc, eq, gte, lte } from 'drizzle-orm';
import sharp from 'sharp';

const URL = 'pglite:./.pglite-e2e';
const PASSWORD = 'prueba-e2e-123';
const PHOTO_DIR = '.fotos-e2e';
const FIXTURES = 'tests/e2e/fixtures';

async function main() {
  // El `db` es perezoso: se crea con la primera consulta, así que basta fijar la variable antes.
  process.env.DATABASE_URL = URL;
  rmSync('.pglite-e2e', { recursive: true, force: true });
  // Las fotos de la base anterior ya no le sirven a nadie. playwright.config fija la misma carpeta.
  process.env.PHOTO_DIR = PHOTO_DIR;
  rmSync(PHOTO_DIR, { recursive: true, force: true });

  const { closeDb, db } = await import('../src/db');
  const { runMigrations } = await import('../src/db/migrate');
  const { account, student, teamMember, user } = await import('../src/db/schema');
  const { insertMember } = await import('../src/lib/accounts/service');
  const { getRoleTemplate, syncCatalog } = await import('../src/lib/permissions/service');
  const { auth } = await import('../src/lib/auth');
  const { TERMS_VERSION } = await import('../src/lib/alumna/legal');
  const { notifyUsers } = await import('../src/lib/notifications/service');
  const { seedContent } = await import('../src/lib/content/seed');
  const { storePhoto } = await import('../src/lib/photos/service');
  const { diskStorage } = await import('../src/lib/photos/storage');
  const { refreshStartupPublication } = await import('../src/lib/publish/startup');

  try {
    await runMigrations(db, URL);
    await syncCatalog(db);
    await seedContent(db);
    const hash = await (await auth.$context).password.hash(PASSWORD);
    let coachId: string | null = null;
    for (const [name, email, role] of [
      ['Ximena', 'ximena@prueba.mx', 'duena'],
      ['Coach Prueba', 'coach@prueba.mx', 'coach'],
    ] as const) {
      const id = await insertMember(db, { name, email, role, permissions: await getRoleTemplate(db, role) }, null);
      await db.transaction(async (tx) => {
        await tx.insert(account).values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password: hash });
        await tx.update(user).set({ emailVerified: true, updatedAt: new Date() }).where(eq(user.id, id));
      });
      // Dos avisos para la coach: los usa la prueba de la campanita (avisos.spec.ts).
      if (role === 'coach') {
        coachId = id;
        await notifyUsers(db, [id], { message: 'Tu foto ya está en la web.', href: '/panel' });
        await notifyUsers(db, [id], { message: 'Revisa tu horario de la semana.', href: '/panel/avisos' });
      }
    }

    // Una cuenta solo para Mi cuenta (cuenta.spec.ts): cambia su contraseña y cierra sus sesiones, así que
    // no puede ser la de la dueña ni la de la coach, que usan las demás pruebas.
    const selfId = await insertMember(db, { name: 'Cuenta Prueba', email: 'cuenta@prueba.mx', role: 'coach', permissions: await getRoleTemplate(db, 'coach') }, null);
    await db.transaction(async (tx) => {
      await tx.insert(account).values({ id: randomUUID(), accountId: selfId, providerId: 'credential', userId: selfId, password: hash });
      await tx.update(user).set({ emailVerified: true, updatedAt: new Date() }).where(eq(user.id, selfId));
    });

    // La coach de prueba es la ficha de Gaby (así puede proponer cambios), con una foto que ya está en la página.
    const gabyPhoto = await storePhoto(db, diskStorage(), await solid(900, 1200, '#9c5449'), 'equipo', 'center', null);
    await db.update(teamMember).set({ userId: coachId, photoId: gabyPhoto.id }).where(eq(teamMember.name, 'Gaby'));
    // La foto de Gaby es "la que ya está en la página": la publicación de arranque la incluye.
    await refreshStartupPublication(db);

    // La app de las alumnas. Sofía ya terminó la primera vez (sus datos y Conócete): con ella entra alumna.setup.ts.
    // Carla también: es solo para la prueba de cerrar sesión (cuenta.alumna.ts), que deja su sesión sin valor.
    const datos = { emailVerified: true, phone: '+52 998 214 5530', birthDate: '1995-03-14', termsAcceptedAt: new Date(), termsVersion: TERMS_VERSION, memberSince: '2026-08-03', healthAskedAt: new Date() };
    await db.insert(student).values([
      { id: randomUUID(), name: 'Sofía', lastName: 'Martínez', email: 'sofia@prueba.mx', ...datos },
      { id: randomUUID(), name: 'Carla', lastName: 'Rivas', email: 'carla@prueba.mx', ...datos },
    ]);

    // El 2c: el horario real con sus clases (de hoy a 14 días), un paquete para Sofía y las alumnas de las pruebas de reservar.
    const { seedBooking } = await import('../src/lib/booking/seed');
    const { generateSessions } = await import('../src/lib/booking/clock');
    const { grantPackage } = await import('../src/lib/booking/packages');
    const { book } = await import('../src/lib/booking/book');
    const { addDays, studioDate } = await import('../src/lib/booking/time');
    const { classSession, creditMovement } = await import('../src/db/schema');
    const ahora = new Date();
    const hoy = studioDate(ahora);
    const sistema = { kind: 'sistema' } as const;
    await seedBooking(db);
    await generateSessions(db, ahora);
    const [sofia] = await db.select({ id: student.id }).from(student).where(eq(student.email, 'sofia@prueba.mx'));
    const paqueteSofia = await grantPackage(db, sistema, { studentId: sofia.id, typeKey: '12' }, ahora);
    // Tres ajustes que suman y restan una clase (su saldo no cambia): con la alta y su reserva son ocho movimientos, más de
    // cinco, así «Ver movimientos» siempre trae «Ver los 8 movimientos» y paquetes.alumna.ts prueba la lista completa sola.
    for (const delta of [1, -1, 1, -1, 1, -1]) {
      await db.insert(creditMovement).values({ packageId: paqueteSofia, studentId: sofia.id, delta, reason: 'ajuste', actorKind: 'sistema', note: 'Prueba: un ajuste que no cambia su saldo' });
    }
    // Sofía ya tiene una reserva (la última clase de la semana): así tiene «Tu próxima clase» y sus reservas no son la primera.
    const [ultima] = await db.select({ id: classSession.id }).from(classSession).where(lte(classSession.localDate, addDays(hoy, 6))).orderBy(desc(classSession.startsAt)).limit(1);
    await book(db, { kind: 'alumna', id: sofia.id }, { studentId: sofia.id, classId: ultima.id }, ahora);
    const otra = (email: string, name: string) => ({ id: randomUUID(), name, lastName: 'Prueba', email, ...datos });
    for (const ancho of ['cel', 'compu']) {
      // Su correo no es nueva-…: ese lo usa la cuenta nueva de entrar.alumna.ts (2b), que tiene que no existir.
      const nueva = otra(`primera-${ancho}@prueba.mx`, 'Nueva');
      const lucia = otra(`sinclases-${ancho}@prueba.mx`, 'Lucía');
      await db.insert(student).values([nueva, lucia]);
      // Nueva: un paquete y ninguna reserva. Su primera reserva pregunta por los recordatorios.
      await grantPackage(db, sistema, { studentId: nueva.id, typeKey: '12' }, ahora);
      // Lucía tiene su paquete terminado a propósito: es de sin-clases.alumna.ts (y de las capturas del 2c), que miran el aviso.
      const paqueteLucia = await grantPackage(db, sistema, { studentId: lucia.id, typeKey: '8' }, ahora);
      await db.insert(creditMovement).values({ packageId: paqueteLucia, studentId: lucia.id, delta: -8, reason: 'ajuste', actorKind: 'sistema', note: 'Prueba: sus 8 clases ya tomadas' });
    }
    // Paula (solo computadora): su paquete de 8 venció hace 10 días con 5 clases sin usar. Es de sin-clases.alumna.ts,
    // que mira «Tu paquete venció.» sin palomitas (`fin2c`, «suave», tarea 26).
    const paula = otra('vencida-compu@prueba.mx', 'Paula');
    await db.insert(student).values(paula);
    const paquetePaula = await grantPackage(db, sistema, { studentId: paula.id, typeKey: '8', startsOn: addDays(hoy, -40) }, ahora);
    await db.insert(creditMovement).values({ packageId: paquetePaula, studentId: paula.id, delta: -3, reason: 'ajuste', actorKind: 'sistema', note: 'Prueba: 3 de sus 8 clases tomadas' });
    // Nora nunca ha tenido paquete. Sus pruebas solo miran: la comparten los dos anchos.
    await db.insert(student).values(otra('nunca@prueba.mx', 'Nora'));

    // Dos clases con un solo lugar libre (4 de 5 ocupados), para probar «Esta clase está llena.» (reservar.alumna.ts):
    // la última clase del tercer y del cuarto día con clases desde mañana, una por ancho. Se ven como «Último lugar».
    const fechas = (await db.selectDistinct({ d: classSession.localDate }).from(classSession).where(gte(classSession.localDate, addDays(hoy, 1))).orderBy(asc(classSession.localDate))).map((r) => r.d);
    const relleno = Array.from({ length: 4 }, (_, i) => otra(`relleno${i + 1}@prueba.mx`, 'Relleno'));
    await db.insert(student).values(relleno);
    for (const r of relleno) await grantPackage(db, sistema, { studentId: r.id, typeKey: '12' }, ahora);
    for (const fecha of [fechas[2], fechas[3]]) {
      const [clase] = await db.select({ id: classSession.id }).from(classSession).where(eq(classSession.localDate, fecha)).orderBy(desc(classSession.startsAt)).limit(1);
      for (const r of relleno) await book(db, { kind: 'alumna', id: r.id }, { studentId: r.id, classId: clase.id }, ahora);
    }

    // El 2d (tareas 12 y 17): cada prueba de navegador que cambia algo tiene su alumna por ancho; las que solo miran se
    // comparten. `fechas` (de mañana en adelante, con clases): de la 0 a la 3 son del 2c; el 2d usa de la 4 en adelante.
    // Las pruebas leen ids, fechas y textos de tests/e2e/fixtures/datos-2d.json. Va en su propio bloque (con su import)
    // para chocar lo menos posible con las otras ramas del 2 al unir.
    {
      const { writeFileSync } = await import('node:fs');
      const alumnaDe = (id: string) => ({ kind: 'alumna', id }) as const;
      const nueva2d = async (email: string, name: string) => {
        const a = otra(email, name);
        await db.insert(student).values(a);
        return a.id;
      };
      const coaches2d = await db.select({ id: teamMember.id }).from(teamMember).orderBy(asc(teamMember.name)).limit(2);
      const delDia = async (fecha: string, cual: 'primera' | 'ultima') => {
        const [c] = await db
          .select({ id: classSession.id })
          .from(classSession)
          .where(eq(classSession.localDate, fecha))
          .orderBy(cual === 'primera' ? asc(classSession.startsAt) : desc(classSession.startsAt))
          .limit(1);
        return c.id;
      };
      const datos2d: Record<string, unknown> = {};

      for (const [i, ancho] of (['cel', 'compu'] as const).entries()) {
        // Mis clases (12, 13 y 17): paquete de 12 y tres clases (le quedan 9). Dos a más de 6 horas, el mismo día (la
        // 12 cambia de lugar en la última; la 13 la cancela a tiempo) y una que empieza en unas 3 horas, su próxima (la
        // 13 abre la ventana de tarde; la 17 cancela las dos que quedan).
        const mc = await nueva2d(`misclases-${ancho}@prueba.mx`, 'Mía');
        await grantPackage(db, sistema, { studentId: mc, typeKey: '12' }, ahora);
        await book(db, alumnaDe(mc), { studentId: mc, classId: await delDia(fechas[4 + i], 'primera') }, ahora);
        await book(db, alumnaDe(mc), { studentId: mc, classId: await delDia(fechas[4 + i], 'ultima') }, ahora);
        // A una hora con minutos que ninguna clase del horario usa (empiezan en punto): no choca con `class_session_start_idx`.
        const inicio = new Date(ahora.getTime() + 3 * 3_600_000);
        inicio.setUTCMinutes(i === 0 ? 17 : 47, 0, 0);
        const [cerca] = await db
          .insert(classSession)
          .values({ localDate: studioDate(inicio), startsAt: inicio, durationMinutes: 50, coachId: coaches2d[0].id })
          .returning({ id: classSession.id });
        await book(db, alumnaDe(mc), { studentId: mc, classId: cerca.id }, ahora);
      }

      // Solo para las capturas del 2d (tests/e2e/capturas-2d.alumna.ts, con CAPTURAS=1): una alumna por estado del
      // paquete, con clases en los primeros días (las de las pruebas no corren en esa misma base). Las comparten los dos anchos.
      if (process.env.CAPTURAS) {
        const { requestFreeze, resolveFreeze, liftFreeze } = await import('../src/lib/booking/freeze');
        /** La clase número `n` (desde 0) de ese día, por hora. */
        const claseN = async (fecha: string, n: number) => {
          const cs = await db.select({ id: classSession.id }).from(classSession).where(eq(classSession.localDate, fecha)).orderBy(asc(classSession.startsAt));
          return cs[Math.min(n, cs.length - 1)].id;
        };
        const cap = async (nombre: string, typeKey: string, clases: [number, number][], startsOn?: string) => {
          const id = await nueva2d(`cap2d-${nombre}@prueba.mx`, 'Sofía');
          const packageId = await grantPackage(db, sistema, { studentId: id, typeKey, startsOn }, ahora);
          for (const [d, n] of clases) await book(db, alumnaDe(id), { studentId: id, classId: await claseN(fechas[d], n) }, ahora);
          return { id, packageId };
        };
        const pausa = async (a: { id: string; packageId: string }, empieza: number) =>
          (await requestFreeze(db, alumnaDe(a.id), { studentId: a.id, packageId: a.packageId, fromDate: addDays(hoy, empieza), toDate: addDays(hoy, empieza + 4), reason: 'viaje' }, ahora)).requestId;
        await pausa(await cap('revision', '8', [[0, 0]]), 3);
        const aceptada = await cap('aceptada', '8', [[0, 0]]);
        await resolveFreeze(db, sistema, { requestId: await pausa(aceptada, 3), accept: true }, ahora);
        const enPausa = await cap('enpausa', '8', [[5, 1]]);
        await resolveFreeze(db, sistema, { requestId: await pausa(enPausa, 0), accept: true }, ahora);
        const noSePudo = await cap('nosepudo', '8', [[0, 0]]);
        await resolveFreeze(db, sistema, { requestId: await pausa(noSePudo, 3), accept: false, note: 'Esas fechas ya están muy cerca. Pide otras y con gusto.' }, ahora);
        const usada = await cap('usada', '8', [[0, 1]]);
        const rUsada = await pausa(usada, 3);
        await resolveFreeze(db, sistema, { requestId: rUsada, accept: true }, ahora);
        await liftFreeze(db, alumnaDe(usada.id), { studentId: usada.id, requestId: rUsada }, ahora);
        const fila = await cap('fila', '8', [[0, 1]]);
        await grantPackage(db, sistema, { studentId: fila.id, typeKey: '12' }, ahora);
        await cap('ilimitado', 'ilimitado', [[0, 1], [1, 1]]);
        // Vence en 2 días y le quedan 2.
        const vence = await cap('vence', '8', [[0, 2]], addDays(hoy, -28));
        await db.insert(creditMovement).values({ packageId: vence.packageId, studentId: vence.id, delta: -5, reason: 'ajuste', actorKind: 'sistema', note: 'Prueba: 5 de sus 8 clases tomadas' });
        await cap('varias', '8', [[0, 2], [1, 2], [2, 0], [3, 0], [4, 2]]);
      }

      // Las demás alumnas del 2d (tarea 17) van aquí.

      mkdirSync(FIXTURES, { recursive: true });
      writeFileSync(`${FIXTURES}/datos-2d.json`, JSON.stringify(datos2d, null, 2));
    }

    // El 2e-espera (tarea 13). Por ancho, Elena (la lista) y Olga (sus lugares liberados, que salen al abrir la app).
    // Va después del 2d y solo toma clases sin ninguna reserva todavía: las del 2c, la de Sofía, las de Mía y, con CAPTURAS,
    // las de las capturas del 2d ya tienen la suya, y llenarlas con cinco más tumbaría la preparación.
    const { joinWaitlist } = await import('../src/lib/booking/waitlist');
    const { cancelBooking } = await import('../src/lib/booking/cancel');
    const { expireOffers } = await import('../src/lib/booking/clock');
    const { booking, waitlistEntry } = await import('../src/db/schema');
    const conReserva = new Set((await db.selectDistinct({ id: booking.classId }).from(booking)).map((r) => r.id));
    const candidatas: string[] = [];
    for (const [i, fecha] of fechas.slice(0, 6).entries()) {
      const delDia = (await db.select({ id: classSession.id }).from(classSession).where(eq(classSession.localDate, fecha)).orderBy(asc(classSession.startsAt))).map((r) => r.id);
      const ultimoLugar2c = i === 2 || i === 3 ? delDia.at(-1) : undefined;
      candidatas.push(...delDia.slice(1).filter((id) => id !== ultima.id && id !== ultimoLugar2c && !conReserva.has(id)));
    }
    if (candidatas.length < 12) throw new Error(`Las pruebas de la lista de espera necesitan 12 clases y hay ${candidatas.length}.`);
    // Seis llenadoras con 16 clases: reservan varias clases del mismo día (con 12 no alcanza).
    const llenadoras = Array.from({ length: 6 }, (_, i) => otra(`lista${i + 1}@prueba.mx`, 'Lista'));
    await db.insert(student).values(llenadoras);
    for (const l of llenadoras) await grantPackage(db, sistema, { studentId: l.id, typeKey: '16' }, ahora);
    const reservar = async (classId: string, n: number) => {
      const out: { studentId: string; bookingId: string }[] = [];
      for (const l of llenadoras.slice(0, n)) {
        const b = await book(db, { kind: 'alumna', id: l.id }, { studentId: l.id, classId }, ahora);
        out.push({ studentId: l.id, bookingId: b.bookingId });
      }
      return out;
    };
    const anotar = (studentId: string, classId: string) => joinWaitlist(db, { kind: 'alumna', id: studentId }, { studentId, classId }, ahora);
    const soltarUna = (r: { studentId: string; bookingId: string }) => cancelBooking(db, { kind: 'alumna', id: r.studentId }, r, ahora);
    // Las ofertas de prueba duran 4 horas, no 30 minutos: la corrida completa puede tardar más (C5).
    const alargar = (studentId: string, classId: string) =>
      db
        .update(waitlistEntry)
        .set({ offerExpiresAt: new Date(ahora.getTime() + 4 * 60 * 60_000) })
        .where(and(eq(waitlistEntry.studentId, studentId), eq(waitlistEntry.classId, classId), eq(waitlistEntry.status, 'ofrecida')));
    const casos: Record<string, Record<string, string>> = {};
    for (const [k, ancho] of (['cel', 'compu'] as const).entries()) {
      const elena = otra(`espera-${ancho}@prueba.mx`, 'Elena');
      const olga = otra(`oferta-${ancho}@prueba.mx`, 'Olga');
      await db.insert(student).values([elena, olga]);
      await grantPackage(db, sistema, { studentId: elena.id, typeKey: '12' }, ahora);
      await grantPackage(db, sistema, { studentId: olga.id, typeKey: '12' }, ahora);
      const [llena, anotada, tiempo, libre, oferta, noLoQuiero] = candidatas.slice(k * 6, k * 6 + 6);
      // Llena: Elena se anota en la prueba.
      await reservar(llena, 5);
      // Anotada: Elena ya está en la lista.
      await reservar(anotada, 5);
      await anotar(elena.id, anotada);
      // Se acabó el tiempo: su oferta venció y el lugar pasó a la sexta, que sigue con él apartado (la clase sigue llena).
      const enTiempo = await reservar(tiempo, 5);
      const fila = await anotar(elena.id, tiempo);
      await anotar(llenadoras[5].id, tiempo);
      await soltarUna(enTiempo[0]);
      await db.update(waitlistEntry).set({ offerExpiresAt: new Date(ahora.getTime() - 60_000) }).where(eq(waitlistEntry.id, fila.entryId));
      await expireOffers(db, ahora);
      await alargar(llenadoras[5].id, tiempo);
      // Lugar libre estando anotada: tres reservas («2 lugares», no «Último lugar», que busca otra prueba del 2c) y Elena en
      // la fila, directo a la tabla (anotarse pide la clase llena). Faltan días: va por turnos.
      await reservar(libre, 3);
      await db.insert(waitlistEntry).values({ classId: libre, studentId: elena.id, createdAt: ahora, updatedAt: ahora });
      // Olga: dos lugares liberados por turnos, sola en cada lista: «No lo quiero» y «Tomar mi lugar».
      for (const classId of [oferta, noLoQuiero]) {
        const r = await reservar(classId, 5);
        await anotar(olga.id, classId);
        await soltarUna(r[0]);
        await alargar(olga.id, classId);
      }
      casos[ancho] = { llena, anotada, tiempo, libre, oferta, noLoQuiero };
    }
    mkdirSync('tests/e2e/.auth', { recursive: true });
    writeFileSync('tests/e2e/.auth/espera.json', JSON.stringify(casos));

    // Fotos para subir desde el navegador (no van a git).
    mkdirSync(FIXTURES, { recursive: true });
    await sharp(await solid(1800, 2400, '#b2665a')).toFile(`${FIXTURES}/foto-vertical.jpg`);
    await sharp(await solid(2400, 1800, '#2c2c2c')).toFile(`${FIXTURES}/foto-horizontal.jpg`);
  } finally {
    await closeDb();
  }
  console.log('Base de prueba lista.');
}

/** Una foto JPG de un solo color con una franja clara, para notar el recorte. */
async function solid(width: number, height: number, background: string) {
  const band = await sharp({ create: { width, height: Math.round(height / 5), channels: 3, background: '#f9f3e8' } }).png().toBuffer();
  return sharp({ create: { width, height, channels: 3, background } })
    .composite([{ input: band, top: Math.round(height / 3), left: 0 }])
    .jpeg()
    .toBuffer();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
