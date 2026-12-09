import { describe, expect, it } from 'vitest';
import { fichaInicial } from '@/lib/accounts/ficha-inicial';

const opciones = [
  { id: '7d2f5a1e-0000-4000-8000-000000000001', name: 'Mary Tere' },
  { id: '7d2f5a1e-0000-4000-8000-000000000002', name: 'Vero' },
];

const nada = { teamMemberId: '', nombre: '' };

describe('fichaInicial', () => {
  it('elige la ficha que viene en la dirección si se puede ligar, con su nombre ya escrito', () => {
    expect(fichaInicial('7d2f5a1e-0000-4000-8000-000000000002', opciones)).toEqual({ teamMemberId: '7d2f5a1e-0000-4000-8000-000000000002', nombre: 'Vero' });
  });
  it('sin ficha, con una que ya tiene cuenta o con algo raro, no elige ninguna ni escribe nombre', () => {
    expect(fichaInicial(undefined, opciones)).toEqual(nada);
    expect(fichaInicial('7d2f5a1e-0000-4000-8000-000000000009', opciones)).toEqual(nada);
    expect(fichaInicial(['a', 'b'], opciones)).toEqual(nada);
  });
});
