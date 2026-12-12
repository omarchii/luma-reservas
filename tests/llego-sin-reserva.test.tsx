import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/panel/alumnas/actions', () => ({ alumnaPorCorreoAction: vi.fn(), fichaAlumnaAction: vi.fn(), paquetesParaVenderAction: vi.fn(() => new Promise(() => {})), recibirAlumnaAction: vi.fn() }));
vi.mock('@/app/panel/clases/actions', () => ({ buscarAlumnasAction: vi.fn(), claseAction: vi.fn() }));
// `PasosLlegada` usa `useRouter` (el `router.refresh()` al cerrar tras la red caída): fuera de Next no hay router.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), replace: vi.fn(), push: vi.fn(), back: vi.fn() }) }));

import { PasosLlegada } from '@/components/panel/alumnas/llego-sin-reserva';
import type { ClaseEquipo, LugarEquipo } from '@/lib/equipo/dia';
import type { ParaVender } from '@/lib/equipo/para-vender';

const coach = { id: 'c1', name: 'Camila Ruiz', short: 'Cami', first: 'Camila', photo: null };
const libre = (n: number): LugarEquipo => ({ reformer: { id: `rf${n}`, number: n, label: '' }, reserva: null, apartado: false });
const acceso = { ver: true, esSuya: false, pasarLista: true, corregirLista: true, salud: false, nota: true, cancelar: true, mover: true, cambiarCoach: true, reservar: true, entrega: true };
const clase = {
  id: 'k1', localDate: '2026-12-09', time: '10:00', startsAt: new Date('2026-12-09T16:00:00Z'), durationMinutes: 50, status: 'programada', terminada: false,
  cancelReason: null, movidaDe: null, coach, ocupados: 0, lugares: [1, 2, 3, 4, 5].map(libre), nota: null, fila: [], acceso, cancelada: null, ofreceLugar: false,
} as unknown as ClaseEquipo;
const html = (paraVender?: ParaVender) => renderToStaticMarkup(<PasosLlegada clase={clase} cerrar={() => {}} paraVender={paraVender} />);
const puede = (p: Partial<ParaVender['puede']>): ParaVender => ({ paquetes: [], puede: { alta: true, vender: true, cortesia: true, ...p } });

describe('Llegó sin reserva', () => {
  it('abre en buscarla, con el boleto de la clase', () => {
    expect(html()).toContain('10:00 AM');
    expect(html()).toContain('¿Para quién?');
  });
  it('mientras no se sabe si puede dar de alta, no ofrece «Es una alumna nueva»', () => {
    expect(html()).not.toContain('Es una alumna nueva');
  });
  it('con «Dar de alta» y con vender o cortesía, la ofrece', () => {
    expect(html(puede({}))).toContain('Es una alumna nueva');
    expect(html(puede({ vender: false }))).toContain('Es una alumna nueva'); // solo cortesía: entra con su cortesía
  });
  it('sin «Dar de alta» (`alumnas.alta`), «Es una alumna nueva» no sale (spec 7 y 12)', () => {
    expect(html(puede({ alta: false }))).not.toContain('Es una alumna nueva');
  });
  it('con «Dar de alta» pero sin vender ni cortesía, tampoco: una nueva no tiene clases y sin paquete no entra', () => {
    expect(html(puede({ vender: false, cortesia: false }))).not.toContain('Es una alumna nueva');
  });
  it('al buscar, ningún «Le avisamos» ni «Vender paquete»', () => {
    expect(html(puede({}))).not.toContain('Le avisamos');
    expect(html(puede({}))).not.toContain('Vender paquete');
  });
});
