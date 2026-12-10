import { describe, expect, it } from 'vitest';
import { areaDe, detalleDe } from '@/lib/publish/area';

describe('areaDe', () => {
  it('cada cambio es de Estudio, Equipo o Galería', () => {
    expect(areaDe({ kind: 'setting', key: 'contacto', field: 'telefono' })).toBe('Estudio');
    expect(areaDe({ kind: 'member', id: 'x', field: 'bio' })).toBe('Equipo');
    expect(areaDe({ kind: 'visible', id: 'x' })).toBe('Equipo');
    expect(areaDe({ kind: 'order' })).toBe('Equipo');
    expect(areaDe({ kind: 'gallery', slot: 3, field: 'photo' })).toBe('Galería');
  });
});

describe('detalleDe', () => {
  it('la parte, cuándo y quién, sin huecos', () => {
    expect(detalleDe({ target: { kind: 'order' }, when: 'Ayer', who: 'Ximena' })).toBe('Equipo · Ayer · Ximena');
    expect(detalleDe({ target: { kind: 'gallery', slot: 1, field: 'photo' }, when: null, who: null })).toBe('Galería');
  });
});
