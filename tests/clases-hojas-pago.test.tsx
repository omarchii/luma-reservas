import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {}, replace: () => {}, back: () => {}, refresh: () => {} }) }));
vi.mock('@/app/panel/clases/actions', () => ({ cancelarClaseAction: vi.fn(), moverClaseAction: vi.fn(), paraMoverAction: vi.fn(() => new Promise(() => {})), cambiarCoachAction: vi.fn(), coachesDeLaClaseAction: vi.fn() }));
vi.mock('@/app/panel/ajustes/actions', () => ({ agregarReformerAction: vi.fn(), cambiarReformerAction: vi.fn(), sacarDeUsoAction: vi.fn(), volverAUsarAction: vi.fn() }));
// La hoja sale en un portal, que sin navegador no se pinta: se pinta su cuerpo, el de verdad.
vi.mock('@/components/panel/hoja-d33', async (original) => {
  const d33 = await original<typeof import('@/components/panel/hoja-d33')>();
  // El cuerpo toma de las props de la hoja solo las suyas.
  return { ...d33, HojaD33: (props: Parameters<typeof d33.HojaD33>[0]) => <d33.CuerpoHojaD33 {...props} /> };
});

import { AHORA, HOY, SOFIA, claseDeLasNueve } from '@/app/panel/muestrario/salon-pago/datos';
import type { ContextoDeClases } from '@/app/panel/clases/contexto';
import type { FilaNoCabe, PreviaSacar, ReformerVista } from '@/lib/equipo/reformers';
import { loDeAtras } from '@/lib/panel/releer-con-red';

const { Contexto } = await import('@/app/panel/clases/contexto');
const { HojaCancelarClase } = await import('@/app/panel/clases/hoja-cancelar-clase');
const { ElegirHora } = await import('@/app/panel/clases/hoja-mover');
const { HojaSacar } = await import('@/app/panel/ajustes/reformers/hojas-reformer');

/*
 * T7: el lugar apartado mientras paga entre lo afectado al cancelar la clase, moverla o sacar un reformer de uso (respuesta 3
 * del usuario, ELECCIONES-COMPRA.md: «Un renglón más entre lo afectado, con la forma del renglón aprobado en el salón (Q3)»).
 * El renglón sale con un lugar en pago y no sin él; los números grandes siguen contando reservas.
 */

const libre = claseDeLasNueve('libre');
const sin = claseDeLasNueve('sin');
const texto = (h: string) => h.replace(/<[^>]+>/g, '');
const renglones = (h: string) => [...h.matchAll(/<li[^>]*data-lugar="pago"[^>]*>.*?<\/li>/g)].map(([r]) => r);
const RENGLON_SOFIA = 'Sofía MartínezApartado mientras pagahasta las9:02 AM';
const ctx = { ventana: { hoy: HOY }, ahora: AHORA, ocupar: () => () => {} } as unknown as ContextoDeClases;

