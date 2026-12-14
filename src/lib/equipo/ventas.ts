import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx, Tx } from '@/db';
import { PAY_METHODS, booking, packageSale, packageSalePayment, packageType, reformer, student, studentPackage, type PayMethod } from '@/db/schema';
// (packageType y student también se leen en `ventaHecha`, para comparar el paquete y el correo.)
import { formatMXN } from '@/lib/alumna/precios';
import { logAudit } from '@/lib/audit';
import { inBookingTx } from '@/lib/booking/core';
import { MUESTRA_YA_USADA, MuestraOtraCuentaError, muestraOtraCuenta } from '@/lib/booking/muestra';
import { grantPackageTx } from '@/lib/booking/packages';
import { ConLoGuardadoError, UserFacingError } from '@/lib/errors';
import { isStudentId, isUuid } from '@/lib/validation';
import { puede, type Equipo } from './acceso';
import { NO_ALUMNA, crearAlumnaEnTx, type DatosAlumna } from './alumna-datos';

/*
 * «Vender paquete» y el paso «¿Cómo paga?» (D-38). El equipo cobra por fuera, como siempre; aquí queda anotado quién
 * vendió, cuánto, a qué precio de lista y cómo (`package_sale` y sus líneas en `package_sale_payment`). Se puede pagar con
 * varias formas a la vez, una línea por forma, y la suma tiene que ser el precio (decidido por el usuario el 2026-12-07,
 * pregunta 6). El precio lo pone el servidor; la pantalla manda el que enseñó (`precioVisto`) para no anotar otro.
 * Cortesía: solo con su permiso, a $0 y sin pagos. La pantalla manda `ventaId`: la misma venta dos veces devuelve la
 * primera (C3). Recibo, corte del día, devolver dinero y deshacer una venta: 3c (decisión 6).
 */

/** Cómo lo dice un renglón: «$2,100 en efectivo». */
export const FORMA_TEXTO: Record<PayMethod, string> = { efectivo: 'en efectivo', tarjeta: 'con tarjeta', transferencia: 'por transferencia' };

const unPago = z.object({ method: z.enum(PAY_METHODS, { error: 'Elige cómo paga.' }), amountCents: z.number().int().positive().max(10_000_000) });
export const pagoSchema = z.discriminatedUnion('cortesia', [
  z.object({
    cortesia: z.literal(false),
    precioVisto: z.number().int().min(0).max(10_000_000),
    pagos: z
      .array(unPago)
      .min(1, 'Elige cómo paga.')
      .max(PAY_METHODS.length)
      .refine((ps) => new Set(ps.map((p) => p.method)).size === ps.length, 'Cada forma de pago va una sola vez.'),
  }),
  z.object({ cortesia: z.literal(true) }),
]);
export type Pago = z.output<typeof pagoSchema>;
/** Lo que la hoja enseñó del paquete (`paquetesParaVender` de la ficha ya lo trae). Obligatorio desde el plan de Ajustes (C4, duda 5): las cuatro hojas de venta lo mandan. */
const vioSchema = z.object({ clases: z.number().int().min(1).max(200).nullable(), vigenciaDias: z.number().int().min(1).max(365) });
export const paqueteSchema = z.object({
  ventaId: z.guid(),
  // Sin el carácter nulo, como `texto` de `sesion.ts` (no se importa de ahí: trae la sesión de Next): Postgres no lo
  // acepta y saldría «Algo salió mal» en vez de «Revisa los datos.».
  typeKey: z.string().min(1).max(40).refine((v) => !v.includes('\u0000')),
  vio: vioSchema,
  pago: pagoSchema,
});
export type PaqueteAVender = z.output<typeof paqueteSchema>;

export const PRECIO_CAMBIO = 'El precio de ese paquete cambió. Revísalo antes de cobrar.';
/** Las clases o la vigencia que enseñó la hoja ya no son las del paquete (Ajustes › Paquetes las cambió mientras se vendía). */
export const PAQUETE_CAMBIO = 'Ese paquete cambió. Revísalo antes de seguir.';
export const PAGOS_NO_SUMAN = 'Los pagos no suman el precio del paquete.';
export const PAGOS_REPETIDOS = 'Cada forma de pago va una sola vez.';
/**
 * El mismo `ventaId` llegó con otra venta (otra alumna, otro paquete u otros pagos): no se guarda otra. Si es de la misma
 * alumna (la hoja cambió la forma de pago tras una respuesta perdida), trae con qué forma quedó la primera (`VentaGuardada`,
 * caso 15 del dinero); de otra alumna, nada de la otra.
 */
