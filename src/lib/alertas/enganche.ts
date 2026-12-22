import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import type { Db } from '@/db';
import type { EmailMessage } from '@/lib/email/drivers';
import { correoDeFallas, type FallaDelCorreo } from './correo';
import { devolver, reclamar } from './cuenta';
import { codigoDe, marcosDe, rutaSegura, tipoDe, type Marco } from './falla';
import { crearBuscador, type Buscador } from './lugar';
import { clasificar, esAjeno } from './reglas';

/*
 * El aviso de errores por correo. Entra por dos lados: `onRequestError` (Next) y lo que el código ya anota con
 * `console.error`, que se envuelve una sola vez al arrancar. Anotar la falla es inmediato y solo toca la memoria; el correo
 * sale en una vuelta aparte, que nadie espera. Nada de aquí lanza, y lo que falla mientras se manda no genera otro aviso.
 */

/** La primera vuelta tras una falla: alcanza a juntar lo que anota Next con lo de `onRequestError`. */
const PRIMERA_VUELTA_MS = 1_500;
/** Entre vueltas: un aluvión no le pega a la base más que esto. */
const ENTRE_VUELTAS_MS = 30_000;
/** Las fallas distintas que se guardan a la vez; de ahí en adelante se cuentan juntas. */
const DISTINTAS = 50;
/** El mismo error, visto por los dos lados, cuenta una vez. Pasado este tiempo es otra vez la misma falla. */
const MISMO_ERROR_MS = 10_000;

type Pendiente = {
  modulo: string;
  tipo: string;
  codigo: string | null;
  marcos: Marco[];
  ruta: string | null;
  veces: number;
  ultima: Date;
  reciente: boolean;
};
type Opciones = { para: string; db: () => Db; enviar: (m: EmailMessage) => Promise<void> };
type Enganche = Opciones & {
  original: typeof console.error;
  envuelto: typeof console.error;
  pendientes: Map<string, Pendiente>;
  vistos: WeakMap<object, { a: number; p: Pendiente }>;
  /** Encendido mientras se arma y se manda un correo: lo que se anote ahí no es otra falla. */
  avisando: AsyncLocalStorage<true>;
  /** Corre fuera de la petición que falló: el correo no hereda su contexto de Next (ni lo mantiene en memoria). */
  aparte: <T>(fn: () => T) => T;
  buscador: Buscador;
  reloj?: { t: ReturnType<typeof setTimeout>; a: number };
  /** Cuándo acabó la última vuelta. */
  acabo: number;
  vuelta?: Promise<void>;
};

// En globalThis: si `register` corre otra vez no se envuelve dos veces, y todos los paquetes de Next ven el mismo.
const enProceso = globalThis as unknown as { __lumaAlertas?: Enganche };

/** Empieza a avisar. Una vez por proceso: false si ya estaba. */
export function instalarAlertas(opciones: Opciones): boolean {
  if (enProceso.__lumaAlertas) return false;
  const original = console.error;
  const envuelto = function (this: unknown, ...args: unknown[]) {
    original.apply(this, args);
    const e = enProceso.__lumaAlertas;
    if (!e || e.avisando.getStore()) return;
    try {
      const c = clasificar(args);
      if (!c) return;
      // Al final, el renglón donde se anotó: por si no viene el error (solo su resumen) o su pila es toda de librerías.
      const aqui: { stack?: string } = {};
      Error.captureStackTrace(aqui, envuelto);
      const marcos = [...marcosDe(c.error), ...marcosDe(aqui)];
      apuntar(e, { modulo: c.modulo, resto: c.error === undefined ? args.slice(1) : [c.error], error: c.error, marcos, ruta: null });
    } catch {
      // Avisar nunca estorba: lo importante ya quedó en el registro.
    }
  } as typeof console.error;
  enProceso.__lumaAlertas = {
    ...opciones,
    original,
    envuelto,
    pendientes: new Map(),
    vistos: new WeakMap(),
    avisando: new AsyncLocalStorage(),
    aparte: AsyncLocalStorage.snapshot(),
    buscador: crearBuscador(process.cwd()),
    acabo: -Infinity,
  };
  console.error = envuelto;
  return true;
}

