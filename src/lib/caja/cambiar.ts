import { and, eq, isNull, ne } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx, Tx } from '@/db';
import { cortesiaVista, packageType, payment, sale, saleLine, student, studentPackage, ventaVista } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { anularPaqueteTx } from '@/lib/booking/anular';
import { loadPackages } from '@/lib/booking/core';
import type { PackageView } from '@/lib/booking/decide';
import { ultimoDeLaFila } from '@/lib/booking/fila';
import { MuestraOtraCuentaError, muestraConMismoCelular } from '@/lib/booking/muestra';
import { settleDueOffers } from '@/lib/booking/offers';
import { MUESTRA_UNA_VEZ, darPaqueteTx, type CopiaPaquete } from '@/lib/booking/packages';
import { getBookingRules } from '@/lib/booking/rules';
import { studioDate } from '@/lib/booking/time';
import { dineroDeVenta } from '@/lib/dinero/disponible';
import { cancelarReciboTx, reciboVigente } from '@/lib/dinero/recibo';
import { puede, type Equipo } from '@/lib/equipo/acceso';
import { NO_ALUMNA } from '@/lib/equipo/alumna-datos';
import { PAGOS_NO_SUMAN, PAQUETE_CAMBIO, PRECIO_CAMBIO, VENTA_REPETIDA, loQueSeLleva, otraCuentaPara } from '@/lib/equipo/ventas';
import { UserFacingError, isUniqueViolation } from '@/lib/errors';
import { isStudentId, parseInput } from '@/lib/validation';
import { revisarVentaTx } from './anular';
import { cobrarEnCajaTx, enPalabras, lineasSchema, mismasLineas, sumaDe, vioSchema } from './corregir';
import { comoQuedo, conComoQuedo, enUnaLectura, ventaVisible } from './dia';
import { formasDeCaja, leerDineroDeVenta, porQueNoElDinero, type DineroLeido, type PagoLeido } from './dinero-venta';
import { CajaError } from './errores';
import { sustituirReciboPagoTx } from './recibo';
import {
  NO_VENTA, cancelarLoReservadoTx, darEnSuLugarTx, enVentaBloqueada, leerLoReservado, paqueteDeVenta, pasarLoReservadoTx, porQueNoSeCambia, soltarLugaresTx, type VentaBloqueada,
} from './reservas';
import type { LineaCaja, VentaAbierta, VioVenta } from './tipos';

const DATOS = 'Revisa los datos.';
const YA_NO_SE_VENDE = 'Ese paquete ya no se vende.';
/** En minúsculas, como los guarda Postgres: se comparan con los de la base. */
const id = z.guid({ error: DATOS }).transform((v) => v.toLowerCase());
const entero = z.number({ error: DATOS }).int(DATOS);
const campos = {
  saleId: id,
  studentId: z.string({ error: DATOS }).refine(isStudentId, NO_ALUMNA),
  // Sin el carácter nulo: Postgres no lo acepta (`paqueteSchema`, ventas.ts).
  typeKey: z.string({ error: DATOS }).min(1, DATOS).max(60, DATOS).refine((v) => !v.includes('\u0000'), DATOS),
  precioVisto: entero.min(0, DATOS),
  vioPaquete: z.object({ clases: entero.positive(DATOS).nullable(), vigenciaDias: entero.positive(DATOS) }, { error: DATOS }),
  vio: vioSchema,
};
const entradaRevisar = z.object(campos, { error: DATOS });
const entrada = z.object({ ...campos, ventaId: id, pagos: lineasSchema }, { error: DATOS });
type EntradaRevisar = z.output<typeof entradaRevisar>;
type Entrada = z.output<typeof entrada>;

export type CambioPorRevisar = { saleId: string; studentId: string; typeKey: string; precioVisto: number; vioPaquete: { clases: number | null; vigenciaDias: number }; vio: VioVenta };
export type CambioDeVenta = CambioPorRevisar & { ventaId: string; pagos: LineaCaja[] };

