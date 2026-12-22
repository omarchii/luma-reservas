import { eq, sql } from 'drizzle-orm';
import type { Db } from '@/db';
import { systemState } from '@/db/schema';
import type { StateKey } from '@/lib/system-state';

/*
 * La cuenta de los avisos de errores: qué falla ya se avisó, cuál espera su correo y qué correo va en camino. Vive en
 * `system_state`, para que valga tras un reinicio y con dos procesos; si la base no contesta, sigue en la memoria y lo hecho
 * se aplica a la base cuando vuelve. Una falla está siempre en un solo lugar (`espera`, un correo de `envios`, o ya avisada
 * en `huellas`): así ninguna se pierde sin que se note. Guarda huellas (un hash), módulo, tipo, código, lugar en el código,
 * cuentas y horas: ningún dato de nadie (`falla.ts`).
 */

export const CLAVE: StateKey = 'alertas.errores';
const MIN = 60_000;
const HORA = 60 * MIN;
/** La misma falla, a lo más un correo en este tiempo. */
export const REPETIR_MS = 6 * HORA;
/** La que cualquiera de fuera puede provocar (`ajena`), uno al día: así no se come los correos de las demás. */
export const REPETIR_AJENA_MS = 24 * HORA;
/** Entre un correo y otro, y entre un intento y el siguiente. Las fallas distintas que vengan detrás se juntan. */
export const ENTRE_CORREOS_MS = 10 * MIN;
/** Resend gratis da 100 al día (por día UTC), compartidos con los códigos para entrar. */
export const CORREOS_AL_DIA = 5;
/** De esos, los que solo puede usar una falla importante: un día de ruido no calla la de un cobro. */
export const RESERVADOS = 2;
/** Mientras un correo sale, nadie más lo toca. Más que lo que se espera a Resend y a la base. */
export const TURNO_MS = MIN;
/**
 * Lo que dura la llave de un correo en Resend: «Idempotency keys are kept in the system for 24 hours»
 * (resend.com/docs/dashboard/emails/idempotency-keys, leída el 2026-12-22). Hasta entonces se reintenta con la misma llave y
 * el mismo cuerpo, y Resend no lo manda dos veces; después se arma otro.
 */
const LLAVE_MS = 24 * HORA;
/** Una falla que lleva más que esto sin su correo cuenta como no avisada, sea cual sea el motivo. */
export const TARDE_MS = 15 * MIN;
const HUELLA_VIEJA_MS = 48 * HORA;
const HUELLAS = 300;
/** Fallas distintas que esperan; de ahí en adelante se cuentan juntas, sin perder si alguna es importante. */
export const EN_ESPERA = 50;
export const VARIAS = 'varias';

/** Una falla sin avisar. Todo pasó ya por `falla.ts`. */
export type Registro = {
  modulo: string;
  tipo: string;
  codigo: string | null;
  lugar: string | null;
  ruta: string | null;
  importante: boolean;
  /** La puede provocar cualquiera de fuera: nunca usa los reservados ni prende `/api/salud/avisos`. */
  ajena?: boolean;
  veces: number;
  /** ISO de la primera y la última vez desde el último aviso. */
  desde: string;
  ultima: string;
  /** Un correo con ella ya fue rechazado. */
  fallo?: boolean;
};
export type Fallas = Record<string, Registro>;
/** Un correo reclamado que todavía no se confirma. `id` es su llave en Resend. */
export type Envio = {
  id: string;
  /** El día UTC en que gasta del tope; null si Resend contestó que no. */
  dia: string | null;
  desde: string;
  /** Hasta entonces nadie lo toca: está saliendo, o espera su siguiente intento. */
  hasta: string;
  fallidos: number;
  ultimoDelDia: boolean;
  fallas: Fallas;
};
export type Estado = {
  dia: string;
  enviados: number;
  ultimo: string | null;
  /** Ya avisadas: cuándo (`u`) y cuántas veces se repitieron desde entonces (`n`). */
  huellas: Record<string, { u: string; n: number }>;
  espera: Fallas;
  envios: Record<string, Envio>;
};
/** Cómo acabó un intento: `rechazado` (4xx) y `error` (5xx) son respuestas de Resend; `incierto`, un corte o la espera agotada. */
export type Fracaso = 'rechazado' | 'error' | 'incierto';

