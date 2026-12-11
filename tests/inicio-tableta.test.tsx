import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Circulo } from '@/app/panel/inicio/circulos';

import type { Tarjeta } from '@/lib/equipo/inicio/te-esperan';

// El Inicio en tableta, de 600 a 1023 (ELECCIONES-P9, vueltas 4 y 5): lo que cambia frente al celular, por sus clases.
vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {}, refresh: () => {} }) }));
vi.mock('@/components/publish/publish-provider', () => ({ usePublish: () => ({ view: { canPublish: false, readOnly: false, count: 0 }, openReview: () => {} }) }));
vi.mock('@/app/panel/inicio/actions', () => ({ enteradaAction: vi.fn(), noSeEnteroAction: vi.fn(), yaSeEnteroAction: vi.fn() }));
vi.mock('@/app/panel/pausas/actions', () => ({ pausaAction: vi.fn(), contestarPausaAction: vi.fn() }));

const { HacerAlgo } = await import('@/app/panel/inicio/hacer-algo');
const { Marco } = await import('@/app/panel/inicio/marco');
const { TeEsperan } = await import('@/app/panel/inicio/te-esperan');

const CUATRO: Circulo[] = [
  { clave: 'reservar', nombre: 'Reservar', href: null },
  { clave: 'nueva', nombre: 'Nueva alumna', href: null },
  { clave: 'cancelar', nombre: 'Cancelar clase', href: '/panel/clases' },
  { clave: 'vender', nombre: 'Vender', href: '/panel/vender' },
];
const TRES: Circulo[] = [
  { clave: 'lista', nombre: 'Pasar lista', href: '/panel/clases/1' },
  { clave: 'semana', nombre: 'Mi semana', href: '/panel/clases' },
  { clave: 'perfil', nombre: 'Mi perfil', href: '/panel/mi-perfil' },
];
const pinta = (circulos: Circulo[]) => renderToStaticMarkup(<HacerAlgo circulos={circulos} hoy="2026-12-09" dias={['2026-12-09']} permisos={[]} />);
const clasesDe = (h: string, etiqueta: string) => [...h.matchAll(new RegExp(`<${etiqueta}\\b[^>]*?\\sclass="([^"]*)"`, 'g'))].map((m) => m[1].split(' '));

// Vuelta 5 del bloque 9 (ELECCIONES-P9, «Los atajos en tableta, en px»): en tableta los atajos van juntos, al centro, 104 cada uno.
describe('«Hacer algo» en tableta: los atajos juntos, al centro', () => {
  for (const [quien, circulos] of [['Gerencia, cuatro', CUATRO], ['la coach, tres', TRES]] as const) {
    it(`${quien}: un renglón al centro, sin espacio entre atajos, 104 px cada uno`, () => {
      const h = pinta([...circulos]);
      const [ul] = clasesDe(h, 'ul');
      expect(ul).toEqual(expect.arrayContaining(['min-[600px]:max-lg:flex', 'min-[600px]:max-lg:justify-center', 'min-[600px]:max-lg:gap-0']));
      const lis = clasesDe(h, 'li');
      expect(lis).toHaveLength(circulos.length);
      for (const li of lis) expect(li).toEqual(expect.arrayContaining(['min-[600px]:max-lg:w-[104px]', 'min-[600px]:max-lg:flex-none']));
    });
  }
  it('en celular no cambian: cuatro columnas iguales; tres, al centro', () => {
    expect(clasesDe(pinta(CUATRO), 'ul')[0]).toEqual(expect.arrayContaining(['max-[600px]:grid', 'max-[600px]:grid-cols-4']));
    expect(clasesDe(pinta(TRES), 'ul')[0]).toEqual(expect.arrayContaining(['max-[600px]:grid', 'max-[600px]:grid-flow-col', 'max-[600px]:justify-center']));
  });
  it('en computadora siguen de dos en dos', () => {
    expect(clasesDe(pinta(CUATRO), 'ul')[0]).toEqual(expect.arrayContaining(['lg:grid', 'lg:grid-cols-2']));
  });
});

// Vuelta 4 (ELECCIONES-P9, «El Inicio en tableta, al centro»): los títulos de sección al centro, solos en su renglón; en celular, a la izquierda.
describe('el título de una sección en tableta', () => {
  it('va al centro solo entre 600 y 1023', () => {
    const h = renderToStaticMarkup(
      <Marco id="x" titulo="Te esperan">
        <p />
      </Marco>,
    );
    const renglon = h.match(/<section[^>]*><div class="([^"]*)"/)![1].split(' ');
    expect(renglon).toEqual(expect.arrayContaining(['justify-between', 'min-[600px]:max-lg:justify-center']));
    expect(h.match(/<h2[^>]*class="([^"]*)"/)![1].split(' ')).toContain('min-[600px]:max-lg:text-center');
  });
});

// Vuelta 4: las tarjetas de «Te esperan» se reparten el ancho, 168 como mínimo; si no caben, la tira se desliza desde el margen.
describe('«Te esperan» en tableta', () => {
  const AHORA = new Date('2026-12-09T13:52:00Z');
  const pausa: Tarjeta = { tipo: 'pausa', id: 'p1', createdAt: AHORA, alumna: { name: 'Mariana', lastName: 'Prueba' }, desde: '2026-12-14', hasta: '2026-12-21', reason: 'viaje' };
  const perfil: Tarjeta = { tipo: 'perfil', id: 'r1', createdAt: AHORA, nombre: 'Mary Tere', teamMemberId: 'm1', changes: ['la foto'] };
  it('columnas iguales de 168 o más; en celular siguen de 188', () => {
    const h = renderToStaticMarkup(<TeEsperan datos={[pausa, perfil]} quien="estudio" permisos={[]} ahora={AHORA} />);
    expect(clasesDe(h, 'ul')[0]).toEqual(expect.arrayContaining(['overflow-x-auto', 'min-[600px]:max-lg:grid', 'min-[600px]:max-lg:grid-flow-col', 'min-[600px]:max-lg:auto-cols-[minmax(168px,1fr)]']));
    const lis = clasesDe(h, 'li');
    expect(lis).toHaveLength(2);
    for (const li of lis) expect(li).toEqual(expect.arrayContaining(['w-[11.75rem]', 'min-[600px]:max-lg:w-auto']));
  });
});
