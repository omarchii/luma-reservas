import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock('@/app/alumna/_acciones/mis-clases', () => ({ cambiarClaseAction: vi.fn(), cambiarLugarAction: vi.fn() }));

import { CambioCuerpo, type Cambiar } from '@/components/alumna/mis-clases/cambio-lugar';

// 4c, quinta página, grupo 3 (`h-tom-*`): le ganaron el lugar al cambiar de clase. El aviso en un renglón dentro de la
// tarjeta del salón; mientras está, el error va solo (sin «En lugar de tu clase del…»); el que perdió dice «Ocupado» y
// queda marcado el libre que sigue, con el botón «Cambiar a esta clase · lugar 5».
const seats = [
  { id: 'r1', number: 1, free: true },
  { id: 'r2', number: 2, free: false },
  { id: 'r3', number: 3, free: false },
  { id: 'r4', number: 4, free: false },
  { id: 'r5', number: 5, free: true },
];
const base = {
  clase: { id: 'c2', date: '2026-12-03', time: '18:00', seats } as unknown as Cambiar['clase'],
  seats,
  chosen: 'r5',
  choose: () => {},
  estado: 'tomado',
  recien: 'r3',
  sacude: 1,
  hecho: null,
  falla: null,
  pending: false,
  cambiar: () => {},
  otroLugar: () => {},
  regresar: () => {},
  quedarme: () => {},
} as unknown as Cambiar;
const desde = { date: '2026-12-02', time: '19:00' };
const pinta = (c: Partial<Cambiar>) => renderToStaticMarkup(<CambioCuerpo c={{ ...base, ...c } as Cambiar} fuera={null} desde={desde} paso1="/mis-clases/cambiar/b1" />);

describe('Cambiar de clase: le ganaron el lugar (4c, h-tom)', () => {
  it('el aviso en un renglón, sin «En lugar de tu clase del…», «Ocupado» y el libre que sigue marcado', () => {
    const html = pinta({});
    expect(html).toContain('Alguien tomó ese lugar. Elige otro.');
    expect(html).not.toContain('Alguien acaba de tomar');
    expect(html).not.toContain('En lugar de tu clase del');
    expect(html).toContain('Ocupado');
    expect(html).toContain('Cambiar a esta clase · lugar 5');
  });
  it('al tocar otro lugar el aviso se va y regresa «En lugar de tu clase del…»', () => {
    const html = pinta({ estado: 'elige', chosen: 'r1' });
    expect(html).not.toContain('Alguien tomó ese lugar.');
    expect(html).toContain('En lugar de tu clase del');
    expect(html).toContain('Cambiar a esta clase · lugar 1');
  });
});

// D-69 (crítica 1, 2026-12-15): con la clase llena, la hoja de celular sale con su ✕ (que regresa a Mis clases, como hacía
// «No cambiar»; eso lo mira la e2e de mis-clases.alumna.ts) y sin «No cambiar»; la columna de computadora lo conserva.
describe('Cambiar de clase: se llenó la clase', () => {
  const llena = (enHoja: boolean) =>
    renderToStaticMarkup(<CambioCuerpo c={{ ...base, estado: 'llena', recien: null } as unknown as Cambiar} fuera={null} desde={desde} paso1="/mis-clases/cambiar/b1" enHoja={enHoja} />);

  it('en la hoja: «Elegir otra clase» y sin «No cambiar»', () => {
    const html = llena(true);
    expect(html).toContain('Elegir otra clase');
    expect(html).not.toContain('No cambiar');
  });

  it('en la columna de computadora: conserva «No cambiar», a Mis clases', () => {
    const html = llena(false);
    expect(html).toContain('No cambiar');
    expect(html).toMatch(/href="\/mis-clases"[^>]*>\s*<span>No cambiar<\/span>/);
  });
});
