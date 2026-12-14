import { describe, expect, it } from 'vitest';
import { safeNext } from '@/lib/safe-next';

describe('safeNext', () => {
  it.each([
    ['/panel', '/panel'],
    ['/panel/usuarios', '/panel/usuarios'],
    ['/panel/usuarios?x=1', '/panel/usuarios?x=1'],
    ['//evil.com', '/panel'],
    ['https://evil.com', '/panel'],
    ['/panelx', '/panel'],
    ['/panel\\evil', '/panel'],
    ['/\\evil.com', '/panel'],
    ['/panel/..//evil.com://', '/panel'],
    ['', '/panel'],
    [undefined, '/panel'],
  ])('%s -> %s', (input, out) => {
    expect(safeNext(input)).toBe(out);
  });

  // F9 de la revisión 5a: «?volver=a&volver=b» llega como lista; no es una dirección (antes daba 500).
  it.each([[['/panel/usuarios', '/panel/avisos']], [['/panel']], [[]], [42], [{ volver: '/panel' }]])('%j -> /panel', (input) => {
    expect(safeNext(input)).toBe('/panel');
  });
});
