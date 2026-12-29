import type { GatewayState, MotivoRechazo, PaymentStatus } from '@/db/schema';

/*
 * «La pasarela no aceptó el correo de la alumna» (Parte zk), anotado sin columna nueva: un pago `pendiente`, sin referencia y con
 * `failure_code = 'datos'`. Nadie más deja esa combinación: un rechazo de verdad anota a la vez `gateway_state = 'rechazado'`, y
 * por eso ese estado (y `en_proceso`) no cuenta aquí. Sin referencia no hay cobro que nadie haya visto: la marca no dice nada de
 * dinero, solo por qué no se abrió. Quien le anote su referencia, o cualquier cosa que diga la pasarela de ese cobro, se la quita
 * en el mismo UPDATE (`sinMarcaDeCorreo`, `motivoGuardado`): con referencia y motivo, el pago se leería como rechazado.
 */
export const MARCA_CORREO: MotivoRechazo = 'datos';

type Pago = { status: PaymentStatus; providerRef: string | null; gatewayState: GatewayState | null; failureCode: MotivoRechazo | null };

/** Trae la marca, esté como esté: la venta pudo vencer con el cobro en camino, y al anotarle su referencia también se quita. */
const conMarca = (p: Pago): boolean =>
  p.providerRef === null && p.failureCode === MARCA_CORREO && p.gatewayState !== 'rechazado' && p.gatewayState !== 'en_proceso';

/** La alumna ve el mensaje: la marca, en un pago que todavía espera. */
export const correoNoAceptado = (p: Pago): boolean => p.status === 'pendiente' && conMarca(p);

/** El motivo del último rechazo que ya tenía, sin contar la marca, que no es un rechazo. */
export const motivoGuardado = (p: Pago): MotivoRechazo | null => (conMarca(p) ? null : p.failureCode);

/** Lo que va en el UPDATE para quitar la marca; sin ella, nada. */
export const sinMarcaDeCorreo = (p: Pago): { failureCode?: null } => (conMarca(p) ? { failureCode: null } : {});