/** Para las pruebas: deja `console.error` como estaba. */
export function quitarAlertas() {
  const e = enProceso.__lumaAlertas;
  if (!e) return;
  clearTimeout(e.reloj?.t);
  if (console.error === e.envuelto) console.error = e.original;
  enProceso.__lumaAlertas = undefined;
}

/** Cuántas fallas distintas esperan (para las pruebas). */
export const pendientes = () => enProceso.__lumaAlertas?.pendientes.size ?? 0;

/** Lo de `onRequestError`. De la petición, solo el patrón de su ruta. No devuelve nada que esperar. */
export function alFallarPeticion(err: unknown, contexto: { routePath?: unknown }): void {
  const e = enProceso.__lumaAlertas;
  if (!e || e.avisando.getStore()) return;
  try {
    if (esAjeno(err)) return;
    apuntar(e, { modulo: 'servidor', resto: [err], error: err, marcos: marcosDe(err), ruta: rutaSegura(contexto.routePath) });
  } catch {
    // Igual que arriba.
  }
}

function apuntar(e: Enganche, f: { modulo: string; resto: unknown[]; error: unknown; marcos: Marco[]; ruta: string | null }) {
  const ahora = Date.now();
  const objeto = f.error !== null && typeof f.error === 'object' ? f.error : null;
  const visto = objeto && e.vistos.get(objeto);
  if (visto && ahora - visto.a < MISMO_ERROR_MS) {
    visto.p.ruta ??= f.ruta;
    return;
  }
  const tipo = tipoDe(f.resto);
  const codigo = codigoDe(f.resto);
  let clave = [f.modulo, tipo, codigo, ...(f.marcos.length ? f.marcos.map((m) => `${m.archivo}:${m.renglon}:${m.columna}`) : [f.ruta])].join('|');
  let p = e.pendientes.get(clave);
  if (!p && e.pendientes.size >= DISTINTAS) {
    clave = 'varias';
    p = e.pendientes.get(clave);
    if (!p) e.pendientes.set(clave, (p = { modulo: 'varias fallas más', tipo: 'Error', codigo: null, marcos: [], ruta: null, veces: 0, ultima: new Date(ahora), reciente: true }));
  }
  if (!p) e.pendientes.set(clave, (p = { modulo: f.modulo, tipo, codigo, marcos: f.marcos, ruta: f.ruta, veces: 0, ultima: new Date(ahora), reciente: true }));
  p.veces += 1;
  p.ultima = new Date(ahora);
  p.reciente = true;
  if (objeto) e.vistos.set(objeto, { a: ahora, p });
  programar(e, Math.max(ahora + PRIMERA_VUELTA_MS, e.acabo + ENTRE_VUELTAS_MS));
}

/** Una sola vuelta programada: la más próxima. */
function programar(e: Enganche, a: number) {
  if (e.reloj && e.reloj.a <= a) return;
  clearTimeout(e.reloj?.t);
  const t = e.aparte(() =>
    setTimeout(() => {
      e.reloj = undefined;
      void darVuelta();
    }, Math.max(0, a - Date.now())),
  );
  t.unref?.();
  e.reloj = { t, a };
}

/** Manda lo que toque. Nunca lanza. Si ya hay una vuelta en curso, espera a esa. */
export function darVuelta(): Promise<void> {
  const e = enProceso.__lumaAlertas;
  if (!e) return Promise.resolve();
  return (e.vuelta ??= vuelta(e)
    .catch((err: unknown) => decir(e, '[alertas] falló una vuelta de avisos de errores:', err))
    .finally(() => {
      e.vuelta = undefined;
      e.acabo = Date.now();
    }));
}

