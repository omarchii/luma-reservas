import type { EventType, MotivoRechazo, Provider } from '@/db/schema';

/**
 * La capa de pagos (spec §6): un conductor por pasarela, todos con esta forma. Las llaves van en variables de entorno,
 * nunca en la base, y cambiar de pasarela es escribir otro conductor. Todo en centavos de peso (MXN).
 * Llamar a la pasarela nunca ocurre a media transacción (spec §2, regla 8): primero se guarda, luego se llama con una
 * clave que impide repetir (el id del pago o del reembolso), luego se anota el resultado.
 */

/** Lo que la pasarela dice del medio de pago. Nunca el número de la tarjeta (spec §2, regla 5). */
export type DetallePago = { marca?: string; ultimos4?: string; cartera?: 'apple_pay' | 'google_pay'; meses?: number };

/**
 * Un intento rechazado de un cobro, con el id que le da la pasarela (Conekta: el del cargo; el simulado: el suyo) y su
 * motivo traducido. Ver `rechazos` en `AvisoNormalizado` y `EstadoCobro`.
 */
export type RechazoDeCobro = { intento: string; codigoFallo: MotivoRechazo };

/**
 * Un aviso de la pasarela, ya traducido (spec §6). `pagoId` y `reembolsoId` son nuestros ids, de los metadatos del cobro.
 * Un aviso que mueve dinero nunca queda como `otro` a secas: si el conductor no lo sabe traducir, lo deja en `otro` con
 * `mueveDinero: true`, y la aplicación lo deja `no_cuadra` y en «Por revisar» (spec §7).
 * `cobradoEn`: la hora del cobro según la pasarela (la que guarda `payment.paid_at` en línea; spec 3b §6.2).
 * `codigoFallo`: en `cobro.rechazado` y `cobro.fallido`, el motivo traducido a uno de los seis (spec 3b §4); el conductor
 * manda a `tecnico` el que no conoce. Lo escribe la aplicación en `payment.failure_code`.
 */
export type AvisoNormalizado = {
  eventoId: string;
  tipo: EventType;
  referencia: string | null;
  pagoId: string | null;
  reembolsoId: string | null;
  montoCents: number | null;
  moneda: string | null;
  detalle: DetallePago | null;
  cobradoEn: Date | null;
  codigoFallo: MotivoRechazo | null;
  mueveDinero: boolean;
  /**
   * El intento rechazado (el cargo de la pasarela) de un `cobro.rechazado` o `cobro.fallido`, si la pasarela lo dice: un
   * rechazo cuenta una vez por pago e intento, lo vea primero el aviso o la consulta (caso 43; `payment_attempt.attempt_ref`).
   * Sin él, el rechazo del aviso se separa solo por su fila de `gateway_event`.
   */
  intento?: string | null;
  /**
   * Todos los intentos rechazados del cobro, del más viejo al más nuevo, cada uno con su id (caso 43; F1, segunda vuelta,
   * hallazgo 3). Solo si la pasarela da la lista entera de intentos y cada rechazado trae su id; si no, no viene y cuenta
   * solo `intento`: no se sabe si hubo otros. Opcional: quien no la lee sigue igual.
   */
  rechazos?: RechazoDeCobro[];
  /**
   * El aviso de un cargo que cobró (Conekta: `charge.paid`), con su id, o null si no lo trae. Va en un `otro` que no mueve
   * dinero: el pago lo aplica el aviso del cobro entero. Solo sirve para ver si ese cobro ya tenía otro cargo cobrado.
   */
  cargoCobrado?: string | null;
};

/**
 * Una consulta guardada (`aplicarConsulta`, E3): su id empieza con `consulta:` y su aviso va en `raw.lumaConsulta`, con
 * `cobradoEn` como texto. Hacen falta las dos: un aviso de la pasarela que traiga esa llave se lee con su conductor.
 * Vive aquí y no en `aviso.ts` para que «Por revisar» la use sin ciclo (`aviso.ts` ya importa `dinero/revisar`).
 */
export function consultaGuardada(eventId: string, raw: unknown): AvisoNormalizado | null {
  if (!eventId.startsWith('consulta:') || !raw || typeof raw !== 'object' || !('lumaConsulta' in raw)) return null;
  const a = (raw as { lumaConsulta: Omit<AvisoNormalizado, 'cobradoEn'> & { cobradoEn: string | null } }).lumaConsulta;
  return { ...a, cobradoEn: a.cobradoEn ? new Date(a.cobradoEn) : null };
}

