import { DrizzleQueryError } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { toActionError } from '@/lib/action-result';
import { Avisador } from '@/lib/alertas/avisador';
import { almacenEnBase } from '@/lib/alertas/cuenta';
import { alFallarPeticion, darVuelta, instalarAlertas, pendientes, quitarAlertas } from '@/lib/alertas/enganche';
import type { Marco } from '@/lib/alertas/falla';
import * as lugar from '@/lib/alertas/lugar';
import type { EmailMessage } from '@/lib/email/drivers';
import { revisarAvisos } from '@/lib/alertas/relojes';
import { GENERIC_ERROR } from '@/lib/messages';
import { createTestDb } from './helpers/db';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/session', () => ({}));

const PARA = 'dev@ejemplo.mx';
const sinBase = { transaction: () => Promise.reject(new Error('sin base')) } as unknown as Db;
const contexto = (routePath: string, routeType = 'render') => ({ routePath, routeType });

let correos: EmailMessage[];
let registro: ReturnType<typeof vi.fn>;
let deVerdad: typeof console.error;
let enviar: ReturnType<typeof vi.fn<(m: EmailMessage) => Promise<void>>>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: new Date('2026-12-28T15:00:00Z') });
  correos = [];
  deVerdad = console.error;
  registro = vi.fn();
  console.error = registro as unknown as typeof console.error;
  enviar = vi.fn(async (m: EmailMessage) => void correos.push(m));
});
afterEach(() => {
  quitarAlertas();
  console.error = deVerdad;
  vi.useRealTimers();
  vi.restoreAllMocks();
});
const instalar = (db: Db = sinBase) => instalarAlertas({ para: PARA, almacen: almacenEnBase(() => db), enviar });
const pasa = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe('el enganche', () => {
  it('el registro sale idéntico y la primera falla se avisa enseguida', async () => {
    instalar();
    const err = new Error('secreto');
    const args = ['[reloj] falló', err, { a: 1 }];
    console.error(...args);
    expect(registro.mock.calls).toEqual([args]);
    expect(registro.mock.calls[0]![1]).toBe(err);
    await pasa(3_000);
    expect(correos).toHaveLength(1);
    expect(correos[0]!.to).toBe(PARA);
    expect(correos[0]!.text).toContain('reloj · Error');
    expect(correos[0]!.text).toContain('Railway › app › Logs');
    expect(correos[0]!.text).toContain('10:00');
  });
  it('una sola vez por proceso, y al quitarlo queda el de antes', () => {
    expect(instalar()).toBe(true);
    const envuelto = console.error;
    expect(instalar()).toBe(false);
    expect(console.error).toBe(envuelto);
    quitarAlertas();
    expect(console.error).toBe(registro);
  });
  it('el mismo error por los dos lados cuenta una vez, y toma la ruta', async () => {
    instalar();
    const err = new TypeError('x');
    console.error(err); // Next lo anota y luego llama a onRequestError
    alFallarPeticion(err, contexto('/panel/alumnas/[id]'));
    await pasa(3_000);
    expect(correos).toHaveLength(1);
    expect(correos[0]!.text).toContain('/panel/alumnas/[id]');
    expect(correos[0]!.text).toContain('1 vez');
  });
  it('si solo se anotó el resumen, o la pila es de librerías, dice dónde se anotó', async () => {
    const { marcosDe } = await import('@/lib/alertas/falla');
    const e = new Error('x');
    e.stack = 'Error: x\n    at q (/app/node_modules/pg/lib/client.js:5:6)';
    expect(marcosDe(e)).toHaveLength(1);
    instalar();
    const anota = new Function('c', 'e', 'c.error("[reloj] falló", e)\n//# sourceURL=/app/src/lib/booking/clock.ts');
    anota(console, e);
    anota(console, 'PostgresError 40001');
    await pasa(3_000);
    expect(correos[0]!.text.match(/src\/lib\/booking\/clock\.ts:\d+/g)).toHaveLength(2);
    expect(correos[0]!.text).toContain('PostgresError 40001');
  });
  it('sin instalar (sin ALERTAS_CORREO), onRequestError no hace nada', async () => {
    alFallarPeticion(new Error('x'), contexto('/panel'));
    await pasa(60_000);
    expect(enviar).not.toHaveBeenCalled();
  });
  it('redirect y notFound no avisan', async () => {
    instalar();
    alFallarPeticion(Object.assign(new Error('NEXT_REDIRECT'), { digest: 'NEXT_REDIRECT;replace;/entrar;307;' }), contexto('/panel'));
    await pasa(60_000);
    expect(enviar).not.toHaveBeenCalled();
  });
});

