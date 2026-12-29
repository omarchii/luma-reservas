import './_env';
import { randomUUID } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { and, asc, desc, eq, gte, isNull, lte, ne } from 'drizzle-orm';
import sharp from 'sharp';

const URL = 'pglite:./.pglite-e2e';
const PASSWORD = 'prueba-e2e-123';
const PHOTO_DIR = '.fotos-e2e';
const FIXTURES = 'tests/e2e/fixtures';
/** Los datos del Inicio del panel (scripts/e2e-inicio.ts): no con CAPTURAS solo, para que las demás fotos de la red no cambien. */
const INICIO_DATOS = !process.env.CAPTURAS || !!process.env.CAPTURAS_INICIO;
/** D2 (`/textos`): los textos con cambios de fondo y sus seis alumnas, no con CAPTURAS solo (la red del panel no cambia). */
const TEXTOS_DATOS = !process.env.CAPTURAS || !!process.env.CAPTURAS_AJUSTES;
/**
 * La escena de las fotos de D1 y D2 para compararlas con el dibujo (nombres, partes que cambiaron, clases con alumnas y
 * fotos de coach). Solo con CAPTURAS=1 y CAPTURAS_ESCENA_AJUSTES=1: sin ella los datos son los de siempre y no cambia
 * ninguna otra prueba ni la red.
 */
const ESCENA_AJUSTES = !!process.env.CAPTURAS && !!process.env.CAPTURAS_ESCENA_AJUSTES;
/**
 * La escena del dibujo de Tu cuenta › Contraseña (acceso, página 2): dos Sofía Martínez sin contraseña, 6 de 8 con su próxima
 * clase con Mary Tere y su foto (computadora) y 10 de 12 (celular y tableta). Solo con CAPTURAS=1 y CAPTURAS_ESCENA_ACCESO=1:
 * sin ella no se crea nada (scripts/e2e-datos-escena-acceso.ts).
 */
const ESCENA_ACCESO = !!process.env.CAPTURAS && !!process.env.CAPTURAS_ESCENA_ACCESO;

