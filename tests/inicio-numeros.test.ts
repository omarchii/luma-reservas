import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { cuentasFiltros } from '@/lib/equipo/filtros-datos';
import { leerNumeros } from '@/lib/equipo/inicio/numeros';
import { seguimientoDe, textoDe } from '@/lib/equipo/inicio/textos';
import { createTestDb } from './helpers/db';
import { at, fillClass, makeClass, makeStudio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

const C = { todas: 40, sin_clases: 3, vencen_pronto: 9, sin_venir: 0, solo_muestra: 2, en_pausa: 1, nuevas: 14 };

describe('puras', () => {
  it('Para seguimiento: los tres grupos, sin los que están en 0', () => {
    expect(seguimientoDe(C)).toEqual([{ clave: 'vencen_pronto', n: 9 }, { clave: 'solo_muestra', n: 2 }]);
    expect(seguimientoDe({ ...C, vencen_pronto: 0, solo_muestra: 0 })).toEqual([]);
  });
  it('los textos, con el número del ajuste y en singular', () => {
    expect(textoDe('vencen_pronto', 1, 30)).toBe('paquete por vencer');
    expect(textoDe('vencen_pronto', 9, 30)).toBe('paquetes por vencer');
    expect(textoDe('sin_venir', 4, 45)).toBe('sin venir 45 días');
    expect(textoDe('solo_muestra', 1, 30)).toBe('muestra sin paquete');
    expect(textoDe('solo_muestra', 2, 30)).toBe('muestras sin paquete');
    expect(textoDe('nuevas', 1, 30)).toBe('alumna nueva');
    expect(textoDe('nuevas', 14, 30)).toBe('alumnas nuevas');
  });
});

describe('la lectura', () => {
  let db: Db;
  const NOW = at('2026-12-09', '07:00');
  beforeEach(async () => {
    db = await createTestDb();
  });
  it('Gerencia: lugares y cuentas; Recepción sin «alumnas.ver»: solo lugares; la coach: nada', async () => {
    const studio = await makeStudio(db);
    await fillClass(db, await makeClass(db, studio, '2026-12-09', '09:00'), at('2026-12-08', '10:00'));
    const g = await leerNumeros(db, await makeEquipo(db, 'duena'), NOW);
    expect(g.lugares).toEqual({ tomados: 5, cupo: 5 });
    expect(g.cuentas?.todas).toBe(5);
    const r = await leerNumeros(db, await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas'] }), NOW);
    expect(r).toMatchObject({ cuentas: null, lugares: { tomados: 5 } });
    expect(await leerNumeros(db, await makeEquipo(db, 'coach', { coachId: studio.coachId }), NOW)).toMatchObject({ lugares: null, cuentas: null });
  });
  it('las cuentas son las de Alumnas; sin «Ver todas las clases» no salen los lugares; el número del ajuste', async () => {
    const studio = await makeStudio(db);
    await fillClass(db, await makeClass(db, studio, '2026-12-09', '09:00'), at('2026-12-08', '10:00'));
    const e = await makeEquipo(db, 'recepcion', { permissions: ['alumnas.ver'] });
    const n = await leerNumeros(db, e, NOW);
    expect(n.lugares).toBeNull();
    expect(n.cuentas).toEqual(await cuentasFiltros(db, e, NOW));
    expect(n.sinVenirDias).toBe(30);
  });
});