describe('sin datos personales, de salud ni de pago', () => {
  const DATOS = ['ana.lopez@correo.com', 'Ana López', '9981234567', '482913', '4242424242424242', 'embarazo de 5 meses', 'tok_live_abc123', '8f14e45f-ceea-467f-9d2c-1f0b6f1c2a11'];
  it('ni en el asunto, ni en el texto, ni en el HTML, ni en lo que se guarda', async () => {
    vi.useRealTimers();
    const db = await createTestDb();
    instalar(db);
    const todo = DATOS.join(' | ');
    const consulta = new DrizzleQueryError(`insert into student values ($1) -- ${todo}`, DATOS, Object.assign(new Error(`Key (email)=(${todo})`), { code: '23505', detail: todo }));
    const plano = Object.assign(new Error(todo), { name: todo, code: DATOS[3], datos: DATOS });
    console.error(`[compra] la pasarela no abrió el cobro del pago ${DATOS[7]} de ${todo}`, plano, { tarjeta: DATOS[4] });
    console.error('[correo] no salió', todo);
    console.error('Error en una acción', { error: todo, sql: todo });
    console.error(consulta);
    alFallarPeticion(new Error(todo), contexto(`/clase/${DATOS[7]}?correo=${DATOS[0]}`));
    await darVuelta();
    expect(correos).toHaveLength(1);
    const { rows } = (await db.execute(`select value::text as v from system_state where key = 'alertas.errores'`)) as unknown as { rows: { v: string }[] };
    expect(rows).toHaveLength(1);
    const salida = `${JSON.stringify(correos)} ${rows[0]!.v}`;
    for (const dato of DATOS) expect(salida, dato).not.toContain(dato);
    expect(salida).not.toMatch(/Failed query|params|insert into/i);
    expect(correos[0]!.text).toContain('DrizzleQueryError 23505');
  });
});

