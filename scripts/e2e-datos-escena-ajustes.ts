import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { and, asc, eq, gte, inArray } from 'drizzle-orm';
import sharp from 'sharp';
import type { Db } from '../src/db';
import { booking, classSession, reformer, student, teamMember } from '../src/db/schema';
import { book } from '../src/lib/booking/book';
import { grantPackage } from '../src/lib/booking/packages';
import { addDays, studioDate, studioTime } from '../src/lib/booking/time';
import { diskStorage } from '../src/lib/photos/storage';
import { storePhoto } from '../src/lib/photos/service';
import { refreshStartupPublication } from '../src/lib/publish/startup';

/**
 * La escena de las fotos de la tira con más de 7 días (D1, `cal6` del bloque 6) para compararlas con el dibujo: un día con
 * mañana y tarde, las coaches de esos turnos con foto, una clase llena (la de Sofía, a las 6:00 PM, su próxima clase),
 * «Último lugar», «2 lugares» y «4 lugares». Solo con CAPTURAS=1 y CAPTURAS_ESCENA_AJUSTES=1 (su propia variable: llenar
 * clases y poner fotos cambiaría las demás fotos de la alumna y los números de otras pruebas). Correos de @prueba.mx.
 *
 * El día es el primero (desde mañana) con solo las clases del horario de siempre y sin reservas: la fecha depende de hoy y no
 * se puede fijar; queda en fixtures/escena-ajustes.json para que la foto lo elija en la tira. Las caritas son retratos
 * dibujados (no las fotos reales del estudio).
 */
async function retrato(fondo: string, piel: string, ropa: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="${fondo}"/><ellipse cx="300" cy="820" rx="250" ry="330" fill="${ropa}"/><circle cx="300" cy="300" r="120" fill="${piel}"/><path d="M170 290 Q300 80 430 290 Q400 170 300 170 Q200 170 170 290Z" fill="#2c2c2c"/></svg>`;
  return sharp(Buffer.from(svg)).jpeg().toBuffer();
}

export async function prepararEscenaAjustes(db: Db, ahora: Date, fixtures: string, sofiaId: string) {
  const sistema = { kind: 'sistema' } as const;
  const hoy = studioDate(ahora);
  const desde = addDays(hoy, 1);
  const clases = await db
    .select({ id: classSession.id, date: classSession.localDate, startsAt: classSession.startsAt, coachId: classSession.coachId })
    .from(classSession)
    .where(and(gte(classSession.localDate, desde), eq(classSession.status, 'programada')))
    .orderBy(asc(classSession.startsAt));
  const reservadas = new Set((await db.selectDistinct({ id: booking.classId }).from(booking)).map((r) => r.id));
  const porDia = new Map<string, typeof clases>();
  for (const c of clases) porDia.set(c.date, [...(porDia.get(c.date) ?? []), c]);
  // Seis clases del horario (08, 09, 10, 18, 19 y 20) y ninguna reservada: sin las clases a deshoras de otras pruebas.
  const dia = [...porDia.entries()].find(([, cs]) => cs.length === 6 && cs.every((c) => !reservadas.has(c.id) && /^(08|09|10|18|19|20):00$/.test(studioTime(c.startsAt))));
  if (!dia) throw new Error('Escena de Ajustes: no hay un día limpio con las seis clases del horario.');
  const [fecha, delDia] = dia;
  const hora = (c: (typeof delDia)[number]) => studioTime(c.startsAt).slice(0, 2);
  const clase = (h: string) => delDia.find((c) => hora(c) === h)!;

  // Las coaches de esos dos turnos, con retrato.
  const coachIds = [...new Set(delDia.map((c) => c.coachId))];
  const colores = [['#e0d6c2', '#c9a58b', '#2c2c2c'], ['#efe3d4', '#d9b49a', '#9c5449'], ['#d8cdb8', '#b98a6e', '#4a4a4a']];
  for (const [i, id] of coachIds.entries()) {
    const [fondo, piel, ropa] = colores[i % colores.length];
    const foto = await storePhoto(db, diskStorage(), await retrato(fondo, piel, ropa), 'equipo', 'center', null);
    await db.update(teamMember).set({ photoId: foto.id }).where(eq(teamMember.id, id));
  }
  await refreshStartupPublication(db);

  // Cinco alumnas de relleno para llenar los lugares.
  const lugares = await db.select({ id: reformer.id, number: reformer.number }).from(reformer).where(eq(reformer.inUse, true)).orderBy(asc(reformer.number));
  const rellenas: string[] = [];
  for (let n = 1; n <= 5; n++) {
    const id = randomUUID();
    await db.insert(student).values({ id, name: 'Relleno', lastName: `Escena ${n}`, email: `escena${n}@prueba.mx`, emailVerified: true, phone: `+52 998 216 ${String(200 + n).padStart(4, '0')}` });
    await grantPackage(db, sistema, { studentId: id, typeKey: '16' }, ahora);
    rellenas.push(id);
  }
  // Reserva el equipo (una de las coaches del día): el primer día limpio puede caer después de los 7 días que la alumna ya ve
  // (con las reservas de otras pruebas pasa), y como alumna truena con «Esta clase se abre 7 días antes» (bloque 14 C).
  const equipo = { kind: 'equipo', id: coachIds[0] } as const;
  const reservar = async (classId: string, quienes: string[]) => {
    for (const [i, studentId] of quienes.entries()) await book(db, equipo, { studentId, classId, reformerId: lugares[i].id }, ahora);
  };
  // 08: 5 de 5 (Llena); 09: 3 (2 lugares); 10: libre. 18: Sofía en el reformer 3 y cuatro más (Llena, su próxima clase);
  // 19: 4 (Último lugar); 20: 1 (4 lugares).
  await reservar(clase('08').id, rellenas);
  await reservar(clase('09').id, rellenas.slice(0, 3));
  await book(db, equipo, { studentId: sofiaId, classId: clase('18').id, reformerId: lugares.find((l) => l.number === 3)!.id }, ahora);
  for (const [i, studentId] of rellenas.slice(0, 4).entries()) {
    const libres = lugares.filter((l) => l.number !== 3);
    await book(db, equipo, { studentId, classId: clase('18').id, reformerId: libres[i].id }, ahora);
  }
  await reservar(clase('19').id, rellenas.slice(0, 4));
  await reservar(clase('20').id, rellenas.slice(0, 1));
  const coaches = await db.select({ id: teamMember.id, name: teamMember.name }).from(teamMember).where(inArray(teamMember.id, coachIds));
  mkdirSync(fixtures, { recursive: true });
  writeFileSync(`${fixtures}/escena-ajustes.json`, JSON.stringify({ fecha, dia: Number(fecha.slice(8)), coaches: coaches.map((c) => c.name) }, null, 2));
}
