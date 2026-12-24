import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash, randomUUID } from 'node:crypto';
import { AlreadySentError, type EmailMessage } from '@/lib/email/drivers';
import { correoDeFallas } from './correo';
import { Cuenta, EN_ESPERA, VARIAS, conTope, meter, type Almacen, type Fallas, type Fracaso } from './cuenta';
import { codigoDe, tipoDe, type Marco } from './falla';
import { crearBuscador } from './lugar';
import type { Clase } from './reglas';

/*
 * Junta las fallas que llegan y manda su correo. Apuntar es inmediato y solo toca la memoria; lo demás pasa en una vuelta
 * aparte, de una en una: lleva lo nuevo a la cuenta (`cuenta.ts`), reclama el correo que toque, lo manda y lo confirma.
 * Siempre queda programada otra vuelta: así se retoma lo que esperaba su hora, lo que dejó a medias un proceso que se
 * reinició y lo que no se pudo guardar.
 */

/** La primera vuelta tras una falla: alcanza a juntar lo que anota Next con lo de `onRequestError`. */
const PRIMERA_VUELTA_MS = 1_500;
/** Entre vueltas: un aluvión no le pega a la base más que esto, y un reinicio pierde a lo más estos segundos. */
const ENTRE_VUELTAS_MS = 5_000;
/** Sin fallas nuevas: por si otro proceso dejó algo. */
const CADA_MS = 10 * 60_000;
/** Con algo sin guardar en la base. */
const SIN_GUARDAR_MS = 60_000;
/** Lo que se espera al correo. `sendEmail` ya corta a los 15 segundos. */
const TOPE_CORREO_MS = 30_000;
/** El mismo error, visto por los dos lados, cuenta una vez. */
const MISMO_ERROR_MS = 10_000;

type Pendiente = Clase & { tipo: string; codigo: string | null; marcos: Marco[]; aqui: Marco[]; ruta: string | null; veces: number; desde: number; ultima: number };
export type Llegada = Clase & { /** De donde salen el tipo y el código. */ datos: readonly unknown[]; error: unknown; marcos: Marco[]; /** La pila de donde se anotó; vacía si no la anotó nadie (`onRequestError`). */ aqui: Marco[]; ruta: string | null };
export type OpcionesAvisador = {
  para: string;
  almacen: Almacen;
  enviar: (m: EmailMessage) => Promise<void>;
  /** El registro de siempre, sin el enganche. */
  decir: (texto: string) => void;
};

export class Avisador {
  readonly cuenta: Cuenta;
  private readonly pendientes = new Map<string, Pendiente>();
  private readonly vistos = new WeakMap<object, { a: number; p: Pendiente }>();
  private readonly rafagas = new Map<string, number[]>();
  /** Encendido mientras se arma y se manda un correo: lo que se anote ahí no es otra falla. */
  private readonly avisando = new AsyncLocalStorage<true>();
  /** Fuera de la petición que falló: el correo no hereda su contexto de Next, ni lo mantiene en memoria. */
  private readonly aparte = AsyncLocalStorage.snapshot();
  private readonly buscador = crearBuscador(process.cwd());
  private reloj?: { t: ReturnType<typeof setTimeout>; a: number };
  private acabo = -Infinity;
  private enCurso?: Promise<void>;
  private detenido = false;

  constructor(private readonly o: OpcionesAvisador) {
    this.cuenta = new Cuenta(o.almacen);
    // Retoma lo que dejó el proceso anterior.
    this.programar(Date.now() + ENTRE_VUELTAS_MS);
  }

  get mandando() {
    return this.avisando.getStore() === true;
  }
  /** Cuántas fallas distintas no han pasado a la cuenta. */
  get porPasar() {
    return this.pendientes.size;
  }
  /** Para las pruebas. */
  detener() {
    this.detenido = true;
    // Node recorre todos los que siguen encendidos en cada promesa: con cientos de avisadores, se nota.
    this.avisando.disable();
    clearTimeout(this.reloj?.t);
    this.reloj = undefined;
  }

  apuntar(f: Llegada) {
    const ahora = Date.now();
    const objeto = f.error !== null && typeof f.error === 'object' ? f.error : null;
    const visto = objeto && this.vistos.get(objeto);
    if (visto && ahora - visto.a < MISMO_ERROR_MS) {
      visto.p.ruta ??= f.ruta;
      return;
    }
    let veces = 1;
    if (f.tras) {
      // Solo cuenta si llegan varias seguidas: una sola no dice nada.
      const horas = (this.rafagas.get(f.tras.clave) ?? []).filter((x) => ahora - x < f.tras!.en);
      horas.push(ahora);
      if (horas.length < f.tras.veces) return void this.rafagas.set(f.tras.clave, horas);
      this.rafagas.delete(f.tras.clave);
      veces = horas.length;
    }
    const tipo = tipoDe(f.datos);
    const codigo = codigoDe(f.datos);
    const pila = [...f.marcos, ...f.aqui];
    const clave = [f.modulo, tipo, codigo, ...(pila.length ? pila.map((m) => `${m.archivo}:${m.renglon}:${m.columna}`) : [f.ruta])].join('|');
    const nueva: Pendiente = { modulo: f.modulo, importante: f.importante, ajena: f.ajena, tipo, codigo, marcos: f.marcos, aqui: f.aqui, ruta: f.ruta, veces: 0, desde: ahora, ultima: ahora };
    let p = this.pendientes.get(clave);
    if (!p && this.pendientes.size >= EN_ESPERA) {
      // Demasiadas distintas en unos segundos: se cuentan juntas.
      p = this.pendientes.get(VARIAS);
      if (!p) this.pendientes.set(VARIAS, (p = { ...nueva, marcos: [], aqui: [], ruta: null }));
      p.importante ||= f.importante;
      if (!f.ajena) p.ajena = undefined;
    }
    if (!p) this.pendientes.set(clave, (p = nueva));
    p.veces += veces;
    p.ultima = ahora;
    if (objeto) this.vistos.set(objeto, { a: ahora, p });
    this.programar(Math.max(ahora + PRIMERA_VUELTA_MS, this.acabo + ENTRE_VUELTAS_MS));
  }