describe('sin repetirse y sin estorbar', () => {
  it('un aluvión no llena la memoria ni manda más de un correo', async () => {
    instalar();
    for (let i = 0; i < 5_000; i++) {
      const e = new Error(`falla ${i}`);
      e.stack = `Error: falla ${i}\n    at f (/app/src/lib/x${i}.ts:${i + 1}:1)`;
      console.error('[pagos] falló', e);
    }
    expect(pendientes()).toBeLessThanOrEqual(51);
    await pasa(5 * 60_000);
    expect(correos).toHaveLength(1);
    expect(correos[0]!.text.length).toBeLessThan(6_000);
  });
  it('la misma, 40 veces en 7 horas: dos correos, el segundo con la cuenta', async () => {
    instalar();
    const falla = () => {
      const e = new Error('x');
      e.stack = 'Error: x\n    at f (/app/src/lib/pagos/reloj.ts:310:1)';
      console.error('[pagos] no se pudo seguir el cobro', e);
    };
    for (let i = 0; i < 42; i++) {
      falla();
      await pasa(10 * 60_000);
    }
    expect(correos).toHaveLength(2);
    expect(correos[0]!.text).toContain('src/lib/pagos/reloj.ts:310');
    expect(correos[1]!.text).toMatch(/3\d veces/);
  });
  it('tope de 5 al día: el quinto dice que ya no saldrán más', async () => {
    instalar();
    for (let i = 0; i < 12; i++) {
      const e = new Error('x');
      e.stack = `Error: x\n    at f (/app/src/lib/y.ts:${i + 1}:1)`;
      console.error('[compra] falla', e);
      await pasa(20 * 60_000);
    }
    expect(correos).toHaveLength(5);
    expect(correos[3]!.text).not.toContain('no saldrán más');
    expect(correos[4]!.text).toContain('no saldrán más hoy');
  });
  it('si el correo falla: no lanza, no hace ciclo y lo intenta 10 minutos después', async () => {
    enviar.mockImplementationOnce(async () => {
      console.error('[correo] algo falló al mandar', new Error('x')); // dentro del envío: no es otro aviso
      throw new Error('Resend respondió 500: {"to":"dev@ejemplo.mx"}');
    });
    instalar();
    console.error('[reloj] falló', new Error('x'));
    await pasa(3_000);
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(registro.mock.calls)).not.toContain(PARA);
    await pasa(9 * 60_000);
    expect(enviar).toHaveBeenCalledTimes(1);
    await pasa(2 * 60_000);
    expect(correos).toHaveLength(1);
    expect(correos[0]!.text).toContain('reloj');
    // Lo que se anotó dentro del envío saldría en el siguiente.
    await pasa(25 * 60_000);
    expect(enviar).toHaveBeenCalledTimes(2);
  });
  it('409 de Resend (otro intento con la misma llave sigue en curso): no se sabe si salió, y se repite con esa llave', async () => {
    enviar.mockRejectedValueOnce(new Error('Resend respondió 409: {"name":"concurrent_idempotent_requests"}'));
    instalar();
    console.error('[reloj] falló', new Error('x'));
    await pasa(15 * 60_000);
    expect(correos).toHaveLength(1);
    expect(correos[0]!.idempotencyKey).toBe(enviar.mock.calls[0]![0].idempotencyKey);
  });
  it('el mismo objeto de error, más tarde, vuelve a contar', async () => {
    instalar();
    const err = new Error('x');
    console.error('[reloj] falló', err);
    await pasa(11_000);
    console.error('[reloj] falló', err);
    await pasa(6 * 60 * 60_000);
    console.error('[reloj] falló', err);
    await pasa(60_000);
    expect(correos).toHaveLength(2);
    expect(correos[1]!.text).toContain('2 veces');
  });
  it('una falla que no se puede ubicar sale sin su lugar y no detiene a las demás', async () => {
    const buscar = vi.fn(async (marcos: readonly Marco[]) => {
      if (marcos.some((m) => m.renglon === 1)) throw new Error('x');
      return marcos[0] ? `src/lib/z.ts:${marcos[0].renglon}` : null;
    });
    vi.spyOn(lugar, 'crearBuscador').mockReturnValue({ buscar, soltar: () => {} });
    instalar();
    falla('[pagos] falló', 1);
    falla('[compra] falló', 2);
    await pasa(3_000);
    expect(correos).toHaveLength(1);
    expect(correos[0]!.text).toContain('pagos · Error');
    expect(correos[0]!.text).toContain('z.ts:2');
  });
  it('un envío que lanza al llamarlo, o una base que lanza al pedirla, tampoco estorba', async () => {
    enviar.mockImplementation(() => {
      throw new Error('x');
    });
    instalarAlertas({ para: PARA, almacen: almacenEnBase(() => { throw new Error('x'); }), enviar });
    expect(() => console.error('[pagos] falló', new Error('x'))).not.toThrow();
    await expect(darVuelta()).resolves.toBeUndefined();
  });
});

/** Una falla en un lugar propio del código: distinta por su renglón. */
const falla = (texto: string, renglon: number) => {
  const e = new Error('x');
  e.stack = `Error: x\n    at f (/app/src/lib/z.ts:${renglon}:1)`;
  console.error(texto, e);
};
const FIRMA = '[pagos] llegó un aviso con firma que no vale';

