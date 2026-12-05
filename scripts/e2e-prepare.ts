import './_env';
import { randomUUID } from 'node:crypto';
import { mkdirSync, rmSync } from 'node:fs';
import { asc, desc, eq, gte, lte } from 'drizzle-orm';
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
    // El 2e-avisos (tests/e2e/avisos.alumna.ts): una alumna por prueba y por ancho, porque abrir la bandeja deja vistos sus
    // avisos. Van ya «enviados» (`deliveredAt`): el ciclo de envío del servidor de pruebas toma los que no lo tienen.
    const { studentNotification } = await import('../src/db/schema');
    for (const ancho of ['cel', 'compu']) {
      for (const uso of ['campana', 'pagina', 'elegir']) {
        const ana = otra(`avisos-${uso}-${ancho}@prueba.mx`, 'Ana');
        await db.insert(student).values(ana);
        if (uso === 'elegir') continue;
        const enviado = { deliveredAt: ahora, claimedAt: ahora };
        await db.insert(studentNotification).values([
          { studentId: ana.id, kind: 'pausa_aceptada', title: 'Aceptamos tu pausa', body: 'Tu paquete vuelve a correr el 10 dic.', href: '/paquetes', dedupeKey: `e2e:avisos:${uso}-${ancho}:1`, ...enviado },
          { studentId: ana.id, kind: 'pocas_clases', title: 'Te quedan 2 clases', body: 'Renueva cuando quieras.', href: '/paquetes', dedupeKey: `e2e:avisos:${uso}-${ancho}:2`, ...enviado },
        ]);
      }
    }

    // Solo para las capturas del 2e-avisos (tests/e2e/capturas-2e-avisos.alumna.ts, con CAPTURAS=1): con los avisos del
    // dibujo (`avisosDe` de mas-comp.js): «Se liberó tu lugar» con su oferta en pie y «El estudio canceló tu clase»
    // nuevos; tres de antes. Una alumna por ancho para la campana (`cap2e-*`, con un paquete y una clase reservada, como
    // Sofía en el dibujo), otra para Tus avisos (`cap2e-pagina-*`: abrir la bandeja los deja vistos) y una sin avisos
    // (`cap2e-ninguno-cel`, «Aquí llegan tus avisos.»).
    if (process.env.CAPTURAS) {
      const { waitlistEntry } = await import('../src/db/schema');
      const hace = (min: number) => new Date(ahora.getTime() - min * 60_000);
      const enviado = { claimedAt: ahora, deliveredAt: ahora };
      const clases = await db.select({ id: classSession.id, startsAt: classSession.startsAt }).from(classSession).where(gte(classSession.startsAt, ahora)).orderBy(asc(classSession.startsAt)).limit(8);
      // La reservada es la 2.ª; las de la oferta, de la 4.ª a la 7.ª (una por alumna).
      if (clases.length < 7) throw new Error(`Las capturas del 2e-avisos necesitan 7 clases por venir y el horario de prueba trae ${clases.length}.`);
      const sofia = async (correo: string, clave: string, oferta: string, reserva: boolean) => {
        const a = otra(correo, 'Sofía');
        await db.insert(student).values({ ...a, lastName: 'Martínez' });
        await grantPackage(db, sistema, { studentId: a.id, typeKey: '8' }, ahora);
        if (reserva) await book(db, { kind: 'alumna', id: a.id }, { studentId: a.id, classId: clases[1].id }, ahora);
        const [entry] = await db
          .insert(waitlistEntry)
          .values({ classId: oferta, studentId: a.id, status: 'ofrecida', offeredAt: hace(3), offerExpiresAt: new Date(ahora.getTime() + 27 * 60_000 + 30_000) })
          .returning({ id: waitlistEntry.id });
        const n = (k: string, kind: string, title: string, body: string, min: number, read: boolean) => ({
          studentId: a.id,
          kind,
          title,
          body,
          href: kind === 'lugar_liberado' ? `/clase/${oferta}` : '/mis-clases',
          dedupeKey: k,
          createdAt: hace(min),
          readAt: read ? ahora : null,
          ...enviado,
        });
        await db.insert(studentNotification).values([
          n(`liberado:${entry.id}:${hace(3).getTime()}`, 'lugar_liberado', 'Se liberó tu lugar', 'Hoy 7:00 PM con Valeria', 3, false),
          n(`e2e:cap2e:${clave}:cancelada`, 'clase_cancelada', 'El estudio canceló tu clase', 'Mié 2, 7:00 PM. Tu clase regresó a tu paquete', 60 * 24 + 30, false),
          n(`e2e:cap2e:${clave}:hecha`, 'reserva_hecha', 'Reservaste tu clase', 'Hoy 10:00 AM con Mary Tere · reformer 3', 60 * 24 * 2 + 30, true),
          n(`e2e:cap2e:${clave}:recordatorio`, 'recordatorio', 'Tu clase es en 3 horas', 'Sáb 28, 9:00 AM con Gaby', 60 * 24 * 2 + 90, true),
          n(`e2e:cap2e:${clave}:meta`, 'meta', 'Llegaste a 10 clases', 'La que sigue: 25', 60 * 24 * 60, true),
        ]);
      };
      for (const [i, ancho] of (['cel', 'compu'] as const).entries()) {
        await sofia(`cap2e-${ancho}@prueba.mx`, ancho, clases[3 + i].id, true);
        await sofia(`cap2e-pagina-${ancho}@prueba.mx`, `pagina-${ancho}`, clases[5 + i].id, false);
      }
      const ninguno = otra('cap2e-ninguno-cel@prueba.mx', 'Sofía');
      await db.insert(student).values({ ...ninguno, lastName: 'Martínez' });
      await grantPackage(db, sistema, { studentId: ninguno.id, typeKey: '8' }, ahora);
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