const vacio = (): Estado => ({ dia: '', enviados: 0, ultimo: null, huellas: {}, espera: {}, envios: {} });
const ms = (iso: string) => Date.parse(iso);
const iso = (t: number) => new Date(t).toISOString();
const diaDe = (t: number) => iso(t).slice(0, 10);
const finDelDia = (t: number) => Date.parse(`${diaDe(t)}T00:00:00Z`) + 24 * HORA;

// —— Lo guardado, revisado: lo que no se entiende se tira. ——
const objeto = (v: unknown): Record<string, unknown> => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const fecha = (v: unknown): string | null => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null);
const texto = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const numero = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);

function leerFallas(v: unknown): Fallas {
  const fallas: Fallas = {};
  for (const [h, r] of Object.entries(objeto(v))) {
    const o = objeto(r);
    const [modulo, tipo, desde, ultima] = [texto(o.modulo), texto(o.tipo), fecha(o.desde), fecha(o.ultima)];
    if (!modulo || !tipo || !desde || !ultima) continue;
    fallas[h] = {
      ...{ modulo, tipo, codigo: texto(o.codigo), lugar: texto(o.lugar), ruta: texto(o.ruta), importante: o.importante === true, veces: numero(o.veces), desde, ultima },
      ...(o.ajena === true && { ajena: true }),
      ...(o.fallo === true && { fallo: true }),
    };
  }
  return fallas;
}
export function leer(v: unknown): Estado {
  const o = objeto(v);
  const e: Estado = { ...vacio(), dia: texto(o.dia) ?? '', enviados: numero(o.enviados), ultimo: fecha(o.ultimo), espera: leerFallas(o.espera) };
  for (const [h, x] of Object.entries(objeto(o.huellas))) {
    const u = fecha(objeto(x).u);
    if (u) e.huellas[h] = { u, n: numero(objeto(x).n) };
  }
  for (const [id, x] of Object.entries(objeto(o.envios))) {
    const w = objeto(x);
    const [desde, hasta, fallas] = [fecha(w.desde), fecha(w.hasta), leerFallas(w.fallas)];
    if (desde && hasta && Object.keys(fallas).length) e.envios[id] = { id, dia: texto(w.dia), desde, hasta, fallidos: numero(w.fallidos), ultimoDelDia: w.ultimoDelDia === true, fallas };
  }
  return e;
}

// —— Las operaciones. Solo cambian su estado y reciben la hora como dato: se pueden repetir sobre la base. ——

/** El día solo avanza: lo que se aplica tarde no regresa la cuenta de hoy. */
function avanzar(e: Estado, t: number) {
  const dia = diaDe(t);
  if (dia <= e.dia) return;
  e.dia = dia;
  e.enviados = 0;
}

function sumar(fallas: Fallas, h: string, r: Registro) {
  const a = fallas[h];
  if (!a) {
    fallas[h] = { ...r };
    return;
  }
  a.veces += r.veces;
  a.importante ||= r.importante;
  // Junta con una que sí es nuestra, ya no es ajena.
  if (!r.ajena) delete a.ajena;
  a.ruta ??= r.ruta;
  if (ms(r.desde) < ms(a.desde)) a.desde = r.desde;
  if (ms(r.ultima) > ms(a.ultima)) a.ultima = r.ultima;
  if (r.fallo) a.fallo = true;
}
const enVarias = (r: Registro): Registro => ({ ...r, modulo: 'varias fallas más', tipo: 'Error', codigo: null, lugar: null, ruta: null });
/** Agrega una falla. Lleno, se juntan primero las que no son importantes. */
export function meter(fallas: Fallas, h: string, r: Registro) {
  if (h === VARIAS) return sumar(fallas, h, enVarias(r));
  if (fallas[h] || Object.keys(fallas).length < EN_ESPERA) return sumar(fallas, h, r);
  const menor = r.importante ? Object.keys(fallas).find((k) => k !== VARIAS && !fallas[k]!.importante) : undefined;
  if (menor === undefined) return sumar(fallas, VARIAS, enVarias(r));
  const quitada = fallas[menor]!;
  delete fallas[menor];
  sumar(fallas, VARIAS, enVarias(quitada));
  sumar(fallas, h, r);
}

