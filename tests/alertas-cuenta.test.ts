import { describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { CORREOS_AL_DIA, Cuenta, EN_ESPERA, ENTRE_CORREOS_MS, REPETIR_MS, TURNO_MS, VARIAS, almacenEnBase, anotar, confirmar, fracasar, leer, reclamar, sinAvisar, type Fallas, type Registro } from '@/lib/alertas/cuenta';
import { createTestDb } from './helpers/db';

const T0 = Date.parse('2026-12-28T15:00:00Z');
const MIN = 60_000;
const HORA = 60 * MIN;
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
    expect(e.enviados).toEqual(['1']);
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
  it('dos que no se arreglan dejan los últimos dos correos del día para la que no se ha avisado', () => {
    const e = leer(null);
    const DIA = Date.parse('2026-12-29T00:00:00Z');
    const salidas: string[] = [];
    const pasa = (t: number, h: string) => {
      anotar(e, una(h, t), t);
      const envio = reclamar(e, t, `${t}`);
      if (!envio) return;
      salidas.push(`${(t - DIA) / HORA} ${Object.keys(envio.fallas).sort().join('+')}`);
      confirmar(e, envio.id, t);
    };
    // Desfasadas 3 horas, cada una falla cada media hora: antes gastaban las cinco a las 12.
    for (let m = 0; m <= 14 * 60; m += 30) {
      pasa(DIA + m * MIN, 'a');
      if (m >= 180) pasa(DIA + m * MIN + 15 * MIN, 'b');
    }
    expect(salidas).toEqual(['0 a', '3.25 b', '6 a']);
    pasa(DIA + 14 * HORA + 40 * MIN, 'nueva');
    pasa(DIA + 16 * HORA, 'otra');
    expect(salidas.slice(3).map((s) => s.split(' ')[1])).toEqual(['a+b+nueva', 'otra']);
    // Al día siguiente (UTC) vuelven a tener los suyos.
    for (let m = 0; m <= 60; m += 20) pasa(DIA + 24 * HORA + m * MIN, 'b');
    expect(salidas).toHaveLength(6);
  });
  it('la que se repite y ya se avisó hoy no pone la salud en rojo por el tope; una sin avisar, sí', () => {
    const e = leer(null);
    anotar(e, una('a', T0), T0);
    confirmar(e, reclamar(e, T0, '1')!.id, T0);
    e.enviados = ['1', '2', '3', '4', '5'];
    const t = T0 + REPETIR_MS;
    anotar(e, una('a', t), t);
    expect(reclamar(e, t, '6')).toBeNull();
    expect(sinAvisar(e, t + HORA)).toBe(false);
    anotar(e, una('b', t), t);
    expect(sinAvisar(e, t)).toBe(true);
  });
  it('si un proceso guardó con el reloj días adelante, el tope de hoy sigue contando', () => {
    const e = leer(null);
    anotar(e, una('z', T0 + 72 * HORA), T0 + 72 * HORA);
    confirmar(e, reclamar(e, T0 + 72 * HORA, 'z')!.id, T0 + 72 * HORA);
    let salieron = 0;
    for (let i = 0; i < 12; i++) {
      const t = T0 + i * 11 * MIN;
      anotar(e, una(`f${i}`, t), t);
      const envio = reclamar(e, t, `${i}`);
      if (envio) confirmar(e, envio.id, t);
      if (envio) salieron++;
    }
    expect(salieron).toBeLessThanOrEqual(CORREOS_AL_DIA);
    expect(sinAvisar(e, T0 + 12 * 11 * MIN)).toBe(true);
  });
  it('una repetida que Resend no acepta sigue sin poder usar los últimos dos', () => {
    const e = leer(null);
    for (const t of [T0, T0 + REPETIR_MS]) {
      anotar(e, una('a', t), t);
      reclamar(e, t, `${t}`);
      if (t === T0) confirmar(e, `${t}`, t);
      else fracasar(e, `${t}`, t, 'rechazado');
    }
    e.enviados = ['x', 'y', 'z'];
    const t = T0 + REPETIR_MS + ENTRE_CORREOS_MS;
    expect(reclamar(e, t, '3')).toBeNull();
    expect(sinAvisar(e, t)).toBe(true);
    anotar(e, una('b', t), t);
    expect(veces(reclamar(e, t, '3')?.fallas)).toEqual({ a: 1, b: 1 });
  });
  it('la llave vale 24 horas: hasta entonces es el mismo correo, después se arma otro', () => {
    for (const [horas, id] of [[24 * HORA - 1, '1'], [24 * HORA, 'otra']] as const) {
      const e = leer(null);
      anotar(e, una('a', T0), T0);
      reclamar(e, T0, '1');
      fracasar(e, '1', T0, 'incierto');
      const envio = reclamar(e, T0 + horas, 'otra');
      expect([envio?.id, veces(envio?.fallas)]).toEqual([id, { a: 1 }]);
    }
  });
  it('una importante que se junta en «varias» sigue siendo importante', () => {
    const e = leer(null);
    for (let i = 0; i < EN_ESPERA; i++) anotar(e, una(`p${i}`, T0), T0);
    anotar(e, una('m', T0, { importante: false }), T0);
    expect(e.espera[VARIAS]).toMatchObject({ veces: 1, importante: false });
    anotar(e, una('p', T0), T0);
    expect(e.espera[VARIAS]).toMatchObject({ veces: 2, importante: true });
    const f = leer(null);
    for (let i = 0; i < EN_ESPERA; i++) anotar(f, una(`p${i}`, T0), T0);
    anotar(f, una('p', T0), T0);
    expect(f.espera[VARIAS]).toMatchObject({ veces: 1, importante: true });
  });
  it('lo guardado que no se entiende se tira', () => {
    for (const v of [null, 'x', [], { espera: { a: 1 }, envios: { b: {} }, huellas: { c: { u: 'ayer' } } }]) expect(leer(v)).toEqual(leer(null));
  });
});

