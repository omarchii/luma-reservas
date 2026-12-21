import { and, asc, eq, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import type { Db } from '@/db';
import { student, studentNotification } from '@/db/schema';
import { errorSummary } from '@/lib/alumna/safe-log';
import { AlreadySentError, type EmailMessage } from '@/lib/email/drivers';
import { loadEmailFooter, type EmailFooter } from '@/lib/email/footer';
import { avisoEmail } from '@/lib/email/templates';
import { devicesFor, forgetEndpoint, markSent } from './aparatos';
import { unreadCount } from './bandeja';
import { channelsFor, noticeButton, pushMessage, type Decision, type EmailResult, type NoticeResult, type PushResult } from './canales';
import { leerDatosAviso } from './datos';
import type { PushOutcome, PushSender } from './push';
import { getPrefs } from './preferencias';
import { deliverableUntil } from './vigencia';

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
type Outcome = { email: EmailResult; push: PushResult };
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
 * Toma los avisos pendientes para esta vuelta, en una sola sentencia: `FOR UPDATE SKIP LOCKED` hace que dos vueltas
 * a la vez (dos procesos, o el ciclo y el empujón) nunca tomen el mismo. Sin horas de silencio (lectura 3).
 */
/**
 * Los avisos que van a todas las alumnas de golpe (R23: el permiso de salud y el cambio de la regla): se toman después de
 * los demás, para que un envío grande no se forme delante de «Se liberó tu lugar» o del recordatorio. Dentro de cada grupo,
 * por hora de creación (lo mismo en la consulta y en el orden de la tanda).
 */
const MASIVOS: readonly string[] = ['textos_cambiaron', 'regla_cambia'];
const esMasivo = sql<boolean>`(${studentNotification.kind} in ('textos_cambiaron', 'regla_cambia'))`;

async function claim(db: Db, now: Date): Promise<NoticeRow[]> {
  const n = studentNotification;
  const pick = db
    .select({ id: n.id })
    .from(n)
    .where(and(isNull(n.deliveredAt), or(isNull(n.claimedAt), lt(n.claimedAt, new Date(now.getTime() - CLAIM_STALE_MS)))))
    .orderBy(asc(esMasivo), asc(n.createdAt))
    .limit(BATCH)
    .for('update', { skipLocked: true });
  const rows = await db.update(n).set({ claimedAt: now }).where(inArray(n.id, pick)).returning();
  return rows.sort((a, b) => Number(MASIVOS.includes(a.kind)) - Number(MASIVOS.includes(b.kind)) || a.createdAt.getTime() - b.createdAt.getTime());
}

async function sendByEmail(run: Run, to: string, n: NoticeRow): Promise<EmailResult> {
  if (run.emailsSent > 0 && run.deps.emailGapMs) await sleep(run.deps.emailGapMs);
  // Lo que tardó el push o la pausa entre correos: si mientras tanto dejó de servir (pasó su hora, reservó, el estudio
  // canceló la clase), no sale. Se vuelve a preguntar a la base, no solo a la hora. Va fuera del `try`: si la base
  // falla aquí, el aviso queda tomado y otra vuelta lo retoma (lectura 15), en vez de quedar como `fallo`.
  if (!(await deliverableUntil(run.db, n, nowOf(run)))) return 'vencido';
  try {
    const link = appLink(run.deps.origin, n.href);
    if (!link.url) {
      console.error('[avisos] la dirección de la app no es válida: no se arma el correo');
      return 'fallo';
    }
    run.emailsSent++;
    await run.deps.sendEmail({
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
    });
    return 'enviado';
  } catch (err) {
    // La misma llave ya mandó este correo (con otro cuerpo): ya le llegó una vez.
    if (err instanceof AlreadySentError) return 'enviado';
    // El error del proveedor puede traer el correo de la alumna: solo el tipo.
    console.error('[avisos] no salió un correo de aviso:', errorSummary(err));
    return 'fallo';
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
 * resultado no se vuelve a mandar: el push anota el suyo en cuanto termina. null: mientras salía el push, otra vuelta
 * retomó el aviso; esa lo termina y esta no manda nada más.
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
  let email = had.email;
  if (!email) {
    const needed = plan.email === 'enviar' && !(plan.backup && push === 'enviado');
    email = needed ? await sendByEmail(run, s.email, n) : plan.email === 'enviar' ? 'no_hizo_falta' : plan.email;
  }
  return { email, push };
}

/**
 * Una vuelta de envíos: manda lo pendiente de la bandeja por correo y por la app (spec, sección 7) y anota cómo salió.
 * Devuelve cuántos avisos terminó. Si algo truena a la mitad de uno, ese queda tomado y otra vuelta lo retoma a los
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
