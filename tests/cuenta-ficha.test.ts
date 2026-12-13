import { describe, expect, it } from 'vitest';
import { cuentaDeFicha } from '@/lib/team/cuenta-ficha';

describe('cuentaDeFicha', () => {
  it('con cuenta: dice con qué puesto entra y, a quien lleva Permisos, lo lleva a su cuenta', () => {
    expect(cuentaDeFicha({ cuenta: { id: 'u1', puesto: 'Gerencia' }, fichaId: 't1', puedeCuentas: true })).toEqual({
      titulo: 'Entra al panel como Gerencia',
      href: '/panel/usuarios/u1',
      invitar: null,
    });
    expect(cuentaDeFicha({ cuenta: { id: 'u1', puesto: 'Coach' }, fichaId: 't1', puedeCuentas: false }).href).toBeNull();
  });
  it('sin cuenta: «No entra al panel» y, a quien lleva Permisos, «Invitar al panel» con su ficha', () => {
    expect(cuentaDeFicha({ cuenta: null, fichaId: 't1', puedeCuentas: true })).toEqual({
      titulo: 'No entra al panel',
      href: null,
      invitar: '/panel/usuarios/nueva?ficha=t1',
    });
    expect(cuentaDeFicha({ cuenta: null, fichaId: 't1', puedeCuentas: false }).invitar).toBeNull();
  });
  it('si llegara una cuenta sin el nombre de su puesto (la base ya no lo deja), solo «Entra al panel»', () => {
    expect(cuentaDeFicha({ cuenta: { id: 'u1', puesto: null }, fichaId: 't1', puedeCuentas: true }).titulo).toBe('Entra al panel');
  });
  it('los ids van escapados en la dirección', () => {
    expect(cuentaDeFicha({ cuenta: null, fichaId: 'a b&c', puedeCuentas: true }).invitar).toBe('/panel/usuarios/nueva?ficha=a%20b%26c');
    expect(cuentaDeFicha({ cuenta: { id: 'u/1', puesto: 'Coach' }, fichaId: 't1', puedeCuentas: true }).href).toBe('/panel/usuarios/u%2F1');
  });
});