/** Una base que guarda en la memoria. `se corta`: guardó, pero su respuesta no llegó. */
function falsa() {
  const b = {
    como: 'bien' as 'bien' | 'cae' | 'se corta',
    guardado: null as unknown,
    leer: async () => b.guardado,
    cambiar: async <R,>(fn: (guardado: unknown) => { estado: unknown; r: R }) => {
      if (b.como === 'cae') throw new Error('sin base');
      const { estado, r } = fn(structuredClone(b.guardado));
      b.guardado = JSON.parse(JSON.stringify(estado));
      if (b.como === 'se corta') throw new Error('se cortó');
      return r;
    },
  };
  return b;
}

describe('la cuenta en la base', () => {
  it('si la base guarda y su respuesta no llega, vuelta tras vuelta, nada se cuenta dos veces', async () => {
    const base = falsa();
    const cuenta = new Cuenta(base);
    base.como = 'se corta';
    const { envio } = await cuenta.anotarYReclamar(una('a', T0), T0, '1');
    await cuenta.confirmar(envio!.id, T0 + 1_000);
    for (let i = 1; i <= 6; i++) {
      expect((await cuenta.anotarYReclamar(una('a', T0 + i * MIN), T0 + i * MIN, `x${i}`)).envio).toBeNull();
      expect(leer(base.guardado)).toMatchObject({ enviados: ['1'], huellas: { a: { n: i } }, espera: {}, envios: {} });
    }
    base.como = 'cae'; // y lo que de verdad no se guardó, sí se aplica
    await cuenta.anotarYReclamar(una('a', T0 + 7 * MIN), T0 + 7 * MIN, 'x7');
    await cuenta.anotarYReclamar(una('a', T0 + 8 * MIN), T0 + 8 * MIN, 'x8');
    base.como = 'bien';
    const nueva = await cuenta.anotarYReclamar(una('b', T0 + 11 * MIN), T0 + 11 * MIN, '2');
    expect(veces(nueva.envio?.fallas)).toEqual({ b: 1 });
    expect(leer(base.guardado)).toMatchObject({ enviados: ['1', '2'], huellas: { a: { n: 8 } } });
    expect(cuenta.alDia).toBe(true);
  });
  it('un proceso que vuelve tras horas sin base no borra la que otro anotó después, ni la repite antes de 6 horas', async () => {
    for (const [horas, espera] of [[7, ['a']], [5, []]] as const) {
      const base = falsa();
      const [a, b] = [new Cuenta(base), new Cuenta(base)];
      base.como = 'cae';
      expect((await a.anotarYReclamar(una('a', T0), T0, '1')).envio).not.toBeNull();
      await a.confirmar('1', T0);
      base.como = 'bien';
      const t = T0 + horas * HORA;
      // El otro la anota y todavía no le toca mandar: acaba de salir uno suyo.
      await b.anotarYReclamar(una('b', t), t, '2');
      await b.confirmar('2', t);
      await b.anotarYReclamar(una('a', t + MIN), t + MIN, '3');
      expect(Object.keys(leer(base.guardado).espera)).toEqual(['a']);
      await a.anotarYReclamar({}, t + 2 * MIN, '4');
      expect(Object.keys(leer(base.guardado).espera), `${horas} horas`).toEqual(espera);
    }
  });
  it('un correo que se guarda tarde no regresa la hora del último: las 6 horas cuentan desde el más reciente', async () => {
    const base = falsa();
    const [a, b] = [new Cuenta(base), new Cuenta(base)];
    base.como = 'cae';
    await a.anotarYReclamar(una('a', T0), T0, '1');
    await a.confirmar('1', T0);
    base.como = 'bien';
    const t = T0 + 30 * MIN;
    await b.anotarYReclamar(una('a', t), t, '2');
    await b.confirmar('2', t);
    await a.anotarYReclamar({}, T0 + HORA, '3');
    expect(leer(base.guardado)).toMatchObject({ enviados: ['2', '1'], huellas: { a: { u: new Date(t).toISOString() } } });
    expect((await a.anotarYReclamar(una('a', T0 + REPETIR_MS), T0 + REPETIR_MS, '4')).envio).toBeNull();
  });
  it('dos fallas que se guardan juntas al volver la base conservan cada una su hora', async () => {
    const base = falsa();
    const cuenta = new Cuenta(base);
    await cuenta.anotarYReclamar(una('a', T0), T0, '1');
    await cuenta.confirmar('1', T0);
    base.como = 'cae';
    const a6 = T0 + REPETIR_MS;
    await cuenta.anotarYReclamar(una('b', a6 - 8 * MIN), a6 - 8 * MIN, '2');
    await cuenta.confirmar('2', a6 - 8 * MIN);
    await cuenta.anotarYReclamar(una('c', a6 - 6 * MIN), a6 - 6 * MIN, '3');
    // A «a» ya le toca otra vez, aunque se junte con una anotación que empezó antes.
    await cuenta.anotarYReclamar(una('a', a6 + MIN), a6 + MIN, '4');
    expect(Object.keys(cuenta.ver(base.guardado, a6 + MIN).espera).sort()).toEqual(['a', 'c']);
  });
  it('lo que se guarda tarde no repite lo que otro proceso ya avisó', async () => {
    const base = falsa();
    const [a, b] = [new Cuenta(base), new Cuenta(base)];
    expect((await a.anotarYReclamar(una('z', T0), T0, '1')).envio).not.toBeNull();
    await a.confirmar('1', T0);
    base.como = 'cae';
    expect((await a.anotarYReclamar(una('a', T0 + MIN), T0 + MIN, '2')).envio).toBeNull();
    base.como = 'bien';
    expect(veces((await b.anotarYReclamar(una('a', T0 + 30 * MIN), T0 + 30 * MIN, '3')).envio?.fallas)).toEqual({ a: 1 });
    await b.confirmar('3', T0 + 30 * MIN);
    expect((await a.anotarYReclamar({}, T0 + 60 * MIN, '4')).envio).toBeNull();
    expect(leer(base.guardado)).toMatchObject({ enviados: ['1', '3'], espera: {}, huellas: { a: { n: 1 } } });
  });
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
    expect([e.enviados, e.huellas.a?.n, e.espera, e.envios]).toEqual([['1'], 1, {}, {}]);
  });
  it('lo que otro proceso dejó esperando no se pierde si se pierde la respuesta de la base: va en ese correo, o sigue esperando', async () => {
    for (const como of ['se corta', 'cae'] as const) {
      const base = falsa();
      const e = leer(null);
      anotar(e, una('b', T0), T0);
      base.guardado = e;
      base.como = como;
      const cuenta = new Cuenta(base);
      const van = Object.keys((await cuenta.anotarYReclamar(una('a', T0), T0, '1')).envio!.fallas).sort();
      expect(van).toEqual(como === 'cae' ? ['a'] : ['a', 'b']);
      base.como = 'bien';
      await cuenta.confirmar('1', T0);
      expect([Object.keys(leer(base.guardado).espera), leer(base.guardado).enviados]).toEqual([como === 'cae' ? ['b'] : [], ['1']]);
    }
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