describe('el mismo error, anotado en dos partes', () => {
  /** El error nace siempre en conekta.ts:111; `donde` es el archivo que lo atrapa y lo anota. */
  const anota = (texto: string, donde: string) => {
    const e = Object.assign(new Error('x'), { name: 'PasarelaLentaError' });
    e.stack = 'PasarelaLentaError: x\n    at f (/app/src/lib/pagos/conekta.ts:111:1)';
    new Function('c', 't', 'e', `c.error(t, e)\n//# sourceURL=/app/src/lib/pagos/${donde}`)(console, texto, e);
  };
  it('son dos fallas: la segunda también se avisa, con dónde nació y dónde se anotó', async () => {
    instalar();
    anota('[pagos] no se pudo seguir el cobro', 'seguir.ts');
    await pasa(20 * 60_000);
    anota('[pagos] no se pudo cancelar el cobro de más', 'cobrar.ts');
    await pasa(20 * 60_000);
    expect(correos).toHaveLength(2);
    expect(correos[0]!.text).toMatch(/PasarelaLentaError · src\/lib\/pagos\/conekta\.ts:111, anotado en src\/lib\/pagos\/seguir\.ts:\d+ ·/);
    expect(correos[1]!.text).toMatch(/conekta\.ts:111, anotado en src\/lib\/pagos\/cobrar\.ts:\d+ ·/);
  });
  it('desde la misma parte, es la misma', async () => {
    instalar();
    for (let i = 0; i < 3; i++) {
      anota('[pagos] no se pudo seguir el cobro', 'seguir.ts');
      await pasa(20 * 60_000);
    }
    expect(correos).toHaveLength(1);
  });
});

describe('las acciones del panel, que anotan todas en el mismo renglón', () => {
  /** Lo que lanza un servicio, con la pila que deja `runAction` o `runEquipoAction`. */
  const accion = (nace: string, accion: string, envoltorio = 'src/lib/action-result.ts:66') => {
    const e = new Error('Ana López');
    e.stack = `Error: Ana López\n    at q (/app/node_modules/pg/lib/client.js:5:6)\n    at f (/app/${nace}:1)\n    at async g (/app/${envoltorio}:1)\n    at async h (/app/${accion}:1)`;
    return toActionError(e);
  };
  it('dos que fallan en lugares distintos son dos fallas, y el registro y la respuesta quedan igual', async () => {
    instalar();
    expect(accion('src/lib/a.ts:1', 'src/app/panel/a/actions.ts:9')).toEqual({ ok: false, message: GENERIC_ERROR });
    await pasa(20 * 60_000);
    accion('src/lib/ventas.ts:2', 'src/app/panel/b/actions.ts:9');
    await pasa(20 * 60_000);
    expect(registro.mock.calls).toEqual(Array(2).fill(['Error en una acción', { error: 'Error' }]));
    expect(correos).toHaveLength(2);
    expect(correos[1]!.text).toContain('acciones del panel · Error · src/lib/ventas.ts:2, anotado en src/app/panel/b/actions.ts:9 ·');
    expect(JSON.stringify(correos)).not.toContain('Ana');
  });
  it('dos con el mismo error, que nace en un solo renglón, también; y la misma acción sigue siendo una', async () => {
    instalar();
    for (const quien of ['ver', 'vender', 'ver']) {
      accion('src/lib/pagos/conekta.ts:111', `src/app/panel/${quien}/actions.ts:9`, 'src/lib/equipo/sesion.ts:49');
      await pasa(20 * 60_000);
    }
    expect(correos).toHaveLength(2);
  });
});