/** El orden en que pasa el dinero (spec §11.2): lo de la pasarela primero (aquí no llega), luego transferencia, terminal y efectivo. */
const ORDEN = ['en_linea', 'spei', 'transferencia', 'terminal', 'efectivo'];
const lugar = (p: PagoLeido) => ORDEN.indexOf(p.method === 'traspaso' ? (p.origenMethod ?? '') : p.method);

/** Todo el dinero en pie de la vieja, como `traspaso` de la nueva: uno por pago, con el pago de donde sale y el primero de todos. Sin movimiento de caja: ese dinero ya entró. */
async function traspasarTx(tx: Tx, e: Equipo, d: DineroLeido, ventaId: string, now: Date): Promise<number> {
  const vivos = d.pagos.filter((p) => p.status === 'pagado').sort((a, b) => lugar(a) - lugar(b) || a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id));
  for (const p of vivos) {
    if (p.method === 'traspaso' && !p.originPaymentId) throw new Error(`traspasarTx: el traspaso ${p.id} no dice de dónde vino.`);
    await tx.insert(payment).values({
      saleId: ventaId, method: 'traspaso', amountCents: p.amountCents, status: 'pagado', fromPaymentId: p.id,
      originPaymentId: p.method === 'traspaso' ? p.originPaymentId : p.id, registeredBy: e.id, createdAt: now, paidAt: now,
    });
  }
  return vivos.reduce((s, p) => s + p.amountCents, 0);
}

/** Por cuál venta se cambió esa, o null. */
const cambiadaPor = async (db: Db, saleId: string): Promise<string | null> => (await db.select({ por: sale.replacedBy }).from(sale).where(eq(sale.id, saleId)))[0]?.por ?? null;

/**
 * ¿Este mismo envío ya se guardó, y lo guardó esta persona? La nueva reemplaza a esa venta, con la misma alumna, el mismo
 * paquete como lo vio y la misma diferencia (D14). Se mira antes que el permiso de ver la venta, así que solo contesta sí o no.
 */
async function yaCambiada(db: Db, e: Equipo, input: Entrada): Promise<boolean> {
  const d = await leerDineroDeVenta(db, input.ventaId);
  if (!d || d.venta.createdBy !== e.id || d.venta.studentId !== input.studentId || !mismasLineas(formasDeCaja(d), input.pagos)) return false;
  const [l] = await db
    .select({ key: packageType.key, clases: saleLine.classes, vigenciaDias: saleLine.validityDays })
    .from(saleLine)
    .innerJoin(packageType, eq(packageType.id, saleLine.packageTypeId))
    .where(and(eq(saleLine.saleId, input.ventaId), eq(saleLine.position, 1)));
  if (l?.key !== input.typeKey || l.clases !== input.vioPaquete.clases || l.vigenciaDias !== input.vioPaquete.vigenciaDias) return false;
  // Lo que vio es el total, o el precio de lista si es otra cortesía.
  if (input.precioVisto !== d.venta.totalCents && input.precioVisto !== d.venta.listTotalCents) return false;
  return (await cambiadaPor(db, input.saleId)) === input.ventaId;
}
/**
 * Ya con el permiso revisado, un `ventaId` que se usó en otra cosa. Si es la que reemplazó a esta venta pero no es el mismo envío,
 * o ya no está igual (la corrigieron antes del reintento), `CAMBIO`: hay un cambio guardado. Si no, ese id es de otra venta.
 */
async function revisarVentaId(db: Db, input: Entrada): Promise<void> {
  const [usado] = await db.select({ id: sale.id }).from(sale).where(eq(sale.id, input.ventaId));
  if (!usado) return;
  if ((await cambiadaPor(db, input.saleId)) === input.ventaId) throw new CajaError('CAMBIO');
  throw new UserFacingError(VENTA_REPETIDA);
}

/** Un paquete que hoy está corriendo: ya empezó, no ha vencido y le quedan clases (o es Ilimitado). */
const corre = (p: PackageView, hoy: string) => p.startsOn <= hoy && p.expiresOn >= hoy && (p.classes === null || p.balance > 0);

