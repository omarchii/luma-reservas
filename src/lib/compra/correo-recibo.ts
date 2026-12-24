import { and, asc, eq, gt, isNull, lt, lte, or } from 'drizzle-orm';
import type { Db } from '@/db';
import { receipt, sale, saleLine, student } from '@/db/schema';
import { esCorreoDeBorrada } from '@/lib/alumna-borrada';
import { alumnaOrigin } from '@/lib/alumna/host';
import { leerRecibo } from '@/lib/dinero/recibo';
import type { ReciboSnapshot } from '@/lib/dinero/recibo-esquema';
import { sendEmail } from '@/lib/email';
import { esperaPorCupo } from '@/lib/email/cupo';
import { AlreadySentError, type EmailMessage } from '@/lib/email/drivers';

/**
 * Arma el correo de un recibo. El texto es del dibujo (hueco H5): aquí solo se recibe. Lo que la foto del recibo no guarda y
 * el dibujo sí dice (T7): `nombre` (el nombre de la cuenta, para el saludo), `emitido` (la hora del cobro, `sale.paid_at`, o
 * sin ella la de emisión: la foto solo guarda el día, y la pieza solo escribe la hora si cae en ese día), y del primer renglón de la venta (`sale_line`, la copia del paquete) `clases` (null: Ilimitado) y
 * `vigenciaDias` (null: la venta no tiene renglón). Igual que el recibo de la app (`reciboDeAlumna`).
 */
export type ArmarCorreoRecibo = (r: {
  snapshot: ReciboSnapshot;
  liga: string;
  correo: string;
  nombre: string;
  emitido: Date;
  clases: number | null;
  vigenciaDias: number | null;
  /** Si el renglón de la venta se entregó (`sale_line.package_id`); sin entregar (`delivery_issue`), sin «Ya tienes tus N clases». */
  entregado: boolean;
}) => EmailMessage;
/** Spec 3b, §8: después de la primera falla, tres intentos más en 24 horas (a los 30 min, a las 3 h y a las 12 h). */
export const ESPERAS_CORREO_MIN = [30, 180, 720] as const;
/** El primero y sus tres reintentos; lo mismo que `receipt_email_attempts_check` (0 a 4). */
const MAX_INTENTOS = ESPERAS_CORREO_MIN.length + 1;

function leerSinLanzar(snapshot: unknown): ReciboSnapshot | null {
  try {
    return leerRecibo(snapshot);
  } catch {
    return null;
  }
}

/**
 * Cuánto queda apartado un recibo mientras se manda su correo. Si la vuelta muere a medio envío, a esa hora vuelve solo a la
 * fila (y la clave `recibo:<id>` evita que salga dos veces). Se cuenta desde la hora de la vuelta en ese recibo (`now` más lo
 * que lleva, en minutos enteros: `horaDeLaVuelta`), así que cubre su propio envío (lo más que se espera a Resend,
 * `RESEND_TIMEOUT_MS`, 15 s, más menos de un minuto del redondeo) con cualquier `tope`: los recibos de antes en la vuelta ya
 * no se le restan. Con el `now` fijo de antes solo alcanzaba hasta `tope` 40 (40 × 15 s = 10 min; hoy el tope es 20). Lo que
 * no cubre es un `now` que ya llegue atrasado: quien llama pasa la hora de ahora, no la del principio de una vuelta larga.
 */
export const APARTADO_CORREO_MIN = 10;

/**
 * La hora de la vuelta: el `now` que se recibió más lo que lleva la vuelta, en minutos enteros hacia abajo. Sin redondear,
 * una prueba con `now` fijo ya no daría horas exactas (la vuelta tarda unos milisegundos); con minutos enteros solo cambia si
 * la vuelta lleva un minuto o más, que es cuando el apartado y la hora del envío sí se quedarían atrás.
 */
function horaDeLaVuelta(now: Date, t0: number): Date {
  const minutos = Math.floor((Date.now() - t0) / 60_000);
  return new Date(now.getTime() + minutos * 60_000);
}

/** El código HTTP de un error de Resend (`resendDriver` lanza «Resend respondió <código>: <cuerpo>»), sin el cuerpo. */
function codigoHttp(e: unknown): number | null {
  const m = e instanceof Error ? /^Resend respondió (\d{3})\b/.exec(e.message) : null;
  return m ? Number(m[1]) : null;
}