describe('ninguna falla se queda sin quien la mande', () => {
  it('la de un cobro que llega entre un montón de ruido conserva los correos reservados', async () => {
    instalar();
    for (let i = 1; i <= 3; i++) {
      falla('[avisos] falló', i);
      await pasa(11 * 60_000);
    }
    for (let i = 0; i < 60; i++) falla('[avisos] falló', 100 + i);
    falla('[pagos] falló', 500);
    await pasa(11 * 60_000);
    expect(correos).toHaveLength(4);
  });
  it('la que llega mientras sale el correo de otra también se avisa, sin que haga falta una tercera', async () => {
    enviar.mockImplementationOnce(async (m) => {
      await new Promise((r) => setTimeout(r, 5_000));
      correos.push(m);
    });
    instalar();
    falla('[pagos] falló', 1);
    await pasa(2_000);
    falla('[compra] falló', 2); // con la vuelta en curso
    await pasa(20 * 60_000);
    expect(correos).toHaveLength(2);
    expect(correos[1]!.text).toContain('src/lib/z.ts:2');
  });
  it('muchas firmas malas en el día: un solo correo, y los de las demás fallas siguen saliendo', async () => {
    instalar();
    for (let i = 0; i < 4; i++) console.error(FIRMA); // pocas no dicen nada
    await pasa(15 * 60_000);
    expect(correos).toHaveLength(0);
    // Desde las 00:00 UTC, una cada 30 segundos por 23 horas.
    vi.setSystemTime(new Date('2026-12-29T00:00:00Z'));
    for (let i = 0; i < 23 * 120; i++) {
      console.error(FIRMA);
      if (i === 1_000) falla('[pagos] falló', 1);
      if (i === 1_500) falla('[avisos] falló', 2);
      if (i === 2_000) falla('[compra] falló', 3);
      if (i === 2_400) falla('[db] falló', 4);
      await pasa(30_000);
    }
    expect(correos.filter((c) => c.text.includes('firma'))).toHaveLength(1);
    for (const n of [1, 2, 3, 4]) expect(correos.filter((c) => c.text.includes(`z.ts:${n}`)), `falla ${n}`).toHaveLength(1);
  });
});

