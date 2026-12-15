import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/panel/clases/actions', () => ({ cerrarDiaAction: vi.fn(), diaAction: vi.fn(), reabrirAction: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
// La hoja sale en un portal, que sin navegador no se pinta: se pinta su título y su cuerpo, el de verdad.
vi.mock('@/components/panel/hoja-d33', async (original) => {
  const d33 = await original<typeof import('@/components/panel/hoja-d33')>();
  return {
    ...d33,
    HojaD33: ({ titulo, sinSalida, ...cuerpo }: Parameters<typeof d33.HojaD33>[0]) => (
      <>
        <h2 data-sin-salida={sinSalida || undefined}>{titulo}</h2>
        <d33.CuerpoHojaD33 {...cuerpo} />
      </>
    ),
    // Lo de adentro decide la ✕ (D-69; crítica 1, 2026-12-15): se marca dónde lo pide.
    CambiaEncabezado: ({ sinSalida }: Parameters<typeof d33.CambiaEncabezado>[0]) => <i data-equis={sinSalida ? 'si' : 'no'} />,
  };
});

import { Contexto, type ContextoDeClases } from '@/app/panel/clases/contexto';
import { HojaCerrarDia, PreguntaCerrar } from '@/app/panel/clases/hoja-cerrar-dia';
import { studioInstant } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';

const DIA = '2026-12-09';
const clase = (time: string, con: string[] = [], origen: string | null = null) =>
  ({
    id: time, localDate: DIA, time, startsAt: studioInstant(DIA, time), durationMinutes: 50, status: origen ? 'cancelada' : 'programada', cancelada: origen ? { origen, por: null } : null,
    lugares: con.map((id) => ({ reserva: { alumna: { id } } })), siSeCancela: origen ? null : { avisadas: con, regresan: con.length },
  }) as unknown as ClaseEquipo;
const contexto = (hora: string) => ({ ventana: { hoy: DIA }, ahora: studioInstant(DIA, hora) }) as unknown as ContextoDeClases;
const guardado = {
  ocupada: { current: false }, perdida: { current: false }, aLaVista: () => true, ahora: () => new Date(),
  listo: vi.fn(), aviso: vi.fn(), refrescar: vi.fn(), cerrar: vi.fn(),
};
const sinEtiquetas = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

function pregunta(clases: ClaseEquipo[], hora: string) {
  const html = renderToStaticMarkup(
    <Contexto value={contexto(hora)}>
      <PreguntaCerrar dia={DIA} leidas={clases} guardado={guardado} />
    </Contexto>,
  );
  return { html, texto: sinEtiquetas(html), tachadas: [...html.matchAll(/data-hora="([\d:]+)" data-sale="true"/g)].map((m) => m[1]) };
}
const seis = [clase('08:00', ['a', 'b']), clase('09:00', ['a']), clase('10:00', [], 'clase'), clase('18:00', ['c']), clase('19:00')];

describe('la pregunta de cerrar', () => {
  it('antes de la primera: la pista, las que se cancelan tachadas, cuántas clases y alumnas, y el mensaje', () => {
    const { texto, tachadas } = pregunta(seis, '07:00');
    expect(tachadas).toEqual(['08:00', '09:00', '18:00', '19:00']);
    expect(texto).toContain('Todo el día La mañana La tarde');
    expect(texto).toContain('4 clases se cancelan 3 alumnas recuperan su clase Qué les decimos');
  });

  it('con alumnas en el día: su «No, dejarlo abierto» y sin ✕; sin alumnas, con ✕ y sin el «No» (D-69; crítica 1, 2026-12-15)', () => {
    const con = pregunta(seis, '07:00');
    expect(con.texto).toMatch(/Sí, cerrar el día No, dejarlo abierto$/);
    expect(con.html).toContain('data-equis="no"');
    const sin = pregunta([clase('08:00'), clase('18:00'), clase('19:00')], '07:00');
    expect(sin.texto).toMatch(/Sí, cerrar el día$/);
    expect(sin.html).toContain('data-equis="si"');
    // Las alumnas solo en una que ya empezó: a ninguna le llega nada al cerrar lo que queda.
    const yaEmpezada = pregunta([clase('08:00', ['a']), clase('18:00'), clase('19:00')], '08:10');
    expect(yaEmpezada.texto).not.toContain('No, dejarlo abierto');
    expect(yaEmpezada.html).toContain('data-equis="si"');
  });

  it('hoy, ya empezada la primera: esa no se tacha y se dice', () => {
    const { texto, tachadas } = pregunta(seis, '08:10');
    expect(tachadas).toEqual(['09:00', '18:00', '19:00']);
    expect(texto).toContain('3 clases se cancelan 2 alumnas recuperan su clase La de las 8:00 AM ya empezó: se queda. Qué les decimos');
  });

  it('la mañana ya cerrada: solo la tarde, sin pista y sin dibujar lo cerrado; sin alumnas, sin mensaje', () => {
    const { texto, tachadas, html } = pregunta([clase('08:00', [], 'manana'), clase('18:00'), clase('19:00')], '07:00');
    expect(tachadas).toEqual(['18:00', '19:00']);
    expect(html).not.toContain('radiogroup');
    expect(texto).not.toContain('Mañana');
    expect(texto).toContain('2 clases se cancelan 0 alumnas con lugar Sí, cerrar el día');
    expect(html).not.toContain('textarea');
  });

  it('sin ninguna por cancelar (vacío, ya empezaron todas o ya se cerró): lo dice y solo se regresa', () => {
    for (const { texto } of [pregunta([], '07:00'), pregunta(seis, '20:00'), pregunta([clase('08:00', [], 'dia')], '07:00')])
      expect(texto).toBe('Ese día ya no tiene clases por cancelar. Regresar');
  });
});

