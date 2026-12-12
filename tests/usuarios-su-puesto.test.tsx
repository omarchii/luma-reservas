import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/app/panel/usuarios/actions', () => ({ changeEmailAction: vi.fn(), linkTeamMemberAction: vi.fn(), setActiveAction: vi.fn(), updateMemberAction: vi.fn() }));
vi.mock('@/lib/use-desktop', () => ({ useDesktop: () => true }));
// La `Sheet` de verdad va en un portal, que sin navegador no pinta nada.
vi.mock('@/components/kit/sheet', () => ({
  Sheet: ({ title, children, className }: { title: ReactNode; children?: ReactNode; className?: string }) => (
    <div role="dialog" className={className}>
      <h2>{title}</h2>
      {children}
    </div>
  ),
}));
import type { OpcionPuesto } from '@/app/panel/usuarios/[id]/cuenta';
import { claseDeHojaSuPuesto, PasoSuPuesto, textoDelBoton } from '@/app/panel/usuarios/[id]/hoja-su-puesto';

const PUESTOS: OpcionPuesto[] = [
  { clave: 'coach', nombre: 'Coach', frase: 'Su perfil, sus clases, pasar lista y la nota de la clase.' },
  { clave: 'recepcion', nombre: 'Recepción', frase: 'Todas las clases, reservar por una alumna y contestar pausas.' },
  { clave: 'duena', nombre: 'Gerencia', frase: 'Todo en el panel.' },
  { clave: 'p-redes', nombre: 'Redes', frase: 'Ajustes · 3 permisos' },
  { clave: 'p-caja', nombre: 'Caja', frase: 'Alumnas · 2 permisos' },
];
const APOYO = 'Sus permisos pasan a ser los de ese puesto. Los que le habías cambiado a mano se pierden.';
const pinta = (puestoDeHoy: string | null, cuantos = 5) =>
  renderToStaticMarkup(<PasoSuPuesto persona="Dani" puestoDeHoy={puestoDeHoy} puestos={PUESTOS.slice(0, cuantos)} pc alCerrar={vi.fn()} alGuardar={vi.fn()} guardar={vi.fn()} />);
const marcados = (html: string) => html.match(/<input[^>]*checked=""[^>]*>/g) ?? [];

describe('«Su puesto»', () => {
  it('con cinco puestos o más, la hoja de computadora mide 720 y la lista va en dos columnas', () => {
    expect(claseDeHojaSuPuesto(3)).toBeUndefined();
    expect(claseDeHojaSuPuesto(4)).toBeUndefined();
    expect(claseDeHojaSuPuesto(5)).toContain('45rem');
    expect(claseDeHojaSuPuesto(8)).toContain('45rem');
    expect(pinta('recepcion', 4)).not.toContain('lg:grid-cols-2');
    expect(pinta('recepcion', 5)).toContain('lg:grid-cols-2');
  });

  it('el botón dice qué va a pasar', () => {
    expect(textoDelBoton({ nuevo: null, tienePuesto: true, guardando: false })).toBe('Elige otro puesto');
    expect(textoDelBoton({ nuevo: null, tienePuesto: false, guardando: false })).toBe('Elige un puesto');
    expect(textoDelBoton({ nuevo: 'Coach', tienePuesto: true, guardando: false })).toBe('Pasarla a Coach');
    expect(textoDelBoton({ nuevo: 'Coach', tienePuesto: true, guardando: true })).toBe('Guardando…');
  });

  it('todos los puestos con lo que hace cada uno, y solo el de hoy marcado', () => {
    const html = pinta('recepcion');
    expect(html).toContain('El puesto de Dani');
    for (const p of PUESTOS) expect(html).toContain(p.frase);
    expect(html).toContain('Recepción · el de hoy');
    expect(html.match(/el de hoy/g)).toHaveLength(1);
    expect(marcados(html)).toHaveLength(1);
    expect(html).toContain(APOYO);
    expect(html).toContain('Elige otro puesto');
    expect(html).toContain('No, dejarla así');
    expect(html).not.toContain('Sin puesto');
  });

  it('sin puesto: ninguno marcado y sin el renglón de los permisos que se pierden', () => {
    const html = pinta(null);
    expect(marcados(html)).toHaveLength(0);
    expect(html).not.toContain('el de hoy');
    expect(html).not.toContain(APOYO);
    expect(html).toContain('Elige un puesto');
  });
});
