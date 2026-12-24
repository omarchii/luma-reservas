import { createHash } from 'node:crypto';
import { and, asc, eq, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import type { Db } from '@/db';
import { student, studentNotification } from '@/db/schema';
import { errorSummary } from '@/lib/alumna/safe-log';
import { AlreadySentError, type EmailMessage } from '@/lib/email/drivers';
import { esperaPorCupo, renuevaElCupo, sinCupoHasta } from '@/lib/email/cupo';
import { claseDeFalla, esCupoDelMes } from '@/lib/email/fallas';
import { loadEmailFooter, type EmailFooter } from '@/lib/email/footer';
import { avisoEmail } from '@/lib/email/templates';
import { devicesFor, forgetEndpoint, markSent } from './aparatos';
import { unreadCount } from './bandeja';
import { channelsFor, noticeButton, pushMessage, type Decision, type EmailResult, type NoticeResult, type PushResult } from './canales';
import { leerDatosAviso } from './datos';
import type { PushOutcome, PushSender } from './push';
import { getPrefs } from './preferencias';
import { deliverableUntil, empiezaSuClase } from './vigencia';

export type DeliveryDeps = {
  sendEmail: (m: EmailMessage) => Promise<void>;
  /** null: el servidor no tiene llaves VAPID; no se manda push. */
  push: PushSender | null;
  /** La dirección de la app de la alumna ("https://reservas.lumapilates.mx"): a dónde llevan los botones. */
  origin: string;
  /** Los logos de los correos. */
  assetsBase: string;
  /** Pausa entre un correo y el siguiente (lectura 12). */
  emailGapMs?: number;
  /** Lo más que trabaja una vuelta (lectura 15). Por omisión, RUN_BUDGET_MS. */
  budgetMs?: number;
  /** El reloj de verdad, en milisegundos, para medir la vuelta (las pruebas lo cambian). `now` es otra cosa: la hora de los avisos. */
  clock?: () => number;
};

/** Cuántos avisos toma cada vuelta. */
export const BATCH = 50;
/** Un aviso tomado por una vuelta que no terminó (se cayó el proceso) se vuelve a tomar pasado este tiempo. */
export const CLAIM_STALE_MS = 10 * 60_000;
/** Lo más que trabaja una vuelta: muy por debajo de CLAIM_STALE_MS, para que otra nunca retome lo que esta todavía manda. */
export const RUN_BUDGET_MS = 4 * 60_000;

type NoticeRow = typeof studentNotification.$inferSelect;
/** Cómo quedó el correo. Con `siguiente`, el aviso no se cierra: se vuelve a tomar a esa hora. */
type Correo = { email: EmailResult; siguiente?: undefined } | { email: 'fallo' | null; siguiente: Date };
type Outcome = Correo & { push: PushResult };
type Run = { db: Db; now: Date; deps: DeliveryDeps; footer: EmailFooter; emailsSent: number; clock: () => number; started: number };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Lo que no salió porque ya no servía: lo que se iba a mandar queda «vencido»; lo apagado o lo que no aplica, igual. */
const expired = (d: Decision): NoticeResult => (d === 'enviar' ? 'vencido' : d);
/** Con la cuenta desactivada no sale nada: lo que se iba a mandar queda «apagado». */
const off = (d: Decision): NoticeResult => (d === 'enviar' ? 'apagado' : d);
/** Solo si la toma sigue siendo de esta vuelta: si otra ya lo retomó (pasaron 10 minutos), no se pisa lo suyo. */
const ours = (run: Run, n: NoticeRow) => and(eq(studentNotification.id, n.id), eq(studentNotification.claimedAt, run.now));
/**
 * La hora de este momento de la vuelta: la de arranque (`now`) más lo que lleva trabajando. Con ella se decide si un
 * aviso todavía sirve y cuánto vive su push: una vuelta lenta (Resend tardando) no manda lo que venció mientras
 * trabajaba (caso de Fable del 2e-avisos). La toma y la entrega se siguen anotando con `now`.
 */
const nowOf = (run: Run) => new Date(run.now.getTime() + Math.max(0, run.clock() - run.started));

const MIN = 60_000;
/** Lo que le pasa a su clase: si el correo no sale por algo que se quita, se reintenta. Los demás salen una sola vez. */
const SE_REINTENTAN: readonly string[] = ['clase_cancelada', 'reserva_cancelada', 'clase_movida'];
/** Cuándo probar otra vez sin cupo: un minuto después de que se renueva, o en 10 minutos si se acaba de renovar (`sinCupoHasta`). */
const trasElCupo = (d: Date) => {
  const hasta = sinCupoHasta(d);
  return hasta < renuevaElCupo(d) ? hasta : new Date(hasta.getTime() + MIN);
};
/** ¿A esa hora el aviso todavía va a servir? */
const sirveA = async (run: Run, n: NoticeRow, hora: Date) => (await deliverableUntil(run.db, n, hora)) !== null;

/**
 * Cuándo reintentar un correo que no salió; null: ya no. Si es algo pasajero o de la cuenta, tras lo que lleva de creado el
 * aviso (1, 2, 4, 8… minutos, y luego cada hora) y, si eso ya no cabe, a la mitad de lo que falta; sin cupo del día, cuando
 * se renueve (`trasElCupo`). Siempre antes de la clase y dentro de su vigencia, que es de 24 horas: lo mismo que Resend guarda
 * la llave. Nunca antes de un minuto: así los intentos se acaban.
 */
async function otroIntento(run: Run, n: NoticeRow, err: unknown): Promise<Date | null> {
  if (!SE_REINTENTAN.includes(n.kind)) return null;
  const ahora = nowOf(run);
  const falla = claseDeFalla(err);
  const pronto = falla === 'pasajera' || falla === 'cuenta';
  if (!pronto && (falla !== 'cupo' || esCupoDelMes(err))) return null;
  const empieza = await empiezaSuClase(run.db, n);
  const vigencia = await deliverableUntil(run.db, n, ahora);
  if (!empieza || !vigencia) return null;
  const falta = Math.min(empieza.getTime(), vigencia.getTime()) - ahora.getTime();
  let espera = trasElCupo(ahora).getTime() - ahora.getTime();
  if (pronto) {
    const edad = ahora.getTime() - n.createdAt.getTime();
    espera = Math.min(Math.max(edad, MIN), 60 * MIN);
    if (espera >= falta) espera = Math.max(Math.floor(falta / 2), MIN);
  }
  return espera < falta ? new Date(ahora.getTime() + espera) : null;
}

const parseUrl = (value: string, base?: URL): URL | null => {
  try {
    return new URL(value, base);
  } catch {
    return null;
  }
};

/**
 * A dónde lleva el aviso, dentro de la app. Solo una ruta propia ("/mis-clases"): algo que empiece con "//" o con
 * "/\", una dirección completa o una ruta sin "/" podría llevar a otro sitio; en ese caso lleva al inicio de la app.
 * Nunca lanza. `url` es null si la dirección de la app (`origin`) no se puede leer: así no se arma el correo.
 */
export function appLink(origin: string, href: string): { path: string; url: string | null } {
  const base = parseUrl(origin);
  // Sin dirección de la app, la ruta se revisa contra una de prueba: el push solo necesita la ruta.
  const probe = base ?? new URL('https://app.invalid');
  const target = parseUrl(href, probe);
  const path = href.startsWith('/') && !href.startsWith('//') && target?.origin === probe.origin ? href : '/';
  return { path, url: base ? new URL(path, base).href : null };
}

/**
 * Los avisos que van a todas las alumnas de golpe (R23: el permiso de salud y el cambio de la regla): se toman después de
 * los demás, para que un envío grande no se forme delante de «Se liberó tu lugar» o del recordatorio. Dentro de cada grupo,
 * por hora de creación (lo mismo en la consulta y en el orden de la tanda).
 */
const MASIVOS: readonly string[] = ['textos_cambiaron', 'regla_cambia'];
const esMasivo = inArray(studentNotification.kind, [...MASIVOS]);
/**
 * Los que se están reintentando van después de los nuevos (y antes de los masivos): si Resend no contesta, sus esperas no
 * retrasan el aviso al celular de los que salen por primera vez.
 */
const esReintento = sql`${studentNotification.emailResult} is not distinct from 'fallo'`;
const turno = (n: NoticeRow) => (MASIVOS.includes(n.kind) ? 2 : n.emailResult === 'fallo' ? 1 : 0);

/**
 * Toma los avisos pendientes para esta vuelta, en una sola sentencia: `FOR UPDATE SKIP LOCKED` hace que dos vueltas
 * a la vez (dos procesos, o el ciclo y el empujón) nunca tomen el mismo. Sin horas de silencio (lectura 3). Los que
 * esperan otra hora (`Correo.siguiente`) llevan su `claimed_at` movido para que aquí se tomen a esa hora.
 */
async function claim(db: Db, now: Date): Promise<NoticeRow[]> {
  const n = studentNotification;
  const pick = db
    .select({ id: n.id })
    .from(n)
    .where(and(isNull(n.deliveredAt), or(isNull(n.claimedAt), lt(n.claimedAt, new Date(now.getTime() - CLAIM_STALE_MS)))))
    .orderBy(asc(esMasivo), asc(esReintento), asc(n.createdAt))
    .limit(BATCH)
    .for('update', { skipLocked: true });
  const rows = await db.update(n).set({ claimedAt: now }).where(inArray(n.id, pick)).returning();
  return rows.sort((a, b) => turno(a) - turno(b) || a.createdAt.getTime() - b.createdAt.getTime());
}

/** La pausa entre un correo y el siguiente de la vuelta. */
const pausa = async (run: Run) => {
  if (run.emailsSent > 0 && run.deps.emailGapMs) await sleep(run.deps.emailGapMs);
};
const mandar = (run: Run, m: EmailMessage) => {
  run.emailsSent++;
  return run.deps.sendEmail(m);
};

/**
 * El correo de un aviso. `reintento`: uno anterior ya falló. Resend no dice si un envío rechazado gasta la llave, y el
 * cuerpo pudo cambiar («hoy» o «mañana»): si en un reintento contesta que la llave ya se usó, se manda una vez más con otra.
 * Es mejor un correo repetido en un caso raro que una cancelación que se cree enviada.
 */
async function sendByEmail(run: Run, to: string, n: NoticeRow, reintento: boolean): Promise<Correo> {
  await pausa(run);
  // Lo que tardó el push o la pausa entre correos: si mientras tanto dejó de servir (pasó su hora, reservó, el estudio
  // canceló la clase), no sale. Se vuelve a preguntar a la base, no solo a la hora. Va fuera del `try`: si la base
  // falla aquí, el aviso queda tomado y otra vuelta lo retoma (lectura 15), en vez de quedar como `fallo`.
  if (!(await sirveA(run, n, nowOf(run)))) return { email: reintento ? 'fallo' : 'vencido' };
  // Se reintenta solo antes de la clase: si el servidor volvió tarde, se cierra.
  const empieza = reintento ? await empiezaSuClase(run.db, n) : null;
  if (empieza && empieza <= nowOf(run)) return { email: 'fallo' };
  try {
    const link = appLink(run.deps.origin, n.href);
    if (!link.url) {
      console.error('[avisos] la dirección de la app no es válida: no se arma el correo');
      return { email: 'fallo' };
    }
    const correo = {
      to,
      ...avisoEmail({
        aviso: n,
        // Los datos que guardó quien creó el aviso; sin ellos, o si no se pueden leer, la versión sencilla.
        datos: leerDatosAviso(n.datos),
        url: link.url,
        button: noticeButton(link.path),
        now: nowOf(run),
        footer: run.footer,
        assetsBase: run.deps.assetsBase,
      }),
      // Fija por aviso y canal: si la base falla después de mandarlo y otra vuelta lo retoma, Resend no lo repite (24 h).
      idempotencyKey: `aviso-${n.id}-correo`,
    };
    try {
      await mandar(run, correo);
    } catch (err) {
      if (!reintento || !(err instanceof AlreadySentError)) throw err;
      const huella = createHash('sha256').update(JSON.stringify([correo.subject, correo.html, correo.text])).digest('hex').slice(0, 12);
      await pausa(run);
      await mandar(run, { ...correo, idempotencyKey: `${correo.idempotencyKey}-${huella}` });
    }
    return { email: 'enviado' };
  } catch (err) {
    // La misma llave ya mandó este correo (con otro cuerpo): ya le llegó una vez.
    if (err instanceof AlreadySentError) return { email: 'enviado' };
    // El error del proveedor puede traer el correo de la alumna: solo el tipo.
    console.error('[avisos] no salió un correo de aviso:', errorSummary(err));
    const siguiente = await otroIntento(run, n, err);
    return siguiente ? { email: 'fallo', siguiente } : { email: 'fallo' };
  }
}

async function sendByPush(run: Run, n: NoticeRow, until: Date): Promise<PushResult> {
  const push = run.deps.push;
  if (!push) return 'sin_aparato';
  const devices = await devicesFor(run.db, n.studentId, run.now);
  if (devices.length === 0) return 'sin_aparato';
  const msg = pushMessage({ ...n, href: appLink(run.deps.origin, n.href).path }, until, nowOf(run), await unreadCount(run.db, n.studentId));
  // A todos a la vez. Un aparato que truena (red, llave mala) no tumba el aviso ni a los demás aparatos.
  const outcomes = await Promise.all(
    devices.map((d) =>
      push(d, msg).catch((err: unknown): PushOutcome => {
        // El error puede traer la dirección del aparato: solo el tipo.
        console.error('[avisos] no se pudo mandar a un aparato:', errorSummary(err));
        return 'error';
      }),
    ),
  );
  let sent = false;
  let failed = false;
  for (const [i, r] of outcomes.entries()) {
    const d = devices[i];
    if (r === 'ok') {
      sent = true;
      await markSent(run.db, d.id, run.now);
    } else if (r === 'gone') {
      await forgetEndpoint(run.db, d.endpoint);
    } else {
      failed = true;
    }
  }
  return sent ? 'enviado' : failed ? 'fallo' : 'sin_aparato';
}

/**
 * Un aviso: por dónde toca, si todavía sirve, y mandarlo. Primero al celular; después el correo, que si es de respaldo
 * solo sale cuando no le llegó al celular (lectura 18). Si el aviso se retoma (lectura 15), el canal que ya tiene
 * resultado no se vuelve a mandar: el push anota el suyo en cuanto termina. La excepción es un correo en `fallo`: en un
 * aviso sin entregar quiere decir que se está reintentando; si ya no sirve o ya no le toca, se queda así y se cierra.
 * Con el día cargado, el correo de respaldo espera a que se renueve el cupo; lo que le pasa a su clase no espera nunca.
 * null: mientras salía el push, otra vuelta retomó el aviso; esa lo termina y esta no manda nada más.
 */
async function deliverOne(run: Run, n: NoticeRow): Promise<Outcome | null> {
  const had = { email: n.emailResult as EmailResult | null, push: n.pushResult as PushResult | null };
  const [s] = await run.db.select({ email: student.email, active: student.active }).from(student).where(eq(student.id, n.studentId));
  const plan = channelsFor(n.kind, await getPrefs(run.db, n.studentId));
  // Cuenta desactivada: no se le manda nada (lectura 14).
  if (!s?.active) return { email: had.email ?? off(plan.email), push: had.push ?? off(plan.push) };
  if (plan.email !== 'enviar' && plan.push !== 'enviar') return { email: had.email ?? plan.email, push: had.push ?? plan.push };
  // Antes de armar el push o el correo: lo que ya no sirve no sale por ningún lado (lectura 4).
  const until = await deliverableUntil(run.db, n, nowOf(run));
  if (!until) return { email: had.email ?? expired(plan.email), push: had.push ?? expired(plan.push) };
  let push = had.push;
  if (!push) {
    push = plan.push === 'enviar' ? await sendByPush(run, n, until) : plan.push;
    const kept = await run.db.update(studentNotification).set({ pushResult: push }).where(ours(run, n)).returning({ id: studentNotification.id });
    if (kept.length === 0) return null;
  }
  const reintento = had.email === 'fallo';
  if (had.email && !reintento) return { email: had.email, push };
  if (plan.email !== 'enviar') return { email: had.email ?? plan.email, push };
  if (plan.backup && push === 'enviado') return { email: 'no_hizo_falta', push };
  if (plan.backup && (await esperaPorCupo(run.db, 'recordatorio', nowOf(run)))) {
    const siguiente = trasElCupo(nowOf(run));
    return (await sirveA(run, n, siguiente)) ? { email: null, siguiente, push } : { email: 'vencido', push };
  }
  return { ...(await sendByEmail(run, s.email, n, reintento)), push };
}

/**
 * Una vuelta de envíos: manda lo pendiente de la bandeja por correo y por la app (spec, sección 7) y anota cómo salió.
 * Devuelve cuántos avisos terminó (los que esperan otra hora no cuentan). Si algo truena a la mitad de uno, ese queda tomado y otra vuelta lo retoma a los
 * 10 minutos, sin repetir lo que ya salió (lectura 15). Pasados RUN_BUDGET_MS no empieza otro: suelta lo que no tocó.
 * Nunca lanza por un aviso: solo si falla tomar los pendientes.
 */
export async function deliverPending(db: Db, now: Date, deps: DeliveryDeps): Promise<number> {
  return (await deliverRound(db, now, deps)).terminados;
}

/**
 * Lo mismo que `deliverPending`, diciendo también cuántos avisos tomó: el ciclo decide la vuelta siguiente con los tomados
 * (con la tanda llena puede quedar más), no con los terminados. Un aviso que truena queda tomado 10 minutos y no vuelve a
 * salir en la tanda siguiente, así que nunca se queda en una vuelta sin fin.
 */
export async function deliverRound(db: Db, now: Date, deps: DeliveryDeps): Promise<{ tomados: number; terminados: number }> {
  // Desde aquí cuenta la vuelta: `now` es esta hora.
  const clock = deps.clock ?? Date.now;
  const started = clock();
  // Antes de tomar: si leer el pie fallara, no quedan avisos tomados 10 minutos sin mandar.
  const footer = await loadEmailFooter(db);
  const claimed = await claim(db, now);
  if (claimed.length === 0) return { tomados: 0, terminados: 0 };
  const budget = deps.budgetMs ?? RUN_BUDGET_MS;
  const run: Run = { db, now, deps, footer, emailsSent: 0, clock, started };
  let done = 0;
  for (const [i, n] of claimed.entries()) {
    if (clock() - started >= budget) {
      // Lo que no alcanzó a tocar: libre para la siguiente vuelta, sin esperar los 10 minutos.
      const left = claimed.slice(i).map((x) => x.id);
      await db
        .update(studentNotification)
        .set({ claimedAt: null })
        .where(and(inArray(studentNotification.id, left), eq(studentNotification.claimedAt, now)));
      break;
    }
    try {
      const r = await deliverOne(run, n);
      if (!r) continue;
      if (r.siguiente) {
        // Sin columna para la hora: `claim` vuelve a tomar lo tomado hace CLAIM_STALE_MS, así que se anota como tomado ese tiempo antes.
        await db
          .update(studentNotification)
          .set({ claimedAt: new Date(r.siguiente.getTime() - CLAIM_STALE_MS), emailResult: r.email, pushResult: r.push })
          .where(ours(run, n));
        continue;
      }
      const saved = await db
        .update(studentNotification)
        .set({ deliveredAt: now, emailResult: r.email, pushResult: r.push })
        .where(ours(run, n))
        .returning({ id: studentNotification.id });
      if (saved.length > 0) done++;
    } catch (err) {
      console.error('[avisos] no se pudo terminar un aviso; otra vuelta lo retoma en 10 minutos:', errorSummary(err));
    }
  }
  return { tomados: claimed.length, terminados: done };
}
