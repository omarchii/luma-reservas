import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Avisador } from '@/lib/alertas/avisador';
import { REPETIR_MS, TARDE_MS, leer, sinAvisar, type Almacen, type Registro } from '@/lib/alertas/cuenta';
import { AlreadySentError, type EmailMessage } from '@/lib/email/drivers';

/*
 * Muchas secuencias al azar (con semilla: siempre las mismas) de fallas que llegan, correos que salen, fallan o se cortan,
 * una base que va y viene y reinicios. Lo que nunca debe pasar está en `revisar` y en `resend`.
 */
const MIN = 60_000;
const HORA = 60 * MIN;
const T0 = Date.parse('2026-12-28T00:30:00Z');
const espera = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** mulberry32: números al azar que se repiten con la misma semilla. */
const azar = (semilla: number) => () => {
  semilla = (semilla + 0x6d2b79f5) | 0;
  let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Un reloj propio: el de Vitest espera un temporizador de verdad en cada paso, y aquí son cientos de miles. */
let hora = T0;
let citas: { a: number; n: number; f: () => void }[] = [];
let turno = 0;
const respira = () => new Promise((r) => setImmediate(r));
async function pasa(ms: number) {
  const hasta = hora + ms;
  for (;;) {
    await respira();
    const toca = citas.reduce<(typeof citas)[number] | undefined>((m, c) => (c.a <= hasta && (!m || c.a < m.a || (c.a === m.a && c.n < m.n)) ? c : m), undefined);
    if (!toca) break;
    citas.splice(citas.indexOf(toca), 1);
    hora = Math.max(hora, toca.a);
    toca.f();
  }
  hora = hasta;
}
const deVerdad = Date.now;
beforeEach(() => {
  // Sin `spyOn`: apunta cada llamada, y con cientos de miles se vuelve lentísimo.
  Date.now = () => hora;
  vi.stubGlobal('setTimeout', (f: () => void, ms = 0) => {
    const cita = { a: hora + ms, n: turno++, f };
    citas.push(cita);
    return cita;
  });
  vi.stubGlobal('clearTimeout', (cita: never) => {
    const i = citas.indexOf(cita);
    if (i >= 0) citas.splice(i, 1);
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  Date.now = deVerdad;
});

type Base = 'bien' | 'cae' | 'falla después' | 'lenta';
type Correo = 'bien' | '401' | '409' | '503' | 'corte' | 'corte y llega' | 'colgado';
type Proceso = { v: Avisador; base: Base };
const diaDe = (t: number) => Math.floor(t / (24 * HORA));

async function secuencia(semilla: number, procesos: 1 | 2, fallaLaBase: boolean) {
  hora = T0;
  citas = [];
  const r = azar(semilla);
  const uno = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)]!;
  const dice = (que: string) => `semilla ${semilla}, ${procesos} proceso(s), ${new Date(hora).toISOString()}: ${que}`;

  // La base, que cada proceso puede perder por su lado. `falla después`: guardó, pero la respuesta no llegó.
  let guardado: unknown = null;
  let fila: Promise<unknown> = Promise.resolve();
  const almacenDe = (p: Proceso): Almacen => ({
    leer: async () => structuredClone(guardado),
    cambiar: (fn) => {
      const este = fila.then(async () => {
        const como = p.base;
        if (como === 'cae') throw new Error('sin base');
        if (como === 'lenta') await espera(12_000);
        const { estado, r: resultado } = fn(structuredClone(guardado));
        guardado = JSON.parse(JSON.stringify(estado));
        if (como === 'falla después') throw new Error('se cortó');
        return resultado;
      });
      fila = este.catch(() => {});
      return este;
    },
  });

  // Resend: con la misma llave no manda dos veces en 24 horas, y contesta 409 si otro intento con ella sigue en curso.
  const llaves = new Map<string, { cuerpo: string; a: number }>();
  /** Algún día llegó al quinto correo. */
  let tope = false;
  const llegadas: { a: number; rutas: string[]; de: Proceso; desde: number }[] = [];
  const avisadas: { a: number; rutas: string[] }[] = [];
  const enCurso = new Set<string>();
  /** Quién armó cada correo y cuándo: otro proceso puede acabar de mandarlo. */
  const armados = new Map<string, { de: Proceso; desde: number }>();
  /** Por día, cada llave que se intentó y si gasta del tope: solo una respuesta de Resend la devuelve. */
  const intentos = new Map<string, { dia: number; gasta: boolean }>();
  let correo: Correo = 'bien';
  // Lo que esté mal se junta: un `expect` aquí dentro sería para el avisador otro correo que falló.
  const mal: string[] = [];
  const debe = (bien: boolean, que: string) => void (bien || mal.push(dice(que)));
  const resend = async (m: EmailMessage, quien: Proceso) => {
    const a = Date.now();
    const como = correo;
    const llave = m.idempotencyKey!;
    const { de, desde } = armados.get(llave) ?? { de: quien, desde: a };
    armados.set(llave, { de, desde });
    const rutas = [...new Set(m.text.match(/\/[im]\d+\b/g) ?? [])];
    const intento = { dia: diaDe(a), gasta: true };
    intentos.set(`${intento.dia} ${llave}`, intento);
    if (enCurso.has(llave)) {
      debe(fallaLaBase, 'el mismo correo, dos veces a la vez');
      throw new Error('Resend respondió 409: x');
    }
    enCurso.add(llave);
    // `sendEmail` corta a los 15 segundos.
    await espera(uno([50, 800, 9_000, 14_500]));
    enCurso.delete(llave);
    if (como === '401' || como === '503') intento.gasta = false;
    if (como === '401' || como === '409' || como === '503') throw new Error(`Resend respondió ${como}: x`);
    if (como === 'corte') throw new TypeError('fetch failed');
    const cuerpo = JSON.stringify(m);
    const ya = llaves.get(llave);
    if (ya && a - ya.a < 24 * HORA) {
      debe(cuerpo === ya.cuerpo, 'misma llave, otro cuerpo');
      if (ya.cuerpo !== cuerpo) throw new AlreadySentError();
    } else {
      llaves.set(llave, { cuerpo, a });
      // Sin base, cada proceso lleva su cuenta (README, «Lo que no cubre»): con dos, el tope y las 6 horas son de cada uno.
      const suyas = llegadas.filter((x) => procesos === 1 || !fallaLaBase || x.de === de);
      const hoy = suyas.filter((x) => diaDe(x.a) === diaDe(a));
      debe(hoy.length < 5, 'más de 5 en el día');
      if (!rutas.some((x) => x.startsWith('/i') && !hoy.some((y) => y.rutas.includes(x)))) debe(hoy.length < 3, 'uno sin nada importante y nuevo usó un reservado');
      // Salvo que un correo haya pasado 24 horas sin poderse confirmar: su llave ya no sirve y se arma otro.
      for (const x of rutas) for (const antes of suyas) if (antes.rutas.includes(x)) debe(a - antes.a >= REPETIR_MS - MIN || a - antes.desde >= 24 * HORA - MIN, `${x} repetida`);
      llegadas.push({ a, rutas, de, desde });
      if (llegadas.filter((x) => diaDe(x.a) === diaDe(a)).length >= 5) tope = true;
    }
    avisadas.push({ a, rutas });
    if (como === 'corte y llega') throw new TypeError('fetch failed');
    if (como === 'colgado') await new Promise(() => {});
  };

  const nuevo = (): Proceso => {
    const p = { base: 'bien' } as Proceso;
    p.v = new Avisador({ para: 'dev@ejemplo.mx', almacen: almacenDe(p), enviar: (m) => resend(m, p), decir: () => {} });
    return p;
  };
  const vivos = Array.from({ length: procesos }, nuevo);
  const importantes: { ruta: string; a: number }[] = [];
  /** Unas secuencias son casi puro ruido: ahí se ve si gasta lo reservado. */
  const parte = uno([0.5, 0.1]);
  const llega = (v: Avisador) => {
    const importante = r() < parte;
    // El correo detalla 10 y lo importante va primero: con 10 lugares importantes, todos se ven en él.
    const ruta = `/${importante ? 'i' : 'm'}${Math.floor(r() * (importante ? 10 : 30))}`;
    v.apuntar({ modulo: importante ? 'pagos' : 'avisos', importante, datos: [], error: undefined, marcos: [], aqui: [], ruta });
    if (importante) importantes.push({ ruta, a: Date.now() });
  };

  const ver = (p: Proceso) => p.v.cuenta.ver(structuredClone(guardado), Date.now());
  /** Las rutas que un proceso sabe que siguen sin correo, si su salud lo dice: en rojo por ellas, o porque no tiene base. */
  const enRojo = (p: Proceso) => {
    const e = ver(p);
    const rojo = p.base !== 'bien' || sinAvisar(e, Date.now());
    // La que espera su repetición y ya tuvo correo ese día no lo prende.
    const deHoy = (f: Registro) => f.antes !== undefined && diaDe(Date.parse(f.antes)) === diaDe(Date.now());
    return [e.espera, ...Object.values(e.envios).map((x) => x.fallas)].flatMap((x) => Object.values(x).filter((f) => rojo || deHoy(f)).map((f) => f.ruta));
  };
  const revisar = () => {
    expect(mal).toEqual([]);
    const ahora = Date.now();
    // Toda falla importante de hace más de 15 minutos tiene su correo (o uno de las 6 horas previas), o sigue pendiente y en rojo.
    // Que la salud esté en rojo por otra no la disculpa.
    const pendientes = new Set(vivos.flatMap(enRojo));
    for (const f of importantes) {
      if (ahora - f.a < TARDE_MS + MIN || pendientes.has(f.ruta)) continue;
      expect(avisadas.some((c) => c.rutas.includes(f.ruta) && c.a > f.a - REPETIR_MS - MIN), dice(`${f.ruta} de ${new Date(f.a).toISOString()} sin correo ni marca`)).toBe(true);
    }
    // El tope cuenta lo que de verdad salió: ni menos de lo que llegó, ni más de lo que se intentó.
    const e = leer(guardado);
    if (vivos.some((p) => p.base !== 'bien' || !p.v.cuenta.alDia) || Object.keys(e.envios).length || Date.parse(`${e.dia}T00:00:00Z`) !== diaDe(ahora) * 24 * HORA) return;
    const llegaron = llegadas.filter((x) => diaDe(x.a) === diaDe(ahora)).length;
    const gastaron = [...intentos.values()].filter((x) => x.dia === diaDe(ahora) && x.gasta).length;
    comparadas++;
    expect(e.enviados.length >= llegaron && e.enviados.length <= gastaron, dice(`la cuenta dice ${e.enviados.length}; llegaron ${llegaron} y se intentaron ${gastaron}`)).toBe(true);
  };
  let comparadas = 0;

  for (let paso = 0; paso < 60; paso++) {
    const n = r();
    const p = uno(vivos);
    if (n < 0.5) llega(p.v);
    else if (n < 0.62) correo = uno(['bien', 'bien', 'bien', '401', '409', '503', 'corte', 'corte y llega', 'colgado']);
    else if (n < 0.72 && fallaLaBase) p.base = uno(['bien', 'bien', 'cae', 'falla después', 'lenta']);
    else if (n < 0.82 && p.v.porPasar === 0 && p.v.cuenta.alDia && p.base === 'bien') {
      // Un reinicio, también a medio correo. Lo que estaba solo en la memoria se pierde: es un límite que dice el README.
      p.v.detener();
      vivos[vivos.indexOf(p)] = nuevo();
      await pasa(6_000);
    }
    await pasa(uno([0, 200, 1_600, 4_000, 20_000, 3 * MIN, 11 * MIN, 50 * MIN, 2 * HORA]));
    revisar();
  }
  // Todo vuelve a la normalidad: en poco más de un día (lo que dura una llave) no queda nada sin avisar.
  for (const p of vivos) p.base = 'bien';
  correo = 'bien';
  await pasa(30 * HORA);
  revisar();
  const fin = leer(guardado);
  expect([Object.keys(fin.espera), Object.keys(fin.envios), vivos.some((p) => sinAvisar(ver(p), Date.now()))], dice('al final')).toEqual([[], [], false]);
  for (const p of vivos) p.v.detener();
  return { correos: llegadas.length, topado: tope, comparadas };
}

// Para buscar más a fondo en local: AZAR=200 pnpm vitest run tests/alertas-azar.test.ts
const SECUENCIAS = Number(process.env.AZAR ?? 40);
it.each([
  [1, 'que va y viene', true],
  [2, 'sana', false],
  [2, 'que va y viene', true],
] as const)('con %i proceso(s) y la base %s: ninguna importante sin correo ni marca, nunca más de 5 al día, y la cuenta dice lo que salió', { timeout: SECUENCIAS * 5_000 }, async (procesos, _como, fallaLaBase) => {
  let correos = 0;
  let topadas = 0;
  let comparadas = 0;
  for (let s = 1; s <= SECUENCIAS; s++) {
    const x = await secuencia(s * 7919 + procesos, procesos, fallaLaBase);
    correos += x.correos;
    comparadas += x.comparadas;
    if (x.topado) topadas++;
  }
  // Que de verdad se haya probado: muchos correos, días que llegaron al tope y muchas veces con qué comparar la cuenta.
  expect(comparadas).toBeGreaterThan(SECUENCIAS * 5);
  expect(correos).toBeGreaterThan(SECUENCIAS * 2);
  expect(topadas).toBeGreaterThan(SECUENCIAS / 10);
});
