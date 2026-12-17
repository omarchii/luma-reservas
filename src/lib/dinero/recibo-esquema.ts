import { z } from 'zod';
import { isRealDate } from '@/lib/booking/time';
import { MODOS_IVA, ivaDe } from './iva';

/*
 * Lo que dijo un recibo (`receipt.snapshot`, spec del dinero §10, M11), versión 1. Se guarda al emitirlo y siempre se lee
 * con este esquema: se ve igual aunque cambien los ajustes o los precios. Los recibos copiados del 2 los arma la migración
 * en SQL (A3) y su prueba los lee con este mismo esquema. Una versión nueva lleva `v: 2` y su propio esquema; esta no cambia.
 */

/** Las formas que puede decir un recibo: las de un pago (`PAYMENT_METHODS`) y `pasarela`, la de una devolución a la tarjeta. */
export const FORMAS_RECIBO = ['efectivo', 'terminal', 'transferencia', 'en_linea', 'spei', 'traspaso', 'pasarela'] as const;
export type FormaRecibo = (typeof FORMAS_RECIBO)[number];
/** Las de una devolución (`REFUND_METHODS`). */
export const FORMAS_DEVOLUCION = ['efectivo', 'terminal', 'transferencia', 'pasarela'] as const satisfies readonly FormaRecibo[];

const centavos = z.number().int().min(0);

const renglonSchema = z
  .object({ nombre: z.string().min(1), listaCents: centavos, descuentoCents: centavos, totalCents: centavos, cortesia: z.boolean() })
  .refine((r) => r.descuentoCents <= r.listaCents && r.totalCents === r.listaCents - r.descuentoCents, 'El total del renglón es la lista menos el descuento.')
  .refine((r) => !r.cortesia || (r.descuentoCents === r.listaCents && r.totalCents === 0), 'Un renglón de cortesía va en $0, con su precio de lista de descuento.');

/** Una forma con su monto. De la tarjeta, solo marca, últimos 4, cartera y meses (regla 5: nunca el número). */
const pagoSchema = z.object({
  forma: z.enum(FORMAS_RECIBO),
  montoCents: z.number().int().positive(),
  marca: z.string().min(1).nullable(),
  ultimos4: z.string().regex(/^\d{4}$/).nullable(),
  cartera: z.enum(['apple_pay', 'google_pay']).nullable(),
  meses: z.number().int().min(1).nullable(),
});

const ivaSchema = z.object({
  modo: z.enum(MODOS_IVA),
  tasa: z.number().int().min(0).max(100),
  baseCents: centavos.nullable(),
  ivaCents: centavos.nullable(),
});

const comun = {
  v: z.literal(1),
  folio: z.string().min(1),
  /** El día de Cancún (regla 6). */
  fecha: z.string().refine(isRealDate, 'La fecha va como AAAA-MM-DD.'),
  estudio: z.object({ nombre: z.string().min(1), direccion: z.string(), razonSocial: z.string().min(1).nullable(), rfc: z.string().min(1).nullable() }),
  /** La alumna (nombre y apellido) o quien compró sin cuenta. */
  cliente: z.string().min(1),
  renglones: z.array(renglonSchema).min(1),
  pagos: z.array(pagoSchema).min(1),
  iva: ivaSchema,
  /** Un recibo siempre es de más de $0: la cortesía y una venta de $0 no llevan (spec §10). */
  totalCents: z.number().int().positive(),
};

const suma = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0);

export const reciboSnapshotSchema = z
  .discriminatedUnion('tipo', [
    z.object({ tipo: z.literal('pago'), ...comun }),
    /** `devuelveDe`: el folio del recibo de pago de su venta, o vacío si no tuvo. */
    z.object({ tipo: z.literal('devolucion'), ...comun, devuelveDe: z.string().min(1).nullable() }),
  ])
  .superRefine((r, ctx) => {
    const falla = (message: string, path: string[]) => ctx.addIssue({ code: 'custom', message, path });
    if (suma(r.pagos.map((p) => p.montoCents)) !== r.totalCents) falla('Las formas suman el total.', ['pagos']);
    if (r.tipo === 'pago') {
      if (suma(r.renglones.map((x) => x.totalCents)) !== r.totalCents) falla('Los renglones suman el total.', ['renglones']);
      if (r.pagos.some((p) => p.forma === 'pasarela')) falla('Un pago no va «a la pasarela»: eso es de una devolución.', ['pagos']);
    } else {
      if (r.pagos.length !== 1) falla('Una devolución va con una sola forma.', ['pagos']);
      if (r.pagos.some((p) => !(FORMAS_DEVOLUCION as readonly string[]).includes(p.forma))) falla('Esa forma no es de una devolución.', ['pagos']);
    }
    const { modo, tasa, baseCents, ivaCents } = r.iva;
    if (modo === 'no_mostrar') {
      if (baseCents !== null || ivaCents !== null) falla('Sin mostrar el IVA, la base y el IVA van vacíos.', ['iva']);
    } else if (Number.isSafeInteger(r.totalCents) && r.totalCents > 0 && Number.isSafeInteger(200 * r.totalCents + 400) && Number.isInteger(tasa) && tasa >= 0 && tasa <= 100) {
      // zod sigue hasta aquí aunque el total o la tasa ya fallaron (y ya lo anotó): sin esta guarda, `ivaDe` lanzaría.
      const esperado = ivaDe(r.totalCents, tasa);
      if (baseCents !== esperado.baseCents || ivaCents !== esperado.ivaCents) falla('El IVA es el de su total con su tasa (ivaDe).', ['iva']);
    }
  });

export type ReciboSnapshot = z.output<typeof reciboSnapshotSchema>;