/** Llegaron fallas: las ya avisadas (o que van en un correo) suman su cuenta; las demás esperan. */
export function anotar(e: Estado, fallas: Fallas, t: number) {
  avanzar(e, t);
  for (const [h, r] of Object.entries(fallas)) {
    if (h !== VARIAS) {
      if (Object.values(e.envios).some((x) => x.fallas[h])) {
        (e.huellas[h] ??= { u: iso(t), n: 0 }).n += r.veces;
        continue;
      }
      const hace = e.huellas[h] ? t - ms(e.huellas[h].u) : Infinity;
      // Una hora del futuro (el reloj de la máquina se movió) no calla a nadie.
      if (hace < (r.ajena ? REPETIR_AJENA_MS : REPETIR_MS) && hace > -MIN) {
        e.huellas[h]!.n += r.veces;
        continue;
      }
    }
    meter(e.espera, h, r);
  }
}

/** El correo no salió ni saldrá con esa llave: sus fallas vuelven a esperar, con lo que se repitieron. */
function deshacer(e: Estado, envio: Envio) {
  delete e.envios[envio.id];
  for (const [h, r] of Object.entries(envio.fallas)) {
    const n = h === VARIAS ? 0 : (e.huellas[h]?.n ?? 0);
    delete e.huellas[h];
    meter(e.espera, h, { ...r, veces: r.veces + n, fallo: true });
  }
}

const topeDe = (fallas: Fallas) => CORREOS_AL_DIA - (Object.values(fallas).some((r) => r.importante) ? 0 : RESERVADOS);

type Turno = { que: 'reintento'; envio: Envio } | { que: 'nuevo' } | { que: 'esperar'; hasta: number } | null;
/** Qué toca ahora: reintentar un correo, armar uno, esperar a una hora, o nada. */
function turno(e: Estado, t: number): Turno {
  const enviados = e.dia === diaDe(t) ? e.enviados : 0;
  let hasta = Infinity;
  for (const envio of Object.values(e.envios).sort((a, b) => ms(a.desde) - ms(b.desde))) {
    // Uno en camino o en pausa detiene a los demás: si Resend falla, falla para todos. (Una hora del futuro no detiene.)
    const falta = ms(envio.hasta) - t;
    if (falta > 0 && falta <= ENTRE_CORREOS_MS + MIN) return { que: 'esperar', hasta: ms(envio.hasta) };
    if (envio.dia === diaDe(t) || enviados < topeDe(envio.fallas)) return { que: 'reintento', envio };
    hasta = finDelDia(t);
  }
  if (Object.keys(e.espera).length) {
    const desde = e.ultimo ? t - ms(e.ultimo) : Infinity;
    if (enviados >= topeDe(e.espera)) hasta = Math.min(hasta, finDelDia(t));
    else if (desde >= 0 && desde < ENTRE_CORREOS_MS) hasta = Math.min(hasta, ms(e.ultimo!) + ENTRE_CORREOS_MS);
    else return { que: 'nuevo' };
  }
  return hasta === Infinity ? null : { que: 'esperar', hasta };
}

/** Reclama el correo que toque: queda anotado en la cuenta, en el tope y con su turno antes de salir. */
export function reclamar(e: Estado, t: number, id: string): Envio | null {
  avanzar(e, t);
  for (const envio of Object.values(e.envios)) if (t - ms(envio.desde) >= LLAVE_MS) deshacer(e, envio);
  const enCamino = new Set(Object.values(e.envios).flatMap((x) => Object.keys(x.fallas)));
  const quedan = Object.entries(e.huellas).filter(([h, x]) => enCamino.has(h) || (t - ms(x.u) < HUELLA_VIEJA_MS && ms(x.u) - t < MIN));
  e.huellas = Object.fromEntries(quedan.sort((a, b) => ms(a[1].u) - ms(b[1].u)).slice(-HUELLAS));

  const toca = turno(e, t);
  if (!toca || toca.que === 'esperar') return null;
  let envio: Envio;
  if (toca.que === 'reintento') {
    envio = toca.envio;
    if (envio.dia !== e.dia) e.enviados += 1;
  } else {
    e.enviados += 1;
    const fallas: Fallas = {};
    for (const [h, r] of Object.entries(e.espera)) {
      fallas[h] = { ...r, veces: r.veces + (e.huellas[h]?.n ?? 0) };
      if (h !== VARIAS) e.huellas[h] = { u: iso(t), n: 0 };
    }
    e.espera = {};
    envio = { id, dia: e.dia, desde: iso(t), hasta: '', fallidos: 0, ultimoDelDia: e.enviados === CORREOS_AL_DIA, fallas };
    e.envios[id] = envio;
  }
  envio.dia = e.dia;
  envio.hasta = iso(t + TURNO_MS);
  e.ultimo = iso(t);
  return envio;
}