describe('cancelar la clase', () => {
  const html = (c = libre) =>
    renderToStaticMarkup(
      <Contexto value={ctx}>
        <HojaCancelarClase hoja={{ tipo: 'cancelar-clase', clase: c }} open onOpenChange={() => {}} />
      </Contexto>,
    );

  it('bajo «3 alumnas se quedan sin esta clase», el renglón del lugar en pago, en tarjeta; el número no lo cuenta', () => {
    const h = html();
    const rs = renglones(h);
    expect(rs.map(texto)).toEqual([RENGLON_SOFIA]);
    expect(rs[0]).toMatch(/class="[^"]*bg-surface[^"]*shadow-card/);
    expect(rs[0]).not.toMatch(/lg:bg-transparent/);
    expect(texto(h)).toContain('3alumnas se quedan sin esta clase');
    expect(h.indexOf('alumnas se quedan sin esta clase')).toBeLessThan(h.indexOf('Sofía Martínez'));
    expect(rs[0]).not.toMatch(/<button|<a |role="button"|tabindex/);
  });

  it('el boleto cuenta el lugar en pago como tomado: 4 de 5', () => {
    expect(texto(html())).toContain('con José · 4 de 5');
    expect(texto(html(sin))).toContain('con José · 3 de 5');
  });

  it('sin lugar en pago, sin renglón', () => {
    expect(renglones(html(sin))).toEqual([]);
  });
});

describe('mover la clase', () => {
  const html = (enPago?: (typeof SOFIA)[]) =>
    renderToStaticMarkup(
      <Contexto value={ctx}>
        <ElegirHora clase={libre} delDia={[libre]} sinCuenta={false} cierraMinutos={0} avisan={3} enPago={enPago} ahora={AHORA} atras={loDeAtras(() => {})} cerrar={() => {}} />
      </Contexto>,
    );

  it('donde dice a quiénes les llega el aviso, el renglón del lugar en pago, en tarjeta', () => {
    const h = html([SOFIA]);
    expect(renglones(h).map(texto)).toEqual([RENGLON_SOFIA]);
    expect(renglones(h)[0]).toMatch(/shadow-card/);
    expect(texto(h)).toContain('Conservan su lugar o cancelan sin costo.');
  });

  it('sin lugar en pago, sin renglón', () => {
    expect(renglones(html())).toEqual([]);
    expect(renglones(html([]))).toEqual([]);
  });
});

describe('sacar un reformer de uso', () => {
  const r4: ReformerVista = { id: 'r4', number: 4, label: 'cerca del ventanal', inUse: true, reservas: 3, marca: 'm4' };
  const HOY_7: FilaNoCabe = { bookingId: 'b1', cuando: 'Hoy · 7:00 PM', alumna: 'Renata M.' };
  const mas = (n: number) => Array.from({ length: n }, (_, i): FilaNoCabe => ({ bookingId: `m${i}`, cuando: 'Mar 15 dic · 7:00 PM', alumna: 'Ana S.' }));
  const APARTADO = { id: 'h1', alumna: 'Sofía M.' as string | null, hasta: SOFIA.hasta };
  const RENGLON_CORTO = 'Sofía M.Apartado mientras pagahasta las9:02 AM';
  const previa = (noCaben: FilaNoCabe[], apartadosFuera = [APARTADO]): PreviaSacar => ({ estado: 'lista', reservas: 2 + noCaben.length, pasan: 2, cancelan: noCaben.length, ilimitadas: 0, lugares: 4, noCaben, apartadosFuera, visto: 'v' });
  const html = (p: PreviaSacar) => renderToStaticMarkup(<HojaSacar reformer={r4} previa={p} open onOpenChange={() => {}} alChocar={() => {}} />);

  it('al final de la lista de las que no caben, el renglón del lugar en pago, como renglón de la lista; los números no lo cuentan', () => {
    const h = html(previa([HOY_7]));
    const rs = renglones(h);
    expect(rs.map(texto)).toEqual([RENGLON_CORTO]);
    expect(rs[0]).not.toMatch(/shadow-card/);
    expect(h.indexOf('Renata M.')).toBeLessThan(h.indexOf('Sofía M.'));
    expect(texto(h)).toContain('2pasan a otro reformer');
    expect(texto(h)).toContain('1se cancela');
    expect(texto(h)).toContain('Sí, sacarlo y cancelar 1');
  });

  it('con «y 3 más», el renglón va después', () => {
    const h = html(previa([HOY_7, ...mas(4)]));
    expect(h.indexOf('y 3 más')).toBeLessThan(h.indexOf('Sofía M.'));
  });

  it('si todas caben, la lista sale solo con el renglón del lugar en pago', () => {
    const h = html(previa([]));
    expect(renglones(h).map(texto)).toEqual([RENGLON_CORTO]);
    expect(texto(h)).toContain('2reservas por venir');
    expect(texto(h)).toContain('Sí, sacarlo de uso');
  });

  it('sin «Ver alumnas», ni la lista ni el renglón dicen nombre; nunca la hora de su clase', () => {
    const h = html(previa([{ ...HOY_7, alumna: null }], [{ ...APARTADO, alumna: null }]));
    const rs = renglones(h);
    expect(rs.map(texto)).toEqual(['Apartado mientras pagahasta las9:02 AM']);
    expect(rs[0]).not.toContain('<b class="text-base');
    expect(texto(html(previa([])))).not.toContain('9:00 AM');
  });

  it('sin lugar en pago, como antes', () => {
    expect(renglones(html(previa([HOY_7], [])))).toEqual([]);
    expect(html(previa([], []))).not.toContain('No cabe en su clase');
  });
});
