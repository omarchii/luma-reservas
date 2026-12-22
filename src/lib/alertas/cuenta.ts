import { eq, sql } from 'drizzle-orm';
import type { Db } from '@/db';
import { systemState } from '@/db/schema';
import { readState, type StateKey } from '@/lib/system-state';

/*
 * Cuántos avisos de errores han salido y de qué, para no repetirlos. Vive en `system_state` (vale tras un reinicio y con
 * dos procesos); si la base no contesta, los mismos topes en la memoria del proceso. Guarda huellas (un hash del módulo, el
 * tipo, el código y el lugar), cuentas y horas: ningún dato de nadie.
 */

const CLAVE: StateKey = 'alertas.errores';
const HORA = 60 * 60_000;
/** La misma falla, a lo más un correo en este tiempo. */
export const REPETIR_MS = 6 * HORA;
/** Entre un correo y otro. La primera falla sale enseguida; las distintas que vengan detrás se juntan en el siguiente. */
export const ENTRE_CORREOS_MS = 10 * 60_000;
/** Resend gratis da 100 al día (por día UTC), compartidos con los códigos para entrar. */
export const CORREOS_AL_DIA = 5;
/** Cuánto tiempo `/api/salud/relojes` dice que una falla no se pudo avisar. */
const SIN_AVISAR_MS = HORA;
const HUELLA_VIEJA_MS = 48 * HORA;
const HUELLAS = 100;

type Estado = {
  /** El día UTC de `enviados`. */
  dia: string;
  enviados: number;
  /** ISO del último correo. */
  ultimo: string | null;
  /** ISO de la última falla que no se pudo avisar: el correo no salió, o ya se llegó al tope del día. */
  sinAvisar: string | null;
  /** De cada falla: cuándo se avisó (`u`) y cuántas veces se repitió desde entonces (`n`). */
  huellas: Record<string, { u: string; n: number }>;
};
/** `reciente`: volvió a pasar desde la última vez que se preguntó (no solo sigue esperando su correo). */
export type Conteo = { huella: string; veces: number; reciente: boolean };
export type Salida = { huella: string; veces: number };
export type Decision = {
  estado: Estado;
  /** Las que van en el correo de ahora, con todas sus veces desde el último aviso. */
  enviar: Salida[];
  /** Las que esperan a `hasta`. */
  esperar: string[];
  hasta: Date | null;
  /** Es el último correo del día. */
  ultimo: boolean;
};

export const VACIO: Estado = { dia: '', enviados: 0, ultimo: null, sinAvisar: null, huellas: {} };

const diaUtc = (d: Date) => d.toISOString().slice(0, 10);
const ms = (iso: unknown) => (typeof iso === 'string' ? Date.parse(iso) : NaN);
const fecha = (iso: unknown) => (Number.isNaN(ms(iso)) ? null : (iso as string));

/** Lo guardado, revisado: lo que no se entiende empieza de cero. */
function leer(v: unknown): Estado {
  const o = (v !== null && typeof v === 'object' ? v : {}) as Partial<Record<keyof Estado, unknown>>;
  const huellas: Estado['huellas'] = {};
  if (o.huellas !== null && typeof o.huellas === 'object') {
    for (const [k, h] of Object.entries(o.huellas as Record<string, { u?: unknown; n?: unknown } | null>)) {
      const u = fecha(h?.u);
      if (u) huellas[k] = { u, n: typeof h?.n === 'number' ? h.n : 0 };
    }
  }
  return {
    dia: typeof o.dia === 'string' ? o.dia : '',
    enviados: typeof o.enviados === 'number' ? o.enviados : 0,
    ultimo: fecha(o.ultimo),
    sinAvisar: fecha(o.sinAvisar),
    huellas,
  };
}

/** Qué sale ahora, qué espera y cómo queda la cuenta. Pura. */
export function decidir(guardado: unknown, fallas: readonly Conteo[], ahora: Date): Decision {
  const antes = leer(guardado);
  const t = ahora.getTime();
  const dia = diaUtc(ahora);
  const estado: Estado = { ...antes, dia, enviados: antes.dia === dia ? antes.enviados : 0, huellas: {} };
  for (const [k, h] of Object.entries(antes.huellas)) if (t - ms(h.u) < HUELLA_VIEJA_MS) estado.huellas[k] = { ...h };

  const nuevas: Conteo[] = [];
  for (const f of fallas) {
    const h = estado.huellas[f.huella];
    if (h && t - ms(h.u) < REPETIR_MS) h.n += f.veces;
    else nuevas.push(f);
  }
  const nada: Decision = { estado, enviar: [], esperar: [], hasta: null, ultimo: false };
  if (nuevas.length === 0) return nada;
  const esperar = nuevas.map((f) => f.huella);

  if (estado.enviados >= CORREOS_AL_DIA) {
    if (nuevas.some((f) => f.reciente)) estado.sinAvisar = ahora.toISOString();
    return { ...nada, esperar, hasta: new Date(Date.parse(`${dia}T00:00:00Z`) + 24 * HORA) };
  }
  const desde = estado.ultimo ? t - ms(estado.ultimo) : Infinity;
  if (desde >= 0 && desde < ENTRE_CORREOS_MS) return { ...nada, esperar, hasta: new Date(t - desde + ENTRE_CORREOS_MS) };

  const enviar = nuevas.map((f) => ({ huella: f.huella, veces: f.veces + (estado.huellas[f.huella]?.n ?? 0) }));
  for (const f of enviar) estado.huellas[f.huella] = { u: ahora.toISOString(), n: 0 };
  // Las más nuevas: las de ahora van al final y se quedan.
  const orden = Object.entries(estado.huellas).sort((a, b) => ms(a[1].u) - ms(b[1].u));
  estado.huellas = Object.fromEntries(orden.slice(-HUELLAS));
  estado.enviados += 1;
  estado.ultimo = ahora.toISOString();
  return { ...nada, enviar, ultimo: estado.enviados === CORREOS_AL_DIA };
}

