import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/panel/hoja-reservar', () => ({ HojaReservar: vi.fn(() => null) }));

import { Contexto, type ContextoDeClases } from '@/app/panel/clases/contexto';
import { HojaReservarClases } from '@/app/panel/clases/hoja-reservar-clases';
import { HojaReservar } from '@/components/panel/hoja-reservar';
import type { ClaseEquipo } from '@/lib/equipo/dia';

// Reservar por una alumna desde Clases (B9): lo que la envoltura le pasa a la hoja de A8 (que tiene su propia prueba).
const clase = { id: 'k1', localDate: '2026-12-09' } as ClaseEquipo;
const permisos: ContextoDeClases['permisos'] = new Set(['reservas.alumnas'] as const);
const cerrar = () => {};

function props(): ComponentProps<typeof HojaReservar> {
  renderToStaticMarkup(
    <Contexto.Provider value={{ permisos } as ContextoDeClases}>
      <HojaReservarClases hoja={{ tipo: 'reservar', dia: '2026-12-09', clase }} open onOpenChange={cerrar} />
    </Contexto.Provider>,
  );
  return vi.mocked(HojaReservar).mock.lastCall![0];
}
afterEach(() => vi.unstubAllGlobals());

describe('reservar por una alumna desde Clases', () => {
  it('la hoja recibe la clase, su día y los permisos de quien la ve', () => {
    expect(props()).toMatchObject({ open: true, onOpenChange: cerrar, dia: '2026-12-09', clase, permisos });
  });

  it('desde Clases, el ícono sale en todos los pasos: no le pide `sinIcono` (solo el Inicio; el usuario, 2026-12-13)', () => {
    expect(props().sinIcono).toBeUndefined();
  });

  it('al cerrar, el foco va al botón que haya ahora en la clase; si ya se tocó otra cosa, se queda ahí', () => {
    const alCerrar = props().finalFocus as () => unknown;
    const body = {};
    const boton = {};
    const querySelector = vi.fn();
    const pagina = (activeElement: unknown, hay: unknown) => {
      querySelector.mockReturnValue(hay);
      vi.stubGlobal('document', { body, activeElement, querySelector });
    };
    /** El foco, en una hoja: la que se va lleva `data-closed`. */
    const enHoja = (seVa: boolean) => ({ closest: (s: string) => (seVa || !s.includes('[data-closed]') ? {} : null) });
    pagina(enHoja(true), boton);
    expect(alCerrar()).toBe(boton);
    expect(querySelector).toHaveBeenLastCalledWith('[data-vista="clase"][data-clase="k1"] [data-abre="reservar"]');
    pagina(body, boton);
    expect(alCerrar()).toBe(boton);
    // Sin el botón (la reserva de esa clase ya cerró), lo de siempre: a lo que la abrió, si sigue ahí.
    pagina(enHoja(true), null);
    expect(alCerrar()).toBe(true);
    pagina({ closest: () => null }, boton);
    expect(alCerrar()).toBe(false);
    // Otra hoja ya abierta: el foco es suyo.
    pagina(enHoja(false), boton);
    expect(alCerrar()).toBe(false);
  });
});
