import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { and, asc, eq, gt, inArray, lt } from 'drizzle-orm';
import sharp from 'sharp';
import type { Db } from '../src/db';
import { booking, classSession, creditMovement, reformer, student, studentHealth, studentNotification, studentPackage, teamMember } from '../src/db/schema';
import { book } from '../src/lib/booking/book';
import { grantPackage } from '../src/lib/booking/packages';
import { addDays, studioDate, studioTime } from '../src/lib/booking/time';
import { TERMS_VERSION } from '../src/lib/alumna/legal';
import { getLegalTexts } from '../src/lib/legal/texts';
import { diskStorage } from '../src/lib/photos/storage';
import { storePhoto } from '../src/lib/photos/service';
import { refreshStartupPublication } from '../src/lib/publish/startup';

/** Las dos cuentas de la escena (las lee tests/e2e de las fotos de Tu cuenta › Contraseña). */
export const ESCENA_ACCESO = {
  /** Computadora (`k-cta-1024/1280/1440`, `k-con-1280`): 6 de 8, su próxima clase con Mary Tere y su foto. */
  computadora: 'sofia.martinez@prueba.mx',
  /**
   * Celular y tableta (`k-cta-390`, `k-cta-768`, `k-con-768`): 10 de 12. El dibujo usa el mismo correo que en computadora,
   * pero son dos alumnas (el paquete cambia con el ancho) y el correo es único: esta lleva `.mx`.
   */
  telefono: 'sofia.martinez@cel.prueba.mx',
  /** Paquetes con uno señalado y sin paquete (`u-paq-<ancho>-sin` de la compra, parte u): el dibujo no trae la clase muestra. */
  sinPaquete: 'sofia.martinez@sin.prueba.mx',
} as const;

/**
 * La escena del dibujo de Tu cuenta › Contraseña (acceso de la alumna, página 2) para compararla con las fotos: Sofía
 * Martínez, sin contraseña, con la campana con su punto y su paquete «vence 30 dic». En computadora, 6 de 8 y su próxima
 * clase a las 10:00 con Mary Tere (con su foto, la misma del dibujo) en el reformer 3; en celular y tableta, 10 de 12.
 * Solo con CAPTURAS=1 y CAPTURAS_ESCENA_ACCESO=1 (su propia variable): la foto de Mary Tere y el cambio de coach de una
 * clase cambiarían otras fotos. Sin ella, e2e-prepare.ts no la llama y la base queda como siempre.
 *
 * La fecha del dibujo («Hoy, lunes 30») no se puede fijar: la clase es la primera de las 10:00 que viene con el reformer 3
 * libre (puede tener otras alumnas; no se ve en Tu cuenta).
 */