/** Sobre la base, un correo que este proceso reclamó mientras no contestaba. Repetirlo no lo cuenta dos veces. */
function imponer(e: Estado, envio: Envio, t: number) {
  avanzar(e, t);
  if (envio.dia === e.dia && e.envios[envio.id]?.dia !== e.dia) e.enviados += 1;
  for (const otro of Object.values(e.envios)) if (otro.id !== envio.id && Object.keys(otro.fallas).every((h) => envio.fallas[h])) delete e.envios[otro.id];
  for (const h of Object.keys(envio.fallas)) {
    delete e.espera[h];
    if (h !== VARIAS) e.huellas[h] = { u: iso(t), n: 0 };
  }
  // La base sí alcanzó a guardar este reclamo, con otras fallas que aquí no se sabían: esas no van en el correo, y esperan.
  for (const [h, r] of Object.entries(e.envios[envio.id]?.fallas ?? {})) {
    if (envio.fallas[h]) continue;
    delete e.huellas[h];
    meter(e.espera, h, r);
  }
  e.envios[envio.id] = structuredClone(envio);
  if (!e.ultimo || ms(e.ultimo) < t) e.ultimo = iso(t);
}

/** Salió: desde ahora cuentan las 6 horas de sus fallas. */
export function confirmar(e: Estado, id: string, t: number) {
  const envio = e.envios[id];
  if (!envio) return;
  delete e.envios[id];
  for (const h of Object.keys(envio.fallas)) if (h !== VARIAS) e.huellas[h] = { u: iso(t), n: e.huellas[h]?.n ?? 0 };
}

/** No salió, o no se sabe. Solo una respuesta de Resend devuelve el correo al tope del día. */
export function fracasar(e: Estado, id: string, t: number, como: Fracaso) {
  const envio = e.envios[id];
  if (!envio) return;
  if (como !== 'incierto') {
    if (envio.dia !== null && envio.dia === e.dia) e.enviados = Math.max(0, e.enviados - 1);
    envio.dia = null;
  }
  // La pausa cuenta desde este intento, también para el correo que se arme de nuevo.
  e.ultimo = iso(t);
  // Rechazado y sin un intento incierto antes: no salió. Con uno incierto, la misma llave es lo que evita repetirlo.
  if (como === 'rechazado' && envio.fallidos === 0) return deshacer(e, envio);
  envio.fallidos += 1;
  envio.hasta = iso(t + ENTRE_CORREOS_MS);
}

/** ¿Hay una falla que no se pudo avisar? El correo no salió, se acabó el tope de hoy, o lleva demasiado esperando. */
export function sinAvisar(e: Estado, t: number): boolean {
  const enviados = e.dia === diaDe(t) ? e.enviados : 0;
  const tarde = (r: Registro) => r.fallo === true || t - ms(r.desde) >= TARDE_MS || ms(r.desde) - t >= MIN;
  const nuestras = (fallas: Fallas) => Object.values(fallas).filter((r) => !r.ajena);
  return (
    nuestras(e.espera).some((r) => tarde(r) || enviados >= CORREOS_AL_DIA - (r.importante ? 0 : RESERVADOS)) ||
    Object.values(e.envios).some((x) => nuestras(x.fallas).some((r) => x.fallidos > 0 || tarde(r)))
  );
}

// —— Dónde se guarda. ——

/** Cambia la cuenta de una sola vez: nadie más la lee ni la escribe mientras tanto. */
export type Almacen = { cambiar: <R>(fn: (guardado: unknown) => { estado: Estado; r: R }) => Promise<R>; leer: () => Promise<unknown> };

/** En `system_state`, con la fila bloqueada: el segundo proceso ve lo que dejó el primero (como `claimMaintenance`). */
export function almacenEnBase(pedir: () => Db): Almacen {
  return {
    cambiar: async (fn) =>
      pedir().transaction(async (tx) => {
        await tx.execute(sql`set local lock_timeout = '5s'`);
        await tx.insert(systemState).values({ key: CLAVE, value: vacio() }).onConflictDoNothing();
        const [fila] = await tx.select({ value: systemState.value }).from(systemState).where(eq(systemState.key, CLAVE)).for('update');
        const { estado, r } = fn(fila?.value);
        await tx.update(systemState).set({ value: estado, updatedAt: sql`now()` }).where(eq(systemState.key, CLAVE));
        return r;
      }),
    leer: async () => (await pedir().select({ value: systemState.value }).from(systemState).where(eq(systemState.key, CLAVE)))[0]?.value,
  };
}

