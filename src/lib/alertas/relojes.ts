import type { Db } from '@/db';
import { readState, type StateKey } from '@/lib/system-state';
import { almacenEnBase, conTope, leer, sinAvisar } from './cuenta';
import { correoDeAlertas } from './entorno';
import { verCuenta } from './enganche';

/*
 * Lo que contestan las dos rutas del vigilante de afuera: si los relojes caminan (`/api/salud/relojes`) y si hubo una falla
 * que no se pudo avisar por correo (`/api/salud/avisos`). Van aparte para que una no tape a la otra.
 */

const MIN = 60_000;
/** Los relojes corren cada minuto; con más de esto, está parado. Una vuelta de envíos trabaja a lo más 4 minutos. */
export const PARADO_MS = 10 * MIN;
/** La limpieza corre cada 24 horas. */
export const SIN_LIMPIAR_MS = 48 * 60 * MIN;
/**
 * Recién arrancado, la primera vuelta puede no haberse anotado. Es corto a propósito: los relojes se anotan al empezar, en el
 * primer segundo, y con más margen un servidor que se reinicia cada 2 minutos nunca se vería parado.
 */
export const ARRANQUE_MS = 30_000;
/** Una hora un poco adelantada es de otro proceso; más que esto, está mal y el reloj no correría hasta alcanzarla. */
const ADELANTO_MS = MIN;
const TOPE_BASE_MS = 10_000;

export type ParteReloj = 'reservas' | 'pagos' | 'envios' | 'limpieza' | 'base';
export type EstadoSalud<P extends string = string> = { ok: true } | { ok: false; falla: P[] };
const estado = <P extends string>(falla: P[]): EstadoSalud<P> => (falla.length === 0 ? { ok: true } : { ok: false, falla });

type Env = Record<string, string | undefined>;
/** Donde corren (las mismas condiciones de `src/instrumentation.ts`): en producción, o en local con su variable. */
export const encendidos = (env: Env = process.env) => {
  const produccion = env.NODE_ENV === 'production';
  return { relojes: produccion || env.RELOJ === '1', limpieza: produccion || env.LIMPIEZA === '1' };
};

/** `margen`: cuánto se espera tras arrancar. Los envíos se anotan al terminar, y el primero puede tardar. */
const RELOJES: { parte: ParteReloj; clave: StateKey; cual: 'relojes' | 'limpieza'; cada: number; margen: number }[] = [
  { parte: 'reservas', clave: 'reservas.reloj', cual: 'relojes', cada: PARADO_MS, margen: ARRANQUE_MS },
  { parte: 'pagos', clave: 'pagos.reloj', cual: 'relojes', cada: PARADO_MS, margen: ARRANQUE_MS },
  { parte: 'envios', clave: 'avisos.reloj', cual: 'relojes', cada: PARADO_MS, margen: PARADO_MS },
  { parte: 'limpieza', clave: 'limpieza.ultima', cual: 'limpieza', cada: SIN_LIMPIAR_MS, margen: ARRANQUE_MS },
];

/** `arriba`: cuánto lleva encendido este proceso, en milisegundos. Nunca lanza. */
export async function revisarRelojes(db: Db, o: { ahora: Date; encendidos: { relojes: boolean; limpieza: boolean }; arriba: number; tope?: number }): Promise<EstadoSalud<ParteReloj>> {
  const revisar = async () => {
    const falla: ParteReloj[] = [];
    for (const r of RELOJES) {
      // Se lee aunque no toque revisarlo: así también se sabe si la base contesta.
      const ultimo = await readState<unknown>(db, r.clave);
      const hace = typeof ultimo === 'string' ? o.ahora.getTime() - Date.parse(ultimo) : NaN;
      const sano = hace < r.cada && hace > -ADELANTO_MS;
      // Sin la clave (una base recién estrenada, o la primera vez de esta versión) se espera a que tenga tiempo de anotarse.
      const margen = ultimo === null ? PARADO_MS : r.margen;
      if (o.encendidos[r.cual] && !sano && o.arriba >= margen) falla.push(r.parte);
    }
    return estado(falla);
  };
  return conTope(revisar(), o.tope ?? TOPE_BASE_MS).catch(() => estado<ParteReloj>(['base']));
}

/** `encendidos`: si hay a quién avisar. `exigidos`: si deben estarlo, y aquí nadie avisa, no está bien. Nunca lanza. */
export async function revisarAvisos(db: Db, o: { ahora: Date; encendidos: boolean; exigidos?: boolean; tope?: number }): Promise<EstadoSalud<'avisos' | 'base'>> {
  try {
    const guardado = await conTope(almacenEnBase(() => db).leer(), o.tope ?? TOPE_BASE_MS);
    const cuenta = verCuenta(guardado);
    if (!cuenta && o.exigidos) return estado(['avisos']);
    return estado(o.encendidos && sinAvisar(cuenta ?? leer(guardado), o.ahora.getTime()) ? ['avisos'] : []);
  } catch {
    return estado<'avisos' | 'base'>(['base']);
  }
}
export const avisosEncendidos = (env: Env = process.env) => {
  try {
    return correoDeAlertas(env) !== null;
  } catch {
    return false;
  }
};
/** En producción no pueden estar apagados: ni sin ALERTAS_CORREO, ni porque no arrancaron. Recién arrancado se espera un momento. */
export const avisosExigidos = (env: Env, arriba: number) => env.NODE_ENV === 'production' && arriba >= ARRANQUE_MS;

/** Cuánto vale una respuesta de las rutas públicas: mil visitas en ese rato son una sola pregunta a la base. */
export const GUARDADO_MS = 15_000;
/** Comparte la revisión en curso y guarda su resultado un momento. */
export function compartida<T>(revisar: () => Promise<T>, dura = GUARDADO_MS): (() => Promise<T>) & { olvidar: () => void } {
  let enCurso: Promise<T> | undefined;
  let guardado: { r: T; a: number } | undefined;
  const pedir = () => {
    if (guardado && Math.abs(Date.now() - guardado.a) < dura) return Promise.resolve(guardado.r);
    return (enCurso ??= revisar()
      .then((r) => {
        guardado = { r, a: Date.now() };
        return r;
      })
      .finally(() => {
        enCurso = undefined;
      }));
  };
  return Object.assign(pedir, { olvidar: () => void (guardado = undefined) });
}