/**
 * La muestra es una vez por persona: que no tenga otra en pie, ni la haya tomado otra cuenta con su celular. Solo se descuenta
 * el paquete que se cambia (`menos`), que al guardar se anula: cualquier otra muestra cuenta, también una de quien pierde la venta.
 * Al pasarla a otra, `darPaqueteTx` lo mira otra vez; al cambiar solo el paquete, esta es la única revisión (`darEnSuLugarTx`
 * no la hace), y por eso `cambiarVenta` toma antes el candado del celular (`celularDe`).
 */
async function revisarMuestra(db: DbOrTx, e: Equipo, studentId: string, menos: string): Promise<void> {
  const [suya] = await db
    .select({ id: studentPackage.id })
    .from(studentPackage)
    .innerJoin(packageType, eq(packageType.id, studentPackage.typeId))
    .where(and(eq(studentPackage.studentId, studentId), eq(packageType.isTrial, true), isNull(studentPackage.voidedAt), ne(studentPackage.id, menos)))
    .limit(1);
  if (suya) throw new UserFacingError(MUESTRA_UNA_VEZ);
  const cuenta = await muestraConMismoCelular(db, studentId, menos);
  if (cuenta) throw otraCuentaPara(e, cuenta.nombre);
}

/**
 * Todo lo que puede decir que no a un cambio, sin escribir ni bloquear nada (D8 a D12). Lo usan `revisarCambio`, antes de recibir
 * la diferencia, y `cambiarVenta`, al guardar, con la venta y las alumnas ya bloqueadas: así nunca contestan distinto.
 */
async function revisarCambioTx(tx: Tx, e: Equipo, v: VentaBloqueada, input: EntradaRevisar, cortesia: boolean, now: Date) {
  await revisarVentaTx(tx, v, input.vio, now);
  const otra = input.studentId !== v.paquete.studentId;
  // La cuenta activa de quien se queda con el paquete, como al vender.
  const [a] = await tx.select({ active: student.active }).from(student).where(eq(student.id, input.studentId));
  if (!a?.active) throw new UserFacingError(NO_ALUMNA);
  const hoy = studioDate(now);
  const suyos = await loadPackages(tx, v.paquete.studentId);
  const este = suyos.find((x) => x.id === v.paquete.id);
  const noSeCambia = este ? await porQueNoSeCambia(tx, este, hoy) : null;
  if (noSeCambia) throw new CajaError(noSeCambia);
  const [renglon] = await tx.select().from(saleLine).where(and(eq(saleLine.saleId, input.saleId), eq(saleLine.position, 1)));
  const [type] = await tx.select().from(packageType).where(eq(packageType.key, input.typeKey));
  const mismo = type !== undefined && type.id === renglon.packageTypeId;
  if (mismo && !otra) throw new CajaError('SIN_CAMBIOS');
  if (!type || (!type.visible && !mismo)) throw new UserFacingError(YA_NO_SE_VENDE);
  // Lo que se le da: con el mismo paquete, el renglón como se vendió (D11); con otro, lo de la vitrina de hoy.
  const da = mismo
    ? { name: renglon.name, classes: renglon.classes, validityDays: renglon.validityDays, isTrial: renglon.isTrial, lista: renglon.listPriceCents, total: renglon.totalCents }
    : { name: type.name, classes: type.classes, validityDays: type.validityDays, isTrial: type.isTrial, lista: type.priceCents, total: cortesia ? 0 : type.priceCents };
  if (input.precioVisto !== (mismo ? da.total : da.lista)) throw new UserFacingError(PRECIO_CAMBIO);
  if (da.classes !== input.vioPaquete.clases || da.validityDays !== input.vioPaquete.vigenciaDias) throw new UserFacingError(PAQUETE_CAMBIO);
  if (da.isTrial) await revisarMuestra(tx, e, input.studentId, v.paquete.id);
  // Dos a la vez, no (D12): el nuevo empieza hoy, salvo que el viejo espere en la fila, y ella ya tiene otro corriendo. De una muestra a uno normal, ni con otro esperando.
  const otros = suyos.filter((x) => x.id !== v.paquete.id);
  const empiezaHoy = da.isTrial || v.paquete.startsOn <= hoy;
  if (!otra && ((empiezaHoy && otros.some((x) => corre(x, hoy))) || (renglon.isTrial && !da.isTrial && ultimoDeLaFila(otros, hoy)))) throw new CajaError('CON_OTRO_PAQUETE');
  const { disponibleCents } = await dineroDeVenta(tx, input.saleId);
  if (da.total < disponibleCents) throw new CajaError('MAS_BARATO');
  // Al pasarla a otra, lo reservado se cancela: no cuenta contra el nuevo.
  if (!otra && da.classes !== null && da.classes < v.reservado.reservas.length) throw new CajaError('MENOS_QUE_RESERVADAS');
  return { otra, typeId: type.id, da, disponibleCents };
}

