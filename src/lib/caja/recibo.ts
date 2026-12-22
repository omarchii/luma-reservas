import { and, asc, eq, isNotNull, isNull } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, Tx } from '@/db';
import { receipt, receiptEmail, saleLine, student } from '@/db/schema';
import { alumnaOrigin } from '@/lib/alumna/host';
import { studioDate } from '@/lib/booking/time';
import { emitirReciboPagoTx, leerRecibo } from '@/lib/dinero/recibo';
import { sendEmail } from '@/lib/email';
import { emailAssetsBase } from '@/lib/email/assets';
import { AlreadySentError, RESEND_TIMEOUT_MS, type EmailMessage } from '@/lib/email/drivers';
import { loadEmailFooter } from '@/lib/email/footer';
import { armarCorreoRecibo } from '@/lib/email/recibo';
import type { ArmarReciboCaja } from '@/lib/email/recibo-caja';
import type { Equipo } from '@/lib/equipo/acceso';
import { UserFacingError } from '@/lib/errors';
import { parseInput } from '@/lib/validation';
import { nombreDe, ventaVisible } from './dia';
import { CajaError } from './errores';
import { NO_VENTA, paqueteDeVenta } from './reservas';

/**
 * El recibo nuevo que toma el lugar de otro (spec del dinero §10): al corregir cómo pagó, el de la misma venta; al cambiar,
 * el de la venta nueva sustituye al de la vieja. Primero nace el nuevo, con folio nuevo, y luego el viejo queda `sustituido`
 * por él en un solo UPDATE (`receipt_replaced_check`). Con la venta bloqueada: el folio es el último candado.
 */
export async function sustituirReciboPagoTx(tx: Tx, input: { viejoId: string; saleId: string }, now: Date): Promise<{ receiptId: string; folio: string }> {
  const nuevo = await emitirReciboPagoTx(tx, input.saleId, now, { sustituyeA: input.viejoId });
  if (!nuevo) throw new Error(`sustituirReciboPagoTx: la venta ${input.saleId} es de $0 y no lleva recibo.`);
  const filas = await tx.update(receipt).set({ status: 'sustituido', replacedBy: nuevo.receiptId }).where(eq(receipt.id, input.viejoId)).returning({ id: receipt.id });
  if (filas.length !== 1) throw new Error(`sustituirReciboPagoTx: no existe el recibo ${input.viejoId}.`);
  return nuevo;
}

const DATOS = 'Revisa los datos.';
const CORREO = 'Revisa el correo.';
/** En minúsculas, como los guarda Postgres: se comparan con los de la base. */
const id = z.guid({ error: DATOS }).transform((v) => v.toLowerCase());
const envioSchema = z.object({ saleId: id, correo: z.string({ error: CORREO }).trim().toLowerCase().pipe(z.email({ error: CORREO }).max(254, CORREO)), envioId: id }, { error: DATOS });
const NO_SALIO = 'No se pudo mandar el recibo. La venta sí quedó.';
/** Lo más que se espera a otro envío con el mismo id: lo que tarda el proveedor en rendirse y un poco más. */
const ESPERA_MS = RESEND_TIMEOUT_MS + 5_000;
const VUELTA_MS = 250;

/**
 * Aparta el envío antes de mandarlo, para que a la vez salga uno solo. Es de quien crea la fila o de quien retoma una que
 * falló (`error`). Si otro lo tiene, espera a que termine. `true`: le toca mandarlo a quien llama; `false`: ya salió. Sin
 * transacción: cada paso es una sola instrucción y nada queda tomado mientras se espera.
 */
async function apartarEnvio(db: Db, e: Equipo, input: { envioId: string; correo: string; receiptId: string; esperaMs: number }, now: Date): Promise<boolean> {
  const este = eq(receiptEmail.id, input.envioId);
  const [nueva] = await db
    .insert(receiptEmail)
    .values({ id: input.envioId, receiptId: input.receiptId, toEmail: input.correo, sentBy: e.id, createdAt: now })
    .onConflictDoNothing({ target: receiptEmail.id })
    .returning({ id: receiptEmail.id });
  if (nueva) return true;
  for (let van = 0; ; van += VUELTA_MS) {
    const [fila] = await db.select().from(receiptEmail).where(este);
    if (fila.receiptId !== input.receiptId || fila.toEmail !== input.correo) throw new UserFacingError(DATOS);
    if (fila.sentAt) return false;
    if (fila.error !== null) {
      const [retomada] = await db.update(receiptEmail).set({ error: null }).where(and(este, isNull(receiptEmail.sentAt), isNotNull(receiptEmail.error))).returning({ id: receiptEmail.id });
      if (retomada) return true;
    } else if (van >= input.esperaMs) return true; // quien lo mandaba se cayó: se retoma con la misma clave
    await new Promise((r) => setTimeout(r, VUELTA_MS));
  }
}

