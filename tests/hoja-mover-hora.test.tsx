import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/panel/clases/actions', () => ({
  cambiarCoachAction: vi.fn(),
  coachesDeLaClaseAction: vi.fn(() => new Promise(() => {})),
  moverClaseAction: vi.fn(),
  paraMoverAction: vi.fn(() => new Promise(() => {})),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
// La hoja sale en un portal, que sin navegador no se pinta: se pinta su título, si lleva ✕ y su renglón, y su cuerpo.
vi.mock('@/components/panel/hoja-d33', async (original) => {
  const d33 = await original<typeof import('@/components/panel/hoja-d33')>();
  return {
    ...d33,
    HojaD33: ({ titulo, sinCerrar, bajoTitulo, bajoTituloSoloPc, ...cuerpo }: Parameters<typeof d33.HojaD33>[0]) => (
      <>
        <h2 data-sin-cerrar={sinCerrar || undefined}>{titulo}</h2>
        {bajoTitulo ? <p data-bajo={bajoTituloSoloPc ? 'pc' : 'todos'}>{bajoTitulo}</p> : null}
        <d33.CuerpoHojaD33 {...cuerpo} />
      </>
    ),
  };
});

import { Contexto, type ContextoDeClases } from '@/app/panel/clases/contexto';
import { ElegirHora, HojaMover } from '@/app/panel/clases/hoja-mover';
import { HORAS_PARA_ABRIR } from '@/lib/booking/huecos';
import { studioInstant } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { loDeAtras } from '@/lib/panel/releer-con-red';

const DIA = '2026-12-09';
const clase = (id: string, time: string) =>
  ({ id, localDate: DIA, time, startsAt: studioInstant(DIA, time), durationMinutes: 50, status: 'programada', coach: { id: 'mt', short: 'Mary Tere' }, lugares: [{ reserva: {} }, { reserva: {} }, { reserva: {} }, { reserva: {} }] }) as unknown as ClaseEquipo;
const siete = clase('siete', '19:00');
const AHORA = studioInstant(DIA, '08:30');
const ctx = { ventana: { hoy: DIA }, ahora: AHORA, ocupar: () => () => {} } as unknown as ContextoDeClases;
const sinEtiquetas = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

function pintar(delDia: ClaseEquipo[], sinCuenta = false) {
  const html = renderToStaticMarkup(
    <Contexto value={ctx}>
      <ElegirHora clase={siete} delDia={delDia} sinCuenta={sinCuenta} cierraMinutos={0} ahora={AHORA} atras={loDeAtras(() => {})} cerrar={vi.fn()} />
    </Contexto>,
  );
  const tira = html.slice(html.indexOf('role="radiogroup" aria-label="Hora nueva"'));
  return { html, texto: sinEtiquetas(html), tira };
}

describe('«Mover la clase» (bloque 8, punto 10)', () => {
  it('la hora nueva va en la tira del mismo día, con las 16; fuera la rejilla y el renglón de las tachadas', () => {
    const { texto, tira } = pintar([siete, clase('diez', '10:00')]);
    expect(tira.split('role="radio"')).toHaveLength(17);
    expect(texto).not.toContain('Tachadas');
    expect(texto).toContain('Hora nueva');
  });

  it('tachadas, con su motivo: las que ya pasaron, las que tienen clase y la que tiene hoy', () => {
    const { tira } = pintar([siete, clase('diez', '10:00')]);
    expect(tira).toContain('aria-label="8:00 AM, ya pasó"');
    expect(tira).toContain('aria-label="10:00 AM, ya hay clase"');
    expect(tira).toContain('aria-label="7:00 PM, es la hora que tiene hoy"');
    expect(tira).toContain('aria-label="5:00 PM"');
  });

  it('sin hora elegida al abrir: «Elige la hora»', () => {
    expect(pintar([siete]).texto).toMatch(/Elige la hora No, dejarla donde está$/);
  });

  it('un solo renglón de apoyo: el de siempre o, si la coach no tiene cuenta, ese', () => {
    const con = pintar([siete]).texto;
    expect(con).toContain('Conservan su lugar o cancelan sin costo.');
    expect(con).not.toContain('no tiene cuenta');
    const sin = pintar([siete], true).texto;
    expect(sin).toContain('Mary Tere no tiene cuenta: avísale tú.');
    expect(sin).not.toContain('Conservan su lugar');
  });

  it('sin horas libres, lo dice en lugar del de siempre y solo queda salir', () => {
    const todas = HORAS_PARA_ABRIR.filter((t) => t > '08:00' && t !== '19:00').map((t) => clase(t, t));
    const { texto } = pintar([siete, ...todas]);
    expect(texto).toContain('Ya no quedan horas libres este día.');
    expect(texto).not.toContain('Conservan su lugar');
    expect(texto).toMatch(/este día\. No, dejarla donde está$/);
  });

  it('la hoja va sin ✕; el renglón bajo el título, solo en computadora', () => {
    const html = renderToStaticMarkup(
      <Contexto value={ctx}>
        <HojaMover hoja={{ tipo: 'mover', clase: siete }} open onOpenChange={vi.fn()} />
      </Contexto>,
    );
    expect(html).toContain('<h2 data-sin-cerrar="true">Mover la clase</h2>');
    expect(html).toContain('<p data-bajo="pc">con Mary Tere · 4 alumnas</p>');
  });
});