const TOPE_BASE_MS = 10_000;
export async function conTope<T>(p: Promise<T>, tope: number): Promise<T> {
  let reloj: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([p, new Promise<never>((_, no) => (reloj = setTimeout(() => no(Object.assign(new Error('no contestó a tiempo'), { name: 'TimeoutError' })), tope)))]);
  } finally {
    clearTimeout(reloj);
  }
}

type Operacion = { que: 'anotar'; fallas: Fallas; t: number } | { que: 'otra'; aplicar: (e: Estado) => void };
export type Resultado = { envio: Envio | null; /** Cuándo volver a preguntar; null si no hay nada pendiente. */ siguiente: number | null };

/**
 * La cuenta de un proceso. Cada cambio va a la base; si falla, se hace sobre lo último que se supo y se apunta en `falta`,
 * que se aplica en orden en el siguiente cambio que sí llegue. Se usa de una en una (la vuelta del avisador).
 */
export class Cuenta {
  private sabido: Estado = vacio();
  private falta: Operacion[] = [];
  constructor(
    private readonly almacen: Almacen,
    private readonly tope = TOPE_BASE_MS,
  ) {}

  /** ¿Todo lo hecho llegó a la base? */
  get alDia() {
    return this.falta.length === 0;
  }

  anotarYReclamar(fallas: Fallas, t: number, id: string): Promise<Resultado> {
    return this.cambiar(
      (e) => {
        anotar(e, fallas, t);
        return reclamar(e, t, id);
      },
      (envio) => {
        const copia = envio && structuredClone(envio);
        return [{ que: 'anotar', fallas: structuredClone(fallas), t }, ...(copia ? [{ que: 'otra' as const, aplicar: (e: Estado) => imponer(e, copia, t) }] : [])];
      },
      t,
    );
  }
  confirmar(id: string, t: number): Promise<Resultado> {
    return this.simple((e) => confirmar(e, id, t), t);
  }
  fracasar(id: string, t: number, como: Fracaso): Promise<Resultado> {
    return this.simple((e) => fracasar(e, id, t, como), t);
  }
  /** Lo guardado más lo que falta por guardar. */
  ver(guardado: unknown): Estado {
    return this.poner(leer(guardado));
  }

  private simple(aplicar: (e: Estado) => void, t: number) {
    return this.cambiar(
      (e) => {
        aplicar(e);
        return null;
      },
      () => [{ que: 'otra', aplicar }],
      t,
    );
  }
  private poner(e: Estado): Estado {
    for (const o of this.falta) {
      if (o.que === 'anotar') anotar(e, structuredClone(o.fallas), o.t);
      else o.aplicar(e);
    }
    return e;
  }
  private async cambiar(fn: (e: Estado) => Envio | null, despues: (r: Envio | null) => Operacion[], t: number): Promise<Resultado> {
    const hacer = (e: Estado) => {
      const envio = fn(e);
      const toca = turno(e, t);
      return { estado: e, r: { envio: envio && structuredClone(envio), siguiente: !toca ? null : toca.que === 'esperar' ? toca.hasta : t } };
    };
    let tarde = false;
    try {
      let quedo: Estado | undefined;
      const r = await conTope(
        this.almacen.cambiar((guardado) => {
          // Ya se siguió en la memoria: guardarlo ahora lo haría dos veces.
          if (tarde) throw new Error('la base contestó tarde');
          const x = hacer(this.poner(leer(guardado)));
          quedo = structuredClone(x.estado);
          return x;
        }),
        this.tope,
      );
      this.sabido = quedo!;
      this.falta = [];
      return r;
    } catch {
      tarde = true;
      const { estado, r } = hacer(this.sabido);
      this.sabido = estado;
      for (const o of despues(r.envio)) this.apuntar(o);
      return r;
    }
  }
  /** Dos anotaciones seguidas se juntan: con la base caída por horas, esto no crece. */
  private apuntar(o: Operacion) {
    if (o.que === 'anotar' && Object.keys(o.fallas).length === 0) return;
    const antes = this.falta.at(-1);
    if (o.que !== 'anotar' || antes?.que !== 'anotar' || o.t - antes.t >= HORA) return void this.falta.push(o);
    for (const [h, r] of Object.entries(o.fallas)) meter(antes.fallas, h, r);
  }
}