/**
 * Manda el recibo de pago vigente de una venta al correo que se escogió (D18). `envioId` lo pone la pantalla: el mismo,
 * repetido, no manda dos, tampoco a la vez; si ya había salido contesta igual, aunque después corrigieran o anularan la
 * venta. Si no había salido y el recibo ya es otro, no se manda el de antes (`CAMBIO`). El correo sale sin transacción
 * abierta ni candados. `deps`: el correo de mentira de las pruebas, cómo se arma (P3) y cuánto se espera a otro.
 */
export async function mandarRecibo(
  db: Db,
  e: Equipo,
  raw: { saleId: string; correo: string; envioId: string },
  now: Date,
  deps: { enviar?: (m: EmailMessage) => Promise<unknown>; armar?: ArmarReciboCaja; esperaMs?: number } = {},
): Promise<{ correo: string }> {
  const { venta: v } = await ventaVisible(db, e, raw.saleId, now);
  const input = parseInput(envioSchema, raw);
  const listo = { correo: input.correo };
  if (!v.studentId) throw new UserFacingError(NO_VENTA);
  const este = and(eq(receiptEmail.id, input.envioId), isNull(receiptEmail.sentAt));
  const [antes] = await db
    .select({ saleId: receipt.saleId, receiptId: receiptEmail.receiptId, correo: receiptEmail.toEmail, sentAt: receiptEmail.sentAt })
    .from(receiptEmail)
    .innerJoin(receipt, eq(receipt.id, receiptEmail.receiptId))
    .where(eq(receiptEmail.id, input.envioId));
  if (antes && (antes.saleId !== v.id || antes.correo !== input.correo)) throw new UserFacingError(DATOS);
  if (antes?.sentAt) return listo;
  const [r] = await db.select().from(receipt).where(and(eq(receipt.saleId, v.id), eq(receipt.kind, 'pago'), eq(receipt.status, 'vigente')));
  if (!r) throw new UserFacingError('Esta venta no tiene un recibo que mandar.');
  if (antes && antes.receiptId !== r.id) throw new CajaError('CAMBIO');
  if (!(await apartarEnvio(db, e, { envioId: input.envioId, correo: input.correo, receiptId: r.id, esperaMs: deps.esperaMs ?? ESPERA_MS }, now))) return listo;
  try {
    const [a] = await db.select({ name: student.name }).from(student).where(eq(student.id, v.studentId));
    const [l] = await db.select().from(saleLine).where(eq(saleLine.saleId, v.id)).orderBy(asc(saleLine.position)).limit(1);
    const p = await paqueteDeVenta(db, v.id);
    // Mientras P3 no traiga `armarCorreoReciboCaja`, el de la compra en línea (U4), que pide la liga y los días del renglón.
    const deU4 = async (): Promise<ArmarReciboCaja> => {
      const armar = armarCorreoRecibo({ footer: await loadEmailFooter(db), assetsBase: emailAssetsBase() });
      return (d) => armar({ snapshot: d.snapshot, liga: `${alumnaOrigin()}/cuenta/pagos/${v.id}`, correo: d.correo, nombre: d.nombre, emitido: d.emitido, clases: d.clases, vigenciaDias: l.validityDays, entregado: l.packageId !== null });
    };
    const armar = deps.armar ?? (await deU4());
    const msg = armar({
      snapshot: leerRecibo(r.snapshot), nombre: a.name, reservar: `${alumnaOrigin()}/`, correo: input.correo, emitido: v.paidAt ?? r.issuedAt, clases: l.classes,
      vence: p?.expiresOn ?? null, enFila: !!p && p.startsOn > studioDate(now), cobro: await nombreDe(db, v.createdBy),
    });
    // Lo último antes de mandar: mientras se esperaba a otro envío pudieron corregir o anular la venta.
    const [sigue] = await db.select({ status: receipt.status }).from(receipt).where(eq(receipt.id, r.id));
    if (sigue.status !== 'vigente') throw new CajaError('CAMBIO');
    await (deps.enviar ?? sendEmail)({ ...msg, idempotencyKey: `recibo-caja:${input.envioId}` });
  } catch (err) {
    // La misma clave ya lo mandó: salió. Si no, se anota solo el tipo del error: la respuesta puede traer su correo.
    if (!(err instanceof AlreadySentError)) {
      const tipo = (err instanceof Error && err.name) || 'error';
      console.error(`[caja] no se pudo mandar el recibo ${r.id} (${tipo})`);
      const [fallo] = await db.update(receiptEmail).set({ error: tipo }).where(este).returning({ id: receiptEmail.id });
      if (!fallo) return listo; // mientras este fallaba, otro lo retomó y sí salió
      throw err instanceof CajaError ? err : new UserFacingError(NO_SALIO);
    }
  }
  await db.update(receiptEmail).set({ sentAt: now, error: null }).where(este);
  return listo;
}
