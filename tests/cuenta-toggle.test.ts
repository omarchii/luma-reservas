import { describe, expect, it } from 'vitest';
import { showRequestEmailToggle } from '@/app/panel/cuenta/show-email-toggle';

const aprueba = { permissions: new Set(['perfil.aprobar'] as const) };
const noAprueba = { permissions: new Set([] as never[]) };

describe('interruptor de avisos por correo en Mi cuenta', () => {
  it('sale a quien aprueba, en su cuenta', () => {
    expect(showRequestEmailToggle({ member: aprueba, viewing: false })).toBe(true);
  });
  it('no sale en "Ver como", aunque la persona vista apruebe', () => {
    expect(showRequestEmailToggle({ member: aprueba, viewing: true })).toBe(false);
  });
  it('no sale a quien no aprueba', () => {
    expect(showRequestEmailToggle({ member: noAprueba, viewing: false })).toBe(false);
  });
});
