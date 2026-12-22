import { DrizzleQueryError } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { olvidarCuenta } from '@/lib/alertas/cuenta';
import { alFallarPeticion, darVuelta, instalarAlertas, pendientes, quitarAlertas } from '@/lib/alertas/enganche';
import type { EmailMessage } from '@/lib/email/drivers';
import { createTestDb } from './helpers/db';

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
  olvidarCuenta();
});
afterEach(() => {
  quitarAlertas();
  console.error = deVerdad;
  vi.useRealTimers();
});
const instalar = (db: Db = sinBase) => instalarAlertas({ para: PARA, db: () => db, enviar });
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
    expect(correos[0]!.text).not.toContain('correo ·');
  });
  it('un envío que lanza al llamarlo, o una base que lanza al pedirla, tampoco estorba', async () => {
    enviar.mockImplementation(() => {
      throw new Error('x');
    });
    instalarAlertas({ para: PARA, db: () => { throw new Error('x'); }, enviar });
    expect(() => console.error('[pagos] falló', new Error('x'))).not.toThrow();
    await expect(darVuelta()).resolves.toBeUndefined();
  });
});
