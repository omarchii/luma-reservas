import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { studioInstant } from '@/lib/booking/time';
import type { Quien } from '@/lib/equipo/inicio/saludo';

// El reloj de Clases (`useAhora`, `useReleer`) se cambia por uno que va `adelante` de lo que mandó el servidor: así se ve que
// el Inicio pinta con su hora y no con la de la lectura.
const reloj = vi.hoisted(() => ({ adelante: 0, releer: [] as { limites: readonly number[]; leido: number; ahora: Date }[] }));
vi.mock('@/app/panel/clases/use-reloj', () => ({
  useAhora: (delServidor: number) => new Date(delServidor + reloj.adelante),
  useReleer: (p: { limites: readonly number[]; leido: number; ahora: Date }) => {
    reloj.releer.push(p);
    return () => () => {};
  },
}));

const { VistaClases } = await import('@/app/panel/inicio/clases-hoy');
const { SaludoDelDia } = await import('@/app/panel/inicio/saludo');
const { DIA, HOY, a, claseDeHoy } = await import('@/app/panel/muestrario/inicio/datos-clases');
const { resumenDelDia, saludoBase } = await import('@/lib/equipo/inicio/saludo');

const LEIDO = a('08:48');
const MIN = 60_000;
const delDibujo = DIA.map(([hora, n, coach]) => claseDeHoy(hora, n, LEIDO, { coach }));
const nombres = (h: string) => [...h.matchAll(/aria-label="([^"]*)"/g)].map(([, n]) => n);
const clases = (quien: Quien = 'estudio') => renderToStaticMarkup(<VistaClases datos={{ clases: delDibujo, cierre: null }} quien={quien} permisos={[]} ahora={LEIDO} />);

beforeEach(() => {
  reloj.adelante = 0;
  reloj.releer = [];
});

describe('«Las clases de hoy» con la página abierta: el reloj de Clases', () => {
  it('«Sigue en N min» avanza con el reloj, no se queda en la hora de la lectura', () => {
    expect(nombres(clases())[1]).toBe('9:00 AM, con José, Llena, Sigue en 12 min');
    reloj.adelante = 2 * MIN;
    expect(nombres(clases())[1]).toBe('9:00 AM, con José, Llena, Sigue en 10 min');
    // Ya empezó la de las 9:00: «En clase», y la que sigue es la de las 10:00.
    reloj.adelante = 13 * MIN;
    const ahora = nombres(clases());
    expect(ahora[1]).toBe('9:00 AM, con José, Llena, En clase');
    expect(ahora[2]).toBe('10:00 AM, con José, 3 de 5, Sigue en 59 min');
  });

  it('vuelve a leer cuando termina una clase en pie y a medianoche (`useReleer`), desde la hora de la lectura', () => {
    clases();
    const [{ limites, leido }] = reloj.releer;
    expect(leido).toBe(LEIDO.getTime());
    expect(limites).toContain(studioInstant(HOY, '08:50').getTime());
    expect(limites).toContain(studioInstant(HOY, '20:50').getTime());
    expect(limites).toContain(studioInstant('2026-12-10', '00:00').getTime());
  });
});

describe('la frase de la foto con la página abierta', () => {
  const saludo = { ...saludoBase('Ximena', LEIDO), quien: 'estudio' as const, dia: resumenDelDia(delDibujo, LEIDO) };
  const frase = () => renderToStaticMarkup(<SaludoDelDia saludo={saludo} leido={LEIDO.getTime()} />);

  it('«Sigue José a las 9:00» pasa a la siguiente cuando la de las 9:00 empieza', () => {
    expect(frase()).toContain('Sigue José a las 9:00 AM, llena.');
    reloj.adelante = 12 * MIN;
    expect(frase()).toContain('Sigue José a las 10:00 AM.');
    // Ya empezaron todas: sin «Sigue…».
    reloj.adelante = a('20:00').getTime() - LEIDO.getTime();
    expect(frase()).toContain('Hoy hay 6 clases y van 22 de 30 lugares.</span>');
  });
});