export async function prepararEscenaAcceso(db: Db, ahora: Date) {
  const sistema = { kind: 'sistema' } as const;
  const hoy = studioDate(ahora);
  // «vence 30 dic», si aún no pasa; si no, dentro de 15 días.
  const vence = '2026-12-30' > hoy ? '2026-12-30' : addDays(hoy, 15);
  const consentVersion = (await getLegalTexts(db)).permisoSalud.version;

  const alumna = async (email: string, phone: string, typeKey: string | null, gastadas: number) => {
    const id = randomUUID();
    await db.insert(student).values({
      id,
      name: 'Sofía',
      lastName: 'Martínez',
      email,
      phone,
      emailVerified: true,
      birthDate: '1995-03-14',
      termsAcceptedAt: new Date(),
      termsVersion: TERMS_VERSION,
      memberSince: '2026-08-03',
      healthAskedAt: new Date(),
      // Ya se le ofreció «Crea tu contraseña» al entrar: la hoja no tapa Tu cuenta.
      passwordOfferedAt: new Date(),
    });
    await db.insert(studentHealth).values({ studentId: id, hasInjury: false, injury: '', pregnant: false, consentAt: new Date('2026-10-12T15:00:00Z'), consentVersion });
    if (!typeKey) return id;
    const packageId = await grantPackage(db, sistema, { studentId: id, typeKey }, ahora);
    await db.update(studentPackage).set({ expiresOn: vence }).where(eq(studentPackage.id, packageId));
    if (gastadas) {
      await db.insert(creditMovement).values({ packageId, studentId: id, delta: -gastadas, reason: 'ajuste', actorKind: 'sistema', note: 'Escena de Tu cuenta: clases ya tomadas', createdAt: new Date(ahora.getTime() - 10 * 86_400_000) });
    }
    // La campana con su punto: un aviso sin leer (ya enviado, para que ninguna vuelta lo mande).
    await db.insert(studentNotification).values({
      studentId: id,
      kind: 'reserva_hecha',
      title: 'Reservaste tu clase',
      body: '10:00 AM con Mary Tere · reformer 3',
      href: '/mis-clases',
      dedupeKey: 'e2e:escena-acceso:punto',
      createdAt: new Date(ahora.getTime() - 30 * 60_000),
      claimedAt: ahora,
      deliveredAt: ahora,
    });
    return id;
  };

  // Celular y tableta: 10 de 12, sin reserva (en esos anchos Tu cuenta no enseña la próxima clase).
  await alumna(ESCENA_ACCESO.telefono, '+52 998 214 5530', '12', 2);

  // Sin paquete y sin que le salga la clase muestra: otra cuenta con su mismo celular ya la tomó. Sin avisos.
  const conMuestra = randomUUID();
  await db.insert(student).values({ id: conMuestra, name: 'Relleno', lastName: 'Con muestra', email: 'escena-acceso-muestra@prueba.mx', emailVerified: true, phone: '+52 998 214 5531' });
  await grantPackage(db, sistema, { studentId: conMuestra, typeKey: 'muestra' }, ahora);
  await alumna(ESCENA_ACCESO.sinPaquete, '+52 998 214 5531', null, 0);

  // Computadora: 6 de 8; una ya tomada y la próxima reservada (cada una gasta una).
  const id = await alumna(ESCENA_ACCESO.computadora, '+52 998 214 5530', '8', 1);
  const [mary] = await db.select({ id: teamMember.id }).from(teamMember).where(eq(teamMember.name, 'Mary Tere'));
  if (!mary) throw new Error('Escena de acceso: no está la ficha de Mary Tere.');
  // La foto del dibujo (está en el repo a 420 × 630): agrandada, porque la app no acepta fotos tan chicas.
  const retrato = await sharp(readFileSync('docs/diseno/p3/_fuente/.cache/p-mt.webp')).resize(1000, 1500).jpeg({ quality: 92 }).toBuffer();
  const foto = await storePhoto(db, diskStorage(), retrato, 'equipo', 'center', null);
  await db.update(teamMember).set({ photoId: foto.id }).where(eq(teamMember.id, mary.id));
  await refreshStartupPublication(db);

  await prepararHorarioDeEntrar(db, ahora, mary.id);

  // La primera clase de las 10:00 que viene con el reformer 3 libre (la fecha más cerca del «Hoy» del dibujo), con Mary Tere.
  const [tres] = await db.select({ id: reformer.id }).from(reformer).where(eq(reformer.number, 3));
  const clases = await db
    .select({ id: classSession.id, startsAt: classSession.startsAt, coachId: classSession.coachId })
    .from(classSession)
    .where(and(gt(classSession.startsAt, ahora), eq(classSession.status, 'programada')))
    .orderBy(asc(classSession.startsAt));
  // Si una no deja (llena, o lo que sea), la que sigue.
  for (const c of clases) {
    if (studioTime(c.startsAt) !== '10:00') continue;
    const ocupado = await db.select({ id: booking.id }).from(booking).where(and(eq(booking.classId, c.id), eq(booking.reformerId, tres.id), eq(booking.status, 'reservada'))).limit(1);
    if (ocupado.length) continue;
    await db.update(classSession).set({ coachId: mary.id }).where(eq(classSession.id, c.id));
    try {
      await book(db, { kind: 'equipo', id: mary.id }, { studentId: id, classId: c.id, reformerId: tres.id }, ahora);
      return;
    } catch {
      await db.update(classSession).set({ coachId: c.coachId }).where(eq(classSession.id, c.id));
    }
  }
  throw new Error('Escena de acceso: no hay una clase de las 10:00 con el reformer 3 libre.');
}

