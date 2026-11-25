import { describe, expect, it } from 'vitest';
import { pagePath } from '@/lib/publish/page-path';

describe('a dónde lleva "Ver mi página"', () => {
  it('solo equipo: la sección del equipo', () => {
    expect(pagePath([{ kind: 'member', id: 'a', field: 'bio' }, { kind: 'order' }])).toBe('/nosotras#equipo');
  });
  it('solo galería: la galería del inicio', () => {
    expect(pagePath([{ kind: 'gallery', slot: 1, field: 'photo' }])).toBe('/#galeria');
    expect(pagePath([{ kind: 'gallery', slot: 6, field: 'photo' }])).toBe('/');
    expect(pagePath([{ kind: 'gallery', slot: 7, field: 'photo' }])).toBe('/clases');
    expect(pagePath([{ kind: 'gallery', slot: 13, field: 'photo' }])).toBe('/contacto');
  });
  it('solo estudio: contacto', () => {
    expect(pagePath([{ kind: 'setting', key: 'contacto', field: 'telefono' }])).toBe('/contacto');
    expect(pagePath([{ kind: 'setting', key: 'horario', field: 'renglones' }])).toBe('/contacto');
  });
  it('la dirección también es de contacto', () => {
    expect(pagePath([{ kind: 'setting', key: 'direccion', field: 'direccion' }])).toBe('/contacto');
  });
  it('contacto junto con redes: el inicio', () => {
    expect(pagePath([{ kind: 'setting', key: 'contacto', field: 'telefono' }, { kind: 'setting', key: 'redes', field: 'instagram' }])).toBe('/');
  });
  it('los ajustes que salen en todas las páginas llevan al inicio', () => {
    expect(pagePath([{ kind: 'setting', key: 'reservas', field: 'enlaceReservas' }])).toBe('/');
    expect(pagePath([{ kind: 'setting', key: 'redes', field: 'instagram' }])).toBe('/');
  });
  it('varias áreas o nada: el inicio', () => {
    expect(pagePath([{ kind: 'visible', id: 'a' }, { kind: 'gallery', slot: 1, field: 'alt' }])).toBe('/');
    expect(pagePath([])).toBe('/');
  });
});