/**
 * Spec 3b, §8: el recibo de cada venta en línea pagada se manda una sola vez, al correo de la cuenta. No es un aviso, así
 * que no lo apagan los interruptores. Solo lo llama el reloj de pagos (paso `recibos`, H5).
 *
 * El correo sale **fuera de toda transacción** (decisión 8 de la sesión; el plan lo mandaba dentro): así, cuando el 3c o el
 * 3d anulen o rehagan una venta en línea, no esperan a Resend con la fila del recibo tomada. Por cada recibo:
 * 1. una transacción corta toma su fila (`FOR NO KEY UPDATE SKIP LOCKED`, cambios al contrato 9) y la aparta: suma el
 *    intento y pone su siguiente hora `APARTADO_CORREO_MIN` adelante de la hora de la vuelta (`horaDeLaVuelta`). Otra vuelta ya no la toma (ni a la vez ni después)
 *    hasta esa hora; si el proceso muere, vuelve sola entonces;
 * 2. se manda, con la transacción ya cerrada;
 * 3. un UPDATE (su propia transacción) anota `emailed_at` o, si falló, la espera que toque (`ESPERAS_CORREO_MIN`).
 * El de una alumna borrada no se manda (2026-12-22): al tomarlo se marca con el tope, sin contarlo como falla. Si la borran
 * entre el paso 1 y el 2, sale esa vez al correo que todavía era suyo cuando se leyó; si falla, ya no se repite.
 * Con el día cargado (`FRENOS.recibo`) no toma ninguno más: siguen en la fila, sin gastar intentos, y salen al renovarse el cupo.
 * El apartado ya cuenta como intento. Si muere después de mandar y antes de anotar, la clave `recibo:<id>` hace que Resend
 * conteste «ya se mandó» (`AlreadySentError`) en el reintento, y cuenta como mandado.
 */
