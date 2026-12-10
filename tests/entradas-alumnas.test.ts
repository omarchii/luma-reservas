import { describe, expect, expectTypeOf, it } from 'vitest';
import type { ComponentType } from 'react';
import { ENTRADAS_ALUMNAS, type CambiarlaProps, type EntradasDeAlumnas, type LlegoSinReservaProps, type VenderYReservarProps } from '@/lib/panel/entradas-alumnas';

describe('las entradas de Alumnas', () => {
  it('este plan las deja todas vacías', () => {
    expect(ENTRADAS_ALUMNAS).toEqual({ suFicha: null, Cambiarla: null, VenderYReservar: null, AlumnaNueva: null, LlegoSinReserva: null });
  });
  it('sus props: el contenido vuelve y cierra; «Llegó sin reserva» es hoja propia', () => {
    expectTypeOf<EntradasDeAlumnas['suFicha']>().toEqualTypeOf<((alumnaId: string) => string) | null>();
    expectTypeOf<EntradasDeAlumnas['Cambiarla']>().toEqualTypeOf<ComponentType<CambiarlaProps> | null>();
    expectTypeOf<VenderYReservarProps>().toHaveProperty('volver');
    expectTypeOf<VenderYReservarProps['reformerId']>().toEqualTypeOf<string | null>();
    expectTypeOf<LlegoSinReservaProps>().toHaveProperty('open');
  });
});