/** Una devolución que la pasarela dio por hecha: su id allá, su monto (positivo) y cuándo la creó, si lo dice. */
export type DevolucionHecha = { id: string; montoCents: number; creadaEn: Date | null };

/**
 * Lo que la pasarela dice de un cobro al consultarlo: para confirmar un aviso (I9) o por si un aviso se perdió.
 * `en_proceso`: la pasarela aún no decide (una verificación del banco, un SPEI en camino); el reloj espera (spec 3b §6.6).
 */
export type EstadoCobro = {
  estado: 'pendiente' | 'en_proceso' | 'pagado' | 'fallido' | 'vencido' | 'no_existe';
  referencia: string | null;
  montoCents: number | null;
  moneda: string | null;
  detalle: DetallePago | null;
  cobradoEn: Date | null;
  codigoFallo: MotivoRechazo | null;
  /** El intento rechazado que trae `codigoFallo`, si la pasarela lo dice (el mismo que el de su aviso; caso 43). */
  intento?: string | null;
  /** Todos los intentos rechazados del cobro, como en `AvisoNormalizado.rechazos`: solo con la lista entera y sus ids. */
  rechazos?: RechazoDeCobro[];
  /**
   * Lo que la pasarela dice que ya devolvió de este cobro, por donde haya sido (también desde su panel). Solo con el cobro
   * `pagado`. Ausente: la pasarela no lo dice, o no se puede saber (un contracargo, una lista que no viene entera): nunca se
   * lee como cero. `pendiente`: hay una devolución que la pasarela dice que sigue en camino; no se sabe si `devueltoCents` la
   * cuenta. `desconocida` (solo si la hay): una con un estado que no se sabe qué quiere decir; puede venir con otra pendiente.
   * `partes`: las que sí dio por hechas, una por una (sin pendientes ni desconocidas, suman `devueltoCents`).
   */
  devolucion?: { devueltoCents: number; pendiente: boolean; desconocida?: true; partes: DevolucionHecha[] };
  /**
   * El cobro sí pasó (`pagado`), pero la pasarela dice que ese dinero ya salió o puede haber salido del estudio: una
   * devolución de todo o de una parte (hecha, en camino o con un estado que no se conoce) o un contracargo. Con él no se
   * entrega nada: va a «Por revisar» (`cobroPagadoTx`). Aparte de `devolucion`, que calla cuando algo no cuadra: esta no
   * dice cuánto, solo que no se puede contar con el cobro entero. Ausente: la pasarela no dice nada de eso.
   */
  yaSalio?: true;
  /**
   * Los cargos de este cobro que sí cobraron, con el id de cada uno (null si no lo trae), en cualquier `estado`. Más de uno es
   * dinero de más: a «Por revisar» (`conVariosCargos`, aplicar.ts). Solo si hay alguno.
   */
  cargosCobrados?: (string | null)[];
};

export type EstadoReembolso = { estado: 'pendiente' | 'hecho' | 'fallido' | 'no_existe'; referencia: string | null; codigoFallo: string | null };

/**
 * Los dominios que carga la pieza de la pasarela, por directiva de la CSP (spec 3b §11.4): `script-src`, `frame-src`,
 * `connect-src`, `img-src` y `form-action`. La CSP de `/compra/*` abre solo estos (N4); el resto de la app no cambia.
 */
export type OrigenesPasarela = { script: string[]; frame: string[]; connect: string[]; img: string[]; form: string[] };
/** Las cinco vacías, en listas nuevas cada vez (quien las recibe puede cambiarlas sin tocar las de otro). */
export const sinOrigenes = (): OrigenesPasarela => ({ script: [], frame: [], connect: [], img: [], form: [] });

/**
 * Lo que la pasarela sabe hacer: los ajustes solo ofrecen eso (spec §6). `ventanaClaveHoras`: cuánto vale la clave que
 * impide repetir (Stripe: 24). Pasado ese tiempo, antes de pedir otra vez se busca por nuestro id (I10).
 * De la spec 3b (§15, fila 5): `reintentoMismoCobro`, si tras un rechazo se reintenta en el mismo cobro (entonces
 * reintentar no crea otro pago); `origenes`, los dominios que carga su pieza (la CSP de `/compra/*` los abre); `modo`,
 * si sus llaves son de prueba o reales.
 */
export type Capacidades = {
  embebido: boolean;
  applePay: boolean;
  googlePay: boolean;
  meses: boolean;
  spei: boolean;
  link: boolean;
  huellaTarjeta: boolean;
  reembolsoParcial: boolean;
  ventanaClaveHoras: number;
  reintentoMismoCobro: boolean;
  origenes: OrigenesPasarela;
  modo: 'prueba' | 'real';
};