/** Al registro de siempre, sin pasar por el enganche: solo el tipo y el estado, nunca el mensaje (trae el correo). */
function decir(e: Enganche, texto: string, err: unknown) {
  try {
    const estado = err instanceof Error ? /^Resend respondió (\d{3}):/.exec(err.message)?.[1] : undefined;
    e.original.call(console, texto, [tipoDe([err]), estado ? `HTTP ${estado}` : codigoDe([err])].filter(Boolean).join(' '));
  } catch {
    // Ni el registro: no hay más que hacer.
  }
}

async function vuelta(e: Enganche): Promise<void> {
  if (e.pendientes.size === 0) return;
  const tomadas = [...e.pendientes];
  e.pendientes.clear();

  // La misma falla puede venir de dos partes compiladas: se junta por su lugar en el código, no por la pila.
  const porHuella = new Map<string, { claves: [string, Pendiente][]; lugar: string | null }>();
  for (const [clave, p] of tomadas) {
    const lugar = await e.buscador.buscar(p.marcos);
    const huella = createHash('sha256').update([p.modulo, p.tipo, p.codigo, lugar ?? p.ruta].join('|')).digest('hex').slice(0, 16);
    const g = porHuella.get(huella);
    if (g) g.claves.push([clave, p]);
    else porHuella.set(huella, { claves: [[clave, p]], lugar });
  }
  e.buscador.soltar();
  const conteos = [...porHuella].map(([huella, g]) => ({
    huella,
    veces: g.claves.reduce((n, [, p]) => n + p.veces, 0),
    reciente: g.claves.some(([, p]) => p.reciente),
  }));

  const ahora = new Date();
  const base = sinLanzar(e.db);
  const d = await reclamar(base, conteos, ahora);
  regresar(e, d.esperar.flatMap((h) => porHuella.get(h)?.claves ?? []));
  if (d.hasta) programar(e, d.hasta.getTime());
  if (d.enviar.length === 0) return;

  const fallas: FallaDelCorreo[] = d.enviar.map(({ huella, veces }) => {
    const { claves, lugar } = porHuella.get(huella)!;
    const p = claves[0]![1];
    return {
      modulo: p.modulo,
      tipo: p.tipo,
      codigo: p.codigo,
      lugar,
      ruta: claves.map(([, x]) => x.ruta).find(Boolean) ?? null,
      veces,
      ultima: new Date(Math.max(...claves.map(([, x]) => x.ultima.getTime()))),
    };
  });
  try {
    await e.avisando.run(true, async () => e.enviar({ to: e.para, ...correoDeFallas(fallas, { ultimoDelDia: d.ultimo }) }));
  } catch (err) {
    decir(e, '[alertas] no se pudo mandar el aviso de errores:', err);
    // Vuelven con todas sus veces y se intenta otra vez en la siguiente ventana.
    for (const f of d.enviar) {
      const [primera, ...otras] = porHuella.get(f.huella)!.claves;
      primera![1].veces = f.veces - otras.reduce((n, [, p]) => n + p.veces, 0);
      regresar(e, [primera!, ...otras]);
    }
    await devolver(base, d.enviar, ahora, { pudoSalir: err instanceof Error && err.name === 'TimeoutError' });
    programar(e, ahora.getTime() + REINTENTO_MS);
  }
}
/** Un poco más que `ENTRE_CORREOS_MS`: la siguiente ventana ya abrió. */
const REINTENTO_MS = 10 * 60_000 + 1_000;

/** La base, o una que siempre falla si no se pudo ni pedir (la cuenta sigue en la memoria). */
function sinLanzar(pedir: () => Db): Db {
  try {
    return pedir();
  } catch (err) {
    return { transaction: () => Promise.reject(err) } as unknown as Db;
  }
}

/** Vuelven a la espera, junto con lo que haya llegado mientras tanto. */
function regresar(e: Enganche, claves: [string, Pendiente][]) {
  for (const [clave, p] of claves) {
    p.reciente = false;
    const nueva = e.pendientes.get(clave);
    if (!nueva) {
      e.pendientes.set(clave, p);
      continue;
    }
    nueva.veces += p.veces;
    nueva.ruta ??= p.ruta;
  }
}