/** Quién puede cambiarla: lo mismo que enciende `puede.cambiar`, y poder verla (D16). Da la venta como está. */
async function puedeCambiarla(db: Db, e: Equipo, saleId: string, now: Date): Promise<DineroLeido> {
  const vista = await ventaVisible(db, e, saleId, now);
  puede(e, vista.venta.cortesia ? 'paquetes.cortesia' : 'paquetes.vender');
  return vista;
}
/** Antes de buscar su paquete: una pagada en línea puede no tenerlo todavía, y el canal no cambia (D8). */
const noEnLinea = (vista: DineroLeido) => {
  if (porQueNoElDinero(vista) === 'VENTA_EN_LINEA') throw new CajaError('VENTA_EN_LINEA');
};

/**
 * Al tocar «Seguir: cómo paga», antes de recibir la diferencia: ¿este cambio se puede guardar? Contesta con el mismo error que
 * daría al guardar. Lee todo de una sola foto, sin candados: no espera a nadie, no mueve la venta, el dinero ni el paquete, y no
 * promete nada; `cambiarVenta` lo revisa todo otra vez. Lo único que puede escribir es lo mismo que hace antes cualquier
 * operación de clases: vencer los lugares ofrecidos que ya pasaron de su hora (y ofrecérselos a quien sigue). Si no, saldrían hasta guardar, ya con el dinero.
 */
export async function revisarCambio(db: Db, e: Equipo, raw: CambioPorRevisar, now: Date): Promise<void> {
  puede(e, 'caja.anular');
  const input = parseInput(entradaRevisar, raw);
  const vista = await puedeCambiarla(db, e, input.saleId, now);
  await conComoQuedo(db, e, input.saleId, now, async () => {
    noEnLinea(vista);
    const antes = await paqueteDeVenta(db, input.saleId);
    if (!antes) throw new UserFacingError(NO_VENTA);
    for (const { classId } of (await leerLoReservado(db, antes, now)).esperas) await settleDueOffers(db, classId, now);
    await enUnaLectura(db, async (tx) => {
      const [dinero, paquete] = [await leerDineroDeVenta(tx, input.saleId), await paqueteDeVenta(tx, input.saleId)];
      if (!dinero || !paquete) throw new UserFacingError(NO_VENTA);
      const v: VentaBloqueada = { dinero, paquete, reservado: await leerLoReservado(tx, paquete, now), clases: new Map(), rules: await getBookingRules(tx) };
      await revisarCambioTx(tx, e, v, input, vista.venta.cortesia, now);
    });
  });
}

const nombreDe = async (tx: Tx, studentId: string) => {
  const [s] = await tx.select({ name: student.name, lastName: student.lastName }).from(student).where(eq(student.id, studentId));
  return `${s.name} ${s.lastName}`.trim();
};