async function main() {
  // El `db` es perezoso: se crea con la primera consulta, así que basta fijar la variable antes.
  process.env.DATABASE_URL = URL;
  rmSync('.pglite-e2e', { recursive: true, force: true });
  // Las fotos de la base anterior ya no le sirven a nadie. playwright.config fija la misma carpeta.
  process.env.PHOTO_DIR = PHOTO_DIR;
  rmSync(PHOTO_DIR, { recursive: true, force: true });
  mkdirSync(FIXTURES, { recursive: true }); // en una copia nueva no existe, y varias partes escriben ahí sus datos

  const { closeDb, db } = await import('../src/db');
  const { runMigrations } = await import('../src/db/migrate');
  const { account, student, studentAccount, teamMember, user } = await import('../src/db/schema');
  const { hashPassword } = await import('better-auth/crypto');
  const { insertMember } = await import('../src/lib/accounts/service');
  const { syncCatalog } = await import('../src/lib/permissions/service');
  const { auth } = await import('../src/lib/auth');
  const { TERMS_VERSION } = await import('../src/lib/alumna/legal');
  const { notifyUsers } = await import('../src/lib/notifications/service');
  const { seedContent } = await import('../src/lib/content/seed');
  const { storePhoto } = await import('../src/lib/photos/service');
  const { diskStorage } = await import('../src/lib/photos/storage');
  const { refreshStartupPublication } = await import('../src/lib/publish/startup');
  const { cuentasDelInicio, datosDelInicio } = await import('./e2e-inicio');

  try {
    await runMigrations(db, URL);
    await syncCatalog(db);
    await seedContent(db);
    // D2 (`/textos`): los textos de arranque con dos cambios de fondo ya hechos. Las alumnas de siempre aceptaron
    // TERMS_VERSION (el último): nada pendiente. Las de textos.alumna.ts aceptaron antes (abajo).
    if (TEXTOS_DATOS) {
      const { setting } = await import('../src/db/schema');
      const { DEFAULT_LEGAL_TEXTS, LEGAL_TEXTS_KEY } = await import('../src/lib/legal/texts');
      await db.insert(setting).values({
        key: LEGAL_TEXTS_KEY,
        value: {
          ...DEFAULT_LEGAL_TEXTS,
          // La escena del dibujo `textos6` (solo con ESCENA_AJUSTES): las partes se llaman como en el dibujo y Privacidad trae
          // la suya; vale desde el 9 de diciembre (la fecha del dibujo; la de siempre no se toca).
          ...(ESCENA_AJUSTES
            ? {
                terminos: { ...DEFAULT_LEGAL_TEXTS.terminos, secciones: DEFAULT_LEGAL_TEXTS.terminos.secciones.map((s) => ({ ...s, titulo: ({ 'Política de Cancelación': 'Cancelaciones', Paquetes: 'Vigencia de los paquetes' } as Record<string, string>)[s.titulo] ?? s.titulo })) },
                privacidad: { ...DEFAULT_LEGAL_TEXTS.privacidad, secciones: DEFAULT_LEGAL_TEXTS.privacidad.secciones.map((s) => ({ ...s, titulo: s.titulo === 'Uso de la Información' ? 'Para qué los usamos' : s.titulo })) },
              }
            : {}),
          fondos: ESCENA_AJUSTES
            ? [
                { documento: 'privacidad', version: '2026-11-20', desde: '2026-12-09', cambiaron: ['Para qué los usamos'] },
                { documento: 'terminos', version: TERMS_VERSION, desde: '2026-12-09', cambiaron: ['Cancelaciones', 'Vigencia de los paquetes'] },
              ]
            : [
                { documento: 'privacidad', version: '2026-11-20', desde: '2026-11-20', cambiaron: [] },
                { documento: 'terminos', version: TERMS_VERSION, desde: '2026-12-01', cambiaron: ['Política de Cancelación', 'Paquetes'] },
              ],
        },
      });
    }
    const hash = await (await auth.$context).password.hash(PASSWORD);
    let coachId: string | null = null;
    for (const [name, email, role] of [
      ['Ximena', 'ximena@prueba.mx', 'duena'],
      ['Coach Prueba', 'coach@prueba.mx', 'coach'],
    ] as const) {
      const id = await insertMember(db, { name, email, role }, null); // la plantilla de su puesto la lee el alta
      await db.transaction(async (tx) => {
        await tx.insert(account).values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password: hash });
        await tx.update(user).set({ emailVerified: true, updatedAt: new Date() }).where(eq(user.id, id));
      });
      // Dos avisos para la coach: los usa la prueba de la campanita (avisos.spec.ts).
      if (email === 'coach@prueba.mx') {
        coachId = id;
        await notifyUsers(db, [id], { message: 'Tu foto ya está en la web.', href: '/panel' });
        await notifyUsers(db, [id], { message: 'Revisa tu horario de la semana.', href: '/panel/avisos' });
      }
    }

    // Una cuenta solo para Mi cuenta (cuenta.spec.ts): cambia su contraseña y cierra sus sesiones, así que
    // no puede ser la de la dueña ni la de la coach, que usan las demás pruebas.
    const selfId = await insertMember(db, { name: 'Cuenta Prueba', email: 'cuenta@prueba.mx', role: 'coach' }, null);
    await db.transaction(async (tx) => {
      await tx.insert(account).values({ id: randomUUID(), accountId: selfId, providerId: 'credential', userId: selfId, password: hash });
      await tx.update(user).set({ emailVerified: true, updatedAt: new Date() }).where(eq(user.id, selfId));
    });

    // Con la red (CAPTURAS sin CAPTURAS_CLASES) no se crea nada de Clases, tampoco sus cuentas: las fotos de Permisos, de una
    // persona y del equipo salen como en su base, y la app de la alumna también (preparar.setup.ts salta esas sesiones).
    const CLASES_DATOS = !process.env.CAPTURAS || !!process.env.CAPTURAS_CLASES;
    // Clases (plan de Hoy y Clases, B2): Recepción y una coach solo para las pruebas de Clases, ligada a la ficha de Angelia.
    // Gaby es de coach@ (avisos.spec.ts cuenta sus avisos), Valeria de Santiago Ruiz es de coach-inicio@ (el Inicio), Vero y
    // Mary Tere las vuelve a ligar contenido.spec.ts y Andrea es la coach sin cuenta de las clases que las pruebas cambian.
    // Si el plan del Inicio ya creó recepcion@, se deja la suya.
    const cuentaDePrueba = async (name: string, email: string, role: 'recepcion' | 'coach') => {
      const [ya] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
      if (ya) return ya.id;
      const id = await insertMember(db, { name, email, role }, null); // la plantilla de su puesto la lee el alta
      await db.transaction(async (tx) => {
        await tx.insert(account).values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password: hash });
        await tx.update(user).set({ emailVerified: true, updatedAt: new Date() }).where(eq(user.id, id));
      });
      return id;
    };
    // Recepción la usan también Políticas e Ícono (plan de Ajustes, C5 y C7): se crea con los datos de Clases o con
    // CAPTURAS_AJUSTES. Con la red sola (CAPTURAS sin ninguno de los dos) no existe y preparar.setup.ts salta su sesión.
    if (CLASES_DATOS || process.env.CAPTURAS_AJUSTES) await cuentaDePrueba('Recepción Prueba', 'recepcion@prueba.mx', 'recepcion');
    if (CLASES_DATOS) {
      const coachClases = await cuentaDePrueba('Coach Clases', 'coach-clases@prueba.mx', 'coach');
      await db.update(teamMember).set({ userId: coachClases }).where(eq(teamMember.name, 'Angelia'));
    }

    // La coach de prueba es la ficha de Gaby (así puede proponer cambios), con una foto que ya está en la página.
    const gabyPhoto = await storePhoto(db, diskStorage(), await solid(900, 1200, '#9c5449'), 'equipo', 'center', null);
    await db.update(teamMember).set({ userId: coachId, photoId: gabyPhoto.id }).where(eq(teamMember.name, 'Gaby'));
    if (INICIO_DATOS) await cuentasDelInicio(db, hash);
    // La foto de Gaby es "la que ya está en la página": la publicación de arranque la incluye.
    await refreshStartupPublication(db);

    // La app de las alumnas. Sofía ya terminó la primera vez (sus datos y Conócete): con ella entra alumna.setup.ts.
    // Carla también: es solo para la prueba de cerrar sesión (cuenta.alumna.ts), que deja su sesión sin valor.
    // Un celular distinto por cuenta (Sofía, la primera, con el de siempre: Mi cuenta lo enseña): la clase muestra es una vez
    // por celular (`muestra.ts`), y si un escenario se la diera a una cuenta, con el mismo celular ninguna otra podría tenerla.
    let cuentas = 0;
    const celular = () => `+52 998 111 ${String(5530 + cuentas++).padStart(4, '0')}`;
    const comun = { emailVerified: true, birthDate: '1995-03-14', termsAcceptedAt: new Date(), termsVersion: TERMS_VERSION, memberSince: '2026-08-03', healthAskedAt: new Date() };
    const datos = () => ({ ...comun, phone: celular() });
    await db.insert(student).values([
      { id: randomUUID(), name: 'Sofía', lastName: 'Martínez', email: 'sofia@prueba.mx', ...datos() },
      { id: randomUUID(), name: 'Carla', lastName: 'Rivas', email: 'carla@prueba.mx', ...datos() },
    ]);
    // Las dos ya terminaron el alta, así que ya contestaron lo de salud («No», «No» y su permiso; sin contacto): sin su fila,
    // Tu salud las trataba como si nunca lo hubieran llenado (decidido por el usuario el 2026-12-12).
    {
      const { studentHealth } = await import('../src/db/schema');
      const { getLegalTexts } = await import('../src/lib/legal/texts');
      const consentVersion = (await getLegalTexts(db)).permisoSalud.version;
      for (const email of ['sofia@prueba.mx', 'carla@prueba.mx']) {
        const [ella] = await db.select({ id: student.id }).from(student).where(eq(student.email, email));
        await db.insert(studentHealth).values({ studentId: ella.id, hasInjury: false, injury: '', pregnant: false, consentAt: new Date(), consentVersion });
      }
    }

    // El 2c: el horario real con sus clases (de hoy a hoy + abreDias + 7, el horizonte del reloj), un paquete para Sofía y las alumnas de las pruebas de reservar.
    const { seedBooking } = await import('../src/lib/booking/seed');
    const { armarHorizonte } = await import('../src/lib/booking/clock');
    const { grantPackage } = await import('../src/lib/booking/packages');
    const { book } = await import('../src/lib/booking/book');
    const { addDays, studioDate } = await import('../src/lib/booking/time');
    const { classSession, creditMovement } = await import('../src/db/schema');
    const ahora = new Date();
    const hoy = studioDate(ahora);
    const sistema = { kind: 'sistema' } as const;
    await seedBooking(db);
    // Solo para la tira con más de 7 días (plan de Ajustes, D1): E2E_ABRE_DIAS=30 deja ver 30 días antes de armar el
    // horizonte. Las demás pruebas de la alumna cuentan 7: con esta variable se corren solo tira-larga y sus capturas.
    if (process.env.E2E_ABRE_DIAS) {
      const { inBookingTx } = await import('../src/lib/booking/core');
      const { guardarReglasTx } = await import('../src/lib/booking/rules');
      const abreDias = Number(process.env.E2E_ABRE_DIAS);
      await inBookingTx(db, (tx) => guardarReglasTx(tx, null, ahora, () => ({ abreDias })));
    }
    await armarHorizonte(db, ahora);
    const [sofia] = await db.select({ id: student.id }).from(student).where(eq(student.email, 'sofia@prueba.mx'));
    const paqueteSofia = await grantPackage(db, sistema, { studentId: sofia.id, typeKey: '12' }, ahora);
    // Tres ajustes que suman y restan una clase (su saldo no cambia): con la alta y su reserva son ocho movimientos, más de
    // cinco, así «Ver movimientos» siempre trae «Ver los 8 movimientos» y paquetes.alumna.ts prueba la lista completa sola.
    // Cada uno con su hora (1 ms entre uno y otro, después del alta y antes de la reserva): seguidos caían en el mismo
    // milisegundo y la lista los desempataba por id, al azar, y las capturas de «Ver movimientos» cambiaban de una corrida a
    // otra (pnpm red alumna). La base (PGlite) y este script leen el mismo reloj.
    const ajustesDesde = Date.now() + 1;
    for (const [i, delta] of [1, -1, 1, -1, 1, -1].entries()) {
      await db.insert(creditMovement).values({ packageId: paqueteSofia, studentId: sofia.id, delta, reason: 'ajuste', actorKind: 'sistema', note: 'Prueba: un ajuste que no cambia su saldo', createdAt: new Date(ajustesDesde + i) });
    }
    // La reserva, ya después del último ajuste.
    while (Date.now() <= ajustesDesde + 10) await new Promise((listo) => setTimeout(listo, 5));
    // Sofía ya tiene una reserva (la última clase de la semana): así tiene «Tu próxima clase» y sus reservas no son la primera.
    const [ultima] = await db.select({ id: classSession.id }).from(classSession).where(lte(classSession.localDate, addDays(hoy, 6))).orderBy(desc(classSession.startsAt)).limit(1);
    await book(db, { kind: 'alumna', id: sofia.id }, { studentId: sofia.id, classId: ultima.id }, ahora);
    // Solo para las capturas de Ajustes (CAPTURAS_AJUSTES=1; plan de Ajustes, C2): Carla reservada en la primera clase de
    // la tarde de la primera fecha que las alumnas aún no ven (hoy + 8, o el lunes si cae en domingo). Cambiar la coach de
    // ese turno desde esa fecha la deja «como está» (duda 6). Con la red sola (CAPTURAS=1) no se crea: la red no cambia.
    if (process.env.CAPTURAS_AJUSTES) {
      const { booking: reserva, reformer } = await import('../src/db/schema');
      const { studioTime, weekdayOf } = await import('../src/lib/booking/time');
      let fecha = addDays(hoy, 8);
      if (weekdayOf(fecha) === 6) fecha = addDays(fecha, 1);
      const delDia = await db
        .select({ id: classSession.id, startsAt: classSession.startsAt })
        .from(classSession)
        .where(and(eq(classSession.localDate, fecha), eq(classSession.status, 'programada')))
        .orderBy(asc(classSession.startsAt));
      const clase = delDia.find((c) => studioTime(c.startsAt) >= '14:00') ?? delDia[0];
      const ocupados = new Set((await db.select({ id: reserva.reformerId }).from(reserva).where(eq(reserva.classId, clase.id))).map((r) => r.id));
      const lugar = (await db.select({ id: reformer.id }).from(reformer).where(eq(reformer.inUse, true)).orderBy(asc(reformer.number))).find((r) => !ocupados.has(r.id))!;
      const [carla] = await db.select({ id: student.id }).from(student).where(eq(student.email, 'carla@prueba.mx'));
      const packageId = await grantPackage(db, sistema, { studentId: carla.id, typeKey: '8' }, ahora);
      await db.insert(reserva).values({ studentId: carla.id, classId: clase.id, reformerId: lugar.id, packageId, status: 'reservada' });
      const hora = studioTime(clase.startsAt);
      writeFileSync(`${FIXTURES}/ajustes.json`, JSON.stringify({ seQueda: { fecha, weekday: weekdayOf(fecha), turno: hora >= '14:00' ? 'tarde' : 'manana', hora } }, null, 2));
    }
    // «¿Sacar de uso…?» con datos de verdad (plan del reformer, T8): una clase llena y el puesto «Horario», sin «Ver alumnas».
    if (process.env.CAPTURAS_AJUSTES && process.env.CAPTURAS_SACAR) await (await import('./e2e-datos-sacar')).prepararSacarCapturas(db, hash, ahora);
    const otra = (email: string, name: string) => ({ id: randomUUID(), name, lastName: 'Prueba', email, ...datos() });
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
    // Sofía en el dibujo), otra para la campana en las hijas de Mis clases (`cap2e-hijas-*`), otra para Tus avisos
    // (`cap2e-pagina-*`: abrir la bandeja los deja vistos) y una sin avisos
    // (`cap2e-ninguno-cel`, «Aquí llegan tus avisos.»).
    if (process.env.CAPTURAS) {
      const { waitlistEntry } = await import('../src/db/schema');
      const hace = (min: number) => new Date(ahora.getTime() - min * 60_000);
      const enviado = { claimedAt: ahora, deliveredAt: ahora };
      const clases = await db.select({ id: classSession.id, startsAt: classSession.startsAt }).from(classSession).where(gte(classSession.startsAt, ahora)).orderBy(asc(classSession.startsAt)).limit(9);
      // La reservada es la 2.ª; las de la oferta, de la 4.ª a la 9.ª (una por alumna).
      if (clases.length < 7) throw new Error(`Las capturas del 2e-avisos necesitan 7 clases por venir y el horario de prueba trae ${clases.length}.`);
      const sofia = async (correo: string, clave: string, oferta: string, reserva: boolean) => {
        const a = otra(correo, 'Sofía');
        await db.insert(student).values({ ...a, lastName: 'Martínez' });
        await grantPackage(db, sistema, { studentId: a.id, typeKey: '8' }, ahora);
        if (reserva) await book(db, { kind: 'alumna', id: a.id }, { studentId: a.id, classId: clases[1].id }, ahora);
        // La oferta dura 90 min desde que arranca el servidor: con 27, si la red corre en una sola fila (unos 35 min), estas
        // fotos salen al final y la encontraban con 1 min («Te queda») o ya vencida. En la bandeja la cuenta va siempre en
        // minutos y sinReloj la escribe fija («30 min»).
        const [entry] = await db
          .insert(waitlistEntry)
          .values({ classId: oferta, studentId: a.id, status: 'ofrecida', offeredAt: hace(3), offerExpiresAt: new Date(ahora.getTime() + 90 * 60_000 + 30_000) })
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
          n(`e2e:cap2e:${clave}:recordatorio`, 'recordatorio', 'Tu clase es en 3 horas', 'Sáb 28, 9:00 AM con Gaby', 60 * 24 * 2 + 90, true),
          n(`e2e:cap2e:${clave}:meta`, 'meta', 'Llegaste a 10 clases', 'Tu siguiente meta: 25 clases.', 60 * 24 * 60, true),
        ]);
      };
      for (const [i, ancho] of (['cel', 'compu'] as const).entries()) {
        await sofia(`cap2e-${ancho}@prueba.mx`, ancho, clases[3 + i].id, true);
        await sofia(`cap2e-pagina-${ancho}@prueba.mx`, `pagina-${ancho}`, clases[5 + i].id, false);
        // Las hijas de Mis clases (la campana con su punto): su propia alumna, así no dependen de que otra prueba abra
        // antes la bandeja. Sin reserva; su oferta, en la 8.ª o 9.ª si las hay (si no, la misma de la campana).
        await sofia(`cap2e-hijas-${ancho}@prueba.mx`, `hijas-${ancho}`, (clases[7 + i] ?? clases[3 + i]).id, false);
      }
      const ninguno = otra('cap2e-ninguno-cel@prueba.mx', 'Sofía');
      await db.insert(student).values({ ...ninguno, lastName: 'Martínez' });
      await grantPackage(db, sistema, { studentId: ninguno.id, typeKey: '8' }, ahora);
    }

    // «Te regalamos clases» (G1, primera crítica de la alumna, T17): alumnas sin reservas con cortesías sin ver; la hoja
    // sale al abrir la app. `regalo-*` con un paquete de 8, `regalo-dos-*` con dos (8 y una suelta), `regalo-una-cel` con
    // una suelta. Vencen a los 30 días (el 14 de enero del dibujo, si hoy es 15 de diciembre); la suelta de «dos», a los 15.
    // Con fecha de arranque fija: sin ella la segunda esperaría en fila detrás de la primera. Al tocar «¡Gracias!» quedan
    // vistas: para volver a verla, se corre otra vez la siembra.
    {
      const { packageType, sale, saleLine, studentPackage } = await import('../src/db/schema');
      const regalo = async (correo: string, paquetes: [string, number][]) => {
        // Sofía Prueba, no Martínez: las pruebas del panel que buscan «mart» toman la primera Sofía Martínez (por id).
        const a = otra(correo, 'Sofía');
        await db.insert(student).values(a);
        for (const [i, [typeKey, dias]] of paquetes.entries()) {
          const packageId = await grantPackage(db, sistema, { studentId: a.id, typeKey, startsOn: hoy }, ahora);
          await db.update(studentPackage).set({ expiresOn: addDays(hoy, dias) }).where(eq(studentPackage.id, packageId));
          // Desde el 3a la cortesía es una venta de `sale` con su renglón (la hoja la lee de ahí).
          const [p] = await db
            .select({ typeId: studentPackage.typeId, name: studentPackage.name, classes: studentPackage.classes, validityDays: studentPackage.validityDays, isTrial: packageType.isTrial, lista: packageType.priceCents })
            .from(studentPackage)
            .innerJoin(packageType, eq(packageType.id, studentPackage.typeId))
            .where(eq(studentPackage.id, packageId));
          const id = randomUUID();
          const cuando = new Date(ahora.getTime() + i);
          await db.transaction(async (tx) => {
            await tx.insert(sale).values({ id, studentId: a.id, channel: 'caja', status: 'pagada', listTotalCents: p.lista, discountCents: p.lista, totalCents: 0, cortesia: true, createdBy: null, createdAt: cuando, paidAt: cuando });
            await tx.insert(saleLine).values({
              saleId: id, position: 1, kind: 'paquete', packageTypeId: p.typeId, name: p.name, classes: p.classes, validityDays: p.validityDays, isTrial: p.isTrial,
              listPriceCents: p.lista, discountCents: p.lista, totalCents: 0, cortesia: true, packageId,
            });
          });
        }
      };
      for (const ancho of ['cel', 'compu'] as const) {
        await regalo(`regalo-${ancho}@prueba.mx`, [['8', 30]]);
        await regalo(`regalo-dos-${ancho}@prueba.mx`, [
          ['8', 30],
          ['suelta', 15],
        ]);
      }
      await regalo('regalo-una-cel@prueba.mx', [['suelta', 30]]);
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
    const ultimoLugar2c: string[] = [];
    for (const fecha of [fechas[2], fechas[3]]) {
      const [clase] = await db.select({ id: classSession.id }).from(classSession).where(eq(classSession.localDate, fecha)).orderBy(desc(classSession.startsAt)).limit(1);
      for (const r of relleno) await book(db, { kind: 'alumna', id: r.id }, { studentId: r.id, classId: clase.id }, ahora);
      ultimoLugar2c.push(clase.id);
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
      /** La clase número `n` (desde 0) de ese día, por hora. */
      const claseN = async (fecha: string, n: number) => {
        const cs = await db.select({ id: classSession.id }).from(classSession).where(eq(classSession.localDate, fecha)).orderBy(asc(classSession.startsAt));
        return cs[Math.min(n, cs.length - 1)].id;
      };
      /** Como `claseN`, pero nunca la última del día, que es la de `misclases-<ancho>` (un sábado solo trae tres). */
      const claseNSinLaUltima = async (fecha: string, n: number) => {
        const cs = await db.select({ id: classSession.id }).from(classSession).where(eq(classSession.localDate, fecha)).orderBy(asc(classSession.startsAt));
        return cs[Math.max(0, Math.min(n, cs.length - 2))].id;
      };
      /** ¿Es el último día de su mes? */
      const finDeMes = (d: string) => addDays(d, 1).endsWith('-01');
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
        // Congelar (tarea 16) abre el de la fila con `?paquete=`.
        datos2d.filaPaquete = await grantPackage(db, sistema, { studentId: fila.id, typeKey: '12' }, ahora);
        await cap('ilimitado', 'ilimitado', [[0, 1], [1, 1]]);
        // Vence en 2 días y le quedan 2.
        const vence = await cap('vence', '8', [[0, 2]], addDays(hoy, -28));
        await db.insert(creditMovement).values({ packageId: vence.packageId, studentId: vence.id, delta: -5, reason: 'ajuste', actorKind: 'sistema', note: 'Prueba: 5 de sus 8 clases tomadas' });
        await cap('varias', '8', [[0, 2], [1, 2], [2, 0], [3, 0], [4, 2]]);
        // Decisiones del 2026-12-05 (el boleto de Paquetes con varios a la vez): dos que corren (con fecha fija, sin fila)
        // y otro en fila detrás («Después: …»); y dos que corren, los dos en pausa hoy (copo y «Sigue el…»).
        const dos = async (nombre: string) => {
          const a = await cap(nombre, '8', [], addDays(hoy, -5));
          const b = await grantPackage(db, sistema, { studentId: a.id, typeKey: '12', startsOn: hoy }, ahora);
          return { a, b: { id: a.id, packageId: b } };
        };
        const dosFila = await dos('dosfila');
        await grantPackage(db, sistema, { studentId: dosFila.a.id, typeKey: '8' }, ahora);
        const dosPausa = await dos('dospausa');
        for (const [x, dias] of [[dosPausa.a, 4], [dosPausa.b, 2]] as const) {
          const r = await requestFreeze(db, alumnaDe(x.id), { studentId: x.id, packageId: x.packageId, fromDate: hoy, toDate: addDays(hoy, dias), reason: 'viaje' }, ahora);
          await resolveFreeze(db, sistema, { requestId: r.requestId, accept: true }, ahora);
        }
        // Cancelar con Ilimitado (tarea 13): una clase a más de 6 horas y otra en unas 2 horas (tarde), a una hora con
        // minutos que no usa ninguna otra clase.
        const cancelaIli = await cap('cancelaili', 'ilimitado', [[4, 1]]);
        const inicioIli = new Date(ahora.getTime() + 2 * 3_600_000);
        inicioIli.setUTCMinutes(32, 0, 0);
        const [cercaIli] = await db
          .insert(classSession)
          .values({ localDate: studioDate(inicioIli), startsAt: inicioIli, durationMinutes: 50, coachId: coaches2d[0].id })
          .returning({ id: classSession.id });
        await book(db, alumnaDe(cancelaIli.id), { studentId: cancelaIli.id, classId: cercaIli.id }, ahora);
        // Para la foto de «tarde con Ilimitado» con el ajuste apagado (capturas-2d, CAPTURAS_SIN_GASTO=1).
        if (process.env.CAPTURAS_SIN_GASTO) {
          const { BOOKING_RULES_KEY, getBookingRules } = await import('../src/lib/booking/rules');
          const { setting } = await import('../src/db/schema');
          const value = { ...(await getBookingRules(db)), ilimitadoTardeGastaDia: false };
          await db.insert(setting).values({ key: BOOKING_RULES_KEY, value }).onConflictDoUpdate({ target: setting.key, set: { value } });
        }
      }

      // Cambiar a otra clase (tarea 14). `cambia-cel` y `cambia-compu`: paquete de 12 y una clase a más de 6 horas (la
      // segunda del día). `ganar`: una clase con un lugar ocupado por otra alumna (`ocupado`, su reformer): la prueba pide
      // ese lugar y el servidor la cambia con el sugerido; `ocupa-<ancho>` también toma el último lugar de `casiLlena`
      // (abajo). `cambiafuera` (los dos anchos, solo mira): paquete de 8 que vence en 2 días, una clase mañana o pasado y
      // otra en unas 3 horas («Ya no se puede cambiar»); `fuera.clase` es una del sexto día, después de su vencimiento.
      {
        const cambia: Record<string, unknown> = {};
        for (const [i, ancho] of (['cel', 'compu'] as const).entries()) {
          const id = await nueva2d(`cambia-${ancho}@prueba.mx`, 'Camila');
          await grantPackage(db, sistema, { studentId: id, typeKey: '12' }, ahora);
          await book(db, alumnaDe(id), { studentId: id, classId: await claseN(fechas[4 + i], 1) }, ahora);
          // La tercera del día del otro ancho, nunca la última: esa ya tiene a `misclases` y a `tuclase-ocupa`, y en domingo
          // o lunes (cuando ese día es sábado) también a Sofía. Con `ocupa` y la que se cambia ahí, se llenaba. En sábado
          // (tres clases) es la de las 9:00, la misma de `cambia-<otro ancho>`: así va bien, no es un error.
          const ganar = await claseNSinLaUltima(fechas[5 - i], 2);
          const ocupa = await nueva2d(`ocupa-${ancho}@prueba.mx`, 'Ocupa');
          await grantPackage(db, sistema, { studentId: ocupa, typeKey: '12' }, ahora);
          const b = await book(db, alumnaDe(ocupa), { studentId: ocupa, classId: ganar }, ahora);
          cambia[ancho] = { ganar, ocupado: b.reformerId, ocupadoNumero: b.reformerNumber };
        }
        // `casiLlena`: 4 de 5 lugares ocupados; en la prueba, `ocupa-<ancho>` toma el último y luego lo suelta (una clase
        // llena se ve apagada y no pasa la revisión de contraste de las pruebas del 2c, que miran todos los días). Es la
        // segunda del cuarto día: entre las dos de «Último lugar» de reservar.alumna.ts (toma la primera y la última) y no
        // es la primera que se puede reservar de ese día (la de «Lugar tomado»).
        const casiLlena = await claseN(fechas[3], 1);
        for (let n = 1; n <= 4; n++) {
          const id = await nueva2d(`lleno${n}@prueba.mx`, 'Lleno');
          await grantPackage(db, sistema, { studentId: id, typeKey: '12' }, ahora);
          await book(db, alumnaDe(id), { studentId: id, classId: casiLlena }, ahora);
        }
        const fuera = await nueva2d('cambiafuera@prueba.mx', 'Fernanda');
        await grantPackage(db, sistema, { studentId: fuera, typeKey: '8', startsOn: addDays(hoy, -28) }, ahora);
        const fueraReserva = await book(db, alumnaDe(fuera), { studentId: fuera, classId: await claseN(fechas[0], 2) }, ahora);
        const inicioFuera = new Date(ahora.getTime() + 3 * 3_600_000);
        inicioFuera.setUTCMinutes(7, 0, 0);
        const [cercaFuera] = await db
          .insert(classSession)
          .values({ localDate: studioDate(inicioFuera), startsAt: inicioFuera, durationMinutes: 50, coachId: coaches2d[0].id })
          .returning({ id: classSession.id });
        const fueraTarde = await book(db, alumnaDe(fuera), { studentId: fuera, classId: cercaFuera.id }, ahora);
        datos2d.cambia = { ...cambia, casiLlena, fuera: { reserva: fueraReserva.bookingId, tarde: fueraTarde.bookingId, clase: await claseN(fechas[5], 2) } };
      }

      // Ya marcada como que llegó (decisión del usuario del 2026-12-08). `llego` (los dos anchos, solo mira): paquete de 12
      // y una clase en unas 3 horas, en su propia hora (minuto 37), con la marca escrita directo en la base (como la deja la
      // lista antes de la hora: sigue `reservada`). Mis clases no le ofrece «Cancelar» ni «Cambiar a otra clase».
      {
        const { booking } = await import('../src/db/schema');
        const llego = await nueva2d('llego@prueba.mx', 'Lucía');
        await grantPackage(db, sistema, { studentId: llego, typeKey: '12' }, ahora);
        const inicioLlego = new Date(ahora.getTime() + 3 * 3_600_000);
        inicioLlego.setUTCMinutes(37, 0, 0);
        const [claseLlego] = await db
          .insert(classSession)
          .values({ localDate: studioDate(inicioLlego), startsAt: inicioLlego, durationMinutes: 50, coachId: coaches2d[0].id })
          .returning({ id: classSession.id });
        const r = await book(db, alumnaDe(llego), { studentId: llego, classId: claseLlego.id }, ahora);
        await db.update(booking).set({ attendance: 'llego', attendanceAt: ahora }).where(eq(booking.id, r.bookingId));
        datos2d.llego = { reserva: r.bookingId };
      }

      // Tu camino y la meta lograda (tarea 15). Una clase tomada es una clase ya pasada (cerrada) con su reserva `tomada`;
      // la meta por celebrar, el aviso `meta:<n>` que deja el reloj al cerrar la clase (notices.meta). Las clases pasadas
      // se comparten: lunes y miércoles a las 7:00 PM con una coach y sábados a las 9:00 AM con la otra, como el dibujo;
      // cada alumna toma otro lugar si el suyo ya está ocupado.
      // `camino` (los dos anchos, solo mira): 27 clases en cuatro meses, sin meta por celebrar. `meta-<cierre>-<ancho>`:
      // su primera clase y la meta de 1 por celebrar; cada prueba la cierra de un modo (Seguir, la ✕, Escape, afuera o «Ver mi
      // camino») y la deja vista.
      {
        const { booking, reformer } = await import('../src/db/schema');
        const { notifyStudent } = await import('../src/lib/booking/core');
        const { notices } = await import('../src/lib/booking/notices');
        const { studioInstant, weekdayOf } = await import('../src/lib/booking/time');
        const lugares = (await db.select({ id: reformer.id, number: reformer.number }).from(reformer).orderBy(asc(reformer.number))).map((r) => r.id);
        const pasadas = new Map<string, { id: string; usados: Set<string> }>();
        /** La clase pasada de ese día y hora (la crea la primera vez). */
        const clasePasada = async (fecha: string, hora: string) => {
          const clave = `${fecha} ${hora}`;
          let c = pasadas.get(clave);
          if (!c) {
            const [row] = await db
              .insert(classSession)
              .values({ localDate: fecha, startsAt: studioInstant(fecha, hora), durationMinutes: 50, coachId: coaches2d[hora === '09:00' ? 1 : 0].id, closedAt: ahora })
              .returning({ id: classSession.id });
            c = { id: row.id, usados: new Set() };
            pasadas.set(clave, c);
          }
          return c;
        };
        /**
         * `n` clases tomadas, de ayer hacia atrás: lunes y miércoles a las 7:00 PM y sábados a las 9:00 AM; con `paso`, una
         * de cada tantas (más espaciadas, para que «desde» caiga el año pasado), y `salta` las primeras (así las de una sola
         * clase no caen todas en la misma). Casi siempre en el reformer 3.
         */
        const tomadas = async (studentId: string, n: number, { paso = 1, salta = 0 } = {}) => {
          const packageId = await grantPackage(db, sistema, { studentId, typeKey: '8' }, ahora);
          let hechas = 0;
          for (let dia = 1, i = 0; hechas < n; dia++) {
            const fecha = addDays(hoy, -dia);
            const wd = weekdayOf(fecha);
            const hora = wd === 0 || wd === 2 ? '19:00' : wd === 5 ? '09:00' : null;
            if (!hora) continue;
            const k = i++;
            if (k < salta || (k - salta) % paso) continue;
            const c = await clasePasada(fecha, hora);
            const prefiere = [2, hechas % 4, 1, 3, 4, 0].map((k) => lugares[k]);
            const lugar = prefiere.find((r) => !c.usados.has(r))!;
            c.usados.add(lugar);
            await db.insert(booking).values({ studentId, classId: c.id, reformerId: lugar, packageId, status: 'tomada' });
            hechas++;
          }
        };
        /** La meta `m` por celebrar, como la deja el reloj. */
        const porCelebrar = (studentId: string, m: number) => notifyStudent(db, studentId, notices.meta(m, [1, 10, 25, 50, 75, 100].find((x) => x > m) ?? null));
        let solas = 0;
        /** Una alumna con una sola clase tomada, cada una en otra clase. */
        const unaSola = (studentId: string) => tomadas(studentId, 1, { salta: solas++ });

        await tomadas(await nueva2d('camino@prueba.mx', 'Sofía'), 27);
        for (const ancho of ['cel', 'compu'] as const) {
          for (const cierre of ancho === 'cel' ? ['seguir', 'cerrar', 'escape', 'camino'] : ['seguir', 'cerrar', 'escape', 'afuera', 'camino']) {
            const id = await nueva2d(`meta-${cierre}-${ancho}@prueba.mx`, 'Sofía');
            await unaSola(id);
            await porCelebrar(id, 1);
          }
        }
        // Solo para las capturas (CAPTURAS=1): Tu camino con una clase, sin ninguna y con 112 (los seis sellos, desde el
        // año pasado); la meta de 100 (con «desde» del año pasado).
        if (process.env.CAPTURAS) {
          await unaSola(await nueva2d('cap2d-camino-una@prueba.mx', 'Sofía'));
          await nueva2d('cap2d-camino-cero@prueba.mx', 'Sofía');
          await tomadas(await nueva2d('cap2d-camino-todas@prueba.mx', 'Sofía'), 112, { paso: 2 });
          const cien = await nueva2d('cap2d-meta-cien@prueba.mx', 'Sofía');
          await tomadas(cien, 100, { paso: 2 });
          await porCelebrar(cien, 100);
          const primera = await nueva2d('cap2d-meta-primera@prueba.mx', 'Sofía');
          await unaSola(primera);
          await porCelebrar(primera, 1);
        }
      }

      // Congelar (tarea 16). `congela-cel` y `congela-compu`: paquete de 8 y una clase el día `desde` (una propia, a la
      // 1:23 PM): la prueba pide la pausa de ese día a dos después (su clase «regresa»), la manda y la retira; también toca el
      // día siguiente al tope de 15 (`tope`). `desde` es un día cuyo tope no cae en fin de mes: en computadora, el día de
      // después del tope tiene que verse (el mes siguiente solo sale si la pausa puede cruzar). `congela-pausa` (los dos
      // anchos, solo mira): en pausa desde hoy. Las pruebas leen las fechas en palabras de `datos2d.congelar`.
      {
        const { requestFreeze, resolveFreeze } = await import('../src/lib/booking/freeze');
        const { diaLargo } = await import('../src/lib/alumna/calendario-pausa');
        const { studioInstant } = await import('../src/lib/booking/time');
        // Dentro de los 7 días en que ya se puede reservar; su clase, a una hora con minutos que no usa ninguna otra.
        const desde = [3, 4, 5, 6, 2].map((n) => addDays(hoy, n)).find((f) => !finDeMes(addDays(f, 14)))!;
        const inicioCongela = studioInstant(desde, '13:23');
        const [claseCongela] = await db
          .insert(classSession)
          .values({ localDate: desde, startsAt: inicioCongela, durationMinutes: 50, coachId: coaches2d[0].id })
          .returning({ id: classSession.id });
        for (const ancho of ['cel', 'compu'] as const) {
          const id = await nueva2d(`congela-${ancho}@prueba.mx`, 'Sofía');
          await grantPackage(db, sistema, { studentId: id, typeKey: '8' }, ahora);
          await book(db, alumnaDe(id), { studentId: id, classId: claseCongela.id }, ahora);
        }
        datos2d.congelar = { desde: diaLargo(desde), hasta: diaLargo(addDays(desde, 2)), tope: diaLargo(addDays(desde, 15)) };
        const enPausa = await nueva2d('congela-pausa@prueba.mx', 'Sofía');
        const pkgPausa = await grantPackage(db, sistema, { studentId: enPausa, typeKey: '8' }, ahora);
        const { requestId } = await requestFreeze(db, alumnaDe(enPausa), { studentId: enPausa, packageId: pkgPausa, fromDate: hoy, toDate: addDays(hoy, 4), reason: 'viaje' }, ahora);
        await resolveFreeze(db, sistema, { requestId, accept: true }, ahora);
        // `congela-lejos` (los dos anchos, solo mira): en pausa desde hoy 15 días; vuelve a reservar más allá de los días
        // abiertos del horario: Mis clases lo dice sin «Ver el horario» ni «Reservar otra clase» (I2, opción a, 2026-12-05).
        const lejos = await nueva2d('congela-lejos@prueba.mx', 'Sofía');
        const pkgLejos = await grantPackage(db, sistema, { studentId: lejos, typeKey: '12' }, ahora);
        const rLejos = await requestFreeze(db, alumnaDe(lejos), { studentId: lejos, packageId: pkgLejos, fromDate: hoy, toDate: addDays(hoy, 14), reason: 'viaje' }, ahora);
        await resolveFreeze(db, sistema, { requestId: rLejos.requestId, accept: true }, ahora);

        // Solo para las capturas (CAPTURAS=1): la pausa que ya terminó (pedida y aceptada hace 15 días; «Este lo
        // congelaste del…»), una en revisión con «Otro» y el paquete en fila de `cap2d-fila` (`?paquete=`).
        if (process.env.CAPTURAS) {
          const antes = new Date(ahora.getTime() - 15 * 86_400_000);
          const terminada = await nueva2d('cap2d-terminada@prueba.mx', 'Sofía');
          const pkgT = await grantPackage(db, sistema, { studentId: terminada, typeKey: '8', startsOn: addDays(hoy, -20) }, antes);
          const t = await requestFreeze(db, alumnaDe(terminada), { studentId: terminada, packageId: pkgT, fromDate: addDays(hoy, -14), toDate: addDays(hoy, -10), reason: 'viaje' }, antes);
          await resolveFreeze(db, sistema, { requestId: t.requestId, accept: true }, antes);
          const otro = await nueva2d('cap2d-otro@prueba.mx', 'Sofía');
          const pkgO = await grantPackage(db, sistema, { studentId: otro, typeKey: '8' }, ahora);
          await requestFreeze(
            db,
            alumnaDe(otro),
            { studentId: otro, packageId: pkgO, fromDate: addDays(hoy, 3), toDate: addDays(hoy, 9), reason: 'otro', reasonNote: 'Tengo un viaje de trabajo y no sé cuándo regreso.' },
            ahora,
          );
        }
      }

      // Tarea 17: lo que faltaba probar de punta a punta.
      // `cambiasigue-<ancho>`: un paquete de 8 que vence en 2 días con una clase el primer día (una propia, a la 1:37 PM: a más de
      // 6 horas y sin llenar ninguna del horario) y uno de 12 en fila: al cambiarse a una clase de cuando ya corre el de la fila,
      // «Se toma de tu siguiente paquete.». Los estados de Congelar (los dos anchos, solo miran): `congela-revision` (de 12), `-aceptada` (todavía
      // sin empezar), `-nosepudo` (con nota), `-usada` (quitada antes de empezar), `-fila` (uno de 8 y uno de 12 en fila;
      // también mira Mis clases y un `?paquete=` que no es suyo) y `-vence` (vence en 2 o 3 días, nunca el último del mes:
      // el día siguiente se ve en el calendario de computadora y al tocarlo sale el aviso del vencimiento). `tuclase-ocupa-<ancho>`
      // toma un lugar en la última clase a tiempo de `misclases-<ancho>`: su prueba pide ese lugar en «Tu clase» (le ganan el lugar).
      // `congela-dos` (los dos anchos): dos paquetes que corren a la vez (el de 12 dado con fecha fija, hace 5 días: vence
      // primero y va arriba); el «Congelar» de cada tarjeta de Mis clases abre el suyo. La prueba de E5 (paquetes.alumna.ts)
      // pide una solicitud para el de 8 y la retira al terminar: la cuenta queda como empezó.
      {
        const { cancelBooking } = await import('../src/lib/booking/cancel');
        const { liftFreeze, requestFreeze, resolveFreeze } = await import('../src/lib/booking/freeze');
        const { diaLargo } = await import('../src/lib/alumna/calendario-pausa');
        const { vencePausaTexto } = await import('../src/lib/alumna/mis-clases-textos');
        const { studioInstant } = await import('../src/lib/booking/time');
        // El primer día con clases (mañana, o pasado si mañana no hay): antes de que venza el de 8 y después de las clases
        // de la mañana de ese día (las pruebas del 2c abren la primera que se puede reservar).
        const [claseSigue] = await db
          .insert(classSession)
          .values({ localDate: fechas[0], startsAt: studioInstant(fechas[0], '13:37'), durationMinutes: 50, coachId: coaches2d[0].id })
          .returning({ id: classSession.id });
        const sigue: Record<string, unknown> = {};
        for (const [i, ancho] of (['cel', 'compu'] as const).entries()) {
          const id = await nueva2d(`cambiasigue-${ancho}@prueba.mx`, 'Camila');
          await grantPackage(db, sistema, { studentId: id, typeKey: '8', startsOn: addDays(hoy, -28) }, ahora);
          await grantPackage(db, sistema, { studentId: id, typeKey: '12' }, ahora);
          const r = await book(db, alumnaDe(id), { studentId: id, classId: claseSigue.id }, ahora);
          sigue[ancho] = { reserva: r.bookingId, clase: await claseN(fechas[4 + i], 0) };
        }
        const tuClase: Record<string, unknown> = {};
        for (const [i, ancho] of (['cel', 'compu'] as const).entries()) {
          const id = await nueva2d(`tuclase-ocupa-${ancho}@prueba.mx`, 'Ocupa');
          await grantPackage(db, sistema, { studentId: id, typeKey: '12' }, ahora);
          const b = await book(db, alumnaDe(id), { studentId: id, classId: await delDia(fechas[4 + i], 'ultima') }, ahora);
          tuClase[ancho] = { ocupado: b.reformerId };
        }
        const conPausa = async (nombre: string, typeKey = '8') => {
          const id = await nueva2d(`congela-${nombre}@prueba.mx`, 'Sofía');
          const packageId = await grantPackage(db, sistema, { studentId: id, typeKey }, ahora);
          const { requestId } = await requestFreeze(db, alumnaDe(id), { studentId: id, packageId, fromDate: addDays(hoy, 3), toDate: addDays(hoy, 7), reason: 'viaje' }, ahora);
          return { id, packageId, requestId };
        };
        const revision = await conPausa('revision', '12');
        // Reservó y canceló a tiempo (le quedan las 12): «… · regresó a tu paquete» en Ver movimientos (paquetes.alumna.ts).
        const { bookingId: cancelada } = await book(db, alumnaDe(revision.id), { studentId: revision.id, classId: claseSigue.id }, ahora);
        await cancelBooking(db, alumnaDe(revision.id), { studentId: revision.id, bookingId: cancelada, expected: 'a_tiempo' }, ahora);
        const aceptada = await conPausa('aceptada');
        await resolveFreeze(db, sistema, { requestId: aceptada.requestId, accept: true }, ahora);
        const noSePudo = await conPausa('nosepudo');
        await resolveFreeze(db, sistema, { requestId: noSePudo.requestId, accept: false, note: 'Esas fechas ya están muy cerca. Pide otras y con gusto.' }, ahora);
        const usada = await conPausa('usada');
        await resolveFreeze(db, sistema, { requestId: usada.requestId, accept: true }, ahora);
        await liftFreeze(db, alumnaDe(usada.id), { studentId: usada.id, requestId: usada.requestId }, ahora);
        const fila = await nueva2d('congela-fila@prueba.mx', 'Fernanda');
        await grantPackage(db, sistema, { studentId: fila, typeKey: '8' }, ahora);
        const filaPaquete = await grantPackage(db, sistema, { studentId: fila, typeKey: '12' }, ahora);
        const dos = await nueva2d('congela-dos@prueba.mx', 'Sofía');
        await grantPackage(db, sistema, { studentId: dos, typeKey: '8' }, ahora);
        await grantPackage(db, sistema, { studentId: dos, typeKey: '12', startsOn: addDays(hoy, -5) }, ahora);
        // `quita-dos` (los dos anchos, solo mira): dos que corren, cada uno con su pausa aceptada. El de 8, que sirve
        // hoy, va arriba con la suya por empezar («Pausa aceptada»); el de 12, abajo, en pausa desde hoy. «Quitar la
        // pausa» de cada tarjeta abre la suya (`?quitar=pausa&paquete=`; revisión de los casos de Fable, 2026-12-05).
        const quita = await nueva2d('quita-dos@prueba.mx', 'Sofía');
        const ocho = await grantPackage(db, sistema, { studentId: quita, typeKey: '8' }, ahora);
        const doce = await grantPackage(db, sistema, { studentId: quita, typeKey: '12', startsOn: addDays(hoy, -5) }, ahora);
        for (const [packageId, desde, hasta] of [
          [doce, hoy, addDays(hoy, 2)],
          [ocho, addDays(hoy, 3), addDays(hoy, 4)],
        ] as const) {
          const r = await requestFreeze(db, alumnaDe(quita), { studentId: quita, packageId, fromDate: desde, toDate: hasta, reason: 'viaje' }, ahora);
          await resolveFreeze(db, sistema, { requestId: r.requestId, accept: true }, ahora);
        }
        // `avisos-<ancho>`: los casos 24 y 28 de Fable del 2f, repetidos en Mis clases (2026-12-05). Uno de 8 que sirve
        // hoy, con una solicitud en revisión (días sin clases suyas, más allá del horario: «Retirar solicitud»); uno de 12
        // dado con fecha fija, en pausa desde hoy («Quitar la pausa»), y dos clases a más de 6 horas (Tu clase, cambiar de
        // lugar, cancelar y cambiar de clase), propias.
        for (const [i, ancho] of (['cel', 'compu'] as const).entries()) {
          const id = await nueva2d(`avisos-${ancho}@prueba.mx`, 'Sofía');
          const ocho = await grantPackage(db, sistema, { studentId: id, typeKey: '8' }, ahora);
          const doce = await grantPackage(db, sistema, { studentId: id, typeKey: '12', startsOn: addDays(hoy, -5) }, ahora);
          const r = await requestFreeze(db, alumnaDe(id), { studentId: id, packageId: doce, fromDate: hoy, toDate: addDays(hoy, 2), reason: 'viaje' }, ahora);
          await resolveFreeze(db, sistema, { requestId: r.requestId, accept: true }, ahora);
          await requestFreeze(db, alumnaDe(id), { studentId: id, packageId: ocho, fromDate: addDays(hoy, 9), toDate: addDays(hoy, 10), reason: 'viaje' }, ahora);
          // Dos clases propias, a horas con minutos que no usa ninguna otra y antes de las del horario: así cambiar de
          // clase toma una de estas y ninguna del horario se llena (una llena no pasa el contraste del 2c). Las mismas dos
          // horas para las dos, en días distintos: los dos últimos con clases a 6 días o menos (dentro del horario
          // abierto). Con CAPTURAS no se crean (su prueba se salta): la semana de las capturas sale sin ellas.
          if (process.env.CAPTURAS) continue;
          const dia = fechas.filter((f) => f <= addDays(hoy, 6)).at(i === 0 ? -1 : -2)!;
          for (const hora of ['05:13', '05:29']) {
            const [c] = await db
              .insert(classSession)
              .values({ localDate: dia, startsAt: studioInstant(dia, hora), durationMinutes: 50, coachId: coaches2d[0].id })
              .returning({ id: classSession.id });
            await book(db, alumnaDe(id), { studentId: id, classId: c.id }, ahora);
          }
        }
        const vence = await nueva2d('congela-vence@prueba.mx', 'Sofía');
        const venceEn = finDeMes(addDays(hoy, 2)) ? 3 : 2;
        await grantPackage(db, sistema, { studentId: vence, typeKey: '8', startsOn: addDays(hoy, venceEn - 30) }, ahora);
        datos2d.tarea17 = {
          sigue,
          tuClase,
          fila: filaPaquete,
          // El paquete de otra alumna: Congelar no lo abre y enseña el suyo.
          ajeno: revision.packageId,
          vence: { despues: diaLargo(addDays(hoy, venceEn + 1)), aviso: vencePausaTexto(addDays(hoy, venceEn)) },
        };
      }

      // Ninguna clase queda con uno o ningún lugar libre (4 o 5 de 5) sin quererlo. Un día con tres clases (el sábado) hace que «la
      // tercera» sea también «la última», y en domingo y lunes también cae ahí la de Sofía: esa clase sale como «Último lugar»
      // (Clase llena la toma) y, ya llena, las pruebas de Mis clases no encuentran un lugar libre. Solo van así a propósito
      // las dos de «Último lugar» del 2c (se guardan al crearlas: más tarde, la de Congelar puede caer el mismo día y ser
      // la última) y `casiLlena`. Va antes de la lista de espera, que sí llena las suyas. Con CAPTURAS no se mira: sus
      // alumnas llenan clases a propósito y en esa base no corren estas pruebas.
      if (!process.env.CAPTURAS) {
        const { count } = await import('drizzle-orm');
        const { booking } = await import('../src/db/schema');
        const aProposito = new Set([...ultimoLugar2c, (datos2d.cambia as { casiLlena: string }).casiLlena]);
        const casiLlenas = (
          await db
            .select({ id: booking.classId, fecha: classSession.localDate, inicio: classSession.startsAt, n: count() })
            .from(booking)
            .innerJoin(classSession, eq(classSession.id, booking.classId))
            .where(and(eq(booking.status, 'reservada'), gte(classSession.startsAt, ahora)))
            .groupBy(booking.classId, classSession.localDate, classSession.startsAt)
        ).filter((c) => c.n >= 4 && !aProposito.has(c.id));
        if (casiLlenas.length > 0) {
          const quienes = async (id: string) =>
            (await db.select({ email: student.email }).from(booking).innerJoin(student, eq(student.id, booking.studentId)).where(and(eq(booking.classId, id), eq(booking.status, 'reservada')))).map((r) => r.email).join(', ');
          const cuales = (await Promise.all(casiLlenas.map(async (c) => `${c.fecha} ${c.inicio.toISOString()} (${await quienes(c.id)})`))).join('; ');
          throw new Error(`Datos de prueba: clases con uno o ningún lugar libre sin quererlo (hoy es ${hoy}): ${cuales}.`);
        }
      }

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
    for (const fecha of fechas.slice(0, 6)) {
      // Con la escena de la compra (E2E_ESCENA_COMPRA=1) las clases de las 10:00 son de sus fotos: ella las busca después y
      // necesita una con el reformer 3 libre y sin reservas (`scripts/e2e-datos-escena-compra.ts`, paso 4). Sin la escena,
      // la siembra no cambia (las fotos de la Red dependen de ella).
      const sinLas10 = process.env.E2E_ESCENA_COMPRA === '1' ? (await import('../src/lib/booking/time')).studioTime : null;
      const delDia = (await db.select({ id: classSession.id, startsAt: classSession.startsAt }).from(classSession).where(eq(classSession.localDate, fecha)).orderBy(asc(classSession.startsAt)))
        .filter((r) => !sinLas10 || sinLas10(r.startsAt) !== '10:00')
        .map((r) => r.id);
      candidatas.push(...delDia.slice(1).filter((id) => id !== ultima.id && !ultimoLugar2c.includes(id) && !conReserva.has(id)));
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
    // Cada una un milisegundo después de la otra: con la misma hora, «Lo último» del Inicio enseñaría cuatro al azar y la red del
    // panel saldría distinta en cada corrida.
    let sueltas = 0;
    const soltarUna = (r: { studentId: string; bookingId: string }) => cancelBooking(db, { kind: 'alumna', id: r.studentId }, r, new Date(ahora.getTime() + ++sueltas));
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
      // Anotada: Elena ya está en la lista. El quinto lugar es de Olga: con esa reserva prueba que en «cambiar de clase»
      // no hay lista de espera ni el renglón de sus lugares liberados (va a la clase llena de Elena con `llenaDia`).
      await reservar(anotada, 4);
      const cambiar = (await book(db, { kind: 'alumna', id: olga.id }, { studentId: olga.id, classId: anotada }, ahora)).bookingId;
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
      const [{ llenaDia }] = await db.select({ llenaDia: classSession.localDate }).from(classSession).where(eq(classSession.id, llena));
      casos[ancho] = { llena, anotada, tiempo, libre, oferta, noLoQuiero, cambiar, llenaDia };
    }
    // La coach del turno de la tarde de ese día (la de su última clase), para que las clases propias de abajo no pongan una
    // segunda coach en el turno; si ese día no tiene clases, la primera del equipo.
    const coachDelTurno = async (dia: string) => {
      const [turno] = await db.select({ id: classSession.coachId }).from(classSession).where(eq(classSession.localDate, dia)).orderBy(desc(classSession.startsAt)).limit(1);
      if (turno?.id) return turno.id;
      const [primera] = await db.select({ id: teamMember.id }).from(teamMember).orderBy(asc(teamMember.name)).limit(1);
      return primera.id;
    };
    // Inés: un lugar liberado y ya sin clases para ese día (G23, el renglón sin clases de Mis clases). Su paquete de 8 está
    // terminado («Ya no te quedan clases.»). Irene, lo mismo con una frase que parte en dos renglones («Tu paquete vence
    // antes de esta clase.»: su paquete de 8 vence pasado mañana); su prueba corta «No lo quiero» antes de llegar (sin
    // internet), así que no suelta nada. Cada una con su clase propia el último día del horario de prueba, a las 23:31 y
    // 23:35 (ninguna otra clase usa esas horas; el día todavía no se abre: nadie reserva ahí ni la ve en el horario), con la
    // oferta directo a la tabla y el reformer más alto apartado, sin llenar la clase; dura 4 horas. Sus pruebas solo miran:
    // las comparten los dos anchos.
    {
      const { reformer, studentPackage } = await import('../src/db/schema');
      const { studioInstant } = await import('../src/lib/booking/time');
      const [{ ultimoDia }] = await db.select({ ultimoDia: classSession.localDate }).from(classSession).orderBy(desc(classSession.startsAt)).limit(1);
      const coachSin = await coachDelTurno(ultimoDia);
      const [alto] = await db.select({ id: reformer.id }).from(reformer).where(eq(reformer.inUse, true)).orderBy(desc(reformer.number)).limit(1);
      const ofrecer = async (studentId: string, hora: string) => {
        const [c] = await db
          .insert(classSession)
          .values({ localDate: ultimoDia, startsAt: studioInstant(ultimoDia, hora), durationMinutes: 50, coachId: coachSin })
          .returning({ id: classSession.id });
        await db.insert(waitlistEntry).values({ classId: c.id, studentId, status: 'ofrecida', reformerId: alto.id, offeredAt: ahora, offerExpiresAt: new Date(ahora.getTime() + 4 * 60 * 60_000) });
      };
      const ines = otra('ofertasin@prueba.mx', 'Inés');
      await db.insert(student).values(ines);
      const paqueteInes = await grantPackage(db, sistema, { studentId: ines.id, typeKey: '8' }, ahora);
      await db.insert(creditMovement).values({ packageId: paqueteInes, studentId: ines.id, delta: -8, reason: 'ajuste', actorKind: 'sistema', note: 'Prueba: sus 8 clases ya tomadas' });
      await ofrecer(ines.id, '23:31');
      const irene = otra('ofertavence@prueba.mx', 'Irene');
      await db.insert(student).values(irene);
      const paqueteIrene = await grantPackage(db, sistema, { studentId: irene.id, typeKey: '8' }, ahora);
      await db.update(studentPackage).set({ expiresOn: addDays(hoy, 2) }).where(eq(studentPackage.id, paqueteIrene));
      await ofrecer(irene.id, '23:35');
    }
    // «No lo quiero» después de tomarlo en otro aparato (G24): una Yara por prueba y por ancho (`yatomado-<uso>-<ancho>`),
    // para que ninguna dependa de lo que gastó otra. Sus lugares liberados van en clases propias, a las 22 h de hoy + 7, el
    // último día del horario abierto (abreDias 7: se abre por fecha, a toda hora), que cae en la segunda página de la semana
    // y no ensucia la primera ni «Estos 7 días» (tampoco con CAPTURAS); a minutos que no usa ninguna otra clase y con la
    // coach del turno: no dependen de cuántas clases del horario queden libres y ninguna prueba las abre por ser la primera
    // del día. Como la de Inés, la oferta va directo a la tabla, con el reformer más alto apartado, sin
    // llenar la clase. Duran 4 horas y la primera de cada una vence antes (el aviso enseña primero la que vence antes,
    // G10): `aviso` y `yendo` tienen dos, para «1 de 2» y la línea de la siguiente; `clase`, `reloj` y `pestanas`, una.
    {
      const { reformer } = await import('../src/db/schema');
      const { studioInstant } = await import('../src/lib/booking/time');
      const [alto] = await db.select({ id: reformer.id }).from(reformer).where(eq(reformer.inUse, true)).orderBy(desc(reformer.number)).limit(1);
      const diaYa = addDays(hoy, 7);
      const coachYa = await coachDelTurno(diaYa);
      const usosYa = [
        ['aviso', 2],
        ['clase', 1],
        ['reloj', 1],
        ['yendo', 2],
        ['pestanas', 1],
      ] as const;
      let minuto = 1;
      for (const ancho of ['cel', 'compu'] as const) {
        for (const [uso, n] of usosYa) {
          const yara = otra(`yatomado-${uso}-${ancho}@prueba.mx`, 'Yara');
          await db.insert(student).values(yara);
          await grantPackage(db, sistema, { studentId: yara.id, typeKey: '12' }, ahora);
          for (let j = 0; j < n; j++) {
            const [c] = await db
              .insert(classSession)
              .values({ localDate: diaYa, startsAt: studioInstant(diaYa, `22:${String(minuto).padStart(2, '0')}`), durationMinutes: 50, coachId: coachYa })
              .returning({ id: classSession.id });
            minuto += 2;
            await db.insert(waitlistEntry).values({ classId: c.id, studentId: yara.id, status: 'ofrecida', reformerId: alto.id, offeredAt: ahora, offerExpiresAt: new Date(ahora.getTime() + 4 * 60 * 60_000 + j * 60_000) });
            if (j === 0) casos[ancho][`${uso}Ya`] = c.id;
          }
        }
      }
    }
    // El domingo que viene (nunca hoy) con una clase: así la semana de computadora va en 7 columnas (el domingo lleva columna
    // en todas las páginas si alguno del horario tiene clase) y la prueba de «Te espera» mide el caso justo (83.7 px a 1440
    // contra el umbral de 82). Sin ella, el domingo solo sale si una clase del 2d cae en domingo. Un domingo cae a hoy + 6 o
    // menos, en la primera página; en domingo, a hoy + 7 (la segunda, que sigue abierta). Es una clase propia a las 23:47
    // (ninguna otra usa esa hora), llena con una alumna propia por cada reformer en uso (reservas directo a la tabla, como
    // las del 2d): nadie la reserva ni se anota en su lista, y no es de Olga, Elena, Yara, Inés, Irene ni de los casos de
    // Fable. Con CAPTURAS no se crea: las capturas salen como el dibujo (y la prueba de las 7 columnas no corre).
    // Si es la única clase de ese domingo (todos los días menos el domingo: en domingo cae en hoy + 7, con las de Yara),
    // ese día de la tira no tiene nada que reservar: va a `diasSinLugar` de horario.json y `abrirUnaClase` no lo cuenta.
    const diasSinLugar: string[] = [];
    if (!process.env.CAPTURAS) {
      const { reformer, booking: reserva } = await import('../src/db/schema');
      const { studioInstant, weekdayOf } = await import('../src/lib/booking/time');
      const domingo = addDays(hoy, weekdayOf(hoy) === 6 ? 7 : 6 - weekdayOf(hoy));
      const coachDom = await coachDelTurno(domingo);
      const [dom] = await db
        .insert(classSession)
        .values({ localDate: domingo, startsAt: studioInstant(domingo, '23:47'), durationMinutes: 50, coachId: coachDom })
        .returning({ id: classSession.id });
      const lugares = await db.select({ id: reformer.id }).from(reformer).where(eq(reformer.inUse, true)).orderBy(asc(reformer.number));
      for (const [i, lugar] of lugares.entries()) {
        const a = otra(`domingo${i + 1}@prueba.mx`, 'Domingo');
        await db.insert(student).values(a);
        const paquete = await grantPackage(db, sistema, { studentId: a.id, typeKey: '8' }, ahora);
        await db.insert(reserva).values({ studentId: a.id, classId: dom.id, reformerId: lugar.id, packageId: paquete, status: 'reservada' });
      }
      const [otraDelDomingo] = await db
        .select({ id: classSession.id })
        .from(classSession)
        .where(and(eq(classSession.localDate, domingo), ne(classSession.id, dom.id)))
        .limit(1);
      if (!otraDelDomingo) diasSinLugar.push(domingo);
    }
    // Solo para las capturas (CAPTURAS=1), del repaso de fidelidad. Va al final: así las cuentas de arriba conservan su
    // celular, y nada de esto sale en otra foto (son alumnas propias y sus clases caen en un día que todavía no se abre).
    // - `cap2d-pausada`: su único paquete, en pausa desde hoy. No es `cap2d-enpausa`: cada correo pide 5 códigos
    //   cada 15 minutos como mucho, y ese ya entra cuatro veces en las capturas del 2d.
    // - `cap2d-unapausa`: dos paquetes a la vez y solo uno en pausa desde hoy («sigue el…» en su renglón, B2).
    // - `cap4c-<caso>`: varios paquetes con pausa, en revisión o por empezar (B2 y D-63; capturas-4c).
    // - `cap2e-yatomado-<ancho>`: un lugar liberado, para «Ya tomaste este lugar» (D-56; capturas-2e). Como los de Inés e
    //   Irene, en una clase propia del último día del horario de prueba, a las 23:39 y 23:43.
    if (process.env.CAPTURAS) {
      const { creditMovement, reformer, studentPackage } = await import('../src/db/schema');
      const { requestFreeze, resolveFreeze } = await import('../src/lib/booking/freeze');
      const { studioInstant } = await import('../src/lib/booking/time');
      for (const nombre of ['pausada', 'unapausa']) {
        const a = otra(`cap2d-${nombre}@prueba.mx`, 'Sofía');
        await db.insert(student).values(a);
        const packageId = await grantPackage(db, sistema, { studentId: a.id, typeKey: '8', startsOn: addDays(hoy, -5) }, ahora);
        if (nombre === 'unapausa') await grantPackage(db, sistema, { studentId: a.id, typeKey: '12', startsOn: hoy }, ahora);
        const { requestId } = await requestFreeze(db, { kind: 'alumna', id: a.id }, { studentId: a.id, packageId, fromDate: hoy, toDate: addDays(hoy, 4), reason: 'viaje' }, ahora);
        await resolveFreeze(db, sistema, { requestId, accept: true }, ahora);
      }

      // Cada paquete: su tipo, cuántas le quedan, desde cuándo, su estado y, si se lo cambió el estudio, su nombre.
      // `pausa`: en pausa desde hoy, hasta ese día; `aceptada`: la pausa, aceptada, empieza en 3 días; `no`: no se pudo, sin nota.
      type Cual = { tipo: string; quedan?: number; desde?: number; pausa?: number; revision?: true; aceptada?: true; no?: true; nombre?: string; antes?: true };
      const casos4c: Record<string, Cual[]> = {
        revision: [{ tipo: '8', quedan: 2, pausa: 13 }, { tipo: '12', revision: true }],
        dospausas: [{ tipo: '8', quedan: 2, pausa: 13 }, { tipo: '12', pausa: 14 }],
        luego: [{ tipo: '8', quedan: 2, pausa: 13 }, { tipo: '12', desde: 7 }],
        tres: [{ tipo: '8', quedan: 2, pausa: 13 }, { tipo: '12', revision: true }, { tipo: '16', pausa: 14 }],
        ilimitado: [{ tipo: 'ilimitado', pausa: 13 }, { tipo: '12' }],
        aceptada: [{ tipo: '8', quedan: 2, aceptada: true }, { tipo: '12' }],
        manana: [{ tipo: '8', quedan: 7 }, { tipo: '12', desde: 1 }],
        mes: [{ tipo: '8', quedan: 7 }, { tipo: '12', desde: 27 }],
        sinnota: [{ tipo: '8', quedan: 6, no: true }],
        verano: [{ tipo: '8', quedan: 6, nombre: 'Verano', antes: true }, { tipo: '12', quedan: 9, nombre: '12 clases para toda la familia' }],
      };
      for (const [caso, paquetes] of Object.entries(casos4c)) {
        const a = otra(`cap4c-${caso}@prueba.mx`, 'Sofía');
        await db.insert(student).values(a);
        for (const p of paquetes) {
          const packageId = await grantPackage(db, sistema, { studentId: a.id, typeKey: p.tipo, startsOn: addDays(hoy, p.desde ?? -5) }, ahora);
          const { classes } = (await db.select({ classes: studentPackage.classes }).from(studentPackage).where(eq(studentPackage.id, packageId)))[0];
          if (p.quedan !== undefined) await db.insert(creditMovement).values({ packageId, studentId: a.id, delta: p.quedan - classes!, reason: 'ajuste', actorKind: 'sistema' });
          if (p.nombre) await db.update(studentPackage).set({ name: p.nombre }).where(eq(studentPackage.id, packageId));
          // `antes`: empezó un día antes pero vence el mismo día: así el orden no lo decide el id (aleatorio en cada base) sino la fecha de inicio.
          if (p.antes) await db.update(studentPackage).set({ startsOn: addDays(hoy, -6) }).where(eq(studentPackage.id, packageId));
          if (p.pausa === undefined && !p.revision && !p.aceptada && !p.no) continue;
          const [fromDate, toDate] = p.revision ? [addDays(hoy, 8), addDays(hoy, 15)] : p.aceptada || p.no ? [addDays(hoy, 3), addDays(hoy, 7)] : [hoy, addDays(hoy, p.pausa!)];
          const { requestId } = await requestFreeze(db, { kind: 'alumna', id: a.id }, { studentId: a.id, packageId, fromDate, toDate, reason: 'viaje' }, ahora);
          if (!p.revision) await resolveFreeze(db, sistema, { requestId, accept: !p.no }, ahora);
        }
      }

      // `cap4c-primera`: su primera reserva, para «Reserva hecha» y lo que sigue (capturas-4c). No sirve `primera-cel`: la
      // comparte con reservar y las capturas del 2c, y quien reserve antes le quita lo de «primera» (`hecha.first`).
      const primera = otra('cap4c-primera@prueba.mx', 'Sofía');
      await db.insert(student).values(primera);
      await grantPackage(db, sistema, { studentId: primera.id, typeKey: '12' }, ahora);

      const [{ ultimoDia }] = await db.select({ ultimoDia: classSession.localDate }).from(classSession).orderBy(desc(classSession.startsAt)).limit(1);
      const coachId = await coachDelTurno(ultimoDia);
      const [alto] = await db.select({ id: reformer.id }).from(reformer).where(eq(reformer.inUse, true)).orderBy(desc(reformer.number)).limit(1);
      for (const [ancho, hora] of [
        ['cel', '23:39'],
        ['compu', '23:43'],
      ]) {
        const yara = otra(`cap2e-yatomado-${ancho}@prueba.mx`, 'Yara');
        await db.insert(student).values(yara);
        await grantPackage(db, sistema, { studentId: yara.id, typeKey: '12' }, ahora);
        const [c] = await db
          .insert(classSession)
          .values({ localDate: ultimoDia, startsAt: studioInstant(ultimoDia, hora), durationMinutes: 50, coachId })
          .returning({ id: classSession.id });
        await db.insert(waitlistEntry).values({ classId: c.id, studentId: yara.id, status: 'ofrecida', reformerId: alto.id, offeredAt: ahora, offerExpiresAt: new Date(ahora.getTime() + 4 * 60 * 60_000) });
      }
    }
    // ===== Clases (plan de Hoy y Clases, B2): lo que va cerca de ahora. Reglas y tabla en el plan, tarea B2, paso 12. =====
    const clasesJson: Record<string, unknown> = {};
    const { count, inArray } = await import('drizzle-orm');
    const { reformer: reformerC, studentHealth } = await import('../src/db/schema');
    const { studioInstant: instanteC, studioTime: horaC, timeLabel: etiquetaC, weekdayOf: diaSemC } = await import('../src/lib/booking/time');
    const { elDia: elDiaC } = await import('../src/lib/panel/clases/dia');
    const { getLegalTexts } = await import('../src/lib/legal/texts');
    const lugaresC = (await db.select({ id: reformerC.id }).from(reformerC).where(eq(reformerC.inUse, true)).orderBy(asc(reformerC.number))).map((r) => r.id);
    const [{ id: ximenaC }] = await db.select({ id: user.id }).from(user).where(eq(user.email, 'ximena@prueba.mx'));
    const fichaC = async (name: string) => (await db.select({ id: teamMember.id }).from(teamMember).where(eq(teamMember.name, name)))[0].id;
    const andreaC = await fichaC('Andrea Silva Tappan');
    const angeliaC = await fichaC('Angelia');
    const equipoC = { kind: 'equipo', id: ximenaC } as const;
    /** Una alumna de Clases (apellido «Clases») con su paquete. */
    const lejosC = { valor: false };
    const alumnaC = async (name: string, typeKey = '12') => {
      const a = { ...otra(`clases-${name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '-')}@prueba.mx`, name), lastName: 'Clases' };
      await db.insert(student).values(a);
      // Con E2E_ABRE_DIAS (30 días abiertos) lo «armado» queda a más de 40 días, fuera de los 30 de vigencia de un paquete que
      // empieza hoy: desde `lejosC` los paquetes empiezan en hoy + 30. Sin la variable no cambia nada.
      const desde = process.env.E2E_ABRE_DIAS && lejosC.valor ? { startsOn: addDays(hoy, 30) } : {};
      return { id: a.id, packageId: await grantPackage(db, sistema, { studentId: a.id, typeKey, ...desde }, ahora) };
    };
    /** El primer instante libre desde `t` (minuto a minuto): ninguna otra clase empieza ahí. */
    const libreC = async (t: Date) => {
      const d = new Date(t);
      d.setUTCSeconds(0, 0);
      while ((await db.select({ id: classSession.id }).from(classSession).where(eq(classSession.startsAt, d))).length > 0) d.setTime(d.getTime() + 60_000);
      return d;
    };
    const claseC = async (inicio: Date, coachId: string, durationMinutes = 50) =>
      (await db.insert(classSession).values({ localDate: studioDate(inicio), startsAt: inicio, durationMinutes, coachId }).returning({ id: classSession.id }))[0].id;
    /** Una reserva puesta directo: `book` no reserva una clase que ya empezó o ya pasó. */
    const directaC = async (a: { id: string; packageId: string }, classId: string, i: number, status = 'reservada', attendance: 'llego' | 'falta' | null = null) =>
      (await db.insert(booking).values({ studentId: a.id, classId, reformerId: lugaresC[i], packageId: a.packageId, status, attendance }).returning({ id: booking.id }))[0].id;
    const datoDeClase = (id: string, inicio: Date) => ({ id, dia: studioDate(inicio), hora: horaC(inicio), etiqueta: etiquetaC(horaC(inicio)) });

    if (CLASES_DATOS) {
      // La lista abierta: una clase de Angelia que empezó hace 10 minutos (nunca antes de las 00:01 de hoy, para que sea de
      // hoy), de 120 minutos. Ya empezada, la alumna no la puede reservar. Clara ya llegó; Fany trae lo de salud.
      const empezo = await libreC(new Date(Math.max(ahora.getTime() - 10 * 60_000, instanteC(hoy, '00:01').getTime())));
      const lista = await claseC(empezo, angeliaC, 120);
      await db.update(classSession).set({ staffNote: 'Clara llega 10 minutos antes.', staffNoteAt: ahora, staffNoteBy: ximenaC }).where(eq(classSession.id, lista));
      const [clara, diana, elsa, fany] = [await alumnaC('Clara'), await alumnaC('Diana'), await alumnaC('Elsa'), await alumnaC('Fany')];
      await directaC(clara, lista, 0, 'reservada', 'llego');
      for (const [i, a] of [diana, elsa, fany].entries()) await directaC(a, lista, i + 1);
      await db.insert(studentHealth).values({ studentId: fany.id, hasInjury: true, injury: 'Rodilla derecha', pregnant: false, consentAt: ahora, consentVersion: (await getLegalTexts(db)).permisoSalud.version });
      await db.update(student).set({ emergencyName: 'Luis', emergencyPhone: '+52 998 000 0000' }).where(eq(student.id, fany.id));
      clasesJson.lista = datoDeClase(lista, empezo);

      // Cancelar tarde: una clase llena que empieza en unas 2 horas; Lola, en espera. Llena, la alumna tampoco la reserva.
      const enDos = await libreC(new Date(ahora.getTime() + 2 * 3_600_000));
      const turno = await coachDelTurno(studioDate(enDos));
      // Ni Gaby (coach@), ni Valeria de Santiago Ruiz (coach-inicio@), ni Angelia: la coach de Clases no debe ver esta clase.
      const conCuenta = new Set([await fichaC('Gaby'), await fichaC('Valeria de Santiago Ruiz'), angeliaC]);
      const tarde = await claseC(enDos, conCuenta.has(turno) ? andreaC : turno);
      const enTarde = { ana: await alumnaC('Ana', '8'), pia: await alumnaC('Pía'), ilse: await alumnaC('Ilse', 'ilimitado'), rocio: await alumnaC('Rocío'), sara: await alumnaC('Sara') };
      const reservasTarde: Record<string, string> = {};
      for (const [k, a] of Object.entries(enTarde)) reservasTarde[k] = (await book(db, { kind: 'alumna', id: a.id }, { studentId: a.id, classId: tarde }, ahora)).bookingId;
      const lola = await alumnaC('Lola');
      await joinWaitlist(db, { kind: 'alumna', id: lola.id }, { studentId: lola.id, classId: tarde }, ahora);
      clasesJson.tarde = { ...datoDeClase(tarde, enDos), reservas: reservasTarde, alumnas: Object.fromEntries(Object.entries(enTarde).map(([k, a]) => [k, a.id])) };

      // Los días de estas dos: si ya no les queda nada que reservar, van a `diasSinLugar` (como el domingo de arriba).
      for (const d of new Set([hoy, studioDate(enDos)])) {
        const delDia = await db.select({ id: classSession.id, startsAt: classSession.startsAt }).from(classSession).where(and(eq(classSession.localDate, d), eq(classSession.status, 'programada')));
        let conLugar = false;
        for (const c of delDia) {
          if (c.startsAt.getTime() <= ahora.getTime()) continue;
          const [{ n }] = await db.select({ n: count() }).from(booking).where(and(eq(booking.classId, c.id), inArray(booking.status, ['reservada', 'tomada', 'falta'])));
          if (n < lugaresC.length) conLugar = true;
        }
        if (!conLugar && !diasSinLugar.includes(d)) diasSinLugar.push(d);
      }

      // Ya terminada, pero de hoy: una clase de Angelia que el reloj ya cerró (`closedAt`: vale a cualquier hora, también
      // pasada la medianoche). Su lista la marca la coach con «Llegó | Faltó» (Vera, sin marcar) y la corrige Gerencia (Zulma, «Llegó»), sin tocar
      // `pasado`, que B6 cuenta. Va después de lo de arriba: no mueve la hora de ninguna otra. Nunca antes de las 00:01: de las
      // 00:00 a la 1:15 caía a las 00:00, y el Inicio (después) pone la suya en punto y hacia atrás hasta las 00:00.
      const acabo = await libreC(new Date(Math.max(ahora.getTime() - 75 * 60_000, instanteC(hoy, '00:01').getTime())));
      const terminada = await claseC(acabo, angeliaC);
      await db.update(classSession).set({ closedAt: ahora }).where(eq(classSession.id, terminada));
      for (const [i, name] of ['Vera', 'Zulma'].entries()) await directaC(await alumnaC(name), terminada, i, 'tomada', name === 'Zulma' ? 'llego' : null);
      clasesJson.terminada = datoDeClase(terminada, acabo);
    }
    // Solo para las capturas (CAPTURAS=1): las pausas de arriba se pidieron todas a la misma hora y «Te esperan» (Inicio del
    // panel) las desempata por su id, al azar; la foto salía en otro orden en cada corrida. Aquí, a un milisegundo una de otra.
    if (process.env.CAPTURAS) {
      const { freezeRequest } = await import('../src/db/schema');
      const pausas = await db
        .select({ id: freezeRequest.id })
        .from(freezeRequest)
        .innerJoin(student, eq(student.id, freezeRequest.studentId))
        .where(eq(freezeRequest.status, 'en_revision'))
        .orderBy(asc(student.email), asc(freezeRequest.fromDate));
      for (const [i, p] of pausas.entries()) await db.update(freezeRequest).set({ createdAt: new Date(ahora.getTime() - (i + 1)) }).where(eq(freezeRequest.id, p.id));
    }
    // El Inicio del panel: va al final, para que las cuentas de arriba conserven su celular y sus clases.
    if (INICIO_DATOS) {
      // El martes de la semana pasada lo llena y lo cuenta Clases (B2: `pasado = addDays(lunes, -6)`), a las 8:00 y a las 9:00:
      // si Clases arma sus datos, el Inicio no pone clases ahí (los lunes y los miércoles su clase de las 8:00 caía ese día y la
      // preparación tronaba con `class_session_start_idx`). Sin Clases (grupos de la Red) el Inicio queda como estaba.
      const { weekdayOf } = await import('../src/lib/booking/time');
      const evitar = CLASES_DATOS ? addDays(addDays(hoy, -weekdayOf(hoy)), -6) : null;
      for (const d of await datosDelInicio(db, { hoy, ahora, otra, evitar })) if (!diasSinLugar.includes(d)) diasSinLugar.push(d);
    }
    mkdirSync('tests/e2e/.auth', { recursive: true });
    writeFileSync('tests/e2e/.auth/espera.json', JSON.stringify(casos));

    // ===== Alumnas (plan de Alumnas, tarea 5): lo cercano. Reglas y tabla en el plan, tarea 5, paso 12. =====
    // Con la red (CAPTURAS sin CAPTURAS_ALUMNAS) no se crea nada: la app de la alumna se ve igual que en su base.
    const ALUMNAS_DATOS = !process.env.CAPTURAS || !!process.env.CAPTURAS_ALUMNAS;
    const alumnasJson: Record<string, unknown> = {};
    const { count: cuentaA, inArray: enA } = await import('drizzle-orm');
    // `booking` y `waitlistEntry` ya los declara el archivo en este mismo alcance (el 2e-espera, renglón 668 en `bfc7abec`):
    // aquí van con otro nombre, o tsx no arranca («Identifier 'waitlistEntry' has already been declared»).
    const { booking: bookingA, freezeRequest, reformer: reformerA, studentHealth: saludA, studentNote, studentPackage, waitlistEntry: esperaA } = await import('../src/db/schema');
    const { studioInstant: instanteA, studioTime: horaA, timeLabel: etiquetaA, weekdayOf: diaSemA } = await import('../src/lib/booking/time');
    const { getBookingRules: reglasA } = await import('../src/lib/booking/rules');
    const { getLegalTexts: legalesA } = await import('../src/lib/legal/texts');
    const { comoEquipo } = await import('../src/lib/equipo/acceso');
    const { getRoleTemplate } = await import('../src/lib/permissions/service');
    const { venderPaquete } = await import('../src/lib/equipo/ventas');
    const { listaAlumnas } = await import('../src/lib/equipo/alumnas');
    const { fichaAlumna } = await import('../src/lib/equipo/ficha');
    const { ajustarPaquete, devolverClase } = await import('../src/lib/equipo/saldo');
    const DIA_MS = 86_400_000;
    const NOTA_A = 'Prefiere las clases de la mañana y el lugar 1.';
    const lugaresA = (await db.select({ id: reformerA.id }).from(reformerA).where(eq(reformerA.inUse, true)).orderBy(asc(reformerA.number))).map((r) => r.id);
    const [{ id: ximenaA }] = await db.select({ id: user.id }).from(user).where(eq(user.email, 'ximena@prueba.mx'));
    const [{ id: andreaA }] = await db.select({ id: teamMember.id }).from(teamMember).where(eq(teamMember.name, 'Andrea Silva Tappan'));
    const gerenciaA = await comoEquipo(db, { id: ximenaA, name: 'Ximena', permissions: new Set(await getRoleTemplate(db, 'duena')), role: 'duena' });
    const actorA = { kind: 'equipo', id: ximenaA } as const;
    const sinAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '.');
    /**
     * Una alumna con el nombre del dibujo. `alta`: hace cuántos días (`createdAt`, que cuenta para «Nuevas», y `memberSince`,
     * «Alumna desde»); el correo, `nombre.apellido@alumnasprueba.mx` salvo que se dé; `phone` y `birthDate` en null: le faltan sus datos.
     */
    const alumnaA = async (name: string, lastName: string, o: { correo?: string; alta?: number; phone?: string | null; birthDate?: string | null } = {}) => {
      const alta = o.alta ?? 200;
      const a = {
        ...otra(o.correo ?? `${sinAcento(name)}.${sinAcento(lastName)}@alumnasprueba.mx`, name),
        lastName,
        createdAt: new Date(ahora.getTime() - alta * DIA_MS),
        memberSince: addDays(hoy, -alta),
        ...(o.phone === undefined ? {} : { phone: o.phone }),
        ...(o.birthDate === undefined ? {} : { birthDate: o.birthDate }),
      };
      await db.insert(student).values(a);
      return a;
    };
    /**
     * Un paquete de la semilla (`src/lib/booking/seed-data.ts`: `muestra`, `suelta`, `8`, `12`, `16` e `ilimitado`) que empezó
     * hace `hace` días (negativo: empieza después); sin `hace`, como lo da hoy el estudio (en fila si ya tiene uno).
     */
    const paqueteA = (studentId: string, typeKey: string, hace?: number) =>
      grantPackage(db, sistema, { studentId, typeKey, ...(hace === undefined ? {} : { startsOn: addDays(hoy, -hace) }) }, ahora);
    const conPaqueteA = async (name: string, lastName: string, typeKey: string, hace: number, alta?: number) => {
      const a = await alumnaA(name, lastName, { alta });
      return { ...a, packageId: await paqueteA(a.id, typeKey, hace) };
    };
    /** Clases ya gastadas, sin reservas a la vista (a la lista solo le importa su saldo), con fecha de hace `hace` días: no salen como de hoy. */
    const gastadasA = (studentId: string, packageId: string, n: number, hace: number) =>
      db.insert(creditMovement).values({ packageId, studentId, delta: -n, reason: 'ajuste', actorKind: 'sistema', note: 'Prueba de Alumnas: clases ya tomadas', createdAt: new Date(ahora.getTime() - hace * DIA_MS) });
    /** El primer instante libre desde `t` (minuto a minuto): `class_session_start_idx` es único. */
    const libreA = async (t: Date) => {
      const d = new Date(t);
      d.setUTCSeconds(0, 0);
      while ((await db.select({ id: classSession.id }).from(classSession).where(eq(classSession.startsAt, d))).length > 0) d.setTime(d.getTime() + 60_000);
      return d;
    };
    // El martes de la semana pasada lo llena y lo cuenta Clases (B2: `pasado = addDays(lunes, -6)`, con el lunes de esta
    // semana): ninguna clase de Alumnas cae ahí (regla 9; `pasadasA` y el candado del final de la tercera parte).
    const martesDeClasesA = addDays(addDays(hoy, -diaSemA(hoy)), -6);
    /** Las clases que crea Alumnas, con su día, para los candados del final de la tercera parte. */
    const clasesDeA: { id: string; dia: string }[] = [];
    const claseA = async (inicio: Date, durationMinutes = 50) => {
      const [{ id }] = await db.insert(classSession).values({ localDate: studioDate(inicio), startsAt: inicio, durationMinutes, coachId: andreaA }).returning({ id: classSession.id });
      clasesDeA.push({ id, dia: studioDate(inicio) });
      return id;
    };
    const datoA = (id: string, inicio: Date) => ({ id, dia: studioDate(inicio), hora: horaA(inicio), etiqueta: etiquetaA(horaA(inicio)) });
    type EstadoA = 'reservada' | 'tomada' | 'falta' | 'cancelada_tarde';
    /**
     * Una reserva puesta directo (`book` no reserva una clase que ya empezó o pasó), con su movimiento: así cuadran los
     * círculos. `cuando`: la fecha de la reserva y de su movimiento (las pasadas, la hora de su clase, para que «Lo que ha
     * pasado» las ponga en su día y en su orden); sin él, ahora.
     */
    const directaA = async (studentId: string, packageId: string, classId: string, lugar: number, status: EstadoA = 'reservada', cuando?: Date) => {
      const attendance = status === 'tomada' ? 'llego' : status === 'falta' ? 'falta' : null;
      const fecha = cuando ? { createdAt: cuando } : {};
      const [{ id }] = await db.insert(bookingA).values({ studentId, classId, reformerId: lugaresA[lugar], packageId, status, attendance, ...fecha }).returning({ id: bookingA.id });
      await db.insert(creditMovement).values({ packageId, studentId, delta: -1, reason: 'reserva', bookingId: id, actorKind: 'sistema', note: 'Prueba de Alumnas', ...fecha });
      return id;
    };
    /**
     * Clases pasadas (cerradas), una por `[días atrás, estado]`, a las 9:00 AM o al primer minuto libre. Si el día es el martes
     * de Clases, la clase va un día después (`atras − 1`: sigue dentro de su paquete, y en ninguna lista de abajo ese día es
     * otro de la misma lista). Devuelve las reservas.
     */
    const pasadasA = async (studentId: string, packageId: string, cuales: [number, EstadoA][]) => {
      const ids: string[] = [];
      for (const [atras, status] of cuales) {
        const dia = addDays(hoy, -atras) === martesDeClasesA ? addDays(hoy, 1 - atras) : addDays(hoy, -atras);
        const inicio = await libreA(instanteA(dia, '09:00'));
        const c = await claseA(inicio);
        await db.update(classSession).set({ closedAt: ahora }).where(eq(classSession.id, c));
        ids.push(await directaA(studentId, packageId, c, 0, status, inicio));
      }
      return ids;
    };
    /** Su muestra, tomada hace `hace` días, y nada más. Con más de `nuevaDias` (30) su seña es «Sin clases», no «Solo su muestra». */
    const soloMuestraA = async (studentId: string, hace: number) => pasadasA(studentId, await paqueteA(studentId, 'muestra', hace + 1), [[hace, 'tomada']]);
    /** Su ficha como la ve Gerencia (`fichaAlumna`): para comprobar al preparar y para guardar lo que la pantalla pinta. */
    const fichaA = (id: string) => fichaAlumna(db, gerenciaA, id, ahora);
    /**
     * «Cambiarla» sale solo a tiempo de cancelar (cambio aceptado 26 de Hoy y Clases; la ficha ya lo pedía: `puedeCambiar`,
     * src/lib/equipo/ficha.ts:132). Truena si la ficha (la regla del servidor) no ofrece «Cambiarla» en `cuantas` de sus
     * clases, o si una de las que la ofrecen empieza en menos de `cancelarHoras` + 1 desde ahora: así sigue a tiempo mientras
     * corren las pruebas, a cualquier hora del día (regla 8: sin cruzar la medianoche; la más justa, mañana a las 7:00, queda
     * a 7 horas o más). Con `cuantas` en 0, ninguna de sus clases la ofrece (las de unas 3 horas).
     */
    const cambiablesA = async (quien: string, studentId: string, cuantas: number) => {
      const { cancelarHoras } = await reglasA(db);
      const si = (await fichaA(studentId)).clases.proximas.filter((c) => c.puedeCambiar);
      if (si.length !== cuantas) throw new Error(`Datos de Alumnas: a ${quien} la ficha le ofrece «Cambiarla» en ${si.length} clases y deben ser ${cuantas} (solo a tiempo de cancelar, ${cancelarHoras} horas antes; hoy ${hoy}).`);
      for (const c of si) {
        if (instanteA(c.localDate, c.time).getTime() - ahora.getTime() < (cancelarHoras + 1) * 3_600_000) throw new Error(`Datos de Alumnas: la clase de ${quien} (${c.localDate} ${c.time}) está demasiado cerca: «Cambiarla» dejaría de salir mientras corren las pruebas.`);
      }
    };
    const salud = async (studentId: string, s: { hasInjury: boolean; injury?: string; pregnant: boolean; emergencyName: string; emergencyPhone: string }) => {
      // El contacto vive en `student` desde la 0028; lo demás, en su salud.
      const { emergencyName, emergencyPhone, ...h } = s;
      await db.update(student).set({ emergencyName, emergencyPhone }).where(eq(student.id, studentId));
      return db.insert(saludA).values({ studentId, injury: '', ...h, consentAt: ahora, consentVersion: (await legalesA(db)).permisoSalud.version });
    };
    /** Cómo va cada una en `alumnas.json` (regla 7): nombre y apellido; solo el nombre (la 8); la forma de la 10 a la 12; la de la 4. */
    const yo = (a: { id: string; name: string; lastName: string }) => ({ id: a.id, nombre: `${a.name} ${a.lastName}` });
    const suyo = (a: { id: string; name: string }) => ({ id: a.id, nombre: a.name });
    const deHoja = (a: { id: string; name: string }) => ({ studentId: a.id, nombre: a.name });
    const paraVender = (a: { id: string; name: string; lastName: string }) => ({ id: a.id, name: a.name, lastName: a.lastName });
    const rellenosA: { id: string; packageId: string }[] = [];
    /** Clase llena: `quienes` en los primeros lugares y rellenos hasta el último (la alumna no la puede reservar). */
    const llenaA = async (classId: string, quienes: { id: string; packageId: string }[]) => {
      const ids: string[] = [];
      for (const [i, q] of quienes.entries()) ids.push(await directaA(q.id, q.packageId, classId, i));
      for (let i = quienes.length; i < lugaresA.length; i++) await directaA(rellenosA[i - quienes.length].id, rellenosA[i - quienes.length].packageId, classId, i);
      return ids;
    };
    const tresA: { id: string; packageId: string }[] = [];

    if (ALUMNAS_DATOS) {
      for (let n = 1; n < lugaresA.length; n++) rellenosA.push(await conPaqueteA('Relleno', `Alumnas ${n}`, '12', 0));
      for (const [n, ap] of [['Camila', 'Novelo'], ['Andrea', 'Lizama'], ['Valentina', 'Solís']]) tresA.push(await conPaqueteA(n, ap, '12', 0));
      const reglasAl = await reglasA(db);

      // La 15 (dentro de Clases): «Llegó sin reserva» en una de hoy que empezó hace 5 minutos (nunca antes de las 00:01) y dura
      // 180: Camila en el lugar 1 y cuatro libres (la nueva, la que no tiene clases, la que sí y la que gana el lugar).
      const empezo = await libreA(new Date(Math.max(ahora.getTime() - 5 * 60_000, instanteA(hoy, '00:01').getTime())));
      const llego = await claseA(empezo, 180);
      await directaA(tresA[0].id, tresA[0].packageId, llego, 0);
      // La muestra de la 13 (`/panel/muestrario/llego?clase=`): como `llego` (de hoy, ya empezada: `llegada` y sin aviso), un
      // minuto después y con sus 5 lugares libres. **Ninguna prueba la reserva**: la 15 gasta los libres de `llego`.
      const inicioMuestraLlego = await libreA(empezo);
      const muestraLlego = await claseA(inicioMuestraLlego, 180);
      const lilia = await alumnaA('Lilia', 'Canto', { alta: 50 });
      await soloMuestraA(lilia.id, 40);
      const mayra = await conPaqueteA('Mayra', 'Che', '12', 0, 70);
      const wendy = await conPaqueteA('Wendy', 'Caamal', '12', 0, 80);

      // A menos de 6 horas no sale «Cambiarla» (12 y 15): en unas 3 horas desde que se prepara, llena. Gabriela en el lugar 1
      // (`cambiarPronto`) e Irma en el 2 (`entradas.porEmpezar`: la 15 le cancela y le vuelve a reservar, y queda llena otra
      // vez). Se arma con `ahora` + 3 h: a menos de 6 horas y sin empezar a cualquier hora en que corran las pruebas (si
      // empiezan antes de que pasen unas 3 horas desde la preparación); cae hoy solo si se prepara antes de las 9:00 PM (después,
      // mañana de madrugada: la 15 salta su caso «de hoy»; regla 8).
      const enTres = await libreA(new Date(ahora.getTime() + 3 * 3_600_000));
      const pronto = await claseA(enTres);
      // Con los datos del Inicio (las pruebas, sin CAPTURAS) se llama Graciela: la de aquí viene hoy por primera vez y sale en
      // «Para celebrar hoy», junto a la Gabriela del Inicio que cumple años; con dos Gabrielas el Inicio les pone apellido
      // (`seConfunde`) y sus pruebas la buscan por su nombre de pila. En las capturas de Alumnas (sin el Inicio), Gabriela, como el dibujo.
      const gabriela = await conPaqueteA(INICIO_DATOS ? 'Graciela' : 'Gabriela', 'Puc', '12', 0, 100);
      const irma = await conPaqueteA('Irma', 'Couoh', '12', 0, 110);
      const [reservaPronto] = await llenaA(pronto, [gabriela, irma]);

      // Mañana a las 7:00 AM, llena: Sofía (la ficha de la 7 y la nota que mira la 8), Nora (la nota que escribe la 8) y Ana Lucía (ajustar, 11).
      const sofia = await conPaqueteA('Sofía', 'Herrera', '8', 5, 270);
      await pasadasA(sofia.id, sofia.packageId, [[4, 'tomada'], [3, 'falta'], [2, 'tomada'], [1, 'cancelada_tarde']]);
      const enFila = await paqueteA(sofia.id, '12'); // ya tiene uno vigente: el estudio lo pone en fila
      const [fila] = await db.select({ followsId: studentPackage.followsId, name: studentPackage.name }).from(studentPackage).where(eq(studentPackage.id, enFila));
      if (!fila?.followsId) throw new Error('Datos de Alumnas: el paquete de 12 de Sofía no quedó en fila.');
      await db.insert(studentNote).values({ studentId: sofia.id, text: NOTA_A, updatedAt: ahora, updatedBy: ximenaA });
      await salud(sofia.id, { hasInjury: false, pregnant: false, emergencyName: 'Laura Herrera', emergencyPhone: '+52 998 110 2233' });
      const nora = await conPaqueteA('Nora', 'Puerto', '12', 0, 120);
      const anaLucia = await conPaqueteA('Ana Lucía', 'Pech', '8', 6, 240);
      await pasadasA(anaLucia.id, anaLucia.packageId, [[5, 'tomada'], [4, 'tomada'], [3, 'tomada'], [2, 'tomada']]);
      const manana = await libreA(instanteA(addDays(hoy, 1), '07:00'));
      if (horaA(manana) !== '07:00') throw new Error('Datos de Alumnas: mañana a las 7:00 AM ya hay otra clase (la ficha de la 7 busca «Mañana, 7 AM»).');
      const siete = await claseA(manana);
      await llenaA(siete, [sofia, nora, anaLucia]);
      for (const [quien, a] of [['ficha.completa', sofia], ['ajustar', anaLucia]] as const) {
        const q = (await fichaA(a.id)).paquete?.quedan;
        if (q !== 3) throw new Error(`Datos de Alumnas: a ${quien} le tienen que quedar 3 y le quedan ${q}.`);
      }

      // «Cambiarla» con su clase llena y alguien en espera (12). Su lugar solo pasa a la fila con la reserva abierta y por turnos
      // (`offerFreePlaces`): va en el último día que ve la alumna (hoy + abreDias). A las 9:00 PM, llena, con Zoila en espera;
      // a las 10:00 PM (después de que acaba la de las 9:00), 3 ocupados y 2 libres: la única de Alumnas que la alumna puede reservar (regla 2).
      // Con E2E_ABRE_DIAS=30 desde un viernes ese día es un domingo: el estudio no atiende y, como queda después de lo armado
      // (hoy + 14), el candado de más abajo (regla 9) lo rechaza. Ahí va el último día que sí atiende (el sábado).
      let diaX = addDays(hoy, reglasAl.abreDias);
      if (process.env.E2E_ABRE_DIAS) {
        const atencionX = await (await import('../src/lib/booking/clase-extra')).horarioDeAtencion(db);
        while (atencionX[diaSemA(diaX)].length === 0) diaX = addDays(diaX, -1);
      }
      const llenaX = await claseA(await libreA(instanteA(diaX, '21:00')));
      const ofelia = await conPaqueteA('Ofelia', 'Chi', '12', 0, 130);
      const [reservaOfelia] = await llenaA(llenaX, [ofelia]);
      const zoila = await conPaqueteA('Zoila', 'Kantún', '12', 0, 140);
      await db.insert(esperaA).values({ classId: llenaX, studentId: zoila.id });
      const lasDiez = await libreA(instanteA(diaX, '22:00'));
      const conLugarX = await claseA(lasDiez);
      for (const [i, a] of tresA.entries()) await directaA(a.id, a.packageId, conLugarX, i);

      // Sus días: si ya no les queda nada que reservar, van a `diasSinLugar` (como el domingo de arriba y como B2).
      for (const d of new Set([studioDate(empezo), studioDate(enTres), studioDate(manana), diaX])) {
        const delDia = await db.select({ id: classSession.id, startsAt: classSession.startsAt }).from(classSession).where(and(eq(classSession.localDate, d), eq(classSession.status, 'programada')));
        let conLugar = false;
        for (const c of delDia) {
          if (c.startsAt.getTime() <= ahora.getTime()) continue;
          const [{ n }] = await db.select({ n: cuentaA() }).from(bookingA).where(and(eq(bookingA.classId, c.id), enA(bookingA.status, ['reservada', 'tomada', 'falta'])));
          if (n < lugaresA.length) conLugar = true;
        }
        if (!conLugar && !diasSinLugar.includes(d)) diasSinLugar.push(d);
      }
      const senaDeLilia = (await fichaA(lilia.id)).sena?.tipo ?? null;
      if (senaDeLilia !== 'sin_clases') throw new Error(`Datos de Alumnas: entradas.sinClases tiene que salir «Sin clases» y salió ${senaDeLilia} (hoy ${hoy}).`);
      // Una sola clase con «Cambiarla», a tiempo a cualquier hora (regla 10); las de unas 3 horas, ninguna.
      await cambiablesA('ficha.completa', sofia.id, 1);
      await cambiablesA('cambiarLlena', ofelia.id, 1);
      await cambiablesA('cambiarPronto', gabriela.id, 0);
      await cambiablesA('entradas.porEmpezar', irma.id, 0);
      Object.assign(alumnasJson, {
        hoy,
        ficha: { completa: { ...yo(sofia), fila: fila.name } },
        secciones: { conNota: { ...suyo(sofia), correo: sofia.email, nota: NOTA_A }, nota: { ...suyo(nora), correo: nora.email, claseId: siete } },
        ajustar: { ...deHoja(anaLucia), packageId: anaLucia.packageId, quedan: 3, claseReservada: studioDate(manana) },
        cambiarLlena: { studentId: ofelia.id, bookingId: reservaOfelia, otraHora: etiquetaA(horaA(lasDiez)) },
        cambiarPronto: { studentId: gabriela.id, bookingId: reservaPronto },
        entradas: { llego: datoA(llego, empezo), muestraLlego: datoA(muestraLlego, inicioMuestraLlego), sinClases: yo(lilia), conClases: yo(mayra), ganaLugar: yo(wendy), porEmpezar: { ...yo(irma), clase: datoA(pronto, enTres) } },
      });
    }

    // D2: alumnas con textos por aceptar. `dos`: aceptó antes de los dos cambios (Privacidad sin partes y Términos con
    // dos). `uno`: aceptó la versión de Privacidad (le falta Términos). `acepta`: como `uno`, para la prueba que acepta.
    if (TEXTOS_DATOS) for (const ancho of ['cel', 'compu']) {
      await db.insert(student).values([
        { ...otra(`textos-dos-${ancho}@prueba.mx`, ESCENA_AJUSTES ? 'Sofía' : 'Inés'), termsVersion: '2026-11' },
        { ...otra(`textos-uno-${ancho}@prueba.mx`, ESCENA_AJUSTES ? 'Sofía' : 'Tere'), termsVersion: '2026-11-20' },
        { ...otra(`textos-acepta-${ancho}@prueba.mx`, ESCENA_AJUSTES ? 'Sofía' : 'Rocío'), termsVersion: '2026-11-20' },
      ]);
    }

    // C6 (textos-ida-y-vuelta.alfinal.ts): con paquete; elige lugar mientras Gerencia cambia los Términos. Como las de D2,
    // fuera de las bases de la Red.
    if (TEXTOS_DATOS) {
      const lia = otra('textos-reserva@prueba.mx', 'Lía');
      await db.insert(student).values(lia);
      await grantPackage(db, sistema, { studentId: lia.id, typeKey: '12' }, ahora);
    }

    // La escena de las fotos de la tira larga (D1): al final, para elegir un día que ninguna de las de arriba tocó.
    if (ESCENA_AJUSTES) await (await import('./e2e-datos-escena-ajustes')).prepararEscenaAjustes(db, ahora, FIXTURES, sofia.id);

    // Los días que tienen clase, ya con todas las de arriba: la tira del horario empieza en el primero desde hoy, que no
    // siempre es hoy (las clases nacen solo hacia adelante; pasada la última del día, o en domingo, empieza mañana).
    // horario.alumna.ts lo lee para saber si el primer botón es «HOY» sin depender de la hora a la que se corre.
    // `diasSinLugar`: los de la tira en que no hay nada que reservar (arriba); `abrirUnaClase` y `elegirDia` no los cuentan.
    // `claseDeSofia`: la clase que Sofía ya tiene reservada (`ultima`, arriba), para «si ya tiene lugar» de reservar.alumna.ts.
    {
      const dias = await db.selectDistinct({ d: classSession.localDate }).from(classSession).where(and(eq(classSession.status, 'programada'), gte(classSession.localDate, hoy))).orderBy(asc(classSession.localDate));
      mkdirSync(FIXTURES, { recursive: true });
      writeFileSync(`${FIXTURES}/horario.json`, JSON.stringify({ diasConClase: dias.map((r) => r.d), diasSinLugar, claseDeSofia: ultima.id }, null, 2));
    }

    // ===== Alumnas (tarea 5): la lista, las fichas que se miran, las que cambian y lo que va después de lo armado. =====
    // Nada de esto lo ve la alumna: va en días pasados o después de lo armado.
    if (ALUMNAS_DATOS) {
      const { readState: estadoA } = await import('../src/lib/system-state');
      const { horarioDeAtencion: atencionDeA } = await import('../src/lib/booking/clase-extra');
      const { spanDays: diasDePausaA } = await import('../src/lib/booking/decide');
      const previo = alumnasJson as { ficha: object; secciones: object; entradas: object };

      // La lista (6): siete que nadie cambia, una por filtro y una sin seña (regla 5). Correo `<clave>@listaprueba.mx`: la 6
      // busca `sinsena@listaprueba` para un filtro vacío. Paula, además, no tiene celular ni cumpleaños (`secciones.faltanDatos`).
      const tania = await alumnaA('Tania', 'Aguilar', { correo: 'solomuestra@listaprueba.mx', alta: 8 });
      await pasadasA(tania.id, await paqueteA(tania.id, 'muestra', 7), [[7, 'tomada']]);
      const natalia = await alumnaA('Natalia', 'Burgos', { correo: 'sinclases@listaprueba.mx', alta: 120 });
      await gastadasA(natalia.id, await paqueteA(natalia.id, '8', 25), 8, 25);
      const daniela = await alumnaA('Daniela', 'Uc', { correo: 'vencenpronto@listaprueba.mx', alta: 150 });
      // Sus 9 de 12, tomadas de verdad (reservas cerradas, antes de esta semana): su ficha enseña un círculo por clase del
      // paquete (Fable 11, 2026-12-11; con `gastadasA` salían 3 círculos de 12: las 9 bajaban con un ajuste, sin reserva).
      await pasadasA(daniela.id, await paqueteA(daniela.id, '12', 27), [26, 24, 22, 20, 18, 16, 14, 12, 10].map((atras): [number, EstadoA] => [atras, 'tomada']));
      const lorena = await alumnaA('Lorena', 'Zapata', { correo: 'sinvenir@listaprueba.mx', alta: 160 });
      await gastadasA(lorena.id, await paqueteA(lorena.id, '16', 35), 10, 35);
      const paola = await alumnaA('Paola', 'Rivero', { correo: 'enpausa@listaprueba.mx', alta: 180 });
      const paolaPaq = await paqueteA(paola.id, 'ilimitado', 10);
      // Directo en la base, ya aceptada, y con lo que hace el servidor al aceptarla (`resolveFreeze`, src/lib/booking/freeze.ts):
      // su vencimiento se recorre los días de la pausa (10), para que su ficha diga la fecha que daría la app.
      const pausaPaola = { from: addDays(hoy, -2), to: addDays(hoy, 7) };
      await db.insert(freezeRequest).values({ packageId: paolaPaq, studentId: paola.id, fromDate: pausaPaola.from, toDate: pausaPaola.to, reason: 'viaje', status: 'aceptada', decidedBy: ximenaA, decidedAt: ahora });
      const [{ expiresOn: venciaPaola }] = await db.select({ expiresOn: studentPackage.expiresOn }).from(studentPackage).where(eq(studentPackage.id, paolaPaq));
      await db.update(studentPackage).set({ expiresOn: addDays(venciaPaola, diasDePausaA(pausaPaola.from, pausaPaola.to)) }).where(eq(studentPackage.id, paolaPaq));
      const paula = await alumnaA('Paula', 'Méndez', { correo: 'nueva@listaprueba.mx', alta: 0, phone: null, birthDate: null });
      await paqueteA(paula.id, '12', 0);
      const valeria = await alumnaA('Valeria', 'Chan', { correo: 'sinsena@listaprueba.mx', alta: 200 });
      await gastadasA(valeria.id, await paqueteA(valeria.id, '8', 5), 3, 5);
      const idsLista = { soloMuestra: tania.id, sinClases: natalia.id, vencenPronto: daniela.id, sinVenir: lorena.id, enPausa: paola.id, nueva: paula.id, sinSena: valeria.id };
      // Cada una con la seña de su clave, según el servidor; si no, la preparación truena con el motivo.
      const lista = await listaAlumnas(db, gerenciaA, { filtro: 'todas', q: 'listaprueba' }, ahora);
      const senaDeA = (id: string) => lista.alumnas.find((x) => x.id === id)?.sena ?? null;
      const esperada = { soloMuestra: 'solo_muestra', sinClases: 'sin_clases', vencenPronto: 'vence', sinVenir: 'sin_venir', enPausa: 'en_pausa', nueva: 'nueva', sinSena: null } as const;
      for (const [k, id] of Object.entries(idsLista)) {
        if ((senaDeA(id)?.tipo ?? null) !== esperada[k as keyof typeof esperada]) throw new Error(`Datos de Alumnas: ${k} salió con la seña ${JSON.stringify(senaDeA(id))} (hoy ${hoy}).`);
      }
      // «No han vuelto» (4b §6): su 8 venció hace unos 40 días. Con otro correo, para que la búsqueda siga siendo de siete, y
      // directo en la base con su propio celular: `alumnaA` toma siempre el siguiente (`celular`) y recorrería los de las demás.
      const miriam = {
        id: randomUUID(), name: 'Miriam', lastName: 'Cocom', email: 'miriam.cocom@alumnasprueba.mx', ...comun, phone: '+52 998 111 2059',
        createdAt: new Date(ahora.getTime() - 220 * DIA_MS), memberSince: addDays(hoy, -220),
      };
      await db.insert(student).values(miriam);
      await paqueteA(miriam.id, '8', 70);
      const noHanVuelto = await listaAlumnas(db, gerenciaA, { filtro: 'no_han_vuelto', q: '' }, ahora);
      if (!noHanVuelto.alumnas.some((x) => x.id === miriam.id)) throw new Error(`Datos de Alumnas: Miriam tiene que salir en «No han vuelto» (hoy ${hoy}).`);
      const diasDe = (id: string) => {
        const s = senaDeA(id);
        return s && 'dias' in s ? s.dias : 0;
      };

      // Las fichas que solo se miran (7): Lucía (Ilimitado; también `ilimitado` de la 11), Olga (nada; también `secciones.vacia`)
      // y Mariana (16 clases).
      const lucia = await conPaqueteA('Lucía', 'Peraza', 'ilimitado', 10, 300);
      await salud(lucia.id, { hasInjury: false, pregnant: true, emergencyName: 'Iván Peraza', emergencyPhone: '+52 998 111 1166' });
      const olga = await alumnaA('Olga', 'Balam', { alta: 60 });
      const mariana = await conPaqueteA('Mariana', 'Ortiz', '16', 15, 400);
      await pasadasA(mariana.id, mariana.packageId, [[14, 'tomada'], [10, 'tomada'], [7, 'tomada']]);
      await salud(mariana.id, { hasInjury: true, injury: 'Rodilla derecha operada en marzo. Sin saltos ni carga profunda.', pregnant: false, emergencyName: 'Raúl Ortiz', emergencyPhone: '+52 998 111 0907' });
      // Lo apartado de Alumnas (grupo A, 2026-12-12), solo se miran: Elena (su 8, dos en fila —12 y luego 8— y uno de 12 por
      // empezar con su día) y Fátima (sin paquete hoy, uno de 12 que empieza en 24 días). Lo de quien no puede devolver ni
      // escribir la nota lo mira `mira@` (`solo-mira`): una cuenta de Recepción sin «Devolver una clase» ni «La nota».
      const elena = await conPaqueteA('Elena', 'Cauich', '8', 3, 210);
      await paqueteA(elena.id, '12'); // en fila: empieza al acabarse el de 8
      await paqueteA(elena.id, '8'); // en fila, después del de 12
      await paqueteA(elena.id, '12', -24); // con su día: por empezar, no espera a nadie
      const fatima = await alumnaA('Fátima', 'Pool', { alta: 15 });
      await paqueteA(fatima.id, '12', -24);
      const deElena = await fichaA(elena.id);
      const deFatima = await fichaA(fatima.id);
      if (!deElena.paquete || deElena.enFila.length !== 2 || deElena.porEmpezar.length !== 1) throw new Error('Datos de Alumnas: Elena tiene que traer su paquete, dos en fila y uno por empezar.');
      if (deFatima.paquete || deFatima.enFila.length !== 0 || deFatima.porEmpezar.length !== 1) throw new Error('Datos de Alumnas: Fátima tiene que salir sin paquete y con uno por empezar.');
      const { userPermission: permisoA } = await import('../src/db/schema');
      const mira = await cuentaDePrueba('Mira Prueba', 'mira@prueba.mx', 'recepcion');
      await db.delete(permisoA).where(and(eq(permisoA.userId, mira), enA(permisoA.permissionKey, ['clases.devolver', 'alumnas.nota'])));

      // Lo que ha pasado (8) y la clase ya devuelta (10): Teresa, con 8 clases que le vendió Ximena hace 20 días en efectivo y
      // con tarjeta, tres reservas (la falta, devuelta por «Se enfermó») y un ajuste de +2 por «Corrección»: seis renglones.
      // Con `vio` (lo que enseñaría la hoja: el «8 clases» de la semilla, 8 clases y 30 días), como las cuatro hojas que venden:
      // el plan de Ajustes lo hace obligatorio (su C4, paso 0). Si la semilla cambia, el servidor truena con `PAQUETE_CAMBIO` y la preparación se para.
      const teresa = await alumnaA('Teresa', 'Ku', { alta: 90 });
      const ventaT = await venderPaquete(db, gerenciaA, { studentId: teresa.id, ventaId: randomUUID(), typeKey: '8', vio: { clases: 8, vigenciaDias: 30 }, pago: { cortesia: false, precioVisto: 145_000, pagos: [{ method: 'efectivo', amountCents: 75_000 }, { method: 'tarjeta', amountCents: 70_000 }] } }, new Date(ahora.getTime() - 20 * DIA_MS));
      // Desde el 3a la venta vive en las tablas del dinero: sus dos pagos, con «tarjeta» como terminal. Si no, se para aquí.
      const { payment: pagoA } = await import('../src/db/schema');
      const pagosT = await db.select({ method: pagoA.method, amountCents: pagoA.amountCents }).from(pagoA).where(eq(pagoA.saleId, ventaT.ventaId));
      if (pagosT.map((p) => `${p.method}:${p.amountCents}`).sort().join(',') !== 'efectivo:75000,terminal:70000') throw new Error('Datos de Alumnas: la venta de Teresa no quedó en las tablas del dinero (venta y pagos del 3a).');
      const [, , faltaT] = await pasadasA(teresa.id, ventaT.packageId, [[18, 'tomada'], [12, 'tomada'], [6, 'falta']]);
      await devolverClase(db, gerenciaA, { studentId: teresa.id, bookingId: faltaT, motivo: 'se_enfermo' }, ahora);
      const quedanT = (await fichaA(teresa.id)).paquete?.quedan ?? 0;
      await ajustarPaquete(db, gerenciaA, { studentId: teresa.id, packageId: ventaT.packageId, quedan: quedanT + 2, motivo: 'correccion' }, ahora);

      // Sus datos (8): Sara, con lo que pinta «Sus datos»; la 8 le corrige el apellido y lo regresa. `llamarA`, como lo da el servidor.
      const sara = await alumnaA('Sara', 'Euán', { alta: 130, phone: '+52 998 111 2058', birthDate: '1995-05-03' });
      await paqueteA(sara.id, '8', 0);
      await salud(sara.id, { hasInjury: true, injury: 'Rodilla derecha', pregnant: false, emergencyName: 'Laura Herrera', emergencyPhone: '+52 998 110 2233' });
      const contactoSara = (await fichaA(sara.id)).salud?.emergencia;
      if (!contactoSara) throw new Error('Datos de Alumnas: la salud de Sara no llegó a su ficha (la plantilla `duena` sin `salud.ver_todas`).');

      // Vender desde la ficha (4): seis sin paquete ni muestra, cada una con su celular (`otra` da uno nuevo en cada llamada);
      // Karla (capturas y Recepción: nunca se le vende); Regina (ya tomó la muestra) y Jimena (no la tomó; tiene el celular de Regina).
      const venderA: Record<string, ReturnType<typeof paraVender>> = {};
      for (const [k, n, ap] of [['una', 'Alma', 'Cetina'], ['dos', 'Berenice', 'Poot'], ['cortesia', 'Carmen', 'Ek'], ['precio', 'Dulce', 'Pat'], ['doble', 'Estela', 'Xool'], ['carrera', 'Flor', 'Tzab']] as const) {
        venderA[k] = paraVender(await alumnaA(n, ap, { alta: 20 }));
      }
      const karla = await conPaqueteA('Karla', 'Sosa', '8', 30, 260); // vence hoy
      await gastadasA(karla.id, karla.packageId, 6, 30);
      const CEL_REGINA = '998 111 1177';
      const regina = await alumnaA('Regina', 'Canul', { alta: 3, phone: `+52 ${CEL_REGINA}` });
      await soloMuestraA(regina.id, 1);
      const jimena = await alumnaA('Jimena', 'Tun', { alta: 1, phone: `+52 ${CEL_REGINA}` });

      // Alumna nueva y «Llegó sin reserva» en el muestrario (9, 13, 14): Fernanda (con clases; su correo es el «de otra») e
      // Ivonne (sin clases: su muestra fue hace 40 días; nadie le vende).
      const fernanda = await conPaqueteA('Fernanda', 'May', '16', 3, 90);
      const ivonne = await alumnaA('Ivonne', 'Cámara', { alta: 45 });
      await soloMuestraA(ivonne.id, 40);

      // Devolver (10): Renata (8 clases desde hace 12: una tomada, una falta y una cancelada tarde); Mónica (12 que vencieron hace
      // 4 días: siete tomadas y una falta; la miran Recepción y las capturas) y Patricia (8 que vencieron hace 5: cinco tomadas y
      // una falta; la prueba de Gerencia le da días y no se deshace).
      const renata = await conPaqueteA('Renata', 'Díaz', '8', 12, 220);
      const [, faltaRenata, tardeRenata] = await pasadasA(renata.id, renata.packageId, [[10, 'tomada'], [6, 'falta'], [3, 'cancelada_tarde']]);
      // Lo apartado de Alumnas, grupo E (2026-12-12): Elena, con un 8 que venció (empezó hace 45; una falta hace 36) y otro 8
      // que usa desde hace 5. La falta no está en sus círculos: la ficha no sabe cuándo venció su paquete (`vence` null).
      const elenaPuc = await conPaqueteA('Elena', 'Puc', '8', 45, 320);
      const [faltaElena] = await pasadasA(elenaPuc.id, elenaPuc.packageId, [[36, 'falta']]);
      await paqueteA(elenaPuc.id, '8', 5);
      const monica = await conPaqueteA('Mónica', 'Vera', '12', 34, 300);
      const deMonica = await pasadasA(monica.id, monica.packageId, [[33, 'tomada'], [30, 'tomada'], [27, 'tomada'], [23, 'tomada'], [20, 'tomada'], [16, 'tomada'], [12, 'tomada'], [5, 'falta']]);
      const patricia = await conPaqueteA('Patricia', 'Uh', '8', 35, 310);
      const dePatricia = await pasadasA(patricia.id, patricia.packageId, [[30, 'tomada'], [25, 'tomada'], [20, 'tomada'], [15, 'tomada'], [10, 'tomada'], [7, 'falta']]);
      // Los casos de dinero 11 a 16 (dibujo aprobado el 2026-12-12), solo para sus capturas: Rocío, con un 8 que vence hoy y una
      // falta hace 3 días (12); Ximena, con un 8 al que le quedan 3, que la captura del 16 ajusta desde otra hoja y deja como
      // estaba; Karen, con un 8 que usa, a la que la captura del 15 le vende un 12 con la respuesta perdida.
      const rocio = await conPaqueteA('Rocío', 'Canul', '8', 30, 330);
      const [faltaRocio] = await pasadasA(rocio.id, rocio.packageId, [[3, 'falta']]);
      const karen = await conPaqueteA('Karen', 'Chi', '8', 5, 350);
      // Y Kenia, igual que Karen, para la computadora: cada proyecto vende a la suya y la ficha de atrás sale igual en cada corrida.
      const kenia = await conPaqueteA('Kenia', 'Poot', '8', 5, 350);
      // El 15 con lo que quedó guardado de otra forma (en dos y tres pagos, como cortesía, con tarjeta y por transferencia): una
      // alumna por forma y por proyecto (celular, computadora), como Karen y Kenia. Cada captura vende una sola vez.
      const quince = async (tel: string, pc: string) => ({ tel: paraVender(await conPaqueteA(tel, 'Ek', '8', 5, 350)), pc: paraVender(await conPaqueteA(pc, 'Ek', '8', 5, 350)) });
      const otrasFormas = {
        dos: await quince('Leticia', 'Liliana'),
        tres: await quince('Perla', 'Pilar'),
        cortesia: await quince('Marisol', 'Maricela'),
        tarjeta: await quince('Nayeli', 'Noemí'),
        transferencia: await quince('Octavia', 'Oralia'),
      };
      // El 16: un 8 con 5 tomadas de verdad (cinco clases pasadas, las mismas para las cuatro) y 3 que le quedan, así la ficha de
      // atrás trae sus 8 círculos («8 clases −6» con dos círculos salía de unas gastadas sin reservas, que cuentan como ajuste).
      // Una por proyecto (las dos corren a la vez): Ximena y Xitlali, que pierden una clase desde otra hoja; Yadira y Yolanda, a
      // las que otra hoja les cambia solo la fecha. Cada captura la deja como estaba.
      const dieciseis: Awaited<ReturnType<typeof conPaqueteA>>[] = [];
      for (const n of ['Ximena', 'Xitlali', 'Yadira', 'Yolanda']) dieciseis.push(await conPaqueteA(n, 'Tun', '8', 6, 340));
      for (let atras = 5; atras >= 1; atras--) {
        const dia = addDays(hoy, -atras) === martesDeClasesA ? addDays(hoy, -atras - 1) : addDays(hoy, -atras);
        const inicio = await libreA(instanteA(dia, '09:00'));
        const c = await claseA(inicio);
        await db.update(classSession).set({ closedAt: ahora }).where(eq(classSession.id, c));
        for (const [i, a] of dieciseis.entries()) await directaA(a.id, a.packageId, c, i, 'tomada', inicio);
      }
      for (const a of dieciseis) if ((await fichaA(a.id)).paquete?.quedan !== 3) throw new Error(`Datos de Alumnas: a ${a.name} (el 16) le tienen que quedar 3.`);
      const [ximena, xitlali, yadira, yolanda] = dieciseis;
      // El 11 dentro de «Llegó sin reserva»: Eugenia, con un 8 que empieza mañana; hoy no le sirve y no se le vende.
      const eugenia = await conPaqueteA('Eugenia', 'Uc', '8', -1, 120);

      // Después de lo armado: el sábado de la semana que sigue a la de `clases_hasta` (B2 usa de lunes a viernes, y el domingo,
      // cerrado en la semilla, es su «el estudio descansa»: regla 9). Ese sábado B2 también pone, después de esta parte, las de
      // `clases-reservar` (B9: `diaGasta`, a las 8:00, 9:00, 10:00 y 11:00 AM, sin buscar hueco): las de Alumnas van a otras
      // horas (12:00 PM y de 3:00 a 7:00 PM), o la preparación truena con `class_session_start_idx`.
      const reglas = await reglasA(db);
      // Con E2E_ABRE_DIAS (30 días abiertos) el horizonte llega a más de 40 días y ese sábado caería fuera de la vigencia del
      // paquete de Itzel («No te quedan clases para este día»): ahí se arma como con 7 días abiertos (hoy + 14).
      const armado = process.env.E2E_ABRE_DIAS ? addDays(hoy, 14) : ((await estadoA<string>(db, 'reservas.clases_hasta')) ?? addDays(addDays(hoy, reglas.abreDias), 7));
      const lunes = addDays(armado, 7 - diaSemA(armado));
      const aLas = async (dia: string, h: string) => {
        const inicio = await libreA(instanteA(dia, h));
        return datoA(await claseA(inicio), inicio);
      };
      const reservarA = async (studentId: string, classId: string, lugar: number) => (await book(db, actorA, { studentId, classId, reformerId: lugaresA[lugar] }, ahora)).bookingId;
      // «Cambiarla» (12): Itzel a las 4:00 PM del sábado, lugar 1; a las 5:00 PM, 3 ocupados (dibujo `cambiar`, que las pone a
      // las 9:00 y a las 10:00 AM: esas horas las usa B9).
      const itzel = await conPaqueteA('Itzel', 'Canché', '12', 0, 100);
      const cambiarDe = await aLas(addDays(lunes, 5), '16:00');
      const cambiarA = await aLas(addDays(lunes, 5), '17:00');
      const reservaItzel = await reservarA(itzel.id, cambiarDe.id, 0);
      // La 15: «Su ficha» y «Cambiarla» desde su hoja en la clase: Yazmín a las 6:00 PM del sábado, lugar 1; a las 7:00 PM, 3 ocupados.
      const yazmin = await conPaqueteA('Yazmín', 'Dzib', '12', 0, 150);
      const deSuClase = await aLas(addDays(lunes, 5), '18:00');
      const otraDeSuClase = await aLas(addDays(lunes, 5), '19:00');
      const reservaYazmin = await reservarA(yazmin.id, deSuClase.id, 0);
      await cambiablesA('cambiar', itzel.id, 1);
      await cambiablesA('entradas.deUnaClase', yazmin.id, 1);
      // La 15: «Vender y reservar» hasta el «Listo»: Brenda (sin clases) en la del sábado a las 3:00 PM, 3 ocupados (dibujo
      // `vender6`, que la pone el domingo a las 10:00: el domingo no lo atiende el estudio y la mañana del sábado es de B9).
      const brenda = await alumnaA('Brenda', 'Rosado', { alta: 45 });
      await soloMuestraA(brenda.id, 40);
      const venderYReservar = await aLas(addDays(lunes, 5), '15:00');
      for (const c of [cambiarA, otraDeSuClase, venderYReservar]) for (const [i, a] of tresA.entries()) await reservarA(a.id, c.id, i);
      // La muestra de la 14 (`/panel/muestrario/vender-y-reservar?clase=`): se puede reservar (la ventana va antes que el saldo:
      // I2 de la 14), el mismo sábado después de lo armado, con 3 ocupados (rellenos, como `llenaA`) y 2 libres, como `vender6`.
      // **Ninguna prueba la reserva**: la 15 gasta los dos libres de la de Brenda.
      const muestraReservar = await aLas(addDays(lunes, 5), '12:00');
      for (let i = 0; i < 3; i++) await directaA(rellenosA[i].id, rellenosA[i].packageId, muestraReservar.id, i);

      // Los candados con Clases (regla 9; B2 llena y cuenta después de esta parte): ninguna clase de Alumnas en el martes de la
      // semana pasada, y ninguna de después de lo armado en un día que el estudio no atiende.
      const atencionA = await atencionDeA(db);
      for (const c of clasesDeA) {
        if (c.dia === martesDeClasesA) throw new Error(`Datos de Alumnas: una clase cayó el ${c.dia}, el martes de la semana pasada que llena y cuenta Clases (B2, «pasado»).`);
        if (c.dia >= lunes && atencionA[diaSemA(c.dia)].length === 0) throw new Error(`Datos de Alumnas: una clase de después de lo armado cayó el ${c.dia}, un día que el estudio no atiende (Clases lo abre como «el estudio descansa»).`);
      }

      // Las que van «Sin clases»: si una no, la preparación truena con su seña.
      for (const [quien, a] of [['sinClases', ivonne], ['entradas.venderYReservar', brenda]] as const) {
        const tipo = (await fichaA(a.id)).sena?.tipo ?? null;
        if (tipo !== 'sin_clases') throw new Error(`Datos de Alumnas: ${quien} tiene que salir «Sin clases» y salió ${tipo} (hoy ${hoy}).`);
      }

      Object.assign(alumnasJson, {
        lista: { ids: idsLista, cuentas: lista.cuentas, venceEn: diasDe(daniela.id), sinVenir: diasDe(lorena.id) },
        vender: { ...venderA, capturas: paraVender(karla), recepcion: paraVender(karla), muestraTomada: paraVender(regina), muestraOtraCuenta: paraVender(jimena) },
        celularConMuestra: { nombre: `${regina.name} ${regina.lastName}`, celular: CEL_REGINA },
        ficha: { ...previo.ficha, ilimitado: yo(lucia), sinNada: yo(olga), dieciseis: yo(mariana), dosEnFila: yo(elena), soloPorEmpezar: yo(fatima) },
        secciones: {
          ...previo.secciones,
          historial: suyo(teresa),
          vacia: { id: olga.id },
          faltanDatos: suyo(paula),
          datos: { ...suyo(sara), apellido: sara.lastName, celular: sara.phone, correo: sara.email, cumple: '3 de mayo', cuidar: 'Rodilla derecha', llamarA: `${contactoSara.nombre} · ${contactoSara.telefono}` },
        },
        conClases: { ...yo(fernanda), email: fernanda.email },
        sinClases: yo(ivonne),
        devolver: { ...deHoja(renata), bookingId: faltaRenata, quedan: (await fichaA(renata.id)).paquete?.quedan ?? 0 },
        devolverVencido: { ...deHoja(monica), bookingId: deMonica.at(-1) },
        devolverVencidoGerencia: { ...deHoja(patricia), bookingId: dePatricia.at(-1) },
        dinero: { venceHoy: { ...deHoja(rocio), bookingId: faltaRocio }, cambio: { ...deHoja(ximena), packageId: ximena.packageId, quedan: 3 }, otraForma: paraVender(karen), otraFormaPc: paraVender(kenia), otrasFormas, cambioPc: { ...deHoja(xitlali), packageId: xitlali.packageId, quedan: 3 }, soloFecha: { ...deHoja(yadira), packageId: yadira.packageId, quedan: 3 }, soloFechaPc: { ...deHoja(yolanda), packageId: yolanda.packageId, quedan: 3 }, noSirveHoy: yo(eugenia) },
        devolverTarde: { ...deHoja(renata), bookingId: tardeRenata },
        devolverOtroPaquete: { ...deHoja(elenaPuc), bookingId: faltaElena },
        devuelta: { studentId: teresa.id, bookingId: faltaT },
        ilimitado: { ...deHoja(lucia), packageId: lucia.packageId },
        cambiar: { ...deHoja(itzel), bookingId: reservaItzel, lugar: 1, otraHora: cambiarA.etiqueta },
        entradas: {
          ...previo.entradas,
          venderYReservar: { ...yo(brenda), clase: venderYReservar },
          muestraReservar,
          deUnaClase: { ...yo(yazmin), bookingId: reservaYazmin, clase: deSuClase, otraHora: otraDeSuClase.etiqueta },
        },
      });
      mkdirSync(FIXTURES, { recursive: true });
      writeFileSync(`${FIXTURES}/alumnas.json`, JSON.stringify(alumnasJson, null, 2));
    }

    // ===== Clases (B2): días pasados, días que aún no ven y días después de lo armado. Nada de esto lo ve la alumna. =====
    if (CLASES_DATOS) {
      const { getBookingRules } = await import('../src/lib/booking/rules');
      const { horarioDeAtencion } = await import('../src/lib/booking/clase-extra');
      const { readState } = await import('../src/lib/system-state');
      const rules = await getBookingRules(db);
      const vistaHasta = addDays(hoy, rules.abreDias);
      const armado = (await readState<string>(db, 'reservas.clases_hasta')) ?? addDays(vistaHasta, 7);
      const lunes = addDays(hoy, -diaSemC(hoy));
      /** Con clases del horario (en punto, de 6 AM a 9 PM): las propias de las pruebas (23:31, 23:47, la que empieza en 2 horas) no cuentan. */
      const conClases = async (d: string) =>
        (await db.select({ en: classSession.startsAt }).from(classSession).where(and(eq(classSession.localDate, d), eq(classSession.status, 'programada')))).some(({ en }) => /^(0[6-9]|1\d|2[01]):00$/.test(horaC(en)));
      const nombreC = (d: string) => ({ dia: d, nombre: elDiaC(d) });
      /** Clases propias en un día, a esas horas, de esa coach (por omisión Andrea). */
      const misC = async (dia: string, horas: string[], coachId = andreaC) => {
        const out: Record<string, { id: string; dia: string; hora: string; etiqueta: string }> = {};
        for (const h of horas) out[h] = datoDeClase(await claseC(instanteC(dia, h), coachId), instanteC(dia, h));
        return out;
      };
      /** Cancelada directo en la base, como lo deja el servidor (sin avisos: no tiene reservas). */
      const canceladaC = (ids: string[], origen: 'clase' | 'dia' | 'manana' | 'tarde') =>
        db.update(classSession).set({ status: 'cancelada', cancelledAt: ahora, cancelledBy: ximenaC, cancelOrigen: origen }).where(inArray(classSession.id, ids));

      // Los días que las alumnas aún no ven, con clases (del horario: el reloj las creó).
      const sinVer: string[] = [];
      for (let d = addDays(vistaHasta, 1); d <= armado; d = addDays(d, 1)) if (await conClases(d)) sinVer.push(d);
      // Regla 10: «Abrir ya toda la semana» (B6) abre la semana de lo armado. Los tres días se eligen antes de su lunes
      // cuando alcanzan; si no, dentro de ella, y `comparte` hace que la prueba de B6 corra después de las de B3 y B4.
      const lunesAbrir = addDays(armado, -diaSemC(armado));
      const primero = (pide: (d: string) => boolean) => sinVer.find((d) => d < lunesAbrir && pide(d)) ?? sinVer.find(pide);
      const abrirYa = sinVer[0];
      // Para la pista «Solo / Desde» de «Abrir ya»: `conPista` es el segundo día sin abrir sin contar `abrirYa` (que una prueba abre)
      // y `anteriorPista` el primero: ninguna prueba abre ninguno de los dos, así la pista siempre sale. Se toman directo de la
      // lista (sin `primero`), antes que los demás, y quedan fuera de `agregar` y `sinAbrir`; también entran en `comparte`, como el
      // resto de los días reservados.
      // Martes o jueves: su tarde es de Andrea (`SEED_SCHEDULE`), sin cuenta. Su primera clase de Andrea se cancela: hueco.
      const deAndrea = (d: string) => [1, 3].includes(diaSemC(d));
      let libres = sinVer.filter((d) => d !== abrirYa);
      const sinPista = (d: string) => d !== libres[0] && d !== libres[1];
      let agregar = primero((d) => d !== abrirYa && sinPista(d) && deAndrea(d));
      // Si los únicos martes y jueves son los dos de la pista (sábado con 30 días abiertos: lo armado va de martes a lunes),
      // `agregar` toma el primero de ellos y la pista se queda con los dos siguientes de la lista.
      if (!agregar) {
        agregar = libres.find(deAndrea);
        libres = libres.filter((d) => d !== agregar);
      }
      const anteriorPista = libres[0];
      const conPista = libres[1];
      const propios = (d: string) => d !== abrirYa && d !== anteriorPista && d !== conPista;
      const sinAbrir = primero((d) => propios(d) && d !== agregar);
      if (!abrirYa || !agregar || !sinAbrir || !conPista || !anteriorPista) throw new Error(`Datos de Clases: faltan días sin abrir con clases (hoy ${hoy}, armado hasta ${armado}: ${sinVer.join(', ')}).`);
      const [hueco] = await db.select({ id: classSession.id, startsAt: classSession.startsAt }).from(classSession).where(and(eq(classSession.localDate, agregar), eq(classSession.coachId, andreaC))).orderBy(asc(classSession.startsAt)).limit(1);
      if (!hueco) throw new Error(`Datos de Clases: el ${agregar} no tiene clase de Andrea para dejar un hueco.`);
      await canceladaC([hueco.id], 'clase');

      // Un día que ya ven (no hoy).
      let visto = addDays(hoy, 1);
      while (visto <= vistaHasta && !(await conClases(visto))) visto = addDays(visto, 1);

      // El pasado: martes de la semana pasada (sin clases del 2d, que usa lunes, miércoles y sábados).
      const pasado = addDays(lunes, -6);
      // Candado: las 8:00 y las 9:00 de ese día son de Clases. Si otra parte de arriba ya puso una clase ahí (como el Inicio
      // los lunes y los miércoles, hasta el arreglo de `evitar`), se dice quién, en vez del `class_session_start_idx` de la base.
      for (const h of ['08:00', '09:00']) {
        const [ya] = await db
          .select({ coach: teamMember.name, closedAt: classSession.closedAt })
          .from(classSession)
          .leftJoin(teamMember, eq(teamMember.id, classSession.coachId))
          .where(and(eq(classSession.startsAt, instanteC(pasado, h)), eq(classSession.status, 'programada')));
        if (ya) throw new Error(`Datos de Clases: el ${pasado} (martes de la semana pasada, «pasado» de B2) ya tiene una clase a las ${h}, de ${ya.coach ?? 'sin coach'}${ya.closedAt ? ', cerrada' : ''}; esa hora la llena Clases. La puso otra parte de la preparación (Inicio, Alumnas o el 2d): que salte ese día, como \`evitar\` en e2e-inicio.ts o \`martesDeClasesA\`.`);
      }
      const p8 =(await misC(pasado, ['08:00'], angeliaC))['08:00'];
      const p9 = (await misC(pasado, ['09:00']))['09:00'];
      await db.update(classSession).set({ closedAt: ahora }).where(inArray(classSession.id, [p8.id, p9.id]));
      const enP8: Record<string, { id: string; packageId: string }> = {};
      for (const [i, [name, status]] of ([['Karla', 'tomada'], ['Laura', 'tomada'], ['Mónica', 'tomada'], ['Norma', 'falta']] as const).entries()) {
        enP8[name] = await alumnaC(name);
        await directaC(enP8[name], p8.id, i, status);
      }
      await directaC(await alumnaC('Olivia'), p9.id, 0, 'tomada');
      // La salud de hace más de `saludDiasAtras` días (de arranque, 2): la coach de esa clase ya no la ve; Gerencia sí (B5).
      await db.insert(studentHealth).values({ studentId: enP8.Laura.id, hasInjury: true, injury: 'Hombro izquierdo', pregnant: false, consentAt: ahora, consentVersion: (await getLegalTexts(db)).permisoSalud.version });
      await db.update(student).set({ emergencyName: 'Marta', emergencyPhone: '+52 998 000 0001' }).where(eq(student.id, enP8.Laura.id));

      // Después de lo armado (nadie crea clases ahí): de lunes a viernes, uno por escenario.
      const lejos: string[] = [];
      lejosC.valor = true;
      // Desde el lunes de la semana que sigue a la de lo armado: «Abrir ya toda la semana» (B6) abre la semana de A y su
      // «Deshacer» solo cierra días sin reservas; nada de `lejos` cae en esa semana (los días sin abrir, ver la regla 10).
      const trasArmado = addDays(armado, 7 - diaSemC(armado));
      for (let d = trasArmado; lejos.length < 7; d = addDays(d, 1)) if (diaSemC(d) < 5) lejos.push(d);
      const [diaReservar, diaCambios, diaCerrar, diaTarde, diaTodo, diaVacio, diaCoach] = lejos;
      const res = await misC(diaReservar, ['08:00', '09:00', '10:00']);
      const bety = await alumnaC('Bety');
      const aTiempo = (await book(db, equipoC, { studentId: bety.id, classId: res['08:00'].id }, ahora)).bookingId;
      const gina = await alumnaC('Gina');
      await book(db, equipoC, { studentId: gina.id, classId: res['09:00'].id }, ahora);
      for (let n = 1; n <= lugaresC.length; n++) {
        const r = await alumnaC(`Relleno ${n}`);
        await book(db, equipoC, { studentId: r.id, classId: res['10:00'].id }, ahora);
      }
      const cam = await misC(diaCambios, ['08:00', '18:00', '19:00']);
      for (const name of ['Hilda', 'Iris']) {
        const a = await alumnaC(name);
        await book(db, equipoC, { studentId: a.id, classId: cam['08:00'].id }, ahora);
      }
      const cer = await misC(diaCerrar, ['08:00', '09:00', '18:00', '19:00']);
      const juana = await alumnaC('Juana');
      await book(db, equipoC, { studentId: juana.id, classId: cer['08:00'].id }, ahora);
      const ct = await misC(diaTarde, ['08:00', '09:00', '18:00', '19:00']);
      await canceladaC([ct['09:00'].id], 'clase');
      await canceladaC([ct['18:00'].id, ct['19:00'].id], 'tarde');
      const cd = await misC(diaTodo, ['08:00', '18:00']);
      await canceladaC([cd['08:00'].id, cd['18:00'].id], 'dia');
      // Una clase de Angelia (Coach Clases) cuya lista aún no abre (empieza en más de `listaAbreMinutos`), con Tania (B5).
      const lc = (await misC(diaCoach, ['08:00'], angeliaC))['08:00'];
      const tania = await alumnaC('Tania');
      await book(db, equipoC, { studentId: tania.id, classId: lc.id }, ahora);
      // La coach a la que se cambia una clase (B11): instructora, sin cuenta y oculta en la página (`visible: false`: la
      // publicación solo lleva las visibles, `src/lib/publish/site.ts`, así que no deja un cambio por publicar). Al final.
      await db.insert(teamMember).values({ name: 'Yuridia', role: 'Instructora', kind: 'instructora', visible: false, sortOrder: 999 });
      // El primer día después de lo armado que el estudio no atiende (Estudio › Horario), si hay alguno.
      const atencion = await horarioDeAtencion(db);
      let descansa: string | null = null;
      if (atencion.some((t) => t.length === 0)) {
        descansa = trasArmado;
        while (atencion[diaSemC(descansa)].length > 0) descansa = addDays(descansa, 1);
      }
      const rosa = await alumnaC('Rosa');
      const nadia = await alumnaC('Nadia', '8');
      await db.insert(creditMovement).values({ packageId: nadia.packageId, studentId: nadia.id, delta: -8, reason: 'ajuste', actorKind: 'sistema', note: 'Prueba de Clases: sus 8 clases ya tomadas' });
      // El caso de dinero 11 (dibujo aprobado el 2026-12-12), solo para sus capturas: Teresa, con su 8 en pausa el día de
      // `reservar`, y Alma, con un 8 que empieza al día siguiente. A ninguna se le ofrece la venta; ninguna reserva.
      const { freezeRequest: pausaC, studentPackage: paqueteC } = await import('../src/db/schema');
      const teresa = await alumnaC('Teresa', '8');
      await db.insert(pausaC).values({ packageId: teresa.packageId, studentId: teresa.id, fromDate: diaReservar, toDate: addDays(diaReservar, 2), reason: 'viaje', status: 'aceptada', decidedAt: ahora });
      const alma = await alumnaC('Alma', '8');
      await db.update(paqueteC).set({ startsOn: addDays(diaReservar, 1), expiresOn: addDays(diaReservar, 31) }).where(eq(paqueteC.id, alma.packageId));
      // E Ilda, con un Ilimitado (una clase por día) que ese día ya gastó: canceló tarde la de las 8:00 (con
      // `ilimitadoTardeGastaDia`, de arranque, cuenta como su clase del día). Cancelada no ocupa lugar: la clase se ve igual.
      const ilda = await alumnaC('Ilda', 'ilimitado');
      await directaC(ilda, res['08:00'].id, 0, 'cancelada_tarde');
      // Lo que `clases-reservar.spec.ts` (B9) sí reserva: un sábado propio, con sus alumnas. Ninguna otra prueba lo usa.
      const diaGasta = addDays(trasArmado, 5);
      const gasta = await misC(diaGasta, ['08:00', '09:00', '10:00', '11:00']);
      for (const name of ['Wendy', 'Wanda', 'Yola', 'Yuri', 'Abril', 'Zoe', 'Zaira']) await alumnaC(name);

      // Los totales de la semana pasada, contados en la base al final (las clases pasadas del 2d cambian con el día en que se
      // prepara): `clases`, las programadas; `reservas`, las `tomada`, `falta` y `reservada`; `llegaron`, `tomada`; `faltas`,
      // `falta`. `coach`: solo las de la ficha de Angelia. B6 compara «N clases · llegaron X de Y · N faltaron» y «Diste N clases».
      const totalesC = async (coachId?: string) => {
        const ids = (
          await db
            .select({ id: classSession.id })
            .from(classSession)
            .where(and(gte(classSession.localDate, addDays(lunes, -7)), lte(classSession.localDate, addDays(lunes, -1)), eq(classSession.status, 'programada'), coachId ? eq(classSession.coachId, coachId) : undefined))
        ).map((c) => c.id);
        const filas = ids.length > 0 ? await db.select({ status: booking.status }).from(booking).where(and(inArray(booking.classId, ids), inArray(booking.status, ['tomada', 'falta', 'reservada']))) : [];
        return { clases: ids.length, reservas: filas.length, llegaron: filas.filter((f) => f.status === 'tomada').length, faltas: filas.filter((f) => f.status === 'falta').length };
      };

      // «Deshacer» la semana deja abierto el día con reservas o con alguien en su lista de espera (el último día armado trae a
      // Inés y a Irene). `seQuedan` son esos días, contados en la base. Si en la semana de lo armado no hay ningún otro (en
      // lunes, lo armado llega a un lunes), la prueba abre la de antes: si no, la segunda vez ya no tendría qué abrir.
      const conGente = new Set<string>();
      for (const t of [booking, waitlistEntry])
        for (const { d } of await db.selectDistinct({ d: classSession.localDate }).from(t).innerJoin(classSession, eq(classSession.id, t.classId)).where(and(gte(classSession.localDate, sinVer[0]), lte(classSession.localDate, armado)))) conGente.add(d);
      const lunesDeSemana = sinVer.some((d) => d >= lunesAbrir && !conGente.has(d)) ? lunesAbrir : addDays(lunesAbrir, -7);
      const enEsaSemana = (d: string) => d >= lunesDeSemana && d < addDays(lunesDeSemana, 7);
      // Dos clases del horario de un día que las alumnas ya ven (`visto`), las dos últimas, para las pruebas de la clase que
      // deben ENTRAR a ella: en un día sin abrir, tocar una clase abre «Abrir esta clase» (crítica 1, F1), así que `reservar`
      // (días de `lejos`) no sirve. Solo se leen: ninguna prueba las cancela ni las cierra, y no se crea ninguna clase nueva.
      const delVisto = await db
        .select({ id: classSession.id, startsAt: classSession.startsAt })
        .from(classSession)
        .where(and(eq(classSession.localDate, visto), eq(classSession.status, 'programada')))
        .orderBy(desc(classSession.startsAt))
        .limit(2);
      if (delVisto.length < 2) throw new Error(`Datos de Clases: el ${visto} (el día que ya ven) no tiene dos clases programadas para las pruebas que entran a la clase (hoy ${hoy}).`);
      const [entraOtra, entraLibre] = delVisto.map((c) => datoDeClase(c.id, c.startsAt));
      const semanaAbrir = { lunes: lunesDeSemana, comparte: [abrirYa, agregar, sinAbrir, anteriorPista, conPista].some(enEsaSemana), seQuedan: [...conGente].filter(enEsaSemana).sort() };

      Object.assign(clasesJson, {
        hoy, lunes, vistaHasta, armadoHasta: armado,
        aTiempo: { ...res['08:00'], reserva: aTiempo, alumna: bety.id },
        pasado: {
          ...nombreC(pasado), lunes: addDays(pasado, -1), ocho: p8, nueve: p9,
          semana: { todas: await totalesC(), coach: await totalesC(angeliaC) },
          saludPasada: { dia: p8.dia, clase: p8.id },
        },
        coachSinClases: nombreC(addDays(pasado, -1)),
        visto: nombreC(visto),
        entra: { ...nombreC(visto), libre: entraLibre, otra: entraOtra },
        abrirYa: nombreC(abrirYa),
        agregar: { ...nombreC(agregar), hora: horaC(hueco.startsAt), etiqueta: etiquetaC(horaC(hueco.startsAt)) },
        sinAbrir: nombreC(sinAbrir),
        conPista: nombreC(conPista),
        semanaAbrir,
        reservar: { ...nombreC(diaReservar), libre: res['09:00'], llena: res['10:00'] },
        reservarGasta: { ...nombreC(diaGasta), primera: { computadora: gasta['08:00'], telefono: gasta['09:00'] }, ganado: gasta['10:00'], corte: gasta['11:00'] },
        cambios: { ...nombreC(diaCambios), cancelar: cam['08:00'], mover: { ...cam['18:00'], a: '12:00' }, coach: cam['19:00'] },
        cerrar: { ...nombreC(diaCerrar), clases: cer },
        cerradoTarde: { ...nombreC(diaTarde), vacia: ct['08:00'], cancelada: ct['09:00'] },
        cerradoTodo: nombreC(diaTodo),
        sinClases: { ...nombreC(diaVacio), descansa: descansa ? nombreC(descansa) : null },
        listaCerrada: lc,
        alumnas: { rosa: rosa.id, nadia: nadia.id, teresa: teresa.id, alma: alma.id, ilda: ilda.id },
      });
      mkdirSync(FIXTURES, { recursive: true });
      writeFileSync(`${FIXTURES}/clases.json`, JSON.stringify(clasesJson, null, 2));
    }

    // Fotos para subir desde el navegador (no van a git).
    await sharp(await solid(1800, 2400, '#b2665a')).toFile(`${FIXTURES}/foto-vertical.jpg`);
    await sharp(await solid(2400, 1800, '#2c2c2c')).toFile(`${FIXTURES}/foto-horizontal.jpg`);

    // La cuenta de una persona (plan de Ajustes, B4 y B5): sus cuentas de prueba, en cuentas-persona.json.
    await (await import('./e2e-cuentas-persona')).sembrarCuentasDePersona(db);

    // Permisos (plan de Ajustes, B1 y B2): seis puestos, uno sin nadie, y Paola sin puesto, solo para sus capturas.
    if (process.env.CAPTURAS_PERMISOS) await (await import('./e2e-datos-permisos')).prepararPermisosCapturas(db, hash);

    // «Promoción de enero» también en la corrida normal de pruebas: tests/e2e/paquetes.spec.ts espera la sección «Ya no se
    // venden». Sin las cuatro alumnas de abajo (cambiarían las listas de Alumnas) y sin CAPTURAS (la red no cambia).
    if (!process.env.CAPTURAS) {
      const { packageType } = await import('../src/db/schema');
      await db
        .insert(packageType)
        .values({ key: 'promo-enero', name: 'Promoción de enero', subtitle: 'Solo este mes', priceCents: 180000, classes: 10, validityDays: 30, visible: false, sortOrder: 7 })
        .onConflictDoNothing();
    }

    // Ajustes › Paquetes (plan de Ajustes, C4; bloque 13): los tres que no se venden del dibujo (p13-faltantes.js:38-40),
    // para las capturas con «No se vende». Solo con CAPTURAS_AJUSTES: la red de hoy (CAPTURAS sola) no cambia.
    if (process.env.CAPTURAS_AJUSTES) {
      const { packageType } = await import('../src/db/schema');
      await db
        .insert(packageType)
        .values([
          { key: 'promo-enero', name: 'Promoción de enero', subtitle: 'Solo este mes', priceCents: 180000, classes: 10, validityDays: 30, visible: false, sortOrder: 7 },
          { key: 'cuatro-clases', name: '4 clases', subtitle: '', priceCents: 78000, classes: 4, validityDays: 30, visible: false, sortOrder: 8 },
          { key: 'veinte-clases', name: '20 clases', subtitle: '', priceCents: 310000, classes: 20, validityDays: 60, visible: false, sortOrder: 9 },
        ])
        .onConflictDoNothing();
      // Las cuatro alumnas que todavía tienen «Promoción de enero» en el dibujo (`al: 4`, p13-faltantes.js:38): al volver a
      // venderlo, la hoja toma las del servidor y sigue diciendo «4 alumnas lo tienen hoy…» (revisión C4, B2).
      for (let i = 1; i <= 4; i++) {
        const a = otra(`cap13-promo-${i}@prueba.mx`, 'Sofía');
        await db.insert(student).values(a);
        await grantPackage(db, sistema, { studentId: a.id, typeKey: 'promo-enero' }, ahora);
      }
    }

    // El Inicio de un puesto sin clases ni alumnas (plan de Ajustes, E1): Sofi, de «Redes». Ver su archivo.
    const inicioPuesto = await import('./e2e-inicio-puesto');
    if (inicioPuesto.DATOS_INICIO_PUESTO) await inicioPuesto.sembrarInicioPuesto(db, hash);

    // --- bloque 14 B ---
    // La escena de las fotos de la tira (bloque 14, parte B), encima de la de Ajustes: coaches con foto y con los nombres del
    // dibujo, la del aviso se llama Sofía y las dos con el punto de la campana. Solo con CAPTURAS_ESCENA_B14=1.
    if (ESCENA_AJUSTES && process.env.CAPTURAS_ESCENA_B14) await (await import('./e2e-datos-escena-b14')).prepararEscenaB14(db, ahora, FIXTURES, sofia.id);
    // Sin la clase del domingo (decidido por el usuario el 2026-12-13): la tira trae 7 botones y corren las ramas con el
    // rango en la cabecera. Solo con E2E_SIN_DOMINGO=1, en su grupo de la CI; sin la variable no cambia nada.
    if (process.env.E2E_SIN_DOMINGO && !process.env.CAPTURAS) {
      const botones = await (await import('./e2e-sin-domingo')).quitarClaseDelDomingo(db, ahora, FIXTURES, Number(process.env.E2E_ABRE_DIAS) || 7);
      // En domingo hoy y hoy + 7 (el domingo que viene) tienen otras clases: la tira sigue con 8 y estas ramas no corren.
      if (botones > 7) console.warn(`::warning::E2E_SIN_DOMINGO: aun sin la clase del domingo la tira trae ${botones} botones (hoy es domingo): las ramas con el rango no corren en esta corrida.`);
    }

    // «La primera reserva» (reservar.alumna.ts): una Nueva por ancho y por intento (`primera<intento>-<ancho>`), con su
    // paquete y sin reservas, que nadie más usa. Con `primera-<ancho>` dependía de que «Lugar tomado» y «Clase llena» no le
    // dejaran una reserva, y el reintento de la CI ya no podía ser su primera (`hecha.first` cuenta todas sus reservas): un
    // primer intento que fallaba después de reservar hacía fallar también el reintento. Va al final para que las cuentas de
    // arriba conserven su celular; sin CAPTURAS, porque la red no corre esa prueba y sus fotos no cambian.
    if (!process.env.CAPTURAS) {
      for (const ancho of ['cel', 'compu']) {
        for (const intento of [0, 1]) {
          const nueva = otra(`primera${intento}-${ancho}@prueba.mx`, 'Nueva');
          await db.insert(student).values(nueva);
          await grantPackage(db, sistema, { studentId: nueva.id, typeKey: '12' }, ahora);
        }
      }
    }

    // Contraseña de la alumna (Decidido en el plan 15): a todas las sembradas ya se les ofreció «Crea tu contraseña»; si
    // no, la hoja taparía las pruebas de siempre que entran con código.
    await db.update(student).set({ passwordOfferedAt: new Date() }).where(isNull(student.passwordOfferedAt));

    // Las cuentas de la contraseña (contrasena.alumna.ts y capturas-acceso.alumna.ts).
    const conContrasena = async (email: string, name: string, password: string | null, ofrecida: boolean) => {
      const id = randomUUID();
      await db.insert(student).values({ id, name, lastName: 'Acceso', email, ...datos(), passwordOfferedAt: ofrecida ? new Date() : null });
      if (password) {
        await db.insert(studentAccount).values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password: await hashPassword(password) });
      }
    };
    // Con CAPTURAS=1 solo entran con la escena del acceso (capturas-acceso.alumna.ts): en la red cuentan como alumnas
    // nuevas del panel y moverían sus fotos. Sin CAPTURAS (contrasena.alumna.ts) entran siempre.
    if (!process.env.CAPTURAS || ESCENA_ACCESO) {
      await conContrasena('acceso-con@prueba.mx', 'Valeria', 'Reformer2026', true);
      await conContrasena('acceso-sin@prueba.mx', 'Mariana', null, false);
      await conContrasena('acceso-cambia@prueba.mx', 'Daniela', 'Reformer2026', true);
      // Caso 15 (contrasena.alumna.ts): entran con su contraseña y cambian el correo; una por proyecto, porque comparten la base.
      await conContrasena('acceso-c15-telefono@prueba.mx', 'Sofía', 'Reformer2026', true);
      await conContrasena('acceso-c15-computadora@prueba.mx', 'Sofía', 'Reformer2026', true);
      // El fondo de «Ya entraste» (contrasena.alumna.ts): ya tiene contraseña; una por proyecto.
      await conContrasena('acceso-fondo-cambia-telefono@prueba.mx', 'Paula', 'Reformer2026', true);
      await conContrasena('acceso-fondo-cambia-computadora@prueba.mx', 'Paula', 'Reformer2026', true);
      // Y la pestaña de antes (abierta con la sesión de código) tras entrar con contraseña en otra: la suya, aparte.
      await conContrasena('acceso-c15b-telefono@prueba.mx', 'Sofía', 'Reformer2026', true);
      await conContrasena('acceso-c15b-computadora@prueba.mx', 'Sofía', 'Reformer2026', true);

      // Los casos y las fotos del acceso (contrasena.alumna.ts y capturas-acceso.alumna.ts): una cuenta por caso y por proyecto
      // (`acceso-<caso>-<telefono|computadora>`), porque los dos proyectos comparten la base y el tope es de 5 códigos por
      // correo cada 15 minutos (dos por cuenta y corrida, contando el reintento de la CI).
      for (const p of ['telefono', 'computadora']) {
        // Con contraseña y ya ofrecida (entran con ella, sin código): entra, cinco fallos, Tu cuenta, el teclado de Mis datos.
        for (const caso of ['entra', 'muchos', 'cambia', 'teclado', 'medidas']) await conContrasena(`acceso-${caso}-${p}@prueba.mx`, 'Lucía', 'Reformer2026', true);
        // Entran con código: sin contraseña y sin ofrecérsela («Crea tu contraseña.» sale tras el código), y con ella («Tu contraseña nueva.»).
        for (const caso of ['tras-sin', 'tec-sin']) await conContrasena(`acceso-${caso}-${p}@prueba.mx`, 'Mariana', null, false);
        await conContrasena(`acceso-tras-con-${p}@prueba.mx`, 'Valeria', 'Reformer2026', true);
      }
    }
    // Sesión 4 (contrasena.alumna.ts): «Tu sesión se cerró» en Tu cuenta y en Mis datos, y la hoja de la contraseña con un
    // error y el teclado. Un código por corrida cada una. Sin CAPTURAS: la red no corre esas pruebas y su base no cambia.
    if (!process.env.CAPTURAS) {
      for (const p of ['telefono', 'computadora']) {
        for (const caso of ['sesion', 'sesion15', 'sesion15b', 'sesion15c', 'error']) await conContrasena(`acceso-${caso}-${p}@prueba.mx`, 'Lucía', 'Reformer2026', true);
      }
    }

    // La escena del dibujo de Tu cuenta › Contraseña: al final, con lo de arriba ya hecho (busca una clase de las 10:00 sin reservas).
    if (ESCENA_ACCESO) {
      const escena = await import('./e2e-datos-escena-acceso');
      await escena.prepararEscenaAcceso(db, ahora);
      // La del caso 15 (Mis datos › Cambiar el correo tras entrar con contraseña): las dos Sofías, con contraseña. Su propia
      // variable: con contraseña, Tu cuenta dice «Cambiarla» y no «Crear una», como el dibujo de Tu cuenta.
      if (process.env.CAPTURAS_ESCENA_C15) {
        for (const email of Object.values(escena.ESCENA_ACCESO)) {
          const [s] = await db.select({ id: student.id }).from(student).where(eq(student.email, email));
          await db.insert(studentAccount).values({ id: randomUUID(), accountId: s.id, providerId: 'credential', userId: s.id, password: await hashPassword('Reformer2026') });
        }
      }
    }

    // La escena del dibujo de la compra (plan de las pantallas de la compra, T0): solo con E2E_ESCENA_COMPRA=1, que también
    // le da al servidor el simulado y su llave de esta corrida (playwright.config.ts). Al final, con lo de arriba ya hecho:
    // busca clases de las 10:00 con lugar. Sus ids quedan en tests/e2e/fixtures/escena-compra.json.
    if (process.env.E2E_ESCENA_COMPRA === '1') {
      const escena = await import('./e2e-datos-escena-compra');
      const datos = await escena.prepararEscenaCompra(db, ahora, { foto: true, cifrar: hashPassword });
      writeFileSync(`${FIXTURES}/escena-compra.json`, JSON.stringify(datos, null, 2));
      for (const falta of datos.sinSembrar) console.warn(`Escena de la compra, sin sembrar: ${falta}`);
    }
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
