import type { ComponentType } from 'react';
import { describe, expect, expectTypeOf, it, vi } from 'vitest';

// Los cuatro componentes traen las acciones de servidor; aquí no se llaman.
vi.mock('@/app/panel/alumnas/actions', () => ({ alumnaPorCorreoAction: vi.fn(), darDeAltaAction: vi.fn(), fichaAlumnaAction: vi.fn(), paquetesParaVenderAction: vi.fn(), recibirAlumnaAction: vi.fn() }));
vi.mock('@/app/panel/clases/actions', () => ({ buscarAlumnasAction: vi.fn(), claseAction: vi.fn(), diaAction: vi.fn(), reservarPorAlumnaAction: vi.fn(), cambiarPorAlumnaAction: vi.fn(), quedanAction: vi.fn(), alumnaDeLaClaseAction: vi.fn() }));

import { AlumnaNueva } from '@/components/panel/alumnas/alumna-nueva';
import { LlegoSinReserva } from '@/components/panel/alumnas/llego-sin-reserva';
import { Cambiarla } from '@/components/panel/alumnas/pasos-cambiarla';
import { VenderYReservar } from '@/components/panel/alumnas/vender-y-reservar';
import { hrefDeAlumna } from '@/lib/panel/alumnas/direccion';
import { ENTRADAS_ALUMNAS, type CambiarlaProps, type EntradasDeAlumnas, type LlegoSinReservaProps, type VenderYReservarProps } from '@/lib/panel/entradas-alumnas';

describe('las entradas de Alumnas', () => {
  it('Alumnas las encendió (tarea 15): cada una es la de su archivo', () => {
    expect(ENTRADAS_ALUMNAS.suFicha?.('x')).toBe('/panel/alumnas?alumna=x');
    expect(ENTRADAS_ALUMNAS.suFicha).toBe(hrefDeAlumna);
    expect(ENTRADAS_ALUMNAS.Cambiarla).toBe(Cambiarla);
    expect(ENTRADAS_ALUMNAS.VenderYReservar).toBe(VenderYReservar);
    expect(ENTRADAS_ALUMNAS.AlumnaNueva).toBe(AlumnaNueva);
    expect(ENTRADAS_ALUMNAS.LlegoSinReserva).toBe(LlegoSinReserva);
  });
  it('sus props: el contenido vuelve y cierra; «Llegó sin reserva» es hoja propia', () => {
    expectTypeOf<EntradasDeAlumnas['suFicha']>().toEqualTypeOf<((alumnaId: string) => string) | null>();
    expectTypeOf<EntradasDeAlumnas['Cambiarla']>().toEqualTypeOf<ComponentType<CambiarlaProps> | null>();
    expectTypeOf<VenderYReservarProps>().toHaveProperty('volver');
    expectTypeOf<VenderYReservarProps['reformerId']>().toEqualTypeOf<string | null>();
    expectTypeOf<LlegoSinReservaProps>().toHaveProperty('open');
  });
});

describe('el ciclo hoja-reservar → entradas-alumnas → pasos-cambiarla → hoja-reservar', () => {
  const todas = (r: EntradasDeAlumnas) => Object.values(r).every((v) => typeof v === 'function');
  it('cargando primero pasos-cambiarla (como la ficha de Alumnas), el registro queda lleno', async () => {
    vi.resetModules();
    const { Cambiarla: deSuArchivo } = await import('@/components/panel/alumnas/pasos-cambiarla');
    const { ENTRADAS_ALUMNAS: registro } = await import('@/lib/panel/entradas-alumnas');
    expect(registro.Cambiarla).toBe(deSuArchivo);
    expect(todas(registro)).toBe(true);
  });
  it('cargando primero hoja-reservar (como Clases), también', async () => {
    vi.resetModules();
    const { PasosReservar } = await import('@/components/panel/hoja-reservar');
    const { ENTRADAS_ALUMNAS: registro } = await import('@/lib/panel/entradas-alumnas');
    expect(typeof PasosReservar).toBe('function');
    expect(todas(registro)).toBe(true);
  });
});