export async function mandarRecibosPendientes(
  db: Db,
  now: Date,
  o: { armar: ArmarCorreoRecibo; enviar?: (m: EmailMessage) => Promise<unknown>; tope?: number },
): Promise<{ mandados: number; fallidos: number }> {
  const t0 = Date.now();
  const enviar = o.enviar ?? sendEmail;
  const toca = and(
    eq(receipt.kind, 'pago'),
    eq(receipt.status, 'vigente'),
    isNull(receipt.emailedAt),
    lt(receipt.emailAttempts, MAX_INTENTOS),
    or(isNull(receipt.emailNextTryAt), lte(receipt.emailNextTryAt, now)),
  );
  // Spec 3b §8: solo ventas en línea con total mayor que cero (revisión, hallazgo 37). El 3a ya no emite recibo de una venta
  // de $0 (`emitirReciboPagoTx`): la condición es el respaldo, por si eso cambia. El canal y el total de una venta no cambian.
  const candidatos = await db
    .select({ id: receipt.id })
    .from(receipt)
    .innerJoin(sale, eq(sale.id, receipt.saleId))
    .where(and(toca, eq(sale.channel, 'en_linea'), gt(sale.totalCents, 0)))
    .orderBy(asc(receipt.issuedAt))
    .limit(o.tope ?? 20);
  if (candidatos.length === 0) return { mandados: 0, fallidos: 0 };
  const origen = alumnaOrigin();
  let mandados = 0;
  let fallidos = 0;
  for (const { id } of candidatos) {
    if (await esperaPorCupo(db, 'recibo', horaDeLaVuelta(now, t0))) break;
    // 1. Tomarlo y apartarlo, en una transacción corta.
    const tomado = await db.transaction(async (tx) => {
      const [f] = await tx
        .select({ saleId: receipt.saleId, snapshot: receipt.snapshot, intentos: receipt.emailAttempts, emitido: receipt.issuedAt })
        .from(receipt)
        .where(and(eq(receipt.id, id), toca))
        .for('no key update', { skipLocked: true });
      // Ya la tomó otra vuelta, ya salió o ya no le toca.
      if (!f || !f.saleId) return null;
      const [cuenta] = await tx
        .select({ email: student.email, nombre: student.name, pagada: sale.paidAt })
        .from(sale)
        .innerJoin(student, eq(student.id, sale.studentId))
        .where(eq(sale.id, f.saleId));
      if (cuenta && esCorreoDeBorrada(cuenta.email)) {
        // No es una falla: sin `console.error`, que le avisaría al desarrollador.
        await tx.update(receipt).set({ emailAttempts: MAX_INTENTOS, emailNextTryAt: null }).where(eq(receipt.id, id));
        return null;
      }
      const snapshot = leerSinLanzar(f.snapshot);
      if (!cuenta || !snapshot) {
        // Una venta en línea siempre es de una cuenta (`student.email` es obligatorio) y su recibo siempre se lee; si no, se
        // marca con el tope y ya no se toma: un recibo roto no traba a los que vienen detrás (van del más viejo al más nuevo).
        await tx.update(receipt).set({ emailAttempts: MAX_INTENTOS, emailNextTryAt: null }).where(eq(receipt.id, id));
        console.error(`[recibos] el recibo ${id} no tiene a quién mandarse o no se pudo leer: no se manda`);
        return null;
      }
      const intentos = f.intentos + 1;
      await tx
        .update(receipt)
        .set({ emailAttempts: intentos, emailNextTryAt: new Date(horaDeLaVuelta(now, t0).getTime() + APARTADO_CORREO_MIN * 60_000) })
        .where(eq(receipt.id, id));
      const [linea] = await tx
        .select({ clases: saleLine.classes, dias: saleLine.validityDays, paquete: saleLine.packageId })
        .from(saleLine)
        .where(eq(saleLine.saleId, f.saleId))
        .orderBy(asc(saleLine.position))
        .limit(1);
      return {
        saleId: f.saleId,
        snapshot,
        correo: cuenta.email,
        nombre: cuenta.nombre,
        // La hora del cobro (de ahí sale el día de la foto); sin ella, la de emisión (la del aviso, que puede ser de otro día).
        emitido: cuenta.pagada ?? f.emitido,
        clases: linea?.clases ?? null,
        vigenciaDias: linea?.dias ?? null,
        entregado: !!linea?.paquete,
        intentos,
      };
    });
    if (!tomado) continue;

    // 2. Mandarlo, sin transacción abierta.
    let salio: boolean;
    try {
      const { snapshot, correo, nombre, emitido, clases, vigenciaDias, entregado } = tomado;
      const msg = o.armar({ snapshot, correo, nombre, emitido, clases, vigenciaDias, entregado, liga: `${origen}/cuenta/pagos/${tomado.saleId}` });
      await enviar({ ...msg, idempotencyKey: `recibo:${id}` });
      salio = true;
    } catch (e) {
      salio = e instanceof AlreadySentError;
      if (!salio) {
        // Sin datos de la alumna ni el cuerpo de la respuesta en el registro: el recibo, el tipo de error y el código HTTP.
        const codigo = codigoHttp(e);
        console.error(`[recibos] no se pudo mandar el correo del recibo ${id} (${e instanceof Error ? e.name : 'error'}${codigo ? `, HTTP ${codigo}` : ''})`);
      }
    }

    // 3. Anotar lo que pasó. `emailed_at` vacío: el correo se anota una vez (`receipt_inmutable`) y una falla tardía no
    // pisa un envío ya anotado. Con la hora de la vuelta después del envío, no la del principio.
    const despues = horaDeLaVuelta(now, t0);
    if (salio) {
      await db.update(receipt).set({ emailedAt: despues, emailNextTryAt: null }).where(and(eq(receipt.id, id), isNull(receipt.emailedAt)));
      mandados++;
    } else {
      // Spec 3b §8: tras el intento n, la espera n (30 min, 3 h, 12 h); tras el último, ya no.
      const espera = ESPERAS_CORREO_MIN[tomado.intentos - 1];
      await db
        .update(receipt)
        .set({ emailNextTryAt: espera !== undefined ? new Date(despues.getTime() + espera * 60_000) : null })
        .where(and(eq(receipt.id, id), isNull(receipt.emailedAt)));
      fallidos++;
    }
  }
  return { mandados, fallidos };
}
