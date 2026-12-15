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
    HojaD33: ({ titulo, sinSalida, bajoTitulo, bajoTituloSoloPc, ...cuerpo }: Parameters<typeof d33.HojaD33>[0]) => (
      <>
        <h2 data-sin-salida={sinSalida || undefined}>{titulo}</h2>
        {bajoTitulo ? <p data-bajo={bajoTituloSoloPc ? 'pc' : 'todos'}>{bajoTitulo}</p> : null}
        <d33.CuerpoHojaD33 {...cuerpo} />
      </>
    ),
  };
});

import { Contexto, type ContextoDeClases } from '@/app/panel/clases/contexto';
import { claseHoraDeHoy, ElegirHora, HojaMover } from '@/app/panel/clases/hoja-mover';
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

function pintar(delDia: ClaseEquipo[], sinCuenta = false, hoy = DIA, avisan = 2) {
  const html = renderToStaticMarkup(
    <Contexto value={{ ...ctx, ventana: { hoy } } as unknown as ContextoDeClases}>
      <ElegirHora clase={siete} delDia={delDia} sinCuenta={sinCuenta} cierraMinutos={0} avisan={avisan} ahora={AHORA} atras={loDeAtras(() => {})} cerrar={vi.fn()} />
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

  it('la ✕ (D-69; crítica 1, 2026-12-15): sin nadie a quien avisarle, sin «No, dejarla donde está»', () => {
    expect(pintar([siete], false, DIA, 0).texto).toMatch(/Elige la hora$/);
  });

  it('un solo renglón de apoyo: el de siempre o, si la coach no tiene cuenta, ese', () => {
    const con = pintar([siete]).texto;
    expect(con).toContain('Conservan su lugar o cancelan sin costo.');
    expect(con).not.toContain('no tiene cuenta');
    const sin = pintar([siete], true).texto;
    expect(sin).toContain('Mary Tere no tiene cuenta: avísale tú.');
    expect(sin).not.toContain('Conservan su lugar');
  });

  it('sin horas libres, lo dice en lugar del de siempre y sin botones: se sale con la ✕', () => {
    const todas = HORAS_PARA_ABRIR.filter((t) => t > '08:00' && t !== '19:00').map((t) => clase(t, t));
    const { texto } = pintar([siete, ...todas]);
    expect(texto).toContain('Ya no quedan horas libres este día.');
    expect(texto).not.toContain('Conservan su lugar');
    expect(texto).toMatch(/este día\.$/);
  });

  it('sin hora elegida (vuelta 3, ★): la de hoy entera, a 30 y sin tachar, y en lugar de la nueva un hueco con línea punteada', () => {
    const { html } = pintar([siete]);
    const tarjeta = html.slice(html.indexOf('role="img"'), html.indexOf('Hora nueva'));
    const [deHoy, nueva] = tarjeta.split('<svg');
    expect(deHoy).toMatch(/<b class="[^"]*text-\[1\.875rem\][^"]*">7:00 PM<\/b>/);
    expect(deHoy).not.toContain('line-through');
    expect(deHoy).not.toContain('opacity:0.68');
    expect(nueva).toContain('data-hueco=""');
    expect(nueva).toContain('w-[5.75rem]');
    expect(nueva).toContain('h-[1.875rem]');
    expect(nueva).toContain('border-dashed');
    expect(nueva).toContain('border-b-[1.5px]');
    expect(nueva).toContain('border-[rgba(44,44,44,.45)]');
    expect(nueva).not.toContain('—');
    expect(tarjeta).toContain('aria-label="Ahora es a las 7:00 PM, sin hora elegida"');
  });

  it('la tarjeta no brinca al elegir (vuelta 3, H): la hora de hoy a interlineado 1 con y sin hora nueva, y los dos rótulos iguales, a 1.4', () => {
    // twMerge quita `leading-none` si el tamaño va después: la columna de la izquierda crecía y la tarjeta medía ~100.
    expect(claseHoraDeHoy(false).split(' ')).toEqual(expect.arrayContaining(['leading-none', 'text-[1.875rem]']));
    expect(claseHoraDeHoy(true).split(' ')).toEqual(expect.arrayContaining(['leading-none', 'text-[1.5rem]', 'line-through']));
    const { html } = pintar([siete]);
    const tarjeta = html.slice(html.indexOf('role="img"'), html.indexOf('Hora nueva'));
    expect(tarjeta).toMatch(/<b class="[^"]*leading-none[^"]*">7:00 PM<\/b>/);
    const rotulos = [...tarjeta.matchAll(/<em class="([^"]*)"/g)].map((m) => m[1]);
    expect(rotulos).toHaveLength(2);
    expect(rotulos[0]).toBe(rotulos[1]);
    expect(rotulos[0]).toContain('leading-[1.4]');
  });

  it('la tarjeta dice «Hoy» si la clase es hoy; si no, el día', () => {
    const tarjeta = (html: string) => html.slice(html.indexOf('role="img"'), html.indexOf('Hora nueva'));
    expect(tarjeta(pintar([siete]).html).match(/>Hoy</g)).toHaveLength(2);
    expect(tarjeta(pintar([siete], false, '2026-12-08').html)).not.toContain('>Hoy<');
  });

  it('la hoja va sin ✕; el renglón bajo el título, solo en computadora', () => {
    const html = renderToStaticMarkup(
      <Contexto value={ctx}>
        <HojaMover hoja={{ tipo: 'mover', clase: siete }} open onOpenChange={vi.fn()} />
      </Contexto>,
    );
    // Sin ✕ (D-66): trae su «No…»; la pieza ya no la pinta si la hoja no la pide.
    expect(html).toContain('<h2>Mover la clase</h2>');
    expect(html).toContain('<p data-bajo="pc">con Mary Tere · 4 alumnas</p>');
  });
});
