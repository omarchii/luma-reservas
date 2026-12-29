// tests/reportes-lecturas.test.ts
import { describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { fichaAlumna } from '@/lib/equipo/ficha';
import { alumnasActivas, cuentasFiltros, evaluarAlumnas } from '@/lib/equipo/filtros-datos';
import { reporteAlumnas } from '@/lib/reportes/alumnas';
import { reporteClases } from '@/lib/reportes/clases';
import { leerPaquetesFin } from '@/lib/reportes/fin-de-paquete';
import { LECTURAS_A_LA_VEZ, conTope } from '@/lib/reportes/lecturas';
import { leerPaquetesR, reportePaquetes } from '@/lib/reportes/paquetes';
import { periodoDe } from '@/lib/reportes/periodo';
import { at, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { ventaDeCajaDePrueba } from './helpers/dinero';
import { makeEquipo } from './helpers/equipo';

/* Un reporte nunca frena una reserva (spec de reportes, §11): de las 10 conexiones del pool ocupa a lo más 3. */

const respiro = () => new Promise<void>((r) => setTimeout(r, 1));

describe('conTope', () => {
  it('nunca pasa del tope, corre todas en orden y devuelve lo de cada una', async () => {
    const turno = conTope(2);
    let vivas = 0;
    let mas = 0;
    const empezaron: number[] = [];
    const una = (n: number) => turno(async () => {
      empezaron.push(n);
      mas = Math.max(mas, ++vivas);
      await respiro();
      vivas--;
      return n * 10;
    });
    // Dos grupos anidados que comparten el turno, como `leerPaquetesR` y `leerPaquetesFin`.
    const grupo = async (ns: number[]) => Promise.all(ns.map(una));
    expect(await Promise.all([grupo([1, 2, 3]), una(4), grupo([5, 6])])).toEqual([[10, 20, 30], 40, [50, 60]]);
    expect([mas, empezaron]).toEqual([2, [1, 2, 3, 4, 5, 6]]);
  });
  it('quien llega después de un relevo también espera: el lugar que se pasa no queda libre', async () => {
    const turno = conTope(1);
    const orden: string[] = [];
    const una = (n: string) => turno(async () => {
      orden.push(`empieza ${n}`);
      await respiro();
      orden.push(`acaba ${n}`);
    });
    const [a, b] = [una('a'), una('b')];
    await a;
    // `a` ya le pasó su lugar a `b`, que sigue.
    await Promise.all([b, una('c')]);
    expect(orden).toEqual(['empieza a', 'acaba a', 'empieza b', 'acaba b', 'empieza c', 'acaba c']);
  });
  it('si una falla, su lugar queda libre: las demás siguen', async () => {
    const turno = conTope(1);
    const falla = turno(async () => { throw new Error('se cayó'); });
    const sincrona = turno(() => { throw new Error('ni empezó'); });
    const bien = turno(async () => 'bien');
    await expect(falla).rejects.toThrow('se cayó');
    await expect(sincrona).rejects.toThrow('ni empezó');
    expect(await bien).toBe('bien');
    expect(await turno(async () => 'otra')).toBe('otra');
  });
});

describe('cada reporte, contra la base', () => {
  it(`a lo más ${LECTURAS_A_LA_VEZ} consultas en vuelo, y las usa`, async () => {
    const db = await createTestDb();
    await makeStudio(db);
    const now = at('2027-02-10', '12:00');
    for (const n of ['Ana', 'Bea']) await ventaDeCajaDePrueba(db, { studentId: await makeStudent(db, n), typeKey: '3', now: at('2027-01-05', '12:00') });
    const gerencia = await makeEquipo(db, 'duena');
    const activas = await alumnasActivas(db);

    const cliente = (db as unknown as { $client: { query: (...a: unknown[]) => Promise<unknown> } }).$client;
    const query = cliente.query.bind(cliente);
    let vivas = 0;
    let mas = 0;
    let total = 0;
    cliente.query = async (...a) => {
      total++;
      mas = Math.max(mas, ++vivas);
      try {
        return await query(...a);
      } finally {
        vivas--;
      }
    };
    const medir = async (leer: (db: Db) => Promise<unknown>) => {
      [vivas, mas, total] = [0, 0, 0];
      await leer(db);
      return { mas, total };
    };
    const periodo = periodoDe({ tipo: 'mes', dia: '2027-02-01' }, '2027-02-10')!;
    expect(await medir((d) => reportePaquetes(d, gerencia, periodo, now))).toEqual({ mas: 3, total: 12 });
    expect(await medir((d) => reporteClases(d, gerencia, periodo, now))).toEqual({ mas: 3, total: 6 });
    // Las reglas, las alumnas y las 14 de `evaluarAlumnas`, que con el tope del reporte también van de tres en tres.
    expect(await medir((d) => reporteAlumnas(d, gerencia, now))).toEqual({ mas: 3, total: 16 });
    expect(await medir((d) => evaluarAlumnas(d, activas, now))).toEqual({ mas: 1, total: 15 });
    // La ficha y el Inicio no leen cuándo se le acabó: las de siempre (y el Inicio, las alumnas).
    expect(await medir((d) => evaluarAlumnas(d, activas, now, undefined, { sinAcabados: true }))).toEqual({ mas: 1, total: 8 });
    expect(await medir((d) => cuentasFiltros(d, gerencia, now))).toEqual({ mas: 1, total: 9 });
    expect(await medir((d) => fichaAlumna(d, gerencia, activas[0].id, now))).toEqual({ mas: 2, total: 31 });
    // Con todas todavía con clases, no se lee cuándo se le acabó a nadie.
    expect(await medir((d) => evaluarAlumnas(d, activas, at('2027-01-10', '12:00')))).toEqual({ mas: 1, total: 8 });
    // Sueltas, cada una con su propio tope.
    expect(await medir((d) => leerPaquetesFin(d))).toEqual({ mas: 3, total: 6 });
    expect(await medir((d) => leerPaquetesR(d, '2027-02-10'))).toEqual({ mas: 3, total: 8 });
  });
});
