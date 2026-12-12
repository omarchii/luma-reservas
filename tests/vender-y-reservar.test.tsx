import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/panel/alumnas/actions', () => ({ alumnaPorCorreoAction: vi.fn(), darDeAltaAction: vi.fn(), paquetesParaVenderAction: vi.fn(() => new Promise(() => {})), recibirAlumnaAction: vi.fn() }));
vi.mock('@/app/panel/clases/actions', () => ({ claseAction: vi.fn() }));
// Las dos usan `useRouter` (el `router.refresh()` al salir tras la red caída): fuera de Next no hay router.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), replace: vi.fn(), push: vi.fn(), back: vi.fn() }) }));

import { AlumnaNueva } from '@/components/panel/alumnas/alumna-nueva';
import { VenderYReservar } from '@/components/panel/alumnas/vender-y-reservar';
import type { ClaseEquipo, LugarEquipo } from '@/lib/equipo/dia';

const coach = { id: 'c1', name: 'Camila Ruiz', short: 'Cami', first: 'Camila', photo: null };
const libre = (n: number): LugarEquipo => ({ reformer: { id: `rf${n}`, number: n, label: '' }, reserva: null, apartado: false });
const acceso = { ver: true, esSuya: false, pasarLista: true, corregirLista: true, salud: false, nota: true, cancelar: true, mover: true, cambiarCoach: true, reservar: true, entrega: true };
const clase = {
  id: 'k1', localDate: '2026-12-09', time: '10:00', startsAt: new Date('2026-12-09T16:00:00Z'), durationMinutes: 50, status: 'programada', terminada: false,
  cancelReason: null, movidaDe: null, coach, ocupados: 0, lugares: [1, 2, 3, 4, 5].map(libre), nota: null, fila: [], acceso, cancelada: null, ofreceLugar: false, siSeCancela: null,
} as ClaseEquipo;
const regina = { id: 'rc', name: 'Regina', lastName: 'Canul' };
const nada = () => {};

describe('Vender y reservar', () => {
  it('abre en el paquete: paso 1 de 3, ella sin clases, cargando con forma y «Seguir» apagado', () => {
    const html = renderToStaticMarkup(<VenderYReservar alumna={regina} clase={clase} reformerId="rf4" volver={nada} cerrar={nada} />);
    expect(html).toContain('aria-label="Paso 1 de 3"');
    expect(html).toContain('Regina Canul');
    expect(html).toContain('Sin clases');
    expect(html).toContain('Cargando…');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>[\s\S]*?Seguir: su lugar/);
    expect(html).toContain('Regresar');
  });
  it('nunca habla de «Vender paquete» ni ofrece «Deshacer»', () => {
    const html = renderToStaticMarkup(<VenderYReservar alumna={regina} clase={clase} reformerId={null} volver={nada} cerrar={nada} />);
    expect(html).not.toContain('Vender paquete');
    expect(html).not.toContain('Deshacer');
  });
});

describe('Es una alumna nueva, dentro de reservar', () => {
  it('sus datos con «Regresar» (a reservar), sin «Cancelar»', () => {
    const html = renderToStaticMarkup(<AlumnaNueva volver={nada} alCrear={nada} />);
    expect(html).toContain('aria-label="Paso 1 de 3"');
    expect(html).toContain('Regresar');
    expect(html).not.toContain('Cancelar');
  });
});
