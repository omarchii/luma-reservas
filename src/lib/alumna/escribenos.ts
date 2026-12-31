import { and, asc, eq, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, studentPackage } from '@/db/schema';
import { loadStudioContact, whatsappLink, type StudioContact } from '@/lib/alumna/contacto';
import { birthdayLabel, weekdayDateLabel } from '@/lib/alumna/fechas';
import { loadSaldo, type Saldo } from '@/lib/alumna/saldo';
import { availablePackage, loadPackages } from '@/lib/booking/core';
import { pickPackage } from '@/lib/booking/decide';
import { getBookingRules, type BookingRules } from '@/lib/booking/rules';
import { addDays, laHora, studioDate, studioTime } from '@/lib/booking/time';
import { displayPhone } from '@/lib/phone';

/*
 * Escríbenos (`esc3` y `esc3pc` del dibujo, tercera vuelta de las pantallas compartidas). Cada tema abre «Quizá ya está
 * aquí» y el WhatsApp del estudio con el mensaje ya escrito. El teléfono, el WhatsApp y la dirección salen de «Datos
 * del estudio».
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
  const hora = laHora(studioTime(startsAt));
  if (day === today) return `de hoy a ${hora}`;
  if (day === addDays(today, 1)) return `de mañana a ${hora}`;
  return `del ${weekdayDateLabel(day)} a ${hora}`;
}

/** Cómo empieza todo mensaje: «Hola, soy Sofía Martínez.»; sin nombre, «Hola.». */
const saludo = (fullName: string) => (fullName.trim() ? `Hola, soy ${fullName.trim()}.` : 'Hola.');

