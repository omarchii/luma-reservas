import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Avisador } from '@/lib/alertas/avisador';
import { REPETIR_MS, TARDE_MS, leer, sinAvisar, type Almacen } from '@/lib/alertas/cuenta';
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
beforeEach(() => {
  vi.spyOn(Date, 'now').mockImplementation(() => hora);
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
  vi.restoreAllMocks();
});

async function secuencia(semilla: number, procesos: 1 | 2) {
  hora = T0;
  citas = [];
  const r = azar(semilla);
  const uno = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)]!;
  const dice = (que: string) => `semilla ${semilla}, ${procesos} proceso(s), ${new Date(hora).toISOString()}: ${que}`;

  // La base. `falla después`: guardó, pero la respuesta no llegó.
  let guardado: unknown = null;
  let base: 'bien' | 'cae' | 'falla después' | 'lenta' = 'bien';
  let fila: Promise<unknown> = Promise.resolve();
  const almacen: Almacen = {
    leer: async () => structuredClone(guardado),
    cambiar: (fn) => {
      const este = fila.then(async () => {
        const como = base;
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
  };

  // Resend: con la misma llave no manda dos veces en 24 horas.
  const llaves = new Map<string, { cuerpo: string; a: number }>();
  /** Algún día llegó al quinto correo. */
  let tope = false;
  const llegadas: { a: number; rutas: string[] }[] = [];
  const avisadas: { a: number; rutas: string[] }[] = [];
  let correo: 'bien' | '401' | '503' | 'corte' | 'corte y llega' | 'colgado' = 'bien';
  // Lo que esté mal se junta: un `expect` aquí dentro sería para el avisador otro correo que falló.
  const mal: string[] = [];
  const debe = (bien: boolean, que: string) => void (bien || mal.push(dice(que)));
  const resend = async (m: EmailMessage) => {
    const a = Date.now();
    const como = correo;
    const rutas = [...new Set(m.text.match(/\/[im]\d+\b/g) ?? [])];
    await espera(uno([50, 800, 9_000]));
    if (como === '401' || como === '503') throw new Error(`Resend respondió ${como}: x`);
    if (como === 'corte') throw new TypeError('fetch failed');
    const cuerpo = JSON.stringify(m);
    const ya = llaves.get(m.idempotencyKey!);
    if (ya && a - ya.a < 24 * HORA) {
      debe(cuerpo === ya.cuerpo, 'misma llave, otro cuerpo');
      if (ya.cuerpo !== cuerpo) throw new AlreadySentError();
    } else {
      llaves.set(m.idempotencyKey!, { cuerpo, a });
      const hoy = llegadas.filter((x) => Math.floor(x.a / (24 * HORA)) === Math.floor(a / (24 * HORA)));
      debe(hoy.length < 5, 'más de 5 en el día');
      if (!rutas.some((x) => x.startsWith('/i'))) debe(hoy.length < 3, 'uno menor usó un reservado');
      for (const x of rutas) for (const antes of llegadas) if (antes.rutas.includes(x)) debe(a - antes.a >= REPETIR_MS - MIN, `${x} repetida`);
      if (hoy.length === 4) tope = true;
      llegadas.push({ a, rutas });
    }
    avisadas.push({ a, rutas });
    if (como === 'corte y llega') throw new TypeError('fetch failed');
    if (como === 'colgado') await new Promise(() => {});
  };

  const nuevo = () => new Avisador({ para: 'dev@ejemplo.mx', almacen, enviar: resend, decir: () => {} });
  const vivos = Array.from({ length: procesos }, nuevo);
  const importantes: { ruta: string; a: number }[] = [];
  /** Unas secuencias son casi puro ruido: ahí se ve si gasta lo reservado. */
  const parte = uno([0.5, 0.1]);
  const llega = (v: Avisador) => {
    const importante = r() < parte;
    // El correo detalla 10 y lo importante va primero: con 10 lugares importantes, todos se ven en él.
    const ruta = `/${importante ? 'i' : 'm'}${Math.floor(r() * (importante ? 10 : 30))}`;
    v.apuntar({ modulo: importante ? 'pagos' : 'avisos', importante, datos: [], error: undefined, marcos: [], ruta });
    if (importante) importantes.push({ ruta, a: Date.now() });
  };

  /** Toda falla importante de hace más de 15 minutos tiene su correo (o uno de las 6 horas previas), o la salud está en rojo. */
  const revisar = () => {
    expect(mal).toEqual([]);
    if (base !== 'bien') return; // sin base, las dos rutas de salud ya están en rojo
    const ahora = Date.now();
    if (vivos.some((v) => sinAvisar(v.cuenta.ver(structuredClone(guardado)), ahora))) return;
    for (const f of importantes) {
      if (ahora - f.a < TARDE_MS + MIN) continue;
      expect(avisadas.some((c) => c.rutas.includes(f.ruta) && c.a > f.a - REPETIR_MS - MIN), dice(`${f.ruta} de ${new Date(f.a).toISOString()} sin correo ni marca`)).toBe(true);
    }
  };

  for (let paso = 0; paso < 60; paso++) {
    const n = r();
    const v = uno(vivos);
    if (n < 0.5) llega(v);
    else if (n < 0.62) correo = uno(['bien', 'bien', 'bien', '401', '503', 'corte', 'corte y llega', 'colgado']);
    else if (n < 0.72 && procesos === 1) base = uno(['bien', 'bien', 'cae', 'falla después', 'lenta']);
    else if (n < 0.82 && v.porPasar === 0 && v.cuenta.alDia && base === 'bien') {
      // Un reinicio, también a medio correo. Lo que estaba solo en la memoria se pierde: es un límite que dice el README.
      v.detener();
      vivos[vivos.indexOf(v)] = nuevo();
      await pasa(6_000);
    }
    await pasa(uno([0, 200, 1_600, 4_000, 20_000, 3 * MIN, 11 * MIN, 50 * MIN, 2 * HORA]));
    revisar();
  }
  // Todo vuelve a la normalidad: en poco más de un día (lo que dura una llave) no queda nada sin avisar.
  base = 'bien';
  correo = 'bien';
  await pasa(30 * HORA);
  revisar();
  const fin = leer(guardado);
  expect([Object.keys(fin.espera), Object.keys(fin.envios), vivos.some((v) => sinAvisar(v.cuenta.ver(structuredClone(guardado)), Date.now()))], dice('al final')).toEqual([[], [], false]);
  for (const v of vivos) v.detener();
  return { correos: llegadas.length, topado: tope };
}

// Para buscar más a fondo en local: AZAR=200 pnpm vitest run tests/alertas-azar.test.ts
const SECUENCIAS = Number(process.env.AZAR ?? 40);
it.each([1, 2] as const)('con %i proceso(s): ninguna importante sin correo ni marca, y nunca más de 5 al día', { timeout: SECUENCIAS * 5_000 }, async (procesos) => {
  let correos = 0;
  let topadas = 0;
  for (let s = 1; s <= SECUENCIAS; s++) {
    const x = await secuencia(s * 7919 + procesos, procesos);
    correos += x.correos;
    if (x.topado) topadas++;
  }
  // Que de verdad se haya probado: muchos correos, y días que llegaron al tope.
  expect(correos).toBeGreaterThan(SECUENCIAS * 2);
  expect(topadas).toBeGreaterThan(SECUENCIAS / 10);
});
