import { describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { CORREOS_AL_DIA, Cuenta, EN_ESPERA, ENTRE_CORREOS_MS, REPETIR_MS, TURNO_MS, VARIAS, almacenEnBase, anotar, confirmar, fracasar, leer, reclamar, sinAvisar, type Fallas, type Registro } from '@/lib/alertas/cuenta';
import { createTestDb } from './helpers/db';

const T0 = Date.parse('2026-12-28T15:00:00Z');
const MIN = 60_000;
const reg = (t: number, extra: Partial<Registro> = {}): Registro => ({ modulo: 'pagos', tipo: 'Error', codigo: null, lugar: null, ruta: null, importante: true, veces: 1, desde: new Date(t).toISOString(), ultima: new Date(t).toISOString(), ...extra });
const una = (h: string, t: number, extra?: Partial<Registro>): Fallas => ({ [h]: reg(t, extra) });
const veces = (f?: Fallas) => Object.fromEntries(Object.entries(f ?? {}).map(([h, r]) => [h, r.veces]));

describe('la cuenta', () => {
  it('la primera sale enseguida; la misma, a lo más cada 6 horas con lo que se juntó', () => {
    const e = leer(null);
    anotar(e, una('a', T0), T0);
    expect(veces(reclamar(e, T0, '1')?.fallas)).toEqual({ a: 1 });
    confirmar(e, '1', T0);
    for (let i = 1; i <= 3; i++) anotar(e, una('a', T0 + i * MIN), T0 + i * MIN);
    expect(reclamar(e, T0 + REPETIR_MS - 1, '2')).toBeNull();
    anotar(e, una('a', T0 + REPETIR_MS), T0 + REPETIR_MS);
    expect(veces(reclamar(e, T0 + REPETIR_MS, '2')?.fallas)).toEqual({ a: 4 });
  });
  it('las distintas esperan 10 minutos y salen juntas', () => {
    const e = leer(null);
    anotar(e, una('a', T0), T0);
    reclamar(e, T0, '1');
    confirmar(e, '1', T0);
    anotar(e, { ...una('b', T0), ...una('c', T0) }, T0 + MIN);
    expect(reclamar(e, T0 + ENTRE_CORREOS_MS - 1, '2')).toBeNull();
    expect(veces(reclamar(e, T0 + ENTRE_CORREOS_MS, '2')?.fallas)).toEqual({ b: 1, c: 1 });
  });
  it('cinco al día en UTC: el quinto lo dice y el sexto espera a mañana, con la salud en rojo', () => {
    const e = leer(null);
    let t = T0;
    for (let i = 1; i <= 6; i++, t += ENTRE_CORREOS_MS) {
      anotar(e, una(`f${i}`, t), t);
      const envio = reclamar(e, t, `${i}`);
      expect(envio?.ultimoDelDia).toBe(i > CORREOS_AL_DIA ? undefined : i === CORREOS_AL_DIA);
      confirmar(e, `${i}`, t);
    }
    expect(sinAvisar(e, t)).toBe(true);
    const manana = Date.parse('2026-12-29T00:00:00Z');
    expect(veces(reclamar(e, manana, '7')?.fallas)).toEqual({ f6: 1 });
    confirmar(e, '7', manana);
    expect(sinAvisar(e, manana)).toBe(false);
  });
  it('si se llena la espera se quitan primero las que no son importantes, y se cuentan', () => {
    const e = leer(null);
    for (let i = 0; i < EN_ESPERA; i++) anotar(e, una(`m${i}`, T0, { importante: false }), T0);
    anotar(e, una('p', T0), T0);
    anotar(e, una('otra', T0, { importante: false }), T0);
    expect(e.espera.p?.importante).toBe(true);
    expect(e.espera[VARIAS]).toMatchObject({ veces: 2, importante: false });
    expect(Object.keys(e.espera)).toHaveLength(EN_ESPERA + 1);
  });
  it('mientras un correo sale, otro proceso no lo toca; pasado su turno, lo retoma igual', () => {
    const e = leer(null);
    anotar(e, una('a', T0), T0);
    const uno = structuredClone(reclamar(e, T0, '1')!);
    expect(reclamar(e, T0 + TURNO_MS - 1, '2')).toBeNull();
    const dos = reclamar(e, T0 + TURNO_MS, '2')!;
    expect([dos.id, dos.fallas, dos.ultimoDelDia]).toEqual([uno.id, uno.fallas, uno.ultimoDelDia]);
    expect(e.enviados).toBe(1);
  });
  it('un rechazo después de un intento incierto conserva la llave: pudo haber salido', () => {
    const e = leer(null);
    anotar(e, una('a', T0), T0);
    reclamar(e, T0, '1');
    fracasar(e, '1', T0, 'incierto');
    expect(reclamar(e, T0 + ENTRE_CORREOS_MS, '2')?.id).toBe('1');
    fracasar(e, '1', T0 + ENTRE_CORREOS_MS, 'rechazado');
    expect(reclamar(e, T0 + 2 * ENTRE_CORREOS_MS, '3')?.id).toBe('1');
  });
  it('lo guardado que no se entiende se tira', () => {
    for (const v of [null, 'x', [], { espera: { a: 1 }, envios: { b: {} }, huellas: { c: { u: 'ayer' } } }]) expect(leer(v)).toEqual(leer(null));
  });
});

describe('la cuenta en la base', () => {
  it('lo hecho con la base caída se guarda cuando vuelve, una sola vez', async () => {
    const db = await createTestDb();
    let viva = false;
    const cuenta = new Cuenta(almacenEnBase(() => (viva ? db : (undefined as unknown as Db))));
    expect((await cuenta.anotarYReclamar(una('a', T0), T0, '1')).envio?.id).toBe('1');
    await cuenta.confirmar('1', T0);
    expect(cuenta.alDia).toBe(false);
    viva = true;
    expect((await cuenta.anotarYReclamar(una('a', T0 + MIN), T0 + MIN, '2')).envio).toBeNull();
    expect(cuenta.alDia).toBe(true);
    const e = leer(await almacenEnBase(() => db).leer());
    expect([e.enviados, e.huellas.a?.n, e.espera, e.envios]).toEqual([1, 1, {}, {}]);
  });
  it('la base guardó el reclamo pero su respuesta se perdió: lo que esperaba ahí de antes sigue esperando', async () => {
    const e = leer(null);
    anotar(e, una('b', T0), T0);
    let guardado: unknown = e; // lo dejó otro proceso
    let cortada = true;
    const cuenta = new Cuenta({
      leer: async () => guardado,
      cambiar: async (fn) => {
        const { estado, r } = fn(structuredClone(guardado));
        guardado = structuredClone(estado);
        if (cortada) throw new Error('se cortó');
        return r;
      },
    });
    expect(Object.keys((await cuenta.anotarYReclamar(una('a', T0), T0, '1')).envio!.fallas)).toEqual(['a']);
    cortada = false;
    await cuenta.confirmar('1', T0);
    expect(Object.keys(leer(guardado).espera)).toEqual(['b']);
    expect(veces((await cuenta.anotarYReclamar({}, T0 + ENTRE_CORREOS_MS, '2')).envio?.fallas)).toEqual({ b: 1 });
  });
  it('una base que contesta tarde no guarda lo que ya se siguió en la memoria', async () => {
    let guardado: unknown = null;
    let acabo: Promise<unknown> = Promise.resolve();
    const cuenta = new Cuenta({ leer: async () => guardado, cambiar: (fn) => { const p = new Promise((r) => setTimeout(r, 60)).then(() => { const x = fn(guardado); guardado = x.estado; return x.r; }); acabo = p.catch(() => {}); return p; } }, 20);
    await cuenta.anotarYReclamar(una('a', T0), T0, '1');
    await acabo;
    expect(guardado).toBeNull();
  });
  it('una base que no contesta nunca no deja esperando', async () => {
    const cuenta = new Cuenta({ cambiar: () => new Promise(() => {}), leer: async () => null }, 20);
    expect((await cuenta.anotarYReclamar(una('a', T0), T0, '1')).envio?.id).toBe('1');
  });
});
