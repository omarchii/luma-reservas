import { and, asc, eq, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, studentPackage } from '@/db/schema';
import { loadStudioContact, whatsappLink, type StudioContact } from '@/lib/alumna/contacto';
import { weekdayDateLabel } from '@/lib/alumna/fechas';
import { availablePackage, loadPackages } from '@/lib/booking/core';
import { pickPackage } from '@/lib/booking/decide';
import { getBookingRules, type BookingRules } from '@/lib/booking/rules';
import { addDays, studioDate, studioTime, timeLabel } from '@/lib/booking/time';

/*
 * Escríbenos (`escribe`, `escribe-tema` y `ayuda` del diseño). Cada tema abre «Quizá ya está aquí» y el WhatsApp del
 * estudio con el mensaje ya escrito. El teléfono, el WhatsApp y el horario salen de «Datos del estudio».
 */

export type TopicId = 'paquete' | 'clase' | 'salud' | 'otra';
export type TopicHint = { title: string; detail: string; href: string };
export type Topic = { id: TopicId; title: string; detail: string; message: string; /** Sin WhatsApp en Datos del estudio, null. */ whatsappUrl: string | null; hints: TopicHint[] };

/** Los temas, en el orden del diseño. El ícono de cada uno lo pone la pantalla. */
export const TOPICS: { id: TopicId; title: string; detail: string }[] = [
  { id: 'paquete', title: 'Un pago o mi paquete', detail: 'Cobros, recibos, vigencia' },
  { id: 'clase', title: 'Cambiar o cancelar una clase', detail: 'Si ya pasó el tiempo para hacerlo aquí' },
  { id: 'salud', title: 'Una lesión o embarazo', detail: 'Para que tu coach lo sepa' },
  { id: 'otra', title: 'Otra cosa', detail: 'Lo que necesites' },
];

export type MessageContext = {
  fullName: string;
  /** Su paquete vigente. `classes` vacío = Ilimitado. */
  paquete: { name: string; classes: number | null } | null;
  /** Su siguiente clase reservada. */
  clase: { startsAt: Date } | null;
  now: Date;
};

function paqueteFrase(p: MessageContext['paquete']): string {
  if (!p) return '';
  if (p.classes === null) return ` ${p.name}`;
  return /^\d+ clases$/i.test(p.name) ? ` de ${p.name}` : '';
}

function claseFrase(startsAt: Date, now: Date): string {
  const day = studioDate(startsAt);
  const today = studioDate(now);
  const hora = timeLabel(studioTime(startsAt));
  if (day === today) return `de hoy a las ${hora}`;
  if (day === addDays(today, 1)) return `de mañana a las ${hora}`;
  return `del ${weekdayDateLabel(day)} a las ${hora}`;
}

/** El mensaje de WhatsApp de cada tema (lectura 12). Ella lo puede cambiar antes de mandarlo. */
export function topicMessage(id: TopicId, ctx: MessageContext): string {
  const hola = ctx.fullName.trim() ? `Hola, soy ${ctx.fullName.trim()}.` : 'Hola.';
  switch (id) {
    case 'paquete':
      return `${hola} Tengo una duda sobre mi paquete${paqueteFrase(ctx.paquete)}.`;
    case 'clase':
      return `${hola} Necesito ayuda con ${ctx.clase ? `mi clase ${claseFrase(ctx.clase.startsAt, ctx.now)}` : 'una clase'}.`;
    case 'salud':
      return `${hola} Quiero contarles algo de mi salud antes de mi clase.`;
    default:
      // Abierto: ella sigue escribiendo.
      return `${hola} `;
  }
}

/**
 * «Quizá ya está aquí». `extra.paquete` es la línea de su saldo (la arma la pantalla con el saldo del 2c); sin ella,
 * «Tu paquete» no sale. **El 3** agrega aquí «Tus recibos».
 */
export function topicHints(id: TopicId, rules: Pick<BookingRules, 'cancelarHoras'>, extra: { paquete?: string } = {}): TopicHint[] {
  switch (id) {
    case 'paquete':
      return extra.paquete ? [{ title: 'Tu paquete', detail: extra.paquete, href: '/mis-clases' }] : [];
    case 'clase': {
      const h = rules.cancelarHoras;
      const plazo = h === 0 ? 'hasta que empiece la clase' : `hasta ${h} ${h === 1 ? 'hora' : 'horas'} antes`;
      return [{ title: 'Cambiar o cancelar', detail: `Sin costo ${plazo}, en Mis clases`, href: '/mis-clases' }];
    }
    case 'salud':
      return [{ title: 'Anotarlo tú misma', detail: 'En Tu salud; solo lo ven tu coach y la gerencia', href: '/cuenta/salud' }];
    default:
      return [];
  }
}

/**
 * El paquete con el que reservaría hoy: el mismo camino que reservar (`availablePackage`: vigente, fuera de sus pausas,
 * con clases, el que vence primero, el Ilimitado si empatan y su tope por día). Si el tope deja fuera todo, hace un
 * segundo intento sin el tope para nombrar el paquete igual. Sin ninguno, null (el mensaje se acorta).
 */
async function paqueteDeHoy(db: DbOrTx, studentId: string, today: string, rules: Pick<BookingRules, 'ilimitadoPorDia' | 'ilimitadoTardeGastaDia'>): Promise<MessageContext['paquete']> {
  // Segundo intento sin el tope del día (usedThatDay vacío): si ya reservó hoy su Ilimitado, el estudio igual debe verlo nombrado.
  const p = (await availablePackage(db, studentId, today, rules)) ?? pickPackage(await loadPackages(db, studentId), today, {}, rules);
  if (!p) return null;
  const [row] = await db.select({ name: studentPackage.name }).from(studentPackage).where(eq(studentPackage.id, p.id));
  return row ? { name: row.name, classes: p.classes } : null;
}

export type Escribenos = { horario: string[]; telefono: StudioContact['telefono']; topics: Topic[] };

/** Todo lo que enseña Escríbenos para esta alumna. */
export async function loadEscribenos(
  db: DbOrTx,
  who: { id: string; name: string; lastName: string },
  now: Date,
  extra: { paquete?: string } = {},
): Promise<Escribenos> {
  const today = studioDate(now);
  const rules = await getBookingRules(db);
  const [contact, paquete, [clase]] = await Promise.all([
    loadStudioContact(db),
    paqueteDeHoy(db, who.id, today, rules),
    // La que todavía no termina: también la que ya empezó (si va tarde, de esa quiere hablar).
    db
      .select({ startsAt: classSession.startsAt })
      .from(booking)
      .innerJoin(classSession, eq(classSession.id, booking.classId))
      .where(
        and(
          eq(booking.studentId, who.id),
          eq(booking.status, 'reservada'),
          eq(classSession.status, 'programada'),
          sql`${classSession.startsAt} + make_interval(mins => ${classSession.durationMinutes}) > ${now.toISOString()}::timestamptz`,
        ),
      )
      .orderBy(asc(classSession.startsAt))
      .limit(1),
  ]);
  const ctx: MessageContext = { fullName: `${who.name} ${who.lastName}`.trim(), paquete, clase: clase ?? null, now };
  const topics = TOPICS.map((t) => {
    const message = topicMessage(t.id, ctx);
    return { ...t, message, whatsappUrl: contact.whatsapp ? whatsappLink(contact.whatsapp.digits, message) : null, hints: topicHints(t.id, rules, extra) };
  });
  return { horario: contact.horario, telefono: contact.telefono, topics };
}