/**
 * El Horario que se ve detrás de Entrar y de «Crea tu cuenta» en el dibujo (`j-ent-*`, `j-cta-*`): las clases de las 8:00, las 9:00
 * y las 10:00 con Mary Tere y la de las 6:00 PM con Valeria, las dos con su foto, y ninguna otra. Las próximas dos semanas, para que a
 * cualquier día que llegue la corrida el horario salga igual. Va en la misma escena (CAPTURAS_ESCENA_ACCESO): sin ella
 * nada cambia, y la red de las demás pantallas no la lleva (cambiaría la foto de las coaches y sus filtros).
 */
async function prepararHorarioDeEntrar(db: Db, ahora: Date, maryId: string) {
  const [valeria] = await db.select({ id: teamMember.id }).from(teamMember).where(eq(teamMember.name, 'Valeria de Santiago Ruiz'));
  if (!valeria) throw new Error('Escena de acceso: no está la ficha de Valeria.');
  const retrato = await sharp(readFileSync('docs/diseno/p3/_fuente/.cache/a-va.webp')).resize(1000, 1500, { fit: 'cover' }).jpeg({ quality: 92 }).toBuffer();
  const foto = await storePhoto(db, diskStorage(), retrato, 'equipo', 'center', null);
  await db.update(teamMember).set({ photoId: foto.id }).where(eq(teamMember.id, valeria.id));
  const hasta = new Date(ahora.getTime() + 14 * 86_400_000);
  const clases = await db
    .select({ id: classSession.id, startsAt: classSession.startsAt })
    .from(classSession)
    .where(and(gt(classSession.startsAt, ahora), lt(classSession.startsAt, hasta), eq(classSession.status, 'programada')));
  const deLas8: string[] = [];
  const deLas9: string[] = [];
  for (const c of clases) {
    const hora = studioTime(c.startsAt);
    if (hora === '08:00') deLas8.push(c.id);
    if (hora === '09:00') deLas9.push(c.id);
    const coachId = ['08:00', '09:00', '10:00'].includes(hora) ? maryId : ['18:00', '19:00', '20:00'].includes(hora) ? valeria.id : null;
    if (coachId) await db.update(classSession).set({ coachId }).where(eq(classSession.id, c.id));
    // Las clases de otra hora (las de las pruebas, a minutos raros) no salen en el dibujo: el Horario solo enseña las programadas.
    else await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, c.id));
  }
  const rellenas: string[] = [];
  await dejarLugares(db, ahora, maryId, deLas8, 1, rellenas); // «Último lugar»
  await dejarLugares(db, ahora, maryId, deLas9, 0, rellenas); // «Llena»
  await conSesion(db, ahora, valeria.id);
  await refreshStartupPublication(db);
}

/**
 * «Último lugar» (`dejar` = 1) en las clases de las 8:00 del dibujo (`j-ent-*`) y «Llena» (0) en las de las 9:00: todas las de esa hora
 * de esas dos semanas quedan con `dejar` reformers libres, el de número más alto que siga libre; los demás los ocupan alumnas de relleno que reserva Mary Tere (el equipo
 * reserva sin la ventana de 7 días). La siembra común ya puede tener reservas en esas clases: se parte de los reformers que de
 * verdad están libres en cada una, no de la lista completa.
 */
