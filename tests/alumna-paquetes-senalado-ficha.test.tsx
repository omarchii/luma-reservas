import { describe, expect, it, vi } from 'vitest';

vi.mock('react', async (o) => ({ ...(await o<typeof import('react')>()), ...(await import('./helpers/ganchos')).ganchos, useId: () => 'id' }));

import { PaquetesElige } from '@/components/alumna/paquetes/elige';
import { PedirWhatsApp } from '@/components/alumna/paquetes/pedir-whatsapp';
import { PaquetesEligeSenalado } from '@/components/alumna/paquetes/elige-senalado';
import { planFrom } from '@/lib/alumna/plan';
import { buscar, montar } from './helpers/ganchos';

/* U3 del dibujo, computadora: el botón bajo el precio nombra el paquete de la ficha marcada, también si ella toca otra. */

const plan = (id: string, name: string, classes: number, o: { isTrial?: boolean; recommended?: boolean } = {}) =>
  planFrom({ id, key: id, name, subtitle: '', priceCents: 210000, classes, validityDays: 30, isTrial: false, recommended: false, ...o });
const PLANES = [plan('m', 'Clase muestra', 1, { isTrial: true }), plan('d', '12 clases', 12, { recommended: true }), plan('z', '16 clases', 16)];

describe('Computadora: la ficha del que tocó, marcada', () => {
  const props = PaquetesEligeSenalado({ plans: PLANES, abre: 'z', pedir: { d: 'https://wa.me/1?text=doce', z: 'https://wa.me/1?text=dieciseis' } }).props as Parameters<typeof PaquetesElige>[0];
  const ficha = (p: { arbol: unknown }, nombre: string) => buscar(p.arbol, (e) => e.props.role === 'radio' && String(e.props['aria-label']).startsWith(nombre))!;
  const boton = (p: { arbol: unknown }) => buscar(p.arbol, (e) => e.type === PedirWhatsApp)?.props ?? null;

  it('abre en ella y no en la recomendada; al tocar otra, el botón es de esa; en la muestra no hay', async () => {
    const p = montar(() => PaquetesElige(props));
    expect(ficha(p, '16 clases').props['aria-checked']).toBe(true);
    expect(ficha(p, '12 clases').props['aria-checked']).toBe(false);
    expect(boton(p)).toMatchObject({ nombre: '16 clases', href: 'https://wa.me/1?text=dieciseis', boton: true });
    (ficha(p, '12 clases').props.onClick as () => void)();
    await Promise.resolve();
    expect(boton(p)).toMatchObject({ nombre: '12 clases', href: 'https://wa.me/1?text=doce' });
    (ficha(p, 'Clase muestra').props.onClick as () => void)();
    await Promise.resolve();
    expect(boton(p)).toBeNull();
  });
});