/**
 * `pagoId` es la clave que impide cobrar dos veces y va también en los metadatos del cobro. `volverA`: la dirección de
 * la compra, a donde la pasarela la regresa (spec 3b §15, fila 4).
 */
export type PedidoCobro = {
  pagoId: string;
  montoCents: number;
  /** `telefono`: el celular de la alumna en E.164 («+529981115530»); null si no lo tiene (pregunta 8 del plan del 3b). */
  alumna: { id: string; nombre: string; correo: string | null; telefono: string | null } | null;
  descripcion: string;
  vence: Date;
  forma: 'tarjeta' | 'spei';
  volverA: string;
};

/** La referencia del cobro y lo que necesita la pantalla: los datos de la pieza embebida o a dónde mandarla. */
export type CobroCreado = { referencia: string; pantalla: { tipo: 'embebido'; datos: Record<string, unknown> } | { tipo: 'redirigir'; url: string } };

/** Lo que necesita la pantalla para cobrar: los datos de la pieza embebida o a dónde mandarla. */
export type PantallaCobro = CobroCreado['pantalla'];

export interface Conductor {
  proveedor: Provider;
  capacidades(): Capacidades;
  crearCobro(p: PedidoCobro): Promise<CobroCreado>;
  /**
   * La pieza de un cobro que ya existe, por su referencia (decisión 5 del plan del 3b): la página de la compra se carga
   * entera (por la CSP) y la pieza no se guarda en la base. `volverA`, la misma que se dio al crearlo (`direccionDeCompra`).
   */
  pantallaDeCobro(referencia: string, volverA: string): Promise<PantallaCobro>;
  /** Por referencia, o por nuestro id del pago (lo busca en los metadatos). */
  consultarCobro(q: { referencia?: string; pagoId?: string }): Promise<EstadoCobro>;
  /** Si se pudo (no todas las pasarelas lo permiten). */
  cancelarCobro(referencia: string): Promise<boolean>;
  /** `reembolsoId` es la clave que impide devolver dos veces y va en los metadatos. */
  reembolsar(p: { referenciaPago: string; montoCents: number; reembolsoId: string }): Promise<EstadoReembolso>;
  consultarReembolso(q: { referencia?: string; reembolsoId?: string }): Promise<EstadoReembolso>;
  /** Revisa la firma y traduce. Con la firma mala lanza FirmaInvalidaError (la ruta responde 400 y nada más). */
  leerAviso(cuerpo: string, encabezados: Headers): AvisoNormalizado;
  /** Traduce un aviso ya guardado (`gateway_event.raw`), sin firma: lo usa el reloj de pagos para volver a aplicarlo. */
  traducirAviso(raw: unknown): AvisoNormalizado;
}

/** La firma del aviso no es válida, o el aviso no se puede leer: la ruta del aviso responde 400 y no guarda nada. */
export class FirmaInvalidaError extends Error {
  constructor(motivo = 'La firma del aviso no es válida') {
    super(motivo);
    this.name = 'FirmaInvalidaError';
  }
}

/**
 * La pasarela contestó con un error. `correo`: lo que esa respuesta dice del correo de la alumna: que no lo acepta, que sí (se quejó
 * de otro dato y no de él) o nada. Nunca lleva el correo.
 */
export class PasarelaContestoError extends Error {
  constructor(
    mensaje: string,
    readonly correo: 'no_aceptado' | 'aceptado' | null = null,
  ) {
    super(mensaje);
    this.name = 'PasarelaContestoError';
  }
}

/** La pasarela no respondió a tiempo (`conTope`). Es una falla pasajera: se reintenta con la misma clave. */
export class PasarelaLentaError extends Error {
  constructor(readonly ms: number) {
    super(`La pasarela no respondió en ${ms} ms`);
    this.name = 'PasarelaLentaError';
  }
}

/**
 * La pasarela no canceló porque el cobro ya tiene un cargo pagado o en curso (Conekta: su consulta previa o el 428 de
 * cancelorder). No es una falla: el pago sigue «en proceso» y `cancelarCobroDe` lo anota así (pregunta 7 del plan del 3b).
 */
export class CobroEnProcesoError extends Error {
  constructor(readonly referencia: string) {
    super(`El cobro ${referencia} tiene un cargo pagado o en curso: no se canceló`);
    this.name = 'CobroEnProcesoError';
  }
}
