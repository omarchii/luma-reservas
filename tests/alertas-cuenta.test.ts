import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { systemState } from '@/db/schema';
import { CORREOS_AL_DIA, ENTRE_CORREOS_MS, REPETIR_MS, decidir, devolver, faltaPorAvisar, olvidarCuenta, reclamar, VACIO, type Conteo } from '@/lib/alertas/cuenta';
import { readState } from '@/lib/system-state';
import { createTestDb } from './helpers/db';

const HORA = 60 * 60_000;
const T0 = new Date('2026-12-28T15:00:00Z');
const mas = (ms: number) => new Date(T0.getTime() + ms);
const falla = (huella: string, veces = 1, reciente = true): Conteo => ({ huella, veces, reciente });
beforeEach(() => olvidarCuenta());

describe('decidir', () => {
  it('la primera sale enseguida; la misma, a lo más cada 6 horas con lo que se juntó', () => {
    const a = decidir(VACIO, [falla('a')], T0);
    expect(a.enviar).toEqual([{ huella: 'a', veces: 1 }]);
    const b = decidir(a.estado, [falla('a', 40)], mas(HORA));
    expect([b.enviar, b.esperar]).toEqual([[], []]);
    const c = decidir(b.estado, [falla('a', 2)], mas(REPETIR_MS));
    expect(c.enviar).toEqual([{ huella: 'a', veces: 42 }]);
  });
  it('otra falla distinta espera 10 minutos y sale junto con las demás', () => {
    const a = decidir(VACIO, [falla('a')], T0);
    const b = decidir(a.estado, [falla('b'), falla('c')], mas(60_000));
    expect(b.enviar).toEqual([]);
    expect(b.esperar).toEqual(['b', 'c']);
    expect(b.hasta).toEqual(mas(ENTRE_CORREOS_MS));
    expect(b.estado.sinAvisar).toBeNull();
    expect(decidir(b.estado, [falla('b'), falla('c')], mas(ENTRE_CORREOS_MS)).enviar.map((f) => f.huella)).toEqual(['b', 'c']);
  });
  it('5 al día en UTC: el quinto lo dice, el sexto espera al día siguiente y queda como falla sin avisar', () => {
    let estado = VACIO;
    for (let i = 0; i < CORREOS_AL_DIA; i++) {
      const d = decidir(estado, [falla(`f${i}`)], mas(i * ENTRE_CORREOS_MS));
      expect(d.enviar).toHaveLength(1);
      expect(d.ultimo).toBe(i === CORREOS_AL_DIA - 1);
      estado = d.estado;
    }
    const sexto = decidir(estado, [falla('g')], mas(HORA));
    expect(sexto.enviar).toEqual([]);
    expect(sexto.hasta).toEqual(new Date('2026-12-29T00:00:00Z'));
    expect(sexto.estado.sinAvisar).toBe(mas(HORA).toISOString());
    // La que solo sigue esperando no vuelve a contar como falla nueva.
    expect(decidir(sexto.estado, [falla('g', 1, false)], mas(2 * HORA)).estado.sinAvisar).toBe(mas(HORA).toISOString());
    const manana = decidir(sexto.estado, [falla('g', 3)], new Date('2026-12-29T00:00:00Z'));
    expect(manana.enviar).toEqual([{ huella: 'g', veces: 3 }]);
    expect(manana.estado.enviados).toBe(1);
  });
  it('las huellas viejas se borran y nunca pasan de 100', () => {
    const a = decidir(VACIO, [falla('vieja')], T0);
    const b = decidir(a.estado, [falla('nueva')], mas(49 * HORA));
    expect(Object.keys(b.estado.huellas)).toEqual(['nueva']);
    const muchas = decidir(VACIO, Array.from({ length: 400 }, (_, i) => falla(`h${i}`)), T0);
    expect(Object.keys(muchas.estado.huellas).length).toBeLessThanOrEqual(100);
  });
  it('un estado guardado que no se entiende empieza de cero', () => {
    for (const raro of [null, 7, 'x', [], { huellas: 3 }, { dia: 1, enviados: 'x', huellas: { a: null } }]) {
      expect(decidir(raro, [falla('a')], T0).enviar).toHaveLength(1);
    }
  });
});

describe('la cuenta en system_state', () => {
  const caida = { transaction: () => Promise.reject(new Error('sin base')) } as unknown as Db;

  it('vale tras un reinicio y con dos procesos a la vez: solo uno manda', async () => {
    const db = await createTestDb();
    const dos = await Promise.all([reclamar(db, [falla('a')], T0), reclamar(db, [falla('a')], T0)]);
    expect(dos.filter((d) => d.enviar.length)).toHaveLength(1);
    olvidarCuenta(); // otro proceso
    expect((await reclamar(db, [falla('a')], mas(HORA))).enviar).toEqual([]);
    expect((await reclamar(db, [falla('a')], mas(REPETIR_MS))).enviar).toEqual([{ huella: 'a', veces: 3 }]);
    expect(await db.select().from(systemState).where(eq(systemState.key, 'alertas.errores'))).toHaveLength(1);
  });
  it('si el correo no salió, la falla se devuelve y queda anotado', async () => {
    const db = await createTestDb();
    const d = await reclamar(db, [falla('a', 4)], T0);
    await devolver(db, d.enviar, T0, { pudoSalir: false });
    expect(await faltaPorAvisar(db, mas(59 * 60_000))).toBe(true);
    expect(await faltaPorAvisar(db, mas(HORA))).toBe(false);
    expect(await readState(db, 'alertas.errores')).toMatchObject({ enviados: 0, huellas: {} });
    expect((await reclamar(db, [falla('a', 4)], mas(ENTRE_CORREOS_MS))).enviar).toEqual([{ huella: 'a', veces: 4 }]);
  });
  it('si no se sabe si salió (se agotó la espera), sí cuenta para el tope', async () => {
    const db = await createTestDb();
    const d = await reclamar(db, [falla('a')], T0);
    await devolver(db, d.enviar, T0, { pudoSalir: true });
    expect(await readState(db, 'alertas.errores')).toMatchObject({ enviados: 1 });
  });
  it('sin base, los mismos topes en memoria; al volver, la base recuerda lo que se mandó', async () => {
    expect((await reclamar(caida, [falla('a')], T0)).enviar).toHaveLength(1);
    expect((await reclamar(caida, [falla('a')], mas(HORA))).enviar).toEqual([]);
    for (let i = 1; i < CORREOS_AL_DIA; i++) expect((await reclamar(caida, [falla(`f${i}`)], mas(HORA + i * ENTRE_CORREOS_MS))).enviar).toHaveLength(1);
    expect((await reclamar(caida, [falla('z')], mas(3 * HORA))).enviar).toEqual([]);
    const db = await createTestDb();
    expect((await reclamar(db, [falla('y')], mas(4 * HORA))).enviar).toEqual([]);
    expect(await readState(db, 'alertas.errores')).toMatchObject({ enviados: CORREOS_AL_DIA });
  });
  it('una base que no contesta nunca no deja esperando', async () => {
    const colgada = { transaction: () => new Promise(() => {}) } as unknown as Db;
    expect((await reclamar(colgada, [falla('a')], T0, 20)).enviar).toHaveLength(1);
  });
});
