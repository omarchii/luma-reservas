import { and, asc, eq, inArray } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, reformer } from '@/db/schema';
import { assertBookable } from '@/lib/booking/book';
import { HOLDING, loadPackages, reformerUse, takenReformers, usedThatDay } from '@/lib/booking/core';
import { cobrarEnLineaActivo } from '@/lib/compra/encender';
import { miLugarEnPago, type MiLugarEnPago } from '@/lib/compra/lugar';
import { bookingWindow, cancelarHorasDeLaClase, coversDate, pickPackage, suggestReformer, usesDay, type PackageView } from '@/lib/booking/decide';
import { diasAbiertos } from '@/lib/booking/dias-abiertos';
import { getBookingRules, type BookingRules } from '@/lib/booking/rules';
import { addDays, studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { diaConNumero } from '@/lib/fechas-es';
import type { PhotoStorage } from '@/lib/photos/storage';
import { plural } from '@/lib/text';
import { isUuid } from '@/lib/validation';
import { abreElDia, laOLas } from './fechas';
import { coachViews, dayParts, type CoachView, type DayParts } from './horario';
import { quitarPausaDe } from './mis-clases-vista';
import { finDePausa } from './pausa';
import { clasesQuedan } from './saldo';

/*
 * Lo que pinta Elegir lugar (spec 2A, sección 5; lecturas 9, 10 y 11 del plan del 2c). Solo lee: lo que decide
 * sale del módulo de reglas del 2a (reglas 1, 2, 3 y 11) y la cuenta de lugares es `takenReformers`, la misma
 * del horario y de reservar. Todo lo que sale de aquí se puede mandar al navegador.
 */

export type Seat = { id: string; number: number; free: boolean };
export type NoCreditReason = 'nunca' | 'terminado' | 'vence_antes' | 'empieza_despues' | 'pausa' | 'ilimitado_dia';
/** Lo que resuelve el botón apagado: a dónde lleva su botón. */
export type CreditAccion = { label: string; href: string };
export type Credit =
  /** Puede reservar. `line` va abajo del botón: «Usa 1 de tus 8 clases». */
  | { kind: 'ok'; line: string }
  /**
   * No tiene clase para esa fecha (lectura 9). `text` es la frase corta (la usa el 2e-espera); `frase`, la del botón
   * apagado, con su dato (lecturas 23, 26 y 27); `accion`, su botón. `paquetes`: si `accion` lleva a Paquetes.
   */
  | { kind: 'sin'; reason: NoCreditReason; text: string; paquetes: boolean; frase: string; accion: CreditAccion };

/**
 * Por qué ya no se puede reservar (lectura 28), para pintarlo: `empezo` ya empezó, `cerro` las reservas cerraron antes
 * de empezar (`cierraMinutos`), `abre` todavía no se abre, `quito` el estudio la canceló, `mia` ya tiene lugar, `llena`
 * sin lugar libre. `llena` la cambia el 2e-espera (su tarea 10) por la lista de espera.
 */
export type Razon = 'empezo' | 'cerro' | 'abre' | 'quito' | 'mia' | 'llena';

/** Lo que pinta Elegir lugar. */
export type Clase = {
  id: string;
  date: string;
  time: string;
  duration: number;
  day: DayParts;
  coach: CoachView;
  /** Por qué ya no se puede reservar (lectura 11), o null. */
  closed: string | null;
  /** La misma razón, para pintarla (lectura 28); null si se puede reservar. */
  razon: Razon | null;
  /** Con `abre`, el día (de Cancún) en que se abre: la fecha de la clase menos `abreDias`, como `bookingWindow`. */
  abreEl: string | null;
  /** Su reformer, si ya tiene lugar. */
  mine: number | null;
  seats: Seat[];
  /** El reformer que abre elegido (regla 11, lectura 10), o null si no queda ninguno libre. */
  suggestedId: string | null;
  credit: Credit;
  /** «Llega 10 minutos antes. Cancela sin costo hasta 6 horas antes.» (de las reglas). */
  nota: string;
  /** La misma nota, una frase por renglón (Elegir lugar la pinta en dos renglones; spec, sección 5). */
  notaLineas: [string, string];
  /** Su lugar apartado mientras paga en línea en esta clase (como `ClassView.pagando`); solo está si hay. */
  pagando?: MiLugarEnPago;
  /**
   * Solo si quien llama lo pide (`conComprar`, la página de la clase) y con «Cobrar en línea» encendido
   * (`cobrarEnLineaActivo`; apagado, no está y `Clase` queda como hoy): «Elegir paquete» en vez de «Ver paquetes» (N1,
   * T11). `vence`, solo si no tiene clase porque su paquete vence antes de esta (`credit.reason` `vence_antes`): el día
   * legible en que vence («miércoles 2»), el mismo de `credit.frase`. El porqué de no tener clase sigue en `credit.reason`.
   */
  comprar?: { activo: true; vence?: string };
};

const NO_CREDIT: Record<Exclude<NoCreditReason, 'ilimitado_dia'>, string> = {
  nunca: 'Todavía no tienes clases.',
  terminado: 'Ya no te quedan clases.',
  vence_antes: 'Tu paquete vence antes de esta clase.',
  empieza_despues: 'Tu paquete empieza después de esta clase.',
  pausa: 'Ese día tu paquete está en pausa.',
};

const noCreditText = (reason: NoCreditReason, porDia: number) =>
  reason === 'ilimitado_dia' ? (porDia === 1 ? 'Con tu Ilimitado es una clase por día.' : `Con tu Ilimitado son ${porDia} clases por día.`) : NO_CREDIT[reason];

/** «Llega 10 minutos antes.» y «Cancela sin costo hasta 6 horas antes.», con el singular y sin ceros. La reserva hecha las usa por separado. */
export function notaPartes(rules: Pick<BookingRules, 'llegaMinutosAntes' | 'cancelarHoras'>): { llega: string; cancela: string } {
  const llega = rules.llegaMinutosAntes === 0 ? 'Llega puntual.' : `Llega ${plural(rules.llegaMinutosAntes, 'minuto', 'minutos')} antes.`;
  // Con 0 horas, cancelar es a tiempo hasta que empieza (`cancelKind`).
  const cancela = rules.cancelarHoras === 0 ? 'Cancela sin costo hasta que empiece.' : `Cancela sin costo hasta ${plural(rules.cancelarHoras, 'hora', 'horas')} antes.`;
  return { llega, cancela };
}

/** «Llega 10 minutos antes. Cancela sin costo hasta 6 horas antes.», con el singular y sin ceros. */
export function notaClase(rules: Pick<BookingRules, 'llegaMinutosAntes' | 'cancelarHoras'>): string {
  const { llega, cancela } = notaPartes(rules);
  return `${llega} ${cancela}`;
}

const inPause = (p: Pick<PackageView, 'pauses'>, date: string) => p.pauses.some((x) => x.from <= date && date <= x.to);

/** «miércoles 2». La pantalla pega el número a su palabra con un espacio que no parte el renglón. */
const diaCorto = diaConNumero;

/** «8:00 AM»; dos, «8:00 y 9:00 AM»; con mañana y tarde, «9:00 AM y 6:00 PM». */
export function horasTexto(times: string[]): string {
  const t = [...times].sort().map(timeLabel);
  const mismo = t.every((x) => x.slice(-2) === t[0].slice(-2));
  const partes = mismo ? [...t.slice(0, -1).map((x) => x.slice(0, -3)), t.at(-1)!] : t;
  return partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}`;
}

const VER_PAQUETES: CreditAccion = { label: 'Ver paquetes', href: '/paquetes' };
/** H3 (2026-12-04): «Quitar la pausa» vive en Mis clases; esta dirección abre ahí la ventana de ese paquete (tarea 12). */
const quitarPausa = (packageId: string): CreditAccion => ({ label: 'Quitar la pausa', href: quitarPausaDe(packageId) });
const VER_RESERVA: CreditAccion = { label: 'Ver mi reserva', href: '/mis-clases' };
const VER_CLASES: CreditAccion = { label: 'Ver mis clases', href: '/mis-clases' };

/** «tienes la de las 8:00 AM» / «usaste las de 8:00 y 9:00 AM» (con la 1, «la de la 1:00 PM»). */
const lasDe = (verbo: string, times: string[]) =>
  times.length > 1 ? `${verbo} las de ${horasTexto(times)}` : `${verbo} la de ${laOLas(times[0])} ${horasTexto(times)}`;

/** Lo mismo que el saldo cuenta como vigente con clases (`creditFor` y `comprar.vence`). */
const vigentesConClases = (pkgs: PackageView[], today: string) => pkgs.filter((p) => p.expiresOn >= today && (p.classes === null || p.balance > 0));

/**
 * Con `vence_antes`: el día en que vence su paquete, el que vence más tarde de los vigentes (`live` de `creditFor`) que
 * vencen antes de la clase. null si ninguno vence antes.
 */
function venceAntesDe(live: PackageView[], date: string): string | null {
  return live.filter((x) => x.expiresOn < date).sort((a, b) => b.expiresOn.localeCompare(a.expiresOn))[0]?.expiresOn ?? null;
}

/**
 * ¿Tiene clase para esa fecha? Con qué paquete (reglas 1 y 2 del 2a, `pickPackage`), o por qué no (lectura 9).
 * `used` es `usedThatDay` de esa fecha; `today`, el día de Cancún de hoy.
 *
 * «Ya no te quedan clases» (`terminado`) sale justo cuando el saldo dice «Tu paquete se terminó» (`saldoResumen`):
 * tuvo paquete y hoy ninguno sigue vigente (`expiresOn >= hoy`) con clases o Ilimitado. Si le queda uno así y aun así
 * no le sirve para esta fecha, se dice por qué: el Ilimitado ya tiene clase ese día, está en pausa, vence antes o
 * empieza después.
 *
 * Para la frase del Ilimitado (lectura 27), las horas («08:00») de sus clases de ese día con un Ilimitado: las que
 * siguen en pie (`mismoDia`) y las que canceló tarde (`canceladasTarde`), que gastan el día si el ajuste
 * `ilimitadoTardeGastaDia` está encendido (`usesDay`, H9).
 */
export function creditFor(
  pkgs: PackageView[],
  date: string,
  used: Record<string, number>,
  rules: Pick<BookingRules, 'ilimitadoPorDia'>,
  today: string,
  opts: { mismoDia?: string[]; canceladasTarde?: string[] } = {},
): Credit {
  const pkg = pickPackage(pkgs, date, used, rules);
  if (pkg?.classes === null) return { kind: 'ok', line: 'Va con tu Ilimitado' };
  if (pkg) {
    // Todas las que le quedan, como el saldo, no solo las del paquete que se usa.
    const total = clasesQuedan(pkgs, today);
    return { kind: 'ok', line: total === 1 ? 'Usa tu última clase' : `Usa 1 de tus ${total} clases` };
  }
  // Lo mismo que el saldo cuenta como vigente con clases.
  const live = vigentesConClases(pkgs, today);
  let reason: NoCreditReason;
  if (pkgs.length === 0) reason = 'nunca';
  else if (live.length === 0) reason = 'terminado';
  else if (live.some((p) => p.classes === null && coversDate(p, date))) reason = 'ilimitado_dia';
  else if (live.some((p) => p.startsOn <= date && date <= p.expiresOn && inPause(p, date))) reason = 'pausa';
  else if (live.some((p) => p.expiresOn < date)) reason = 'vence_antes';
  else reason = 'empieza_despues';

  const text = noCreditText(reason, rules.ilimitadoPorDia);
  const paquetes = reason !== 'pausa' && reason !== 'ilimitado_dia';
  let frase: string;
  let accion = VER_PAQUETES;
  switch (reason) {
    case 'nunca':
      frase = 'Todavía no tienes paquete. Elige uno y aparta este lugar.';
      break;
    case 'terminado': {
      // Lectura 26: si el último venció con clases sin usar, no se dice que las usó.
      const ultimo = [...pkgs].sort((a, b) => b.expiresOn.localeCompare(a.expiresOn))[0];
      const sobran = ultimo.expiresOn < today && (ultimo.classes === null || ultimo.balance > 0);
      frase = sobran ? `Tu paquete venció el ${diaCorto(ultimo.expiresOn)}. Con otro paquete apartas este lugar.` : 'Ya usaste todas tus clases. Con otro paquete apartas este lugar.';
      break;
    }
    case 'vence_antes':
      frase = `Tu paquete vence el ${diaCorto(venceAntesDe(live, date)!)}, antes de esta clase.`;
      break;
    case 'empieza_despues': {
      // El que empieza primero de los que empiezan después de la clase.
      const p = live.filter((x) => x.startsOn > date).sort((a, b) => a.startsOn.localeCompare(b.startsOn))[0];
      frase = p ? `Tu paquete empieza el ${diaCorto(p.startsOn)}, después de esta clase.` : text;
      break;
    }
    case 'pausa': {
      // Las pausas aceptadas que tapan ese día, de los paquetes que las tienen (el mismo filtro que decidió `pausa`).
      // Con dos paquetes en pausa a la vez, la que termina primero: ese día ya puede reservar. Con otra pausa pegada del
      // mismo paquete, termina con la última (`finDePausa`).
      // «Quitar la pausa» abre la de ese paquete.
      const { id, fin } = live
        .filter((p) => p.startsOn <= date && date <= p.expiresOn)
        .flatMap((p) => p.pauses.filter((x) => x.from <= date && date <= x.to).map((x) => ({ id: p.id, fin: finDePausa(p.pauses, x.to) })))
        .sort((a, b) => a.fin.localeCompare(b.fin))[0];
      // Lectura 23: la misma fecha que el boleto («Sigue el 16 dic», `tuPaqueteVista`), el día siguiente a `to`.
      frase = `Tu paquete está en pausa y sigue el ${diaCorto(addDays(fin, 1))}. Quítala y reservas.`;
      accion = quitarPausa(id);
      break;
    }
    case 'ilimitado_dia': {
      // Lectura 27: «hoy» si la clase es de hoy; si no, el día.
      const cuando = date === today ? 'hoy' : `el ${diaCorto(date)}`;
      const n = rules.ilimitadoPorDia;
      const inicio = n === 1 ? 'Con tu Ilimitado va una clase por día' : `Con tu Ilimitado van ${n} clases por día`;
      const enPie = opts.mismoDia ?? [];
      const tarde = opts.canceladasTarde ?? [];
      // Las que siguen en pie, «ya tienes…»; las canceladas tarde, «usaste…» (decidido por el usuario el 2026-12-04):
      // «…y hoy ya tienes la de las 8:00 AM y usaste la de las 9:00 AM.».
      const partes = [...(enPie.length ? [lasDe('tienes', enPie)] : []), ...(tarde.length ? [lasDe('usaste', tarde)] : [])];
      // Sin las horas (quien llama sin ellas), sin la hora: «…y hoy ya la tienes.».
      frase = partes.length ? `${inicio}, y ${cuando} ya ${partes.join(' y ')}.` : `${inicio}, y ${cuando} ya ${n === 1 ? 'la tienes' : 'las tienes'}.`;
      // Si ninguna sigue en pie, no hay reserva que ver: «Ver mis clases».
      accion = enPie.length === 0 && tarde.length > 0 ? VER_CLASES : VER_RESERVA;
      break;
    }
  }
  return { kind: 'sin', reason, text, paquetes, frase, accion };
}

/**
 * Elegir lugar de una clase, para esa alumna. null si la clase no existe.
 *
 * Para el 2e: si la alumna tiene una oferta en pie en esta clase, su propio reformer apartado cuenta como ocupado
 * (`takenReformers` no distingue de quién es la oferta). Si era el último lugar, aquí saldría «Esta clase está llena.»,
 * aunque `book` sí se lo daría. El 2e lo resuelve al pintar la oferta.
 */
/**
 * Las columnas de la clase que leen las pantallas de la alumna: elegidas, nunca la fila entera, para que la nota del
 * equipo de la clase (panel, tarea 6) ni otra columna nueva lleguen a ella. La usan `loadClase` y `loadEspera`.
 */
export const CLASE_PARA_ALUMNA = {
  id: classSession.id,
  localDate: classSession.localDate,
  startsAt: classSession.startsAt,
  durationMinutes: classSession.durationMinutes,
  coachId: classSession.coachId,
  status: classSession.status,
  /** F1: si se abrió sola (lo lee `bookingWindow`). No llega a la pantalla: `loadClase` arma su propio objeto. */
  abiertaSolaAt: classSession.abiertaSolaAt,
};

/**
 * `conComprar`: solo la página de la clase (Elegir lugar) lo pide; reservar y cambiar no necesitan `comprar` y así no
 * preguntan por «Cobrar en línea» en cada llamada (revisión de T11).
 */
export async function loadClase(
  db: DbOrTx,
  classId: string,
  studentId: string,
  now: Date,
  opts: { storage?: Pick<PhotoStorage, 'url'>; conComprar?: boolean } = {},
): Promise<Clase | null> {
  if (!isUuid(classId)) return null;
  const [cls] = await db.select(CLASE_PARA_ALUMNA).from(classSession).where(eq(classSession.id, classId));
  if (!cls) return null;
  const rules = await getBookingRules(db);
  const today = studioDate(now);

  const all = await db.select({ id: reformer.id, number: reformer.number }).from(reformer).where(eq(reformer.inUse, true)).orderBy(asc(reformer.number));
  // La misma cuenta que el horario y que reservar (tarea 3); con `now`, una oferta vencida ya no aparta.
  const taken = (await takenReformers(db, [cls.id], { now })).get(cls.id)!;
  const seats = all.map((r) => ({ id: r.id, number: r.number, free: !taken.has(r.id) }));
  const free = seats.filter((s) => s.free);
  const suggested = free.length > 0 ? suggestReformer(free.map((s) => s.number), await reformerUse(db, studentId), all.map((r) => r.number)) : null;

  const [mine] = await db
    .select({ number: reformer.number })
    .from(booking)
    .innerJoin(reformer, eq(reformer.id, booking.reformerId))
    .where(and(eq(booking.classId, cls.id), eq(booking.studentId, studentId), inArray(booking.status, HOLDING)));

  // Con los días que el equipo abrió antes (D-35).
  const abiertos = await diasAbiertos(db, cls.localDate);
  const ventana = bookingWindow(cls.startsAt, now, rules, abiertos, cls.abiertaSolaAt !== null);
  let closed: string | null = null;
  try {
    assertBookable(cls, now, rules, abiertos);
  } catch (err) {
    if (!(err instanceof UserFacingError)) throw err;
    closed = err.message;
  }
  // Ya es suya. También en un día que todavía no ve, si se la reservó el equipo (regla 6 del 2026-12-07): ahí manda que es
  // suya, no que «se abre N días antes».
  if (mine && (!closed || (cls.status === 'programada' && ventana === 'aun_no'))) closed = 'Ya tienes lugar en esta clase.';
  // El 2e cambia esto por «Esta clase está llena» con la lista de espera.
  if (!closed && free.length === 0) closed = 'Esta clase está llena.';
  // La razón sale de los hechos, en el mismo orden que `closed` (no de su texto: el 2e-espera puede cambiar la frase de la llena).
  let razon: Razon | null = null;
  if (cls.status !== 'programada') razon = 'quito';
  else if (ventana === 'aun_no' && !mine) razon = 'abre';
  else if (ventana === 'cerrada') razon = now.getTime() >= cls.startsAt.getTime() ? 'empezo' : 'cerro';
  else if (mine) razon = 'mia';
  else if (free.length === 0) razon = 'llena';

  const [coach] = await coachViews(db, [cls.coachId], opts.storage);
  const pkgs = await loadPackages(db, studentId);
  const used = await usedThatDay(db, studentId, cls.localDate, rules);
  let credit = creditFor(pkgs, cls.localDate, used, rules, today);
  if (credit.kind === 'sin' && credit.reason === 'ilimitado_dia') {
    // Las horas de sus clases de ese día con un Ilimitado, las mismas que cuenta el tope (`usedThatDay` con
    // `usesDay(rules)`: en pie y, si el ajuste está encendido, canceladas tarde), para la frase (lectura 27, H9).
    // Con el ajuste apagado, una cancelada tarde no gasta el día y no se nombra.
    const ilimitados = pkgs.filter((p) => p.classes === null).map((p) => p.id);
    const rows = await db
      .select({ startsAt: classSession.startsAt, status: booking.status })
      .from(booking)
      .innerJoin(classSession, eq(classSession.id, booking.classId))
      .where(and(eq(booking.studentId, studentId), eq(classSession.localDate, cls.localDate), inArray(booking.status, usesDay(rules)), inArray(booking.packageId, ilimitados)));
    const horas = (enPie: boolean) => rows.filter((r) => HOLDING.includes(r.status) === enPie).map((r) => studioTime(r.startsAt));
    credit = creditFor(pkgs, cls.localDate, used, rules, today, { mismoDia: horas(true), canceladasTarde: horas(false) });
  }
  // La nota de esta clase dice las horas que valen el día que se le acaba el tiempo (tarea 2b de venta).
  const reglasDeLaClase = { ...rules, cancelarHoras: cancelarHorasDeLaClase(cls.startsAt, rules) };
  const mio = await miLugarEnPago(db, studentId);
  let comprar: Clase['comprar'];
  if (opts.conComprar && (await cobrarEnLineaActivo(db))) {
    // Los mismos vigentes que mira `creditFor` para decidir `vence_antes`.
    const vence = credit.kind === 'sin' && credit.reason === 'vence_antes' ? venceAntesDe(vigentesConClases(pkgs, today), cls.localDate) : null;
    comprar = { activo: true, ...(vence ? { vence: diaCorto(vence) } : {}) };
  }
  return {
    id: cls.id,
    date: cls.localDate,
    time: studioTime(cls.startsAt),
    duration: cls.durationMinutes,
    day: dayParts(cls.localDate, today),
    coach,
    closed,
    razon,
    abreEl: razon === 'abre' ? abreElDia(cls.localDate, rules.abreDias) : null,
    mine: mine?.number ?? null,
    seats,
    suggestedId: seats.find((s) => s.number === suggested)?.id ?? null,
    credit,
    nota: notaClase(reglasDeLaClase),
    notaLineas: (({ llega, cancela }) => [llega, cancela] as [string, string])(notaPartes(reglasDeLaClase)),
    ...(mio?.classId === cls.id ? { pagando: mio.lugar } : {}),
    ...(comprar ? { comprar } : {}),
  };
}
