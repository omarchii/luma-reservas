import { existsSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const dir = vi.hoisted(() => ({ q: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(dir.q) }));
const { default: CargandoPermisos } = await import('@/app/panel/usuarios/(personas)/loading');

const huesos = (q: string) => {
  dir.q = q;
  return renderToStaticMarkup(<CargandoPermisos />);
};

describe('Cargando de Permisos, con la forma de lo que viene', () => {
  it('«Personas»: renglones de la lista (celular) y de la tabla (computadora); «Puestos»: la rejilla de tarjetas', () => {
    expect(huesos('')).not.toContain('@min-[51.25rem]:grid-cols-3');
    expect(huesos('puesto=coach')).toContain('height:3.5rem');
    expect(huesos('lado=puestos')).toContain('@min-[51.25rem]:grid-cols-3');
    expect(huesos('lado=puestos')).not.toContain('height:3.5rem');
  });
  it('solo cubre Permisos: la cuenta de una persona, Agregar persona y los puestos no la heredan', () => {
    expect(existsSync('src/app/panel/usuarios/(personas)/page.tsx')).toBe(true);
    expect(existsSync('src/app/panel/usuarios/loading.tsx')).toBe(false);
    for (const d of ['[id]', 'nueva', 'puestos']) expect(existsSync(`src/app/panel/usuarios/(personas)/${d}`)).toBe(false);
  });
});