async function dejarLugares(db: Db, ahora: Date, maryId: string, clasesDeLas8: string[], dejar: number, rellenas: string[]) {
  const sistema = { kind: 'sistema' } as const;
  const lugares = await db.select({ id: reformer.id }).from(reformer).where(eq(reformer.inUse, true)).orderBy(asc(reformer.number));
  const equipo = { kind: 'equipo', id: maryId } as const;
  const relleno = async (i: number) => {
    if (!rellenas[i]) {
      const id = randomUUID();
      await db.insert(student).values({ id, name: 'Relleno', lastName: `Acceso ${i + 1}`, email: `escena-acceso-relleno${i + 1}@prueba.mx`, emailVerified: true, phone: `+52 998 217 ${String(300 + i).padStart(4, '0')}` });
      // Dos paquetes: una por clase de las 8:00 y otra por la de las 9:00, en las dos semanas.
      await grantPackage(db, sistema, { studentId: id, typeKey: '16' }, ahora);
      await grantPackage(db, sistema, { studentId: id, typeKey: '16' }, ahora);
      rellenas[i] = id;
    }
    return rellenas[i];
  };
  for (const classId of clasesDeLas8) {
    const tomados = new Set(
      (await db.select({ r: booking.reformerId }).from(booking).where(and(eq(booking.classId, classId), inArray(booking.status, ['reservada', 'tomada'])))).map((b) => b.r),
    );
    const libres = lugares.filter((l) => !tomados.has(l.id));
    // Quedan libres `dejar` (los de número más alto); si ya hay menos, no hay nada que ocupar.
    for (const [i, l] of libres.slice(0, libres.length - dejar).entries()) {
      try {
        await book(db, equipo, { studentId: await relleno(i), classId, reformerId: l.id }, ahora);
      } catch (e) {
        // La clase ya no admite más (llena por una oferta de la lista de espera, o sin ese reformer): con `dejar` 0 ya está como se quería.
        if (dejar === 1) throw e;
        break;
      }
    }
  }
}

/**
 * El Horario «con sesión» del dibujo (`j-cre-*`, `j-ven-*`): las alumnas de las fotos de «tras el código» (acceso-tras-*) traen la
 * campana con su punto (un aviso sin leer) y una clase reservada, la primera de las 6:00 PM con Valeria (el punto bajo «HOY» sale
 * si es hoy). Si una no puede reservar, se queda solo con el aviso.
 */
async function conSesion(db: Db, ahora: Date, valeriaId: string) {
  const [clase] = await db
    .select({ id: classSession.id })
    .from(classSession)
    .where(and(gt(classSession.startsAt, ahora), eq(classSession.status, 'programada'), eq(classSession.coachId, valeriaId)))
    .orderBy(asc(classSession.startsAt))
    .limit(1);
  for (const quien of ['sin', 'con']) {
    for (const p of ['telefono', 'computadora']) {
      const [a] = await db.select({ id: student.id }).from(student).where(eq(student.email, `acceso-tras-${quien}-${p}@prueba.mx`));
      if (!a) continue;
      await db.insert(studentNotification).values({
        studentId: a.id,
        kind: 'reserva_hecha',
        title: 'Reservaste tu clase',
        body: '6:00 PM con Valeria',
        href: '/mis-clases',
        dedupeKey: `e2e:escena-acceso:punto-${quien}-${p}`,
        createdAt: new Date(ahora.getTime() - 30 * 60_000),
        claimedAt: ahora,
        deliveredAt: ahora,
      });
      if (!clase) continue;
      try {
        await grantPackage(db, { kind: 'sistema' }, { studentId: a.id, typeKey: '8' }, ahora);
        await book(db, { kind: 'equipo', id: valeriaId }, { studentId: a.id, classId: clase.id }, ahora);
      } catch {
        // sin reserva: la foto lleva solo la campana
      }
    }
  }
}
