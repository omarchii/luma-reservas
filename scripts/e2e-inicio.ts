import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { and, asc, eq, inArray, like } from 'drizzle-orm';
import type { Db } from '../src/db';
import { account, booking, classSession, creditMovement, profileChangeRequest, reformer, student, studentNotification, teamMember, user } from '../src/db/schema';
import { insertMember } from '../src/lib/accounts/service';
import { book } from '../src/lib/booking/book';
import { cancelClass } from '../src/lib/booking/class-cancel';
import { moveClass } from '../src/lib/booking/class-move';
import { requestFreeze } from '../src/lib/booking/freeze';
import { grantPackage } from '../src/lib/booking/packages';
import { addDays, studioInstant, studioTime } from '../src/lib/booking/time';

/*
 * Los datos de prueba del Inicio del panel (tests/e2e/inicio.spec.ts, capturas-inicio.spec.ts y, en la red,
 * capturas-panel-inicio.spec.ts); los llama e2e-prepare.ts. Con CAPTURAS (pnpm red) no se siembra nada de esto, salvo en el
 * grupo que lleva CAPTURAS_INICIO (scripts/red-filas.cjs): así ninguna otra foto de la red cambia.
 */
const VALERIA = 'Valeria de Santiago Ruiz';
const FIXTURE = 'tests/e2e/fixtures/inicio.json';

/**
 * Las cuentas: la coach del Inicio, ligada a la ficha de Valeria, y Recepción. Cada una solo si su correo no existe. Va
 * antes de la publicación de arranque. No es `coach@prueba.mx` porque avisos.spec.ts cuenta sus avisos.
 */
export async function cuentasDelInicio(db: Db, hash: string) {
  const [valeria] = await db.select({ id: teamMember.id }).from(teamMember).where(eq(teamMember.name, VALERIA));
  for (const c of [
    { name: 'Coach Inicio', email: 'coach-inicio@prueba.mx', role: 'coach', teamMemberId: valeria.id },
    { name: 'Recepción Prueba', email: 'recepcion@prueba.mx', role: 'recepcion' },
  ]) {
    const [ya] = await db.select({ id: user.id }).from(user).where(eq(user.email, c.email));
    if (ya) continue;
    const id = await insertMember(db, c, null);
    await db.insert(account).values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password: hash });
    await db.update(user).set({ emailVerified: true, updatedAt: new Date() }).where(eq(user.id, id));
  }
}

type Alumna = typeof student.$inferInsert & { id: string };

/**
 * Lo que enseña cada pieza, con fechas relativas a hoy y a cualquier hora (también a las 00:05 y en domingo):
 * - La clase de Valeria de hoy, a la última hora en punto, ya empezada: su lista está abierta y sin marcar hasta que acabe
 *   el día, y en la app de las alumnas sale como «Ya pasó». Vienen Regina (su primera clase), Marisol (su clase 10),
 *   Valentina (cumple años), Daniela y Jimena (su paquete vence en 3 días).
 * - Gabriela cumple años y hoy no viene. Lorena solo tomó su clase muestra. Mariana pidió una pausa, en revisión.
 * - La clase de Valeria de mañana, movida de 4:00 a 5:00 PM: un aviso sin leer en la campana de la coach. Va llena con las
 *   cinco de hoy: ninguna prueba de la alumna la puede reservar.
 * - Una clase de Andrea (sin cuenta) de esta noche, cancelada, con Natalia adentro: su aviso no le llegó por ningún lado.
 *   Si ya es muy tarde para que siga por venir toda la corrida, es la de mañana.
 * - Para gastarse en las hojas de «Te esperan» (solo en computadora; no en las capturas): Ivana, en la misma clase que
 *   Natalia y tampoco se ha enterado, y Paulina, con su pausa en revisión. Así Natalia y Mariana siguen ahí para el teléfono.
 * - Solo en las capturas: Mary Tere propuso un cambio a su perfil. Sin ellas no, porque `solicitudes.flujo.ts` espera «No
 *   hay solicitudes» al contestar la suya (ahí se prueba a dónde lleva «Revisar»).
 * Deja lo que las pruebas leen en tests/e2e/fixtures/inicio.json. Devuelve los días (hoy o mañana) en que solo hay una
 * clase de estas: ahí la alumna no tiene nada que reservar (`diasSinLugar` de horario.json).
 */
