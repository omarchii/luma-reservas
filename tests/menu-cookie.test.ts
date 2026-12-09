import { describe, expect, it } from 'vitest';
import { MENU_COOKIE, cookieDelMenu, menuCerradoDe } from '@/lib/panel/menu-cookie';

describe('el menú cerrado es una preferencia de cada persona (spec §4)', () => {
  it('nace abierto: solo «cerrado» lo cierra', () => {
    expect(menuCerradoDe(undefined)).toBe(false);
    expect(menuCerradoDe('abierto')).toBe(false);
    expect(menuCerradoDe('x')).toBe(false);
    expect(menuCerradoDe('cerrado')).toBe(true);
  });
  it('la cookie dura un año en todo el sitio', () => {
    expect(MENU_COOKIE).toBe('luma_menu');
    expect(cookieDelMenu(true)).toBe('luma_menu=cerrado; path=/; max-age=31536000; samesite=lax');
    expect(cookieDelMenu(false)).toBe('luma_menu=abierto; path=/; max-age=31536000; samesite=lax');
  });
});