export const VENTA_REPETIDA = 'No pudimos guardar esta venta. Vuelve a abrir «Vender paquete».';
/** Lo que se enseña de la venta que ya había quedado (caso 15), solo si es el mismo paquete: la forma de pago y el total. */
export type VentaGuardada = {
  cortesia: boolean;
  totalCents: number;
  pagos: { method: PayMethod; amountCents: number }[];
  /** Con una llegada: el lugar en que quedó (la boleta de «Llegó sin reserva» lo dice). */
  lugar?: number;
};

/** Lo que se lleva, como lo dicen la bitácora y «Lo que ha pasado»: «12 clases»; si no cuenta clases o es la muestra, su nombre. */
export const loQueSeLleva = (p: { name: string; classes: number | null; isTrial?: boolean }) =>
  p.classes !== null && !p.isTrial ? `${p.classes} ${p.classes === 1 ? 'clase' : 'clases'}` : p.name;

const yLista = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`);
type LineaDePago = { method: PayMethod; amountCents: number };
/** «$2,100 en efectivo» o, con varias formas, «$2,100: $1,000 en efectivo y $1,100 con tarjeta». */
export const comoPago = (totalCents: number, pagos: LineaDePago[]) =>
  pagos.length === 1
    ? `${formatMXN(totalCents)} ${FORMA_TEXTO[pagos[0].method]}`
    : `${formatMXN(totalCents)}: ${yLista(pagos.map((p) => `${formatMXN(p.amountCents)} ${FORMA_TEXTO[p.method]}`))}`;

/**
 * La bitácora de una venta (`venderPaquete`) sin el cobro: «Le vendió 12 clases a Ana · $2,100 en efectivo» → «Le vendió
 * 12 clases a Ana». Lo usa «Lo último» del Inicio, donde no entra el dinero. `comoPago` siempre empieza con `formatMXN`
 * («$…»), así que se corta en el último « · $»; una cortesía, o un paquete con « · » en su nombre, quedan como están.
 */
export function sinElCobro(summary: string): string {
  const corte = summary.lastIndexOf(' · $');
  return corte === -1 ? summary : summary.slice(0, corte);
}

export type Venta = {
  ventaId: string; studentId: string; packageId: string; name: string; classes: number | null;
  totalCents: number; cortesia: boolean; pagos: LineaDePago[];
};

/**
 * Lo que se espera de la venta repetida: la alumna (o, en un alta, el correo), el paquete y cómo paga. Con `classId`
 * («Llegó sin reserva»), además, que la venta se guardó junto con una reserva en esa clase (revisión de la tarea 6).
 */
export type VentaEsperada = { alumna: { studentId: string } | { email: string }; typeKey: string; pago: Pago; classId?: string };
const clavePagos = (ps: LineaDePago[]) => ps.map((p) => `${p.method}:${p.amountCents}`).sort().join(',');

/**
 * La venta ya guardada con ese id (doble clic, o la respuesta se perdió), o null. Solo se devuelve si es la misma venta:
 * la misma alumna (o el mismo correo, si fue un alta), el mismo paquete, la misma cortesía y los mismos pagos (forma y
 * monto). Si no, `VENTA_REPETIDA`, sin nada de la otra (revisión en xhigh, 2).
 */
export async function ventaHecha(db: DbOrTx, ventaId: string, esperada: VentaEsperada): Promise<Venta | null> {
  const [v] = await db
    .select({ s: packageSale, name: studentPackage.name, classes: studentPackage.classes, typeKey: packageType.key, email: student.email })
    .from(packageSale)
    .innerJoin(studentPackage, eq(studentPackage.id, packageSale.packageId))
    .innerJoin(packageType, eq(packageType.id, studentPackage.typeId))
    .innerJoin(student, eq(student.id, packageSale.studentId))
    .where(eq(packageSale.id, ventaId));
  if (!v) return null;
  const pagos = await db
    .select({ method: packageSalePayment.method, amountCents: packageSalePayment.amountCents })
    .from(packageSalePayment)
    .where(eq(packageSalePayment.saleId, ventaId))
    .orderBy(asc(packageSalePayment.method));
  const mismaAlumna = 'studentId' in esperada.alumna ? v.s.studentId === esperada.alumna.studentId : v.email === esperada.alumna.email.trim().toLowerCase();
  const misma =
    mismaAlumna &&
    v.typeKey === esperada.typeKey &&
    v.s.cortesia === esperada.pago.cortesia &&
    clavePagos(pagos) === clavePagos(esperada.pago.cortesia ? [] : esperada.pago.pagos);
  if (!mismaAlumna) throw new UserFacingError(VENTA_REPETIDA);
  let lugar: number | undefined;
  if (esperada.classId !== undefined) {
    // La reserva de esa llegada: en esa clase, de esa alumna y guardada en la misma transacción que la venta (misma hora
    // del servicio). Cualquier estado: si después se canceló, sigue siendo la misma llegada.
    const [b] = await db
      .select({ id: booking.id, n: reformer.number })
      .from(booking)
      .leftJoin(reformer, eq(reformer.id, booking.reformerId))
      .where(and(eq(booking.classId, esperada.classId), eq(booking.studentId, v.s.studentId), eq(booking.createdAt, v.s.createdAt)));
    if (!b) throw new UserFacingError(VENTA_REPETIDA);
    lugar = b.n ?? undefined;
  }
  // La misma alumna y el mismo paquete con otra forma de pago: no se guarda otra (ni se cambia la forma), y se dice cómo quedó.
  // Con otro paquete, nada de la primera.
  if (!misma && v.typeKey !== esperada.typeKey) throw new UserFacingError(VENTA_REPETIDA);
  if (!misma) {
    const guardada: VentaGuardada = { cortesia: v.s.cortesia, totalCents: v.s.totalCents, pagos, ...(lugar !== undefined ? { lugar } : {}) };
    throw new ConLoGuardadoError(VENTA_REPETIDA, guardada);
  }
  return { ventaId, studentId: v.s.studentId, packageId: v.s.packageId, name: v.name, classes: v.classes, totalCents: v.s.totalCents, cortesia: v.s.cortesia, pagos };
}

/**
 * Vende dentro de una transacción ya abierta (alta con paquete, «Llegó sin reserva»). **Bloquea a la alumna** (en
 * `grantPackageTx`): quien la use junto con una clase tiene que bloquear la clase antes, para no invertir el orden de los
 * candados (clase, luego alumna). No revisa `ventaId` repetido: lo hacen las funciones de afuera, antes y después de la
 * transacción; si dos llegan a la vez, la segunda choca con la llave de `package_sale` y se deshace entera.
 */
export async function venderEnTx(tx: Tx, e: Equipo, input: { studentId: string } & PaqueteAVender, now: Date): Promise<Venta> {
  const pago = input.pago;
  const actor = puede(e, pago.cortesia ? 'paquetes.cortesia' : 'paquetes.vender');
  if (!isUuid(input.ventaId)) throw new UserFacingError('Revisa los datos.');
  const [type] = await tx.select().from(packageType).where(eq(packageType.key, input.typeKey));
  if (!type || !type.visible) throw new UserFacingError('Ese paquete ya no se vende.');
  // Lo que enseñó la hoja (venta o cortesía): si sus clases o su vigencia ya no son esas, no se da otra cosa (P3-I1).
  if (input.vio.clases !== type.classes || input.vio.vigenciaDias !== type.validityDays) throw new UserFacingError(PAQUETE_CAMBIO);
  // En el orden de `PAY_METHODS` (el mismo de `ventaHecha`): la venta repetida se devuelve igual que la primera.
  const pagos: LineaDePago[] = pago.cortesia
    ? []
    : pago.pagos.map((p) => ({ method: p.method, amountCents: p.amountCents })).sort((a, b) => PAY_METHODS.indexOf(a.method) - PAY_METHODS.indexOf(b.method));
  if (!pago.cortesia) {
    if (pago.precioVisto !== type.priceCents) throw new UserFacingError(PRECIO_CAMBIO);
    // El esquema ya lo revisa; el servicio también, por si lo llaman sin pasar por él.
    if (pagos.length === 0 || pagos.length > PAY_METHODS.length || new Set(pagos.map((p) => p.method)).size !== pagos.length) throw new UserFacingError(PAGOS_REPETIDOS);
    if (pagos.some((p) => !Number.isInteger(p.amountCents) || p.amountCents <= 0)) throw new UserFacingError(PAGOS_NO_SUMAN);
    if (pagos.reduce((s, p) => s + p.amountCents, 0) !== type.priceCents) throw new UserFacingError(PAGOS_NO_SUMAN);
  }
  const pkg = await grantPackageTx(tx, actor, { studentId: input.studentId, typeKey: input.typeKey }, now).catch((err: unknown) => {
    // Con qué cuenta la tomó, solo a quien tiene «Ver las alumnas» (la misma regla que `conOtraCuenta`, para-vender.ts; el
    // usuario, 2026-12-09); a quien solo vende o da de alta, el texto que no nombra a nadie. Nunca sale el error propio.
    if (!(err instanceof MuestraOtraCuentaError)) throw err;
    throw new UserFacingError(e.permissions.has('alumnas.ver') ? muestraOtraCuenta(err.otra.nombre) : MUESTRA_YA_USADA);
  });
  // `grantPackageTx` vuelve a leer el paquete ya con la alumna bloqueada: si entre las dos lecturas cambió su precio o se
  // ocultó, no se cobra distinto de lo que se revisó; la transacción entera se deshace.
  if (!pkg.visible) throw new UserFacingError('Ese paquete ya no se vende.');
  if (pkg.priceCents !== type.priceCents) throw new UserFacingError(PRECIO_CAMBIO);
  // Lo mismo con las clases y la vigencia: si cambiaron entre las dos lecturas, se deshace todo (P3-I1).
  if (pkg.classes !== type.classes || pkg.validityDays !== type.validityDays) throw new UserFacingError(PAQUETE_CAMBIO);
  const totalCents = pago.cortesia ? 0 : type.priceCents;
  await tx.insert(packageSale).values({
    id: input.ventaId, packageId: pkg.id, studentId: input.studentId, totalCents, listPriceCents: type.priceCents,
    cortesia: pago.cortesia, soldBy: e.id, createdAt: now,
  });
  if (pagos.length > 0) await tx.insert(packageSalePayment).values(pagos.map((p) => ({ saleId: input.ventaId, ...p, createdAt: now })));
  const [s] = await tx.select({ name: student.name, lastName: student.lastName }).from(student).where(eq(student.id, input.studentId));
  const quien = `${s.name} ${s.lastName}`.trim();
  const que = loQueSeLleva(pkg);
  await logAudit(tx, {
    actorId: e.id, action: 'alumna.vender', entity: 'alumna', entityId: input.studentId,
    summary: pago.cortesia ? `Le dio ${que} de cortesía a ${quien}` : `Le vendió ${que} a ${quien} · ${comoPago(totalCents, pagos)}`,
  });
  return { ventaId: input.ventaId, studentId: input.studentId, packageId: pkg.id, name: pkg.name, classes: pkg.classes, totalCents, cortesia: pago.cortesia, pagos };
}

/**
 * Corre `hacer` y, si el `ventaId` ya estaba guardado (antes, o porque la otra llegó a la vez y ganó), devuelve esa venta,
 * solo si es la misma (`esperada`; si no, `VENTA_REPETIDA`). La usan las tres entradas que venden: vender, alta con
 * paquete y «Llegó sin reserva».
 */
export async function unaSolaVez<T>(db: Db, ventaId: string, esperada: VentaEsperada, ya: (v: Venta) => Promise<T> | T, hacer: () => Promise<T>): Promise<T> {
  if (!isUuid(ventaId)) throw new UserFacingError('Revisa los datos.');
  const previa = await ventaHecha(db, ventaId, esperada);
  if (previa) return ya(previa);
  try {
    return await hacer();
  } catch (err) {
    const otra = await ventaHecha(db, ventaId, esperada);
    if (otra) return ya(otra);
    throw err;
  }
}

export async function venderPaquete(db: Db, e: Equipo, input: { studentId: string } & PaqueteAVender, now: Date): Promise<Venta> {
  puede(e, input.pago.cortesia ? 'paquetes.cortesia' : 'paquetes.vender');
  if (!isStudentId(input.studentId)) throw new UserFacingError(NO_ALUMNA);
  const esperada = { alumna: { studentId: input.studentId }, typeKey: input.typeKey, pago: input.pago };
  return unaSolaVez(db, input.ventaId, esperada, (v) => v, () =>
    inBookingTx(db, async (tx) => {
      try {
        return await venderEnTx(tx, e, input, now);
      } catch (err) {
        // `lockStudent` le habla a la alumna («No encontramos tu cuenta.»).
        if (err instanceof UserFacingError && err.message === 'No encontramos tu cuenta.') throw new UserFacingError(NO_ALUMNA);
        throw err;
      }
    }),
  );
}

/** «Alumna nueva» con «con qué empieza» y «cómo paga» (D-38, 4): todo al último botón, en una transacción. */
export async function darDeAltaConPaquete(db: Db, e: Equipo, input: { datos: DatosAlumna; paquete: PaqueteAVender }, now: Date): Promise<Venta> {
  puede(e, 'alumnas.alta');
  // También el permiso de vender, antes de buscar la venta: sin él, el mismo envío no devuelve la que ya existe.
  puede(e, input.paquete.pago.cortesia ? 'paquetes.cortesia' : 'paquetes.vender');
  // Si el mismo envío llega dos veces, la segunda devuelve la venta (y la alumna) de la primera, sin «Ese correo ya es de otra alumna.».
  // Una alta todavía no tiene id: se compara el correo.
  const esperada = { alumna: { email: input.datos.email }, typeKey: input.paquete.typeKey, pago: input.paquete.pago };
  return unaSolaVez(db, input.paquete.ventaId, esperada, (v) => v, () =>
    inBookingTx(db, async (tx) => {
      const studentId = await crearAlumnaEnTx(tx, e, input.datos, now);
      return venderEnTx(tx, e, { studentId, ...input.paquete }, now);
    }),
  );
}