export async function datosDelInicio(
  db: Db,
  { hoy, ahora, otra, evitar = null }: { hoy: string; ahora: Date; otra: (email: string, name: string) => Alumna; evitar?: string | null },
): Promise<string[]> {
  const sistema = { kind: 'sistema' } as const;
  const manana = addDays(hoy, 1);
  const fichaDe = async (name: string) => (await db.select({ id: teamMember.id }).from(teamMember).where(like(teamMember.name, name)))[0].id;
  const valeria = await fichaDe(VALERIA);
  const andrea = await fichaDe('Andrea %');
  const lugares = (await db.select({ id: reformer.id }).from(reformer).where(eq(reformer.inUse, true)).orderBy(asc(reformer.number))).map((r) => r.id);

  const libre = async (fecha: string, hora: string) =>
    (await db.select({ id: classSession.id }).from(classSession).where(and(eq(classSession.startsAt, studioInstant(fecha, hora)), eq(classSession.status, 'programada')))).length === 0;
  const clase = async (fecha: string, hora: string, coachId: string, closedAt: Date | null = null) => {
    const [c] = await db.insert(classSession).values({ localDate: fecha, startsAt: studioInstant(fecha, hora), durationMinutes: 50, coachId, closedAt }).returning({ id: classSession.id });
    return c.id;
  };
  const alumna = async (clave: string, nombre: string, typeKey: string | null, mas: { startsOn?: string; birthDate?: string } = {}) => {
    const a = otra(`inicio-${clave}@prueba.mx`, nombre);
    // Las de la semilla nacieron un 14 de marzo: ese día todas saldrían como cumpleaños. Estas, solo si les toca.
    await db.insert(student).values({ ...a, birthDate: mas.birthDate ?? `1996-${addDays(hoy, -90).slice(5)}` });
    const paquete = typeKey ? await grantPackage(db, sistema, { studentId: a.id, typeKey, startsOn: mas.startsOn }, ahora) : null;
    return { id: a.id, paquete: paquete! };
  };
  type Suya = Awaited<ReturnType<typeof alumna>>;
  // Directo a la tabla: son clases que ya empezaron, o que se llenan sin gastar los avisos de nadie.
  const anotar = (classId: string, quienes: Suya[], status: 'reservada' | 'tomada') =>
    db.insert(booking).values(quienes.map((a, i) => ({ studentId: a.id, classId, reformerId: lugares[i], packageId: a.paquete, status })));

  // Un año bisiesto: así también vale un 29 de febrero.
  const cumple = { birthDate: `1996-${hoy.slice(5)}` };
  const regina = await alumna('regina', 'Regina', '8');
  const marisol = await alumna('marisol', 'Marisol', '16', { startsOn: addDays(hoy, -10) });
  const valentina = await alumna('valentina', 'Valentina', '8', cumple);
  const daniela = await alumna('daniela', 'Daniela', '8', { startsOn: addDays(hoy, -27) });
  const jimena = await alumna('jimena', 'Jimena', '8', { startsOn: addDays(hoy, -27) });
  await alumna('gabriela', 'Gabriela', '8', cumple);
  const lorena = await alumna('lorena', 'Lorena', 'muestra', { startsOn: addDays(hoy, -1) });

  // Las nueve clases de antes de Marisol, una por día y todas de Valeria: también llenan la semana de la coach. Daniela,
  // Jimena y Lorena vinieron ayer. `evitar` (el martes de la semana pasada, que llena y cuenta Clases): la de ese día va al
  // siguiente, a la misma hora (ahí la suya es a la otra hora, y sigue en la misma semana: las cuentas de la coach no cambian).
  for (let n = 1; n <= 9; n++) {
    const fecha = addDays(hoy, -n) === evitar ? addDays(hoy, 1 - n) : addDays(hoy, -n);
    const id = await clase(fecha, n % 2 ? '18:00' : '08:00', valeria, ahora);
    await anotar(id, n === 1 ? [marisol, daniela, jimena, lorena] : [marisol], 'tomada');
  }
  await db.insert(creditMovement).values({ packageId: lorena.paquete, studentId: lorena.id, delta: -1, reason: 'ajuste', actorKind: 'sistema', note: 'Prueba: su clase muestra, ya tomada' });

  const deHoy = [regina, marisol, valentina, daniela, jimena];
  let h = Number(studioTime(ahora).slice(0, 2));
  const enPunto = () => `${String(h).padStart(2, '0')}:00`;
  while (h > 0 && !(await libre(hoy, enPunto()))) h--;
  if (!(await libre(hoy, enPunto()))) throw new Error(`Datos del Inicio: hoy (${hoy}) no queda ninguna hora en punto libre hasta las ${studioTime(ahora)} para la clase de Valeria; otra parte de la preparación ocupó hasta las 00:00.`);
  const suClase = await clase(hoy, enPunto(), valeria);
  await anotar(suClase, deHoy, 'reservada');

  // Primero se mueve, vacía: así el aviso le llega solo a la coach y no a las alumnas.
  const movida = await clase(manana, '16:00', valeria);
  await moveClass(db, sistema, { classId: movida, time: '17:00' }, ahora);
  await anotar(movida, deHoy, 'reservada');

  const mariana = await alumna('mariana', 'Mariana', '8');
  await requestFreeze(db, { kind: 'alumna', id: mariana.id }, { studentId: mariana.id, packageId: mariana.paquete, fromDate: addDays(hoy, 5), toDate: addDays(hoy, 12), reason: 'viaje' }, ahora);
  const paraGastar = !process.env.CAPTURAS;
  if (paraGastar) {
    const paulina = await alumna('paulina', 'Paulina', '8');
    await requestFreeze(db, { kind: 'alumna', id: paulina.id }, { studentId: paulina.id, packageId: paulina.paquete, fromDate: addDays(hoy, 6), toDate: addDays(hoy, 9), reason: 'otro', reasonNote: 'Salgo de viaje de trabajo.' }, ahora);
  }

  if (!paraGastar) {
    const bio = 'Doy clases de reformer desde hace ocho años. Me gusta que salgas con la espalda larga.';
    await db.insert(profileChangeRequest).values({ teamMemberId: await fichaDe('Mary Tere'), status: 'en_revision', bio });
  }

  const natalia = await alumna('natalia', 'Natalia', '8');
  const conTiempo = (hora: string) => studioInstant(hoy, hora).getTime() - ahora.getTime() > 90 * 60_000;
  // Otras partes de la preparación ya pusieron clases a 2 horas de «ahora» (a las 20:30, justo a las 22:30): se toma la primera hora libre.
  let deNoche: string | undefined;
  for (const hora of ['19:30', '21:30', '22:30']) {
    if (conTiempo(hora) && (await libre(hoy, hora))) { deNoche = hora; break; }
  }
  const cancelada = { dia: deNoche ? hoy : manana, hora: deNoche ?? '19:30' };
  const canceladaId = await clase(cancelada.dia, cancelada.hora, andrea);
  await book(db, { kind: 'alumna', id: natalia.id }, { studentId: natalia.id, classId: canceladaId }, ahora);
  const sinEnterarse = [natalia.id];
  if (paraGastar) {
    const ivana = await alumna('ivana', 'Ivana', '8');
    await book(db, { kind: 'alumna', id: ivana.id }, { studentId: ivana.id, classId: canceladaId }, ahora);
    sinEnterarse.push(ivana.id);
  }
  await cancelClass(db, sistema, { classId: canceladaId }, ahora);
  // Ya procesados y sin salida: tienen apagados el correo y la app (el ciclo de envío solo toma los que no tienen `deliveredAt`).
  await db.update(studentNotification).set({ claimedAt: ahora, deliveredAt: ahora, emailResult: 'apagado', pushResult: 'apagado' }).where(inArray(studentNotification.studentId, sinEnterarse));

  mkdirSync('tests/e2e/fixtures', { recursive: true });
  const fixture: DatosDelInicio = {
    hoy,
    manana,
    claseDeHoy: { id: suClase, dia: hoy, hora: enPunto() },
    // Todas las de Valeria hoy (también las del horario: la tarde del lunes y la mañana del miércoles son suyas en la semilla).
    deValeriaHoy: (await db.select({ id: classSession.id }).from(classSession).where(and(eq(classSession.localDate, hoy), eq(classSession.coachId, valeria)))).map((c) => c.id),
    claseMovida: { id: movida, dia: manana, antes: '16:00', hora: '17:00' },
    claseCancelada: { id: canceladaId, ...cancelada },
    alumnas: { regina: regina.id, marisol: marisol.id, mariana: mariana.id, natalia: natalia.id },
  };
  writeFileSync(FIXTURE, JSON.stringify(fixture, null, 2));

  const solas: string[] = [];
  for (const [dia, mia] of [[hoy, suClase], [manana, movida]] as const) {
    const delDia = await db.select({ id: classSession.id }).from(classSession).where(and(eq(classSession.localDate, dia), eq(classSession.status, 'programada')));
    if (delDia.every((c) => c.id === mia)) solas.push(dia);
  }
  return solas;
}

/** Lo que leen las pruebas del Inicio (`datosDelInicio()` de tests/e2e/helpers.ts). Las horas, «HH:MM» de Cancún. */
export type DatosDelInicio = {
  hoy: string;
  manana: string;
  claseDeHoy: { id: string; dia: string; hora: string };
  deValeriaHoy: string[];
  claseMovida: { id: string; dia: string; antes: string; hora: string };
  claseCancelada: { id: string; dia: string; hora: string };
  alumnas: Record<'regina' | 'marisol' | 'mariana' | 'natalia', string>;
};