  /** Una sola vuelta programada: la más próxima. */
  private programar(a: number) {
    if (this.detenido || (this.reloj && this.reloj.a <= a)) return;
    clearTimeout(this.reloj?.t);
    const t = this.aparte(() =>
      setTimeout(() => {
        this.reloj = undefined;
        void this.darVuelta();
      }, Math.max(0, a - Date.now())),
    );
    t.unref?.();
    this.reloj = { t, a };
  }

  /** Nunca lanza. Si ya hay una en curso, es esa. */
  darVuelta(): Promise<void> {
    return (this.enCurso ??= this.vuelta()
      .catch((err: unknown) => {
        this.anotar('[alertas] falló una vuelta de avisos de errores:', err);
        return null;
      })
      .then((siguiente) => {
        this.enCurso = undefined;
        this.acabo = Date.now();
        // Aquí, y no antes: el temporizador que sonó con la vuelta en curso ya no está.
        const pronto = this.acabo + ENTRE_VUELTAS_MS;
        if (this.pendientes.size > 0) this.programar(pronto);
        if (siguiente !== null) this.programar(Math.max(siguiente, pronto));
        this.programar(this.acabo + (this.cuenta.alDia ? CADA_MS : SIN_GUARDAR_MS));
      }));
  }

  private async vuelta(): Promise<number | null> {
    const tomadas = [...this.pendientes];
    this.pendientes.clear();
    const fallas: Fallas = {};
    try {
      for (const [clave, p] of tomadas) {
        const anotada = await this.ubicar(p.aqui, true);
        // Si no viene el error (solo su resumen) o su pila es toda de librerías, queda donde se anotó.
        const lugar = (await this.ubicar(p.marcos)) ?? anotada;
        const donde = anotada === lugar ? null : anotada;
        // Por su lugar en el código y no por la pila: la misma falla puede venir de dos partes compiladas. Y por dónde se anotó:
        // un mismo error nace en un solo renglón aunque lo que falló sea otra cosa.
        const huella = clave === VARIAS ? VARIAS : createHash('sha256').update([p.modulo, p.tipo, p.codigo, lugar ?? p.ruta, donde].join('|')).digest('hex').slice(0, 16);
        meter(fallas, huella, {
          ...{ modulo: p.modulo, tipo: p.tipo, codigo: p.codigo, lugar, ruta: p.ruta, importante: p.importante, veces: p.veces },
          ...(donde && { donde }),
          ...(p.ajena && { ajena: true }),
          desde: new Date(p.desde).toISOString(),
          ultima: new Date(p.ultima).toISOString(),
        });
      }
    } finally {
      this.buscador.soltar();
    }

    const { envio, siguiente } = await this.cuenta.anotarYReclamar(fallas, Date.now(), randomUUID());
    if (!envio) return siguiente;
    const como = await this.mandar(envio);
    const r = como === null ? await this.cuenta.confirmar(envio.id, Date.now()) : await this.cuenta.fracasar(envio.id, Date.now(), como);
    return r.siguiente;
  }

  /** Una que no se puede ubicar va sin su lugar: no detiene a las demás. */
  private ubicar(marcos: Marco[], sinEnvoltorios = false): Promise<string | null> {
    return this.buscador.buscar(marcos, sinEnvoltorios).catch(() => null);
  }

  /** null si salió. */
  private async mandar(envio: { id: string; fallas: Fallas; ultimoDelDia: boolean }): Promise<Fracaso | null> {
    try {
      // El cuerpo sale solo de lo guardado: un reintento manda exactamente lo mismo con la misma llave.
      const correo = { to: this.o.para, ...correoDeFallas(Object.values(envio.fallas), envio), idempotencyKey: `falla-${envio.id}` };
      await conTope(this.avisando.run(true, async () => this.o.enviar(correo)), TOPE_CORREO_MS);
      return null;
    } catch (err) {
      // Esa llave ya mandó su correo (con otro texto: hubo un despliegue en medio).
      if (err instanceof AlreadySentError) return null;
      this.anotar('[alertas] no se pudo mandar el aviso de errores:', err);
      const estado = estadoDeResend(err);
      // 409: otro intento con la misma llave sigue en curso; no se sabe cómo acabó.
      if (estado === null || estado === 409) return 'incierto';
      return estado >= 500 ? 'error' : 'rechazado';
    }
  }

  /** Solo el tipo y el estado, nunca el mensaje: trae el correo. */
  private anotar(texto: string, err: unknown) {
    try {
      const estado = estadoDeResend(err);
      this.o.decir(`${texto} ${[tipoDe([err]), estado ? `HTTP ${estado}` : codigoDe([err])].filter(Boolean).join(' ')}`);
    } catch {
      // Ni el registro: no hay más que hacer.
    }
  }
}

/** El estado con que contestó Resend (`resendDriver`), o null si no contestó. */
function estadoDeResend(err: unknown): number | null {
  const n = err instanceof Error ? /^Resend respondió ([45]\d{2}):/.exec(err.message)?.[1] : undefined;
  return n ? Number(n) : null;
}
