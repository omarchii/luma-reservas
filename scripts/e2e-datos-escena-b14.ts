import { readFileSync } from 'node:fs';
import { and, asc, eq, gte, ne } from 'drizzle-orm';
import type { Db } from '../src/db';
import { booking, classSession, creditMovement, student, studentNotification, studentPackage, teamMember } from '../src/db/schema';
import { studioDate, studioTime } from '../src/lib/booking/time';
import { refreshStartupPublication } from '../src/lib/publish/startup';

/**
 * La escena de las fotos del bloque 14, parte B (tests/e2e/capturas-tira-larga.alumna.ts), encima de la de Ajustes
 * (e2e-datos-escena-ajustes.ts), como el dibujo (`p14bCaras`): cinco coaches en el horario, Mary Tere con foto (la de la
 * tarde del día de la escena) y las demás con su inicial: la de la mañana es Cami; las otras, José, Ross y Andy (las clases
 * de una sexta pasan a Andy). Inés (la del aviso del lugar liberado) se llama Sofía, como en el dibujo, y ella y Sofía tienen
 * un aviso sin leer (el punto de la campana); ella con 7 clases que le quedan y su próxima clase a las 6:00 PM. Las caritas
 * van en el orden del dibujo. Solo con CAPTURAS=1, CAPTURAS_ESCENA_AJUSTES=1 y CAPTURAS_ESCENA_B14=1. La
 * fecha del dibujo (miércoles 9) no se puede fijar: depende de hoy.
 */
export async function prepararEscenaB14(db: Db, ahora: Date, fixtures: string, sofiaId: string) {
  const hoy = studioDate(ahora);
  const conClases = await db
    .selectDistinct({ id: teamMember.id, name: teamMember.name })
    .from(classSession)
    .innerJoin(teamMember, eq(teamMember.id, classSession.coachId))
    .where(and(gte(classSession.localDate, hoy), eq(classSession.status, 'programada')))
    .orderBy(asc(teamMember.name));
  // El día de la escena (e2e-datos-escena-ajustes.ts): la coach de la tarde es Mary Tere (la de la clase de Sofía a las 6:00
  // PM, con el retrato de esa escena) y la de la mañana, Cami; las demás, José, Ross y Andy, con su inicial. En ese orden.
  const { fecha } = JSON.parse(readFileSync(`${fixtures}/escena-ajustes.json`, 'utf8')) as { fecha: string };
  const delDia = await db.select({ coachId: classSession.coachId, startsAt: classSession.startsAt }).from(classSession).where(eq(classSession.localDate, fecha)).orderBy(asc(classSession.startsAt));
  const manana = delDia[0]?.coachId;
  const tarde = delDia.at(-1)?.coachId;
  const otros = ['José', 'Ross', 'Andy'];
  const porNombre = new Map<string, string>();
  let andy: string | null = null;
  for (const c of conClases) {
    const nombre = c.id === tarde ? 'Mary Tere' : c.id === manana ? 'Cami' : otros.shift();
    if (!nombre) {
      await db.update(classSession).set({ coachId: andy! }).where(eq(classSession.coachId, c.id));
      continue;
    }
    if (nombre === 'Andy') andy = c.id;
    porNombre.set(nombre, c.id);
    const orden = ['Mary Tere', 'Cami', 'José', 'Ross', 'Andy'].indexOf(nombre) - 100;
    await db
      .update(teamMember)
      .set({ name: nombre, sortOrder: orden, ...(nombre === 'Mary Tere' ? {} : { photoId: null }) })
      .where(eq(teamMember.id, c.id));
  }
  // Las caritas van en el orden en que sale cada coach en el horario (`coachViews`): las cinco primeras clases desde hoy (no
  // las del día de la escena), una de cada una en el orden del dibujo.
  const primeras = await db
    .select({ id: classSession.id })
    .from(classSession)
    .where(and(gte(classSession.localDate, hoy), ne(classSession.localDate, fecha), eq(classSession.status, 'programada')))
    .orderBy(asc(classSession.startsAt))
    .limit(5);
  for (const [i, c] of primeras.entries()) {
    const coachId = porNombre.get(['Mary Tere', 'Cami', 'José', 'Ross', 'Andy'][i]);
    if (coachId) await db.update(classSession).set({ coachId }).where(eq(classSession.id, c.id));
  }
  await refreshStartupPublication(db);

  const [ines] = await db.select({ id: student.id }).from(student).where(eq(student.email, 'ofertasin@prueba.mx'));
  if (ines) {
    await db.update(student).set({ name: 'Sofía', lastName: 'Martínez' }).where(eq(student.id, ines.id));
    // Como el dibujo: «7 clases te quedan» de su paquete de 8 y su próxima clase, la de las 6:00 PM con Mary Tere (el lugar
    // de una de las de relleno de la escena de Ajustes).
    const [paquete] = await db.select({ id: studentPackage.id }).from(studentPackage).where(eq(studentPackage.studentId, ines.id));
    if (paquete) {
      await db.insert(creditMovement).values({ packageId: paquete.id, studentId: ines.id, delta: 7, reason: 'ajuste', actorKind: 'sistema', note: 'Prueba: la escena del bloque 14 B' });
      const seis = (await db.select({ id: classSession.id, startsAt: classSession.startsAt }).from(classSession).where(eq(classSession.localDate, fecha))).find((c) => studioTime(c.startsAt) === '18:00');
      if (seis) {
        const [lugar] = await db.select({ id: booking.id }).from(booking).where(and(eq(booking.classId, seis.id), ne(booking.studentId, sofiaId), eq(booking.status, 'reservada'))).limit(1);
        if (lugar) await db.update(booking).set({ studentId: ines.id, packageId: paquete.id }).where(eq(booking.id, lugar.id));
      }
    }
  }
  const enviado = { deliveredAt: ahora, claimedAt: ahora };
  for (const id of [sofiaId, ines?.id].filter((x): x is string => !!x)) {
    await db.insert(studentNotification).values({ studentId: id, kind: 'pocas_clases', title: 'Te quedan 2 clases', body: 'Renueva cuando quieras.', href: '/paquetes', dedupeKey: `e2e:escena-b14:${id}`, ...enviado });
  }
}