describe('la hoja de cerrar', () => {
  it('mientras lee el día, sin ✕ (aún no se sabe si tiene alumnas; D-69)', () => {
    const html = renderToStaticMarkup(
      <Contexto value={contexto('07:00')}>
        <HojaCerrarDia hoja={{ tipo: 'cerrar-dia', dia: DIA }} open onOpenChange={() => {}} />
      </Contexto>,
    );
    expect(html).toContain('<h2>¿Cerrar hoy, miércoles 9?</h2>');
    expect(html).not.toContain('data-sin-salida');
  });
});

describe('volver a abrir (bloque 8, reabrir8)', () => {
  const reabrir = (parte: 'dia' | 'manana' | 'tarde', horas: string[]) => {
    const html = renderToStaticMarkup(
      <Contexto value={contexto('07:00')}>
        <HojaCerrarDia hoja={{ tipo: 'reabrir', dia: '2026-12-10', parte, ids: horas.map((h) => `k${h}`), horas }} open onOpenChange={() => {}} />
      </Contexto>,
    );
    return { html, texto: sinEtiquetas(html), horas: [...html.matchAll(/data-hora="([\d:]+)"/g)].map((m) => m[1]) };
  };

  it('dibuja las horas que regresan, enteras, con la pieza de cerrar; un renglón de apoyo, sin prometer que regresan sus reservas, y sin ✕', () => {
    const { html, texto, horas } = reabrir('dia', ['08:00', '09:00', '10:00', '18:00', '19:00', '20:00']);
    expect(horas).toEqual(['08:00', '09:00', '10:00', '18:00', '19:00', '20:00']);
    expect(html).toContain('data-dia-dibujado');
    expect(html).not.toContain('data-sale');
    expect(texto).toBe(
      '¿Volver a abrir el jueves 10? Mañana 8:00 9:00 10:00 Tarde 6:00 7:00 8:00 Vuelven vacías: las reservas no regresan. Sí, volver a abrir el día No, dejarlo cerrado',
    );
    // Sin ✕ (D-66): trae «No, dejarlo cerrado».
    expect(html).not.toContain('data-sin-salida');
  });

  it('la tarde: solo sus horas, y «No, dejarla cerrada»', () => {
    const { texto, horas } = reabrir('tarde', ['18:00', '19:00']);
    expect(horas).toEqual(['18:00', '19:00']);
    expect(texto).toBe('¿Volver a abrir la tarde del jueves 10? Tarde 6:00 7:00 Vuelven vacías: las reservas no regresan. Sí, volver a abrir la tarde No, dejarla cerrada');
  });

  it('con una sola hora por turno, el rótulo y su pastilla comparten el centro: la rejilla trae solo esa columna', () => {
    const { html } = reabrir('dia', ['08:00', '18:00']);
    const columnas = [...html.matchAll(/--horas:(\d)/g)].map((m) => m[1]);
    expect(columnas).toEqual(['1', '1']);
    expect(html).toContain('flex min-w-0 flex-col items-center');
    // Con tres, las tres columnas de siempre (b1-td).
    expect([...reabrir('dia', ['08:00', '09:00', '10:00', '11:00']).html.matchAll(/--horas:(\d)/g)].map((m) => m[1])).toEqual(['3']);
  });
});
