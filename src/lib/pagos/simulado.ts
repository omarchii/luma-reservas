import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { and, desc, eq, inArray, ne, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { EVENT_TYPES, MOTIVOS_RECHAZO, simulatedCharge, type EventType, type MotivoRechazo } from '@/db/schema';
import { appBaseUrl } from '@/lib/email/assets';
import { isUuid } from '@/lib/validation';
import { pagosFromEnv } from './entorno';
import {
  FirmaInvalidaError,
  sinOrigenes,
  type AvisoNormalizado,
  type Capacidades,
  type Conductor,
  type DetallePago,
  type EstadoCobro,
  type EstadoReembolso,
  type PantallaCobro,
  type RechazoDeCobro,
} from './tipos';

/**
 * El conductor simulado (spec §6): una pasarela de mentira para local y las pruebas, que se porta como una de verdad.
 * - Guarda su estado en `simulated_charge` (en producción queda vacía). La misma clave (el id del pago o del reembolso)
 *   da el mismo cobro o reembolso.
 * - Firma sus avisos con HMAC-SHA256 y PAGOS_SIMULADO_LLAVE (vive en el entorno de las pruebas, nunca en el repo) y los
 *   manda por la misma ruta que una pasarela real (`/api/pagos/aviso/simulado`): las pruebas recorren el camino de verdad.
 * - Responde las consultas con su tabla, así que la confirmación de un aviso que crea dinero (I9) también se prueba.
 * - Lo de la spec 3b (§15, fila 6): «en proceso», rechazo con cobro vivo y con cobro muerto con uno de los seis motivos,
 *   confirmación tardía con la hora del cobro anterior y no contestar. Lo que recuerda de eso va en `extra`.
 */

type Env = Record<string, string | undefined>;
type Fila = typeof simulatedCharge.$inferSelect;
/** `{ motivo?, cobradoEn?, mudo? }`, como lo tipó A1 en `simulated_charge.extra`. */
type Extra = Fila['extra'];
type EstadoSimulado = 'pendiente' | 'en_proceso' | 'pagado' | 'fallido' | 'vencido' | 'hecho';
type Forma = 'tarjeta' | 'spei';

export const FIRMA_SIMULADO = 'x-simulado-firma';

export const CAPACIDADES_SIMULADO: Capacidades = {
  embebido: false,
  applePay: false,
  googlePay: false,
  meses: false,
  spei: true,
  link: true,
  huellaTarjeta: false,
  reembolsoParcial: true,
  ventanaClaveHoras: 24,
  reintentoMismoCobro: false,
  origenes: sinOrigenes(),
  modo: 'prueba',
};

/** La página de prueba del simulado (E6) para un cobro, con la dirección de la compra a donde vuelve. */
const paginaDePrueba = (base: string, referencia: string, volverA: string) =>
  `${base}/dev/pasarela/${encodeURIComponent(referencia)}?volver=${encodeURIComponent(volverA)}`;

/**
 * La pieza de prueba dentro de la app (T0 del plan de las pantallas de la compra; el usuario dijo sí el 2026-12-20): solo
 * con PAGOS_SIMULADO_PANTALLA=embebido, que leen las pruebas y local. En producción nunca, ni con PAGOS_SIMULADO_PERMITIR=1:
 * ahí el simulado, si arranca, sigue mandando a su página de prueba (que responde 404).
 */
export function pantallaSimuladaEmbebida(env: Env = process.env): boolean {
  return env.PAGOS_SIMULADO_PANTALLA?.trim() === 'embebido' && env.NODE_ENV !== 'production';
}

/** Lo que guarda en `extra` un cobro que sale a la página de prueba aunque el simulado dé la pieza (`marcarSimuladoRedirigido`). */
const PANTALLA_REDIRIGIDA = 'redirigir';

/**
 * Marca un cobro del simulado para que salga a su página de prueba («Ir a pagar») aunque el simulado dé la pieza: así una
 * sola corrida prueba Pago de las dos formas (la escena de la compra marca las suyas). Solo para las pruebas y local: se
 * funde en `extra` sin pisar lo que el cobro recuerda. El tipo de `extra` no la nombra: se lee con cuidado (`pantallaDe`).
 */
export async function marcarSimuladoRedirigido(db: DbOrTx, referencia: string): Promise<void> {
  await db
    .update(simulatedCharge)
    .set({ extra: sql`coalesce(${simulatedCharge.extra}, '{}'::jsonb) || ${JSON.stringify({ pantalla: PANTALLA_REDIRIGIDA })}::jsonb` })
    .where(and(eq(simulatedCharge.ref, referencia), eq(simulatedCharge.kind, 'cobro')));
}

/** Lo que tarda `consultarCobro` en un cobro mudo (`no_contestar`): más que TOPE_PASARELA_MS, así que conTope lo corta. */
export const ESPERA_MUDO_MS = 11_000;

const MONEDA = 'MXN';
const TARJETA: DetallePago = { marca: 'visa', ultimos4: '4242' };
const RECHAZO_REEMBOLSO = 'reembolso_rechazado';

/** El cuerpo de un aviso del simulado, tal como viaja (JSON). Las pruebas de la ruta del aviso (E3) lo arman a mano. */
export type CuerpoSimulado = {
  id: string;
  tipo: string;
  ref: string | null;
  pagoId: string | null;
  reembolsoId: string | null;
  montoCents: number | null;
  moneda: string | null;
  detalle: DetallePago | null;
  /** La hora del cobro, en ISO (en `cobro.pagado` y `spei.recibido`). */
  cobradoEn?: string | null;
  /** El código propio del simulado al rechazar (en el 3a, uno de los seis); lo traduce `motivoDelSimulado`. */
  motivo?: string | null;
  /** El intento rechazado (`rechazar_intento` y `rechazar`): el mismo que dice su consulta, para contarlo una vez (caso 43). */
  intento?: string | null;
};

/** La firma de un aviso: HMAC-SHA256 del cuerpo crudo con la llave, en hexadecimal. */
export function firmarSimulado(cuerpo: string, llave: string): string {
  return createHmac('sha256', llave).update(cuerpo, 'utf8').digest('hex');
}

function firmaValida(cuerpo: string, firma: string | null, llave: string): boolean {
  if (!firma || !/^[0-9a-f]{64}$/.test(firma)) return false;
  return timingSafeEqual(Buffer.from(firma, 'hex'), Buffer.from(firmarSimulado(cuerpo, llave), 'hex'));
}

const refCobro = (forma: Forma, pagoId: string) => `sim-${forma}-${pagoId}`;
const formaDe = (ref: string): Forma => (ref.startsWith('sim-spei-') ? 'spei' : 'tarjeta');
const texto = (v: unknown) => (typeof v === 'string' && v.length > 0 && v.length <= 200 ? v : null);
const entero = (v: unknown) => (typeof v === 'number' && Number.isSafeInteger(v) ? v : null);

function detalleDe(v: unknown): DetallePago | null {
  if (!v || typeof v !== 'object') return null;
  const d = v as Record<string, unknown>;
  const out: DetallePago = {};
  if (typeof d.marca === 'string' && d.marca.length <= 20) out.marca = d.marca;
  if (typeof d.ultimos4 === 'string' && /^\d{4}$/.test(d.ultimos4)) out.ultimos4 = d.ultimos4;
  if (d.cartera === 'apple_pay' || d.cartera === 'google_pay') out.cartera = d.cartera;
  if (typeof d.meses === 'number' && Number.isSafeInteger(d.meses) && d.meses > 0) out.meses = d.meses;
  return out;
}

/**
 * Traduce el código del simulado a uno de los seis motivos (spec 3b §4). Cada conductor tiene su tabla; la del simulado
 * es la identidad: uno de MOTIVOS_RECHAZO queda igual, y cualquier otro, o ninguno, es `tecnico`.
 */
export function motivoDelSimulado(codigo: unknown): MotivoRechazo {
  return (MOTIVOS_RECHAZO as readonly unknown[]).includes(codigo) ? (codigo as MotivoRechazo) : 'tecnico';
}

/** Los avisos que traen motivo: el intento que no pasó (cobro vivo) y el cobro que ya no sirve. */
const CON_MOTIVO: ReadonlySet<EventType> = new Set<EventType>(['cobro.rechazado', 'cobro.fallido']);

function fecha(v: unknown): Date | null {
  if (typeof v !== 'string') return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Traduce un aviso del simulado ya leído (o guardado en `gateway_event.raw`). Sin `id` no se puede guardar: lanza
 * FirmaInvalidaError (la ruta responde 400). Un tipo que no sabe traducir lo deja en `otro` con `mueveDinero: true`, para
 * que quede `no_cuadra` y en «Por revisar», nunca ignorado (spec §6).
 */
export function traducirAvisoSimulado(raw: unknown): AvisoNormalizado {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const eventoId = texto(r.id);
  if (!eventoId) throw new FirmaInvalidaError('El aviso del simulado no trae su id');
  const tipo = (EVENT_TYPES as readonly string[]).includes(r.tipo as string) ? (r.tipo as EventType) : null;
  if (!tipo) {
    return { eventoId, tipo: 'otro', referencia: null, pagoId: null, reembolsoId: null, montoCents: null, moneda: null, detalle: null, cobradoEn: null, codigoFallo: null, mueveDinero: true };
  }
  return {
    eventoId,
    tipo,
    referencia: texto(r.ref),
    pagoId: isUuid(r.pagoId) ? r.pagoId : null,
    reembolsoId: isUuid(r.reembolsoId) ? r.reembolsoId : null,
    montoCents: entero(r.montoCents),
    moneda: texto(r.moneda),
    detalle: detalleDe(r.detalle),
    cobradoEn: fecha(r.cobradoEn),
    codigoFallo: CON_MOTIVO.has(tipo) ? motivoDelSimulado(r.motivo) : null,
    mueveDinero: tipo !== 'otro',
    ...(CON_MOTIVO.has(tipo) && texto(r.intento) ? { intento: texto(r.intento) } : {}),
  };
}

const SIN_COBRO: EstadoCobro = { estado: 'no_existe', referencia: null, montoCents: null, moneda: null, detalle: null, cobradoEn: null, codigoFallo: null };
const SIN_REEMBOLSO: EstadoReembolso = { estado: 'no_existe', referencia: null, codigoFallo: null };

/**
 * El motivo solo se dice mientras cuenta: el último intento de uno vivo (`pendiente`) o el del cobro que ya no sirve. Con
 * él, su intento (el mismo que mandó su aviso; caso 43).
 */
function estadoCobro(f: Fila): EstadoCobro {
  const estado = f.status as 'pendiente' | 'en_proceso' | 'pagado' | 'fallido' | 'vencido';
  const conMotivo = (estado === 'pendiente' || estado === 'fallido') && f.extra.motivo !== undefined;
  const rechazos = conMotivo ? rechazosGuardados(f.extra) : null;
  return {
    estado,
    referencia: f.ref,
    montoCents: f.amountCents,
    moneda: MONEDA,
    detalle: estado === 'pagado' && formaDe(f.ref) === 'tarjeta' ? { ...TARJETA } : null,
    cobradoEn: estado === 'pagado' ? fecha(f.extra.cobradoEn) : null,
    codigoFallo: conMotivo ? motivoDelSimulado(f.extra.motivo) : null,
    ...(conMotivo && f.extra.intento ? { intento: f.extra.intento } : {}),
    ...(rechazos ? { rechazos } : {}),
  };
}

/**
 * Los intentos rechazados del cobro, del primero al último (caso 43; F1, segunda vuelta, hallazgo 3): `rechazar_intento`
 * puede repetirse en el mismo cobro, y la consulta los da todos, como la orden de Conekta con su lista entera. Viven en
 * `extra.rechazos` (jsonb; el tipo de `simulated_charge.extra` no los nombra y aquí se leen con cuidado). Una fila de
 * antes, sin la lista, o una lista que no se lee: null (cuenta solo `intento`, como antes).
 */
function rechazosGuardados(extra: Extra): RechazoDeCobro[] | null {
  const lista = (extra as Extra & { rechazos?: unknown }).rechazos;
  if (!Array.isArray(lista) || lista.length === 0) return null;
  const out: RechazoDeCobro[] = [];
  for (const r of lista) {
    const intento = r && typeof r === 'object' ? texto((r as Record<string, unknown>).intento) : null;
    if (!intento) return null;
    out.push({ intento, codigoFallo: motivoDelSimulado((r as Record<string, unknown>).motivo) });
  }
  return out;
}

function estadoReembolso(f: Fila): EstadoReembolso {
  const estado = f.status as 'pendiente' | 'hecho' | 'fallido';
  return { estado, referencia: f.ref, codigoFallo: estado === 'fallido' ? RECHAZO_REEMBOLSO : null };
}

/** Cómo empieza la referencia de lo que salió por fuera (`reembolso_externo` y `contracargo`). */
const REF_EXTERNO = 'sim-externo-';
const REF_CONTRACARGO = 'sim-contracargo-';

/**
 * Lo ya devuelto de un cobro pagado (`EstadoCobro.devolucion`): lo `hecho`, pedido por el sistema o por fuera
 * (`reembolso_externo`). Con un contracargo no lo dice, como la orden de Conekta. Con cualquiera de los dos, `yaSalio`.
 */
async function devolucionDe(db: DbOrTx, cobro: Fila): Promise<Pick<EstadoCobro, 'devolucion' | 'yaSalio'>> {
  if (!cobro.paymentId) return {};
  const filas = await db
    .select({ ref: simulatedCharge.ref, status: simulatedCharge.status, monto: simulatedCharge.amountCents, creadaEn: simulatedCharge.createdAt })
    .from(simulatedCharge)
    .where(and(eq(simulatedCharge.kind, 'reembolso'), eq(simulatedCharge.paymentId, cobro.paymentId)));
  if (filas.some((r) => r.ref.startsWith(REF_CONTRACARGO))) return { yaSalio: true };
  const partes = filas.filter((r) => r.status === 'hecho').map((r) => ({ id: r.ref, montoCents: r.monto, creadaEn: r.creadaEn }));
  const pendiente = filas.some((r) => r.status === 'pendiente');
  return { ...(partes.length > 0 || pendiente ? { yaSalio: true as const } : {}), devolucion: { devueltoCents: partes.reduce((s, r) => s + r.montoCents, 0), pendiente, partes } };
}

async function buscar(db: DbOrTx, kind: 'cobro' | 'reembolso', q: { referencia?: string; id?: string }): Promise<Fila | null> {
  const columna = kind === 'cobro' ? simulatedCharge.paymentId : simulatedCharge.refundId;
  const por = q.referencia ? eq(simulatedCharge.ref, q.referencia) : q.id && isUuid(q.id) ? eq(columna, q.id) : null;
  if (!por) return null;
  // Por el id del pago puede haber dos (tarjeta y SPEI): el más nuevo, y la referencia desempata.
  const [f] = await db
    .select()
    .from(simulatedCharge)
    .where(and(eq(simulatedCharge.kind, kind), por))
    .orderBy(desc(simulatedCharge.createdAt), desc(simulatedCharge.ref))
    .limit(1);
  return f ?? null;
}

/**
 * `base`: la dirección del panel, donde vive la página de prueba (E6). Por omisión, `appBaseUrl()` (BETTER_AUTH_URL).
 * `reintentoMismoCobro`: lo que dice `capacidades()` (por omisión `false`; la 3b prueba las dos formas).
 * `esperaMudoMs`: lo que tarda en contestar un cobro mudo (por omisión ESPERA_MUDO_MS; las pruebas lo acortan).
 * `embebido`: da la pieza de prueba dentro de la app (`{ tipo: 'embebido', datos: { ref } }`) en vez de la página de
 * prueba, salvo en los cobros marcados con `marcarSimuladoRedirigido`. Por omisión `false`, como siempre; `conductorDe` lo
 * pone con `pantallaSimuladaEmbebida`.
 */
export function conductorSimulado(
  db: DbOrTx,
  opts: { llave: string; base?: string; reintentoMismoCobro?: boolean; esperaMudoMs?: number; embebido?: boolean },
): Conductor {
  const base = (opts.base ?? appBaseUrl()).replace(/\/$/, '');
  const embebido = opts.embebido ?? false;
  /** La pantalla de un cobro: la página de prueba, o la pieza si va embebido y no está marcado para salir redirigido. */
  const pantallaDe = async (referencia: string, volverA: string): Promise<PantallaCobro> => {
    if (embebido) {
      const [f] = await db.select({ extra: simulatedCharge.extra }).from(simulatedCharge).where(eq(simulatedCharge.ref, referencia));
      if ((f?.extra as (Extra & { pantalla?: unknown }) | undefined)?.pantalla !== PANTALLA_REDIRIGIDA) return { tipo: 'embebido', datos: { ref: referencia } };
    }
    return { tipo: 'redirigir', url: paginaDePrueba(base, referencia, volverA) };
  };
  return {
    proveedor: 'simulado',
    capacidades: () => ({ ...CAPACIDADES_SIMULADO, origenes: sinOrigenes(), reintentoMismoCobro: opts.reintentoMismoCobro ?? false, embebido }),

    async crearCobro(p) {
      const referencia = refCobro(p.forma, p.pagoId);
      const ahora = new Date();
      await db
        .insert(simulatedCharge)
        .values({ ref: referencia, kind: 'cobro', paymentId: p.pagoId, refundId: null, amountCents: p.montoCents, status: 'pendiente', createdAt: ahora, updatedAt: ahora })
        .onConflictDoNothing();
      return { referencia, pantalla: await pantallaDe(referencia, p.volverA) };
    },

    pantallaDeCobro: pantallaDe,

    async consultarCobro(q) {
      const f = await buscar(db, 'cobro', { referencia: q.referencia, id: q.pagoId });
      if (!f) return { ...SIN_COBRO };
      // `no_contestar`: tarda más que el tope; quien llama con conTope ve PasarelaLentaError (spec 3b §15, fila 6).
      if (f.extra.mudo) await new Promise((listo) => setTimeout(listo, opts.esperaMudoMs ?? ESPERA_MUDO_MS));
      const estado = estadoCobro(f);
      return estado.estado === 'pagado' ? { ...estado, ...(await devolucionDe(db, f)) } : estado;
    },

    async cancelarCobro(referencia) {
      await db
        .update(simulatedCharge)
        .set({ status: 'vencido', updatedAt: new Date() })
        .where(and(eq(simulatedCharge.ref, referencia), eq(simulatedCharge.kind, 'cobro'), eq(simulatedCharge.status, 'pendiente')));
      return (await buscar(db, 'cobro', { referencia }))?.status === 'vencido';
    },

    async reembolsar({ referenciaPago, montoCents, reembolsoId }) {
      const referencia = `sim-reembolso-${reembolsoId}`;
      const ya = await buscar(db, 'reembolso', { referencia });
      if (ya) return estadoReembolso(ya);
      const cobro = await buscar(db, 'cobro', { referencia: referenciaPago });
      if (!cobro || cobro.status !== 'pagado' || !cobro.paymentId) return { estado: 'fallido', referencia: null, codigoFallo: 'cobro_no_pagado' };
      // Sin candado: dos reembolsos a la vez de la misma venta los frena la base del sistema (spec §5.2), no el simulado.
      const [{ devuelto }] = await db
        .select({ devuelto: sql<number>`coalesce(sum(${simulatedCharge.amountCents}), 0)`.mapWith(Number) })
        .from(simulatedCharge)
        .where(and(eq(simulatedCharge.kind, 'reembolso'), eq(simulatedCharge.paymentId, cobro.paymentId), ne(simulatedCharge.status, 'fallido')));
      if (montoCents <= 0 || devuelto + montoCents > cobro.amountCents) return { estado: 'fallido', referencia: null, codigoFallo: 'monto_de_mas' };
      const ahora = new Date();
      await db
        .insert(simulatedCharge)
        .values({ ref: referencia, kind: 'reembolso', paymentId: cobro.paymentId, refundId: reembolsoId, amountCents: montoCents, status: 'pendiente', createdAt: ahora, updatedAt: ahora })
        .onConflictDoNothing();
      const nuevo = await buscar(db, 'reembolso', { referencia });
      return nuevo ? estadoReembolso(nuevo) : { ...SIN_REEMBOLSO };
    },

    async consultarReembolso(q) {
      const f = await buscar(db, 'reembolso', { referencia: q.referencia, id: q.reembolsoId });
      return f ? estadoReembolso(f) : { ...SIN_REEMBOLSO };
    },

    leerAviso(cuerpo, encabezados) {
      if (!firmaValida(cuerpo, encabezados.get(FIRMA_SIMULADO), opts.llave)) throw new FirmaInvalidaError();
      let raw: unknown;
      try {
        raw = JSON.parse(cuerpo);
      } catch {
        throw new FirmaInvalidaError('El aviso del simulado no es JSON');
      }
      return traducirAvisoSimulado(raw);
    },

    traducirAviso: traducirAvisoSimulado,
  };
}

export const ACCIONES_SIMULADO = [
  'pagar',
  'pagar_tarde',
  'en_proceso',
  'rechazar_intento',
  'rechazar',
  'vencer',
  'no_contestar',
  'aviso_doble',
  'otro_monto',
  'reembolso_hecho',
  'reembolso_fallido',
  'reembolso_tarde',
  'reembolso_externo',
  'contracargo',
  'reembolso_revertido',
  'spei_recibido',
  'spei_sin_clabe',
] as const;
export type AccionSimulado = (typeof ACCIONES_SIMULADO)[number];

const DE_REEMBOLSO: ReadonlySet<AccionSimulado> = new Set<AccionSimulado>(['reembolso_hecho', 'reembolso_fallido', 'reembolso_tarde', 'reembolso_revertido']);

/** Una acción que no se puede hacer: la referencia no existe (404) o no va con esa acción (409). Mensaje para quien prueba. */
export class AccionSimuladaError extends Error {
  constructor(
    message: string,
    readonly status: 404 | 409,
  ) {
    super(message);
    this.name = 'AccionSimuladaError';
  }
}

/**
 * Lo que hace la página de prueba (E6) y las pruebas: cambia el estado del simulado por su flecha (si no aplica, no lo
 * cambia) y manda el aviso firmado con `enviar`, fuera de toda transacción. Devuelve el estado HTTP de cada aviso.
 * `reembolso_tarde` y `no_contestar` no mandan aviso: el primero solo lo encuentra la consulta del reloj de pagos; el
 * segundo deja mudo el cobro hasta que otra acción lo mueva. `motivo` (de `rechazar_intento` y `rechazar`): `tecnico` si no viene.
 */
export async function accionSimulada(
  db: DbOrTx,
  input: { ref: string; accion: AccionSimulado; montoCents?: number; motivo?: MotivoRechazo },
  enviar: (cuerpo: string, encabezados: Headers) => Promise<number>,
  now: Date,
  env: Env = process.env,
): Promise<{ avisos: number[] }> {
  // En producción no hay acciones, ni con PAGOS_SIMULADO_PERMITIR=1 (I9): la ruta ya da 404 antes, esto es la segunda cerradura.
  const llave = env.NODE_ENV === 'production' ? null : pagosFromEnv(env).llaveSimulado;
  if (!llave) throw new AccionSimuladaError('El simulado no está prendido aquí (sin PAGOS_SIMULADO_LLAVE, o es producción)', 404);
  const [fila] = await db.select().from(simulatedCharge).where(eq(simulatedCharge.ref, input.ref));
  if (!fila) throw new AccionSimuladaError(`El simulado no tiene «${input.ref}»`, 404);
  if (DE_REEMBOLSO.has(input.accion) !== (fila.kind === 'reembolso')) throw new AccionSimuladaError(`«${input.accion}» no va con un ${fila.kind}`, 409);

  const pagable: EstadoSimulado[] = ['pendiente', 'en_proceso', 'fallido', 'vencido'];
  const vivo: EstadoSimulado[] = ['pendiente', 'en_proceso'];
  /**
   * `extra` se funde en la base, en la misma sentencia que el estado: dos acciones a la vez no se pisan lo que recuerda
   * cada una (una `no_contestar` no borra la hora del cobro de un `pagar`, ni al revés).
   */
  const fundir = (cambios: Extra) => sql`coalesce(${simulatedCharge.extra}, '{}'::jsonb) || ${JSON.stringify(cambios)}::jsonb`;
  /**
   * Un intento rechazado más al final de `extra.rechazos`, en la misma sentencia (caso 43): la consulta los da todos. Va
   * después de `fundir`, así que `extra.rechazos` es la lista de antes de esta sentencia.
   */
  const sumarRechazo = (r: { intento: string; motivo: MotivoRechazo }) =>
    sql`jsonb_build_object('rechazos', coalesce(${simulatedCharge.extra} -> 'rechazos', '[]'::jsonb) || ${JSON.stringify([r])}::jsonb)`;
  // Toda flecha despierta al cobro mudo; `extra` lleva el motivo y la hora del cobro, y el intento rechazado si lo hay.
  const mover = (de: EstadoSimulado[], a: EstadoSimulado, cambios: { amountCents?: number; extra?: Extra; rechazo?: { intento: string; motivo: MotivoRechazo } } = {}) =>
    db
      .update(simulatedCharge)
      .set({
        status: a,
        updatedAt: now,
        ...(cambios.amountCents !== undefined && { amountCents: cambios.amountCents }),
        extra: cambios.rechazo ? sql`${fundir({ ...cambios.extra, mudo: false })} || ${sumarRechazo(cambios.rechazo)}` : fundir({ ...cambios.extra, mudo: false }),
      })
      .where(and(eq(simulatedCharge.ref, fila.ref), inArray(simulatedCharge.status, de)));
  const ahora = now.toISOString();
  const conHora = (cobradoEn: string) => ({ extra: { cobradoEn } });
  /**
   * Pasa el cobro a pagado y dice la hora que quedó guardada: la nueva, o la de antes si ya estaba pagado (entonces la
   * flecha no aplica). Así el aviso y `consultarCobro` dicen la misma hora.
   */
  const pagar = async (cobradoEn: string, cambios: { amountCents?: number } = {}) => {
    await mover(pagable, 'pagado', { ...cambios, ...conHora(cobradoEn) });
    const [despues] = await db.select({ extra: simulatedCharge.extra }).from(simulatedCharge).where(eq(simulatedCharge.ref, fila.ref));
    return despues?.extra.cobradoEn ?? cobradoEn;
  };
  const motivo = input.motivo ?? 'tecnico';
  const mandar = async (c: Omit<CuerpoSimulado, 'id'>, veces = 1) => {
    const cuerpo = JSON.stringify({ id: `sim-ev-${randomUUID()}`, ...c });
    const encabezados = new Headers({ 'content-type': 'application/json', [FIRMA_SIMULADO]: firmarSimulado(cuerpo, llave) });
    const avisos: number[] = [];
    for (let i = 0; i < veces; i++) avisos.push(await enviar(cuerpo, encabezados));
    return { avisos };
  };
  const delCobro = { ref: fila.ref, pagoId: fila.paymentId, reembolsoId: null, montoCents: fila.amountCents, moneda: MONEDA, detalle: null };
  const delReembolso = { ...delCobro, reembolsoId: fila.refundId };
  const tarjeta = formaDe(fila.ref) === 'tarjeta' ? { ...TARJETA } : null;

  switch (input.accion) {
    case 'pagar':
    case 'aviso_doble': {
      const cobradoEn = await pagar(ahora);
      return mandar({ ...delCobro, tipo: 'cobro.pagado', detalle: tarjeta, cobradoEn }, input.accion === 'aviso_doble' ? 2 : 1);
    }
    case 'pagar_tarde': {
      // Se cobró al nacer el cobro y la noticia llega ahora (spec 3b §6.2: cuenta `cobradoEn`, no la hora del aviso).
      const cobradoEn = await pagar(fila.createdAt.toISOString());
      return mandar({ ...delCobro, tipo: 'cobro.pagado', detalle: tarjeta, cobradoEn });
    }
    case 'otro_monto': {
      // El monto del aviso es el otro aunque ya estuviera pagado (a propósito: lo frena la revisión del monto, spec §7).
      const monto = input.montoCents ?? fila.amountCents + 100;
      const cobradoEn = await pagar(ahora, { amountCents: monto });
      return mandar({ ...delCobro, tipo: 'cobro.pagado', montoCents: monto, detalle: tarjeta, cobradoEn });
    }
    case 'en_proceso':
      await mover(['pendiente'], 'en_proceso');
      return mandar({ ...delCobro, tipo: 'cobro.en_proceso' });
    case 'rechazar_intento': {
      const intento = `sim-intento-${randomUUID()}`;
      await mover(vivo, 'pendiente', { extra: { motivo, intento }, rechazo: { intento, motivo } });
      return mandar({ ...delCobro, tipo: 'cobro.rechazado', motivo, intento });
    }
    case 'rechazar': {
      const intento = `sim-intento-${randomUUID()}`;
      await mover(vivo, 'fallido', { extra: { motivo, intento }, rechazo: { intento, motivo } });
      return mandar({ ...delCobro, tipo: 'cobro.fallido', motivo, intento });
    }
    case 'vencer':
      await mover(['pendiente'], 'vencido');
      return mandar({ ...delCobro, tipo: 'cobro.vencido' });
    case 'no_contestar':
      await db.update(simulatedCharge).set({ extra: fundir({ mudo: true }), updatedAt: now }).where(eq(simulatedCharge.ref, fila.ref));
      return { avisos: [] };
    case 'spei_recibido': {
      const cobradoEn = await pagar(ahora);
      return mandar({ ...delCobro, tipo: 'spei.recibido', cobradoEn });
    }
    case 'spei_sin_clabe':
      return mandar({ ...delCobro, tipo: 'spei.recibido', ref: null, pagoId: null, montoCents: input.montoCents ?? fila.amountCents });
    case 'reembolso_externo':
    case 'contracargo': {
      const contracargo = input.accion === 'contracargo';
      const ref = `${contracargo ? REF_CONTRACARGO : REF_EXTERNO}${randomUUID()}`;
      const monto = input.montoCents ?? fila.amountCents;
      await db.insert(simulatedCharge).values({ ref, kind: 'reembolso', paymentId: fila.paymentId, refundId: null, amountCents: monto, status: 'hecho', createdAt: now, updatedAt: now });
      return mandar({ ...delCobro, tipo: contracargo ? 'contracargo' : 'reembolso.externo', ref, montoCents: monto });
    }
    case 'reembolso_hecho':
      await mover(['pendiente'], 'hecho');
      return mandar({ ...delReembolso, tipo: 'reembolso.hecho' });
    case 'reembolso_fallido':
      await mover(['pendiente'], 'fallido');
      return mandar({ ...delReembolso, tipo: 'reembolso.fallido', motivo: RECHAZO_REEMBOLSO });
    case 'reembolso_tarde':
      await mover(['pendiente'], 'hecho');
      return { avisos: [] };
    case 'reembolso_revertido':
      await mover(['hecho'], 'fallido');
      return mandar({ ...delReembolso, tipo: 'reembolso.revertido' });
    default: {
      const nunca: never = input.accion;
      throw new AccionSimuladaError(`Acción desconocida: ${String(nunca)}`, 409);
    }
  }
}