// En globalThis (como `__lumaDb`): Next empaqueta aparte el arranque y las rutas, y los dos deben ver la misma cuenta.
type Memoria = { estado: unknown; /** Tiene algo que la base no sabe. */ sucia: boolean };
const enProceso = globalThis as unknown as { __lumaAlertasCuenta?: Memoria };
const memoria = (): Memoria => (enProceso.__lumaAlertasCuenta ??= { estado: VACIO, sucia: false });

/** Para las pruebas: como si el proceso acabara de arrancar. */
export function olvidarCuenta() {
  enProceso.__lumaAlertasCuenta = undefined;
}

const mayor = (a: string | null, b: string | null) => (!a || (b && ms(b) > ms(a)) ? b : a);
/** Lo de la base más lo que este proceso anotó mientras no contestaba. */
function juntar(base: unknown, propia: unknown): Estado {
  const a = leer(base);
  const b = leer(propia);
  const huellas = { ...a.huellas };
  for (const [k, h] of Object.entries(b.huellas)) if (!huellas[k] || ms(h.u) > ms(huellas[k].u)) huellas[k] = h;
  const [dia, enviados] = a.dia === b.dia ? [a.dia, Math.max(a.enviados, b.enviados)] : a.dia > b.dia ? [a.dia, a.enviados] : [b.dia, b.enviados];
  return { dia, enviados, ultimo: mayor(a.ultimo, b.ultimo), sinAvisar: mayor(a.sinAvisar, b.sinAvisar), huellas };
}

/** Lo que se espera a la base antes de seguir con la cuenta de la memoria. */
const TOPE_BASE_MS = 10_000;
export async function conTope<T>(p: Promise<T>, tope: number): Promise<T> {
  let reloj: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([p, new Promise<never>((_, no) => (reloj = setTimeout(() => no(new Error('la base no contestó a tiempo')), tope)))]);
  } finally {
    clearTimeout(reloj);
  }
}

/**
 * Lee la cuenta, la cambia y la guarda con su fila bloqueada: si dos procesos llegan a la vez, el segundo ve lo que dejó el
 * primero (como `claimMaintenance`, que cabe en una sentencia). Si la base falla o no contesta, sobre la memoria.
 */
async function cambiar<T extends { estado: Estado }>(db: Db, cambio: (guardado: unknown) => T, tope: number): Promise<T> {
  const m = memoria();
  try {
    const { r, llevaba } = await conTope(
      db.transaction(async (tx) => {
        await tx.execute(sql`set local lock_timeout = '5s'`);
        await tx.insert(systemState).values({ key: CLAVE, value: VACIO }).onConflictDoNothing();
        const [fila] = await tx.select({ value: systemState.value }).from(systemState).where(eq(systemState.key, CLAVE)).for('update');
        const llevaba = m.sucia ? m.estado : null;
        const r = cambio(llevaba ? juntar(fila?.value, llevaba) : fila?.value);
        await tx.update(systemState).set({ value: r.estado, updatedAt: sql`now()` }).where(eq(systemState.key, CLAVE));
        return { r, llevaba };
      }),
      tope,
    );
    if (!llevaba || m.estado === llevaba) {
      m.estado = r.estado;
      m.sucia = false;
    }
    return r;
  } catch {
    const r = cambio(m.estado);
    m.estado = r.estado;
    m.sucia = true;
    return r;
  }
}

/** Reclama el correo de estas fallas: lo que devuelve en `enviar` ya quedó anotado como avisado, y nadie más lo manda. */
export function reclamar(db: Db, fallas: readonly Conteo[], ahora: Date, tope = TOPE_BASE_MS): Promise<Decision> {
  return cambiar(db, (guardado) => decidir(guardado, fallas, ahora), tope);
}

/**
 * El correo reclamado no salió: esas fallas vuelven a estar sin avisar y queda anotado para `/api/salud/relojes`.
 * `pudoSalir`: no se sabe (se agotó la espera); entonces sigue contando para el tope del día.
 */
export async function devolver(db: Db, fallas: readonly Salida[], ahora: Date, opts: { pudoSalir: boolean }, tope = TOPE_BASE_MS): Promise<void> {
  await cambiar(
    db,
    (guardado) => {
      const estado = leer(guardado);
      for (const f of fallas) delete estado.huellas[f.huella];
      if (!opts.pudoSalir) estado.enviados = Math.max(0, estado.enviados - 1);
      estado.sinAvisar = ahora.toISOString();
      return { estado };
    },
    tope,
  );
}

/** ¿Hubo una falla en la última hora que no se pudo avisar por correo? Lanza si la base no contesta. */
export async function faltaPorAvisar(db: Db, ahora: Date): Promise<boolean> {
  const cuando = mayor(leer(await readState(db, CLAVE)).sinAvisar, leer(memoria().estado).sinAvisar);
  return cuando !== null && ahora.getTime() - ms(cuando) < SIN_AVISAR_MS;
}