/** El mensaje de WhatsApp de cada tema (lectura 12). Ella lo puede cambiar antes de mandarlo. */
export function topicMessage(id: TopicId, ctx: MessageContext): string {
  const hola = saludo(ctx.fullName);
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

/** «, para mi clase de hoy a las 10:00 AM»; sin clase, nada. */
const paraMiClase = (clase: Date | null, now: Date) => (clase ? `, para mi clase ${claseFrase(clase, now)}` : '');

/**
 * El mensaje de «Pedirlo por WhatsApp» en Paquetes (parte u del dibujo de la compra, U3): nombra el paquete que tocó. En Pago, cuando
 * la pasarela no acepta su correo (Parte zk), también su clase, si el boleto la enseña.
 */
export const mensajePedirPaquete = (fullName: string, paquete: string, clase: Date | null = null, now: Date = new Date()) =>
  `${saludo(fullName)} Quiero comprar el paquete ${paquete}${paraMiClase(clase, now)}.`;

/**
 * A dónde lleva «Pedirlo por WhatsApp» de cada paquete, por su id: el chat del estudio con su mensaje o, sin WhatsApp en
 * Datos del estudio, Escríbenos.
 */
export function pedirPaquetes(whatsapp: Pick<NonNullable<StudioContact['whatsapp']>, 'digits'> | null, who: { name: string; lastName: string }, planes: { id: string; name: string }[]): Record<string, string> {
  const nombre = `${who.name} ${who.lastName}`;
  return Object.fromEntries(planes.map((p) => [p.id, whatsapp ? whatsappLink(whatsapp.digits, mensajePedirPaquete(nombre, p.name)) : '/cuenta/escribenos']));
}

/** El mensaje de «¿Prefieres transferir?» en Pago (parte w): el paquete y, si el boleto enseña su clase, cuál. */
export const mensajeTransferir = (fullName: string, paquete: string, clase: Date | null, now: Date) =>
  `${saludo(fullName)} Quiero pagar por transferencia el paquete ${paquete}${paraMiClase(clase, now)}.`;

/** «Escribir al estudio» cuando la pasarela no acepta su correo (Parte zk), con clase y sin clase; sin WhatsApp en Datos del estudio, null. */
export type LigasPedir = { conClase: string; sinClase: string } | null;

export function pedirEnPago(whatsapp: StudioContact['whatsapp'], who: { name: string; lastName: string }, paquete: string, clase: Date | null, now: Date): LigasPedir {
  if (!whatsapp) return null;
  const chat = (c: Date | null) => whatsappLink(whatsapp.digits, mensajePedirPaquete(`${who.name} ${who.lastName}`, paquete, c, now));
  return { conClase: chat(clase), sinClase: chat(null) };
}

/** Con quién hablar para transferir. Los dos mensajes van armados: si el boleto enseña su clase lo sabe la página, y cambia ahí. */
export type DatosTransferir = {
  whatsapp: { conClase: string; sinClase: string } | null;
  telefono: { texto: string; url: string } | null;
};

/** `clase`: la hora que dice el boleto. Sin clase, los dos mensajes son el mismo. */
export function transferirDe(contact: Pick<StudioContact, 'whatsapp' | 'telefono'>, who: { name: string; lastName: string }, paquete: string, clase: Date | null, now: Date): DatosTransferir {
  const { whatsapp, telefono } = contact;
  const chat = (c: Date | null) => whatsappLink(whatsapp!.digits, mensajeTransferir(`${who.name} ${who.lastName}`, paquete, c, now));
  return {
    whatsapp: whatsapp ? { conClase: chat(clase), sinClase: chat(null) } : null,
    telefono: telefono ? { texto: displayPhone(telefono.texto), url: telefono.url } : null,
  };
}

/**
 * «Quizá ya está aquí». `extra.paquete` es «Tu paquete» con su saldo (lo arma `loadEscribenos` con `saldoHint`); sin
 * él, no sale. **El 3** agrega aquí «Tus recibos».
 */
export function topicHints(id: TopicId, rules: Pick<BookingRules, 'cancelarHoras'>, extra: { paquete?: Pick<TopicHint, 'detail' | 'href'> } = {}): TopicHint[] {
  switch (id) {
    case 'paquete':
      return extra.paquete ? [{ title: 'Tu paquete', ...extra.paquete }] : [];
    case 'clase': {
      const h = rules.cancelarHoras;
      const plazo = h === 0 ? 'hasta que empiece la clase' : `hasta ${h} ${h === 1 ? 'hora' : 'horas'} antes`;
      return [{ title: 'Cambiar o cancelar', detail: `Sin costo ${plazo}, en Mis clases`, href: '/mis-clases' }];
    }
    case 'salud':
      // Dice «En Mis datos», como el dibujo (Tu salud está dentro de Mis datos); la liga lleva a Tu salud.
      return [{ title: 'Anotarlo tú misma', detail: 'En Mis datos; solo lo ven tu coach y la gerencia', href: '/cuenta/salud' }];
    default:
      return [];
  }
}

/**
 * «Tu paquete» de «Quizá ya está aquí», con el saldo del 2c, como el dibujo: «Vence el 30 de diciembre y te quedan 7».
 * Sin paquete, null (no sale).
 */
export function saldoLinea(s: Saldo): string | null {
  switch (s.kind) {
    case 'clases':
      return `Vence el ${birthdayLabel(s.vence)} y te ${s.quedan === 1 ? 'queda' : 'quedan'} ${s.quedan}`;
    case 'ilimitado':
      return `Ilimitado, vence el ${birthdayLabel(s.vence)}`;
    case 'terminado':
      return 'Ya no te quedan clases';
    default:
      return null;
  }
}

/**
 * «Tu paquete» entero: su línea y a dónde lleva. Con el paquete terminado lleva a Paquetes, como Tu cuenta (ahí compra
 * otro); si no, a Mis clases, donde está su paquete. Sin paquete, null.
 */
export function saldoHint(s: Saldo): Pick<TopicHint, 'detail' | 'href'> | null {
  const detail = saldoLinea(s);
  if (!detail) return null;
  return { detail, href: s.kind === 'terminado' ? '/paquetes' : '/mis-clases' };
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

export type Escribenos = {
  /** El horario de atención. La pantalla no lo pinta (el dibujo final no lo trae); la duda de en qué horario contestan sigue abierta. */
  horario: string[];
  /** El número sin lada si es de México («998 123 4567», con `displayPhone`) y la liga para llamar, con el +52. */
  telefono: { texto: string; url: string } | null;
  /** «Abrir el chat» de la columna del estudio: el número sin lada y el chat con el mensaje de «Otra cosa». */
  whatsapp: { texto: string; url: string } | null;
  donde: StudioContact['donde'];
  topics: Topic[];
};

/** Todo lo que enseña Escríbenos para esta alumna. «Tu paquete» sale de su saldo de hoy (2c). */
export async function loadEscribenos(db: DbOrTx, who: { id: string; name: string; lastName: string }, now: Date): Promise<Escribenos> {
  const today = studioDate(now);
  const rules = await getBookingRules(db);
  const [contact, paquete, saldo, [clase]] = await Promise.all([
    loadStudioContact(db),
    paqueteDeHoy(db, who.id, today, rules),
    loadSaldo(db, who.id, now),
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
  const hint = saldoHint(saldo);
  const extra = hint ? { paquete: hint } : {};
  const wa = contact.whatsapp;
  const topics = TOPICS.map((t) => {
    const message = topicMessage(t.id, ctx);
    return { ...t, message, whatsappUrl: wa ? whatsappLink(wa.digits, message) : null, hints: topicHints(t.id, rules, extra) };
  });
  return {
    horario: contact.horario,
    telefono: contact.telefono ? { texto: displayPhone(contact.telefono.texto), url: contact.telefono.url } : null,
    whatsapp: wa ? { texto: displayPhone(wa.digits), url: whatsappLink(wa.digits, topicMessage('otra', ctx)) } : null,
    donde: contact.donde,
    topics,
  };
}