/** El cambio, con todo ya bloqueado (`enVentaBloqueada`). El folio es el último candado (D15). */
async function cambiarEnTx(tx: Tx, e: Equipo, v: VentaBloqueada, input: Entrada, cortesia: boolean, now: Date): Promise<void> {
  const actor = puede(e, 'caja.anular');
  // Como al vender: si el paquete se está eliminando, se espera, en vez de chocar con la llave al insertar el renglón.
  await tx.select({ id: packageType.id }).from(packageType).where(eq(packageType.key, input.typeKey)).for('key share');
  const { otra, typeId, da, disponibleCents } = await revisarCambioTx(tx, e, v, input, cortesia, now);
  const { total } = da;
  if (sumaDe(input.pagos) !== total - disponibleCents) throw new UserFacingError(PAGOS_NO_SUMAN);

  const [antes, quien] = [await nombreDe(tx, v.paquete.studentId), await nombreDe(tx, input.studentId)];
  const que = loQueSeLleva(da);
  // Al pasarla, el paquete de la de antes se anula ya: su muestra deja de contar y puede ir a otra cuenta con su celular.
  const quitado = otra ? await cancelarLoReservadoTx(tx, actor, v, now) : null;
  if (otra) await anularPaqueteTx(tx, actor, { packageId: v.paquete.id, motivo: `Se pasó a ${quien}`.slice(0, 140) }, now);

  const precio = { discountCents: da.lista - total, totalCents: total, cortesia };
  await tx.insert(sale).values({ id: input.ventaId, studentId: input.studentId, channel: 'caja', status: 'pagada', listTotalCents: da.lista, ...precio, expiresAt: null, createdBy: e.id, createdAt: now, paidAt: now });
  const [linea] = await tx
    .insert(saleLine)
    .values({ saleId: input.ventaId, position: 1, kind: 'paquete', packageTypeId: typeId, name: da.name, classes: da.classes, validityDays: da.validityDays, isTrial: da.isTrial, listPriceCents: da.lista, ...precio })
    .returning({ id: saleLine.id });
  const pasado = await traspasarTx(tx, e, v.dinero, input.ventaId, now);
  if (pasado !== disponibleCents) throw new Error(`cambiarVenta: de la venta ${input.saleId} pasan ${pasado} centavos y había ${disponibleCents}.`);
  await cobrarEnCajaTx(tx, e, { saleId: input.ventaId, lineas: input.pagos, correctionId: null }, now);

  const copia: CopiaPaquete = { typeId, name: da.name, classes: da.classes, validityDays: da.validityDays, isTrial: da.isTrial };
  const { id: packageId } = otra
    ? await darPaqueteTx(tx, actor, { studentId: input.studentId, copia, origin: 'venta' }, now).catch((err: unknown) => {
        throw err instanceof MuestraOtraCuentaError ? otraCuentaPara(e, err.otra.nombre) : err;
      })
    : await darEnSuLugarTx(tx, actor, { viejo: v.paquete, copia, reservado: v.reservado }, now);
  await tx.update(saleLine).set({ packageId }).where(eq(saleLine.id, linea.id));
  if (!otra) {
    await pasarLoReservadoTx(tx, actor, { reservado: v.reservado, viejo: v.paquete, nuevo: { id: packageId, classes: da.classes } }, now);
    await anularPaqueteTx(tx, actor, { packageId: v.paquete.id, motivo: `Se cambió por ${que}`.slice(0, 140) }, now);
  }
  if (quitado) await soltarLugaresTx(tx, v, quitado, now);
  // S8, avisos al pasarla: aquí van el de lo que se le canceló (`quitado`) y, siempre que `otra`, el de las clases que pierde
  // `v.paquete.studentId` (su paquete ya está anulado: se puede contar lo que le queda).

  // La vieja apunta a la nueva en el mismo UPDATE que la anula (spec §3.1; lo revisa la base al cerrar).
  await tx.update(sale).set({ status: 'anulada', voidedAt: now, voidedBy: e.id, voidKind: 'rehecha', replacedBy: input.ventaId }).where(eq(sale.id, input.saleId));
  const viejo = await reciboVigente(tx, { saleId: input.saleId });
  if (total > 0 && !viejo) throw new Error(`cambiarVenta: la venta ${input.saleId} se cobró y no tiene recibo.`);
  const nuevo = viejo && total > 0 ? await sustituirReciboPagoTx(tx, { viejoId: viejo.receiptId, saleId: input.ventaId }, now) : null;
  if (viejo && !nuevo) await cancelarReciboTx(tx, viejo.receiptId);
  const [queda, tiene] = [(await dineroDeVenta(tx, input.saleId)).disponibleCents, (await dineroDeVenta(tx, input.ventaId)).disponibleCents];
  if (queda !== 0 || tiene !== total) throw new Error(`cambiarVenta: quedaron ${queda} centavos en la vieja y ${tiene} de ${total} en la nueva.`);

  // Solo cambió el paquete: no le sale hoja ni aviso (D17).
  if (!otra) {
    const vista = { saleId: input.ventaId, studentId: input.studentId, seenAt: now };
    if (cortesia) await tx.insert(cortesiaVista).values(vista);
    else await tx.insert(ventaVista).values(vista);
  }
  // S8, aviso de la venta nueva: aquí, si `otra`, el de `input.ventaId` a `input.studentId`, también si es cortesía.

  const folios = viejo && nuevo ? ` (${viejo.folio}, ahora ${nuevo.folio})` : '';
  // El dinero, al final: «Lo último» del Inicio lo corta (`sinElCobro`).
  const cobro = input.pagos.length > 0 ? ` · ${enPalabras(input.pagos)}` : '';
  const suya = { actorId: e.id, action: 'caja.cambiar', entity: 'alumna' };
  await logAudit(tx, { ...suya, entityId: v.paquete.studentId, summary: otra ? `Pasó la compra de ${antes} a ${quien}${folios}${cobro}` : `Le cambió el paquete a ${quien}: ahora ${que}${folios}${cobro}` });
  if (otra) await logAudit(tx, { ...suya, entityId: input.studentId, summary: `Le dio a ${quien} la compra de ${antes}: ${que}${folios}` });
}

