import { AsyncLocalStorage } from 'node:async_hooks';

/*
 * REGISTRO TEMPORAL DE TIEMPOS (crítica 1 del panel, fallas 5 y 6, 2026-12-15). No cambia nada de lo que se ve.
 *
 * Qué escribe: UNA línea JSON con `console.info` por cada acción del equipo, por el layout, por Clases y por cada
 * sección del Inicio:
 *   {"t":"tiempos","id":"a1b2c3d4","que":"reservarPorAlumnaAction","ms":412,"consultas":9,
 *    "pool":{"total":4,"libres":1,"esperando":0},"ok":true}
 * `consultas` son las consultas a Postgres de esa parte (si hay partes dentro de otra, cada una cuenta las suyas);
 * `pool.esperando` > 0 quiere decir que hubo consultas haciendo fila por una conexión. `id` une las partes de una misma
 * petición. Solo trae el nombre de la parte: nunca nombres, correos, ids de alumnas ni ningún dato (el repo es público).
 *
 * Cómo leerlo en Railway: `railway logs | grep tiempos` (o el buscador de Logs con «tiempos»). Cada línea es un JSON.
 *
 * Encendido solo con LUMA_TIEMPOS=1 o en producción; en pruebas (NODE_ENV=test) y en desarrollo sin la variable,
 * `medir` solo corre la función. SE QUITA cuando se sepa la causa (borrar este archivo y sus usos).
 */

type Contexto = { id: string; consultas: number };

const almacen = new AsyncLocalStorage<Contexto>();

export function tiemposEncendido(env: Record<string, string | undefined> = process.env): boolean {
  if (env.NODE_ENV === 'test') return false;
  return env.LUMA_TIEMPOS === '1' || env.NODE_ENV === 'production';
}

/** El pool de node-postgres lo registra `src/db/index.ts`; con PGlite no hay pool. */
type PoolMirilla = { totalCount: number; idleCount: number; waitingCount: number };
const global = globalThis as unknown as { __lumaPoolTiempos?: PoolMirilla };

export function registrarPool(pool: PoolMirilla | undefined) {
  global.__lumaPoolTiempos = pool;
}

/** Lo llama el `query` del pool: suma una consulta al contexto en curso, si lo hay. */
export function contarConsulta() {
  const c = almacen.getStore();
  if (c) c.consultas += 1;
}

function fotoDelPool() {
  const p = global.__lumaPoolTiempos;
  return p ? { total: p.totalCount, libres: p.idleCount, esperando: p.waitingCount } : null;
}

/** Corre `fn` y escribe su línea de tiempos. Con el registro apagado, solo corre `fn`. */
export async function medir<T>(que: string, fn: () => Promise<T>, env: Record<string, string | undefined> = process.env): Promise<T> {
  if (!tiemposEncendido(env)) return fn();
  const padre = almacen.getStore();
  const ctx: Contexto = padre ? { id: padre.id, consultas: 0 } : { id: Math.random().toString(36).slice(2, 10), consultas: 0 };
  const t0 = performance.now();
  let ok = false;
  try {
    const r = await almacen.run(ctx, fn);
    ok = true;
    return r;
  } finally {
    if (padre) padre.consultas += ctx.consultas;
    console.info(JSON.stringify({ t: 'tiempos', id: ctx.id, que, ms: Math.round(performance.now() - t0), consultas: ctx.consultas, pool: fotoDelPool(), ok }));
  }
}

/** El nombre de quien llamó (la acción), sacado de la pila, solo letras y números. Para no tener que nombrar cada llamada. */
export function nombreDeQuienLlama(salto = 3): string {
  const linea = new Error().stack?.split('\n')[salto] ?? '';
  const m = /at (?:async )?(?:Object\.)?([A-Za-z_$][\w$]*)/.exec(linea);
  return m?.[1] ?? 'sin-nombre';
}
