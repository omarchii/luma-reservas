import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', async (o) => ({ ...(await o<typeof import('react')>()), ...(await import('./helpers/ganchos')).ganchos }));
const en = vi.hoisted(() => ({ ruta: '/compra/x' }));
vi.mock('next/navigation', () => ({ usePathname: () => en.ruta }));

import { MarcaReservar } from '@/components/alumna/compra/menu-reservar';
import { SideMenu } from '@/components/alumna/side-menu';
import { MAIN_NAV } from '@/lib/alumna/menu';
import { buscar, montar } from './helpers/ganchos';

/*
 * El menú de computadora en la compra: Paquetes marcada (`o-pago-1280`), y Reservar detrás de la ventana de Reserva hecha
 * (`o-hecha-1280`).
 */
const vuelta = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};
const marcadas = (arbol: unknown) => MAIN_NAV.map((n) => n.href).filter((href) => buscar(arbol, (e) => e.props.href === href && e.props['aria-current'] === 'page'));
const menu = () => montar(() => SideMenu({ alumna: { name: 'Ana', lastName: 'Ruiz' } }));

afterEach(() => {
  en.ruta = '/compra/x';
});

describe('El menú en la compra', () => {
  it('Paquetes; con la Reserva hecha, solo Reservar; al irse ella, Paquetes otra vez', async () => {
    const m = menu();
    expect(marcadas(m.arbol)).toEqual(['/paquetes']);
    const hecha = montar(() => MarcaReservar());
    await vuelta();
    expect(marcadas(m.arbol)).toEqual(['/']);
    hecha.quitar();
    await vuelta();
    expect(marcadas(m.arbol)).toEqual(['/paquetes']);
    m.quitar();
  });

  it('fuera de la compra no cambia nada', async () => {
    en.ruta = '/mis-clases';
    const m = menu();
    const hecha = montar(() => MarcaReservar());
    await vuelta();
    expect(marcadas(m.arbol)).toEqual(['/mis-clases']);
    hecha.quitar();
    m.quitar();
  });
});