/**
 * Cambia el paquete, la alumna o los dos (spec §11.2, «Rehacer»; D10 a D12): nace una venta nueva con el dinero de la vieja y,
 * si cuesta más, la diferencia cobrada hoy en caja. Pasarla con el mismo paquete la copia como se vendió, sin mirar lo que cuesta
 * hoy. La vieja queda `rehecha`. Con la misma alumna, sus reservas pasan al paquete nuevo; con otra, se le cancelan. Devuelve la
 * venta nueva; el mismo envío repetido, también, sin volver a cobrar (D14).
 */
export async function cambiarVenta(db: Db, e: Equipo, raw: CambioDeVenta, now: Date): Promise<VentaAbierta> {
  puede(e, 'caja.anular');
  const input = parseInput(entrada, raw);
  // La repetición, antes que ver la venta (D14): ya se guardó, y lo guardó esta persona.
  if (await yaCambiada(db, e, input)) return comoQuedo(db, e, input.ventaId, now);
  // Todo permiso que pueda faltar se revisa aquí, antes de mover dinero (D16).
  const vista = await puedeCambiarla(db, e, input.saleId, now);
  return conComoQuedo(db, e, input.saleId, now, async () => {
    noEnLinea(vista);
    try {
      await revisarVentaId(db, input);
      const [visto] = await db.select({ isTrial: packageType.isTrial }).from(packageType).where(eq(packageType.key, input.typeKey));
      await enVentaBloqueada(db, { saleId: input.saleId, otraAlumna: input.studentId, celularDe: visto?.isTrial ? input.studentId : undefined }, now, (tx, v) => cambiarEnTx(tx, e, v, input, vista.venta.cortesia, now));
    } catch (err) {
      // El mismo envío llegó dos veces a la vez: la segunda esperó los candados y ya la encontró hecha. O el mismo id se guardó a la vez en otra venta.
      const elMismoId = isUniqueViolation(err);
      if (!elMismoId && !(err instanceof CajaError && err.code === 'CAMBIO')) throw err;
      if (!(await yaCambiada(db, e, input))) {
        if (elMismoId) await revisarVentaId(db, input);
        throw err;
      }
    }
    return comoQuedo(db, e, input.ventaId, now);
  });
}
