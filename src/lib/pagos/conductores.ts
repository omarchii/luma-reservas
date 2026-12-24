import type { DbOrTx } from '@/db';
import type { Provider } from '@/db/schema';
import { pagosFromEnv, type ConfigPagos } from './entorno';
import { conductorConekta } from './conekta';
import { conductorSimulado, pantallaSimuladaEmbebida } from './simulado';
import { PasarelaLentaError, type Conductor, type OrigenesPasarela } from './tipos';

export { pagosFromEnv, type ConfigPagos } from './entorno';

type Env = Record<string, string | undefined>;

/**
 * Cómo se arma el conductor de cada pasarela. Es un Record: si PROVIDERS suma una pasarela, tsc pide su renglón.
 * Stripe aún no tiene conductor (pagosFromEnv no deja arrancar con ella).
 */
const FABRICAS: Record<Provider, (db: DbOrTx, cfg: ConfigPagos, env: Env) => Conductor | null> = {
  // La pieza de prueba dentro de la app solo con PAGOS_SIMULADO_PANTALLA=embebido, fuera de producción (T0 de la compra).
  simulado: (db, cfg, env) => (cfg.llaveSimulado ? conductorSimulado(db, { llave: cfg.llaveSimulado, embebido: pantallaSimuladaEmbebida(env) }) : null),
  conekta: (_db, cfg) => (cfg.conekta ? conductorConekta(cfg.conekta) : null),
  stripe: () => null,
};

/**
 * El conductor de la pasarela de un pago o reembolso que ya existe (su `provider` guardado), para consultar, cancelar o
 * reembolsar (spec §6, I10): no depende de PAYMENTS_PROVIDER. null si esa pasarela no tiene conductor en este ambiente.
 */
export function conductorDe(db: DbOrTx, proveedor: Provider, env: Env = process.env): Conductor | null {
  if (!Object.hasOwn(FABRICAS, proveedor)) return null;
  return FABRICAS[proveedor](db, pagosFromEnv(env), env);
}

/** El conductor con que se crean los cobros nuevos (PAYMENTS_PROVIDER). null: en línea no se ofrece nada (spec §6). */
export function conductorParaCobrar(db: DbOrTx, env: Env = process.env): Conductor | null {
  const { paraCobrar } = pagosFromEnv(env);
  return paraCobrar ? conductorDe(db, paraCobrar, env) : null;
}

/** Una base que no se puede usar: `capacidades()` no la toca. Si la tocara, lanza, y el proxy pone la CSP cerrada. */
const SIN_BASE = new Proxy(
  {},
  {
    get() {
      throw new Error('origenesParaCobrar no usa la base');
    },
  },
) as DbOrTx;

/**
 * Los orígenes de la pasarela con que se cobra hoy, para la CSP de compra (spec 3b, §11.4; la pone src/proxy.ts en cada
 * petición, así que las variables se leen en el servidor que corre, no al construir). Sin tocar la base. null: no se
 * cobra en línea. Lanza si las variables de pagos están mal (el proxy pone la cerrada).
 */
export function origenesParaCobrar(env: Env = process.env): OrigenesPasarela | null {
  return conductorParaCobrar(SIN_BASE, env)?.capacidades().origenes ?? null;
}

/** El tope de cada llamada a la pasarela (spec §7, «El reloj de pagos»). */
export const TOPE_PASARELA_MS = 10_000;

/**
 * Espera la respuesta de la pasarela hasta `ms`; después lanza PasarelaLentaError. La llamada sigue en el aire: por eso
 * toda llamada lleva su clave que impide repetir, y el reintento con la misma clave no cobra dos veces.
 */
export function conTope<T>(p: Promise<T>, ms: number = TOPE_PASARELA_MS): Promise<T> {
  let reloj: ReturnType<typeof setTimeout> | undefined;
  const tope = new Promise<never>((_, reject) => {
    reloj = setTimeout(() => reject(new PasarelaLentaError(ms)), ms);
  });
  return Promise.race([p, tope]).finally(() => clearTimeout(reloj));
}