describe('la cuenta, con la base de verdad', () => {
  const T0 = Date.parse('2026-12-28T15:00:00Z');
  const MIN = 60_000;
  let db: Db;
  let viva: boolean;
  const alas = (min: number) => vi.setSystemTime(new Date(T0 + min * MIN));
  const instalarAqui = () =>
    instalarAlertas({
      para: PARA,
      almacen: almacenEnBase(() => ({ transaction: (f: never) => (viva ? db.transaction(f) : Promise.reject(new Error('sin base'))) }) as unknown as Db),
      enviar,
    });
  const reiniciar = () => {
    quitarAlertas();
    instalarAqui();
  };
  const salud = () => revisarAvisos(db, { ahora: new Date(), encendidos: true });
  const ROJO = { ok: false, falla: ['avisos'] };
  beforeEach(async () => {
    vi.useRealTimers();
    db = await createTestDb();
    viva = true;
    vi.useFakeTimers({ toFake: ['Date'], now: T0 });
    instalarAqui();
  });

  it('Resend falla y la base también: la falla no se da por avisada', async () => {
    enviar.mockImplementationOnce(async () => {
      viva = false;
      throw new Error('Resend respondió 401: x');
    });
    falla('[pagos] falló', 1);
    await darVuelta();
    viva = true;
    alas(11);
    await darVuelta();
    expect(correos).toHaveLength(1);
    expect(correos[0]!.text).toContain('z.ts:1');
  });
  it('lo que esperaba su turno sale tras un reinicio', async () => {
    falla('[pagos] falló', 1);
    await darVuelta();
    alas(1);
    falla('[compra] falló', 2);
    await darVuelta();
    expect(correos).toHaveLength(1);
    reiniciar();
    alas(12);
    await darVuelta();
    expect(correos).toHaveLength(2);
    expect(correos[1]!.text).toContain('z.ts:2');
  });
  it('un correo a medias al reiniciar se manda con la misma llave y el mismo texto', async () => {
    enviar.mockImplementationOnce(() => new Promise(() => {}));
    falla('[pagos] falló', 1);
    falla('[avisos] falló', 2);
    void darVuelta();
    await vi.waitFor(() => expect(enviar).toHaveBeenCalledTimes(1));
    reiniciar();
    alas(2);
    await darVuelta();
    expect(enviar).toHaveBeenCalledTimes(2);
    expect(enviar.mock.calls[0]![0].idempotencyKey).toBeTruthy();
    expect(enviar.mock.calls[1]![0]).toEqual(enviar.mock.calls[0]![0]);
  });
  it('mientras Resend tarda, otro proceso no manda el mismo correo', async () => {
    let suelta = () => {};
    enviar.mockImplementationOnce((m) => new Promise((r) => (suelta = () => (correos.push(m), r()))));
    falla('[pagos] falló', 1);
    const una = darVuelta();
    await vi.waitFor(() => expect(enviar).toHaveBeenCalledTimes(1));
    const otro = new Avisador({ para: PARA, almacen: almacenEnBase(() => db), enviar, decir: () => {} });
    // Lo más que se espera al correo son 30 segundos, y a la base 10 para confirmarlo.
    vi.setSystemTime(T0 + 45_000);
    await otro.darVuelta();
    expect(enviar).toHaveBeenCalledTimes(1);
    suelta();
    await una;
    alas(30);
    await otro.darVuelta();
    otro.detener();
    expect(enviar).toHaveBeenCalledTimes(1);
  });
  it('dos de los cinco del día son para lo importante', async () => {
    for (let i = 1; i <= 6; i++) {
      alas(i * 15);
      falla('[avisos] falló', i);
      await darVuelta();
    }
    expect(correos).toHaveLength(3);
    expect(await salud()).toEqual(ROJO);
    alas(120);
    falla('[pagos] falló', 50);
    await darVuelta();
    expect(correos).toHaveLength(4);
    expect(correos[3]!.text).toContain('z.ts:50');
  });
  it('un corte o la espera agotada cuentan como enviados, y los reintentos son el mismo correo', async () => {
    enviar.mockRejectedValue(Object.assign(new Error('x'), { name: 'TimeoutError' }));
    falla('[pagos] falló', 1);
    for (let i = 0; i < 8; i++) {
      alas(i * 11);
      falla('[pagos] falló', 1);
      await darVuelta();
    }
    expect(enviar).toHaveBeenCalledTimes(8);
    expect(new Set(enviar.mock.calls.map(([m]) => JSON.stringify(m))).size).toBe(1);
    const { rows } = (await db.execute(`select jsonb_array_length(value->'enviados') as n from system_state where key = 'alertas.errores'`)) as unknown as { rows: { n: number }[] };
    expect(rows[0]!.n).toBe(1);
  });
  it('si Resend contesta con un error, no gasta del tope', async () => {
    enviar.mockRejectedValue(new Error('Resend respondió 503: x'));
    falla('[pagos] falló', 1);
    for (let i = 0; i < 8; i++) {
      alas(i * 11);
      await darVuelta();
    }
    enviar.mockImplementation(async (m) => void correos.push(m));
    for (let i = 0; i < 6; i++) {
      alas(100 + i * 11);
      falla('[pagos] falló', 10 + i);
      await darVuelta();
    }
    expect(correos).toHaveLength(5);
  });
  it('en cuanto el correo sale, deja de haber fallas sin avisar', async () => {
    enviar.mockRejectedValueOnce(new Error('Resend respondió 401: x'));
    falla('[pagos] falló', 1);
    await darVuelta();
    expect(await salud()).toEqual(ROJO);
    alas(11);
    await darVuelta();
    expect(correos).toHaveLength(1);
    expect(await salud()).toEqual({ ok: true });
  });
  it('las firmas malas nunca prenden la salud de los avisos', async () => {
    enviar.mockRejectedValue(new Error('Resend respondió 401: x'));
    for (let i = 0; i < 10; i++) console.error(FIRMA);
    await darVuelta();
    expect(enviar).toHaveBeenCalledTimes(1);
    alas(60);
    expect(await salud()).toEqual({ ok: true });
  });
});
