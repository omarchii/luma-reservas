import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PlanCards } from '@/components/alumna/horario/precios';
import type { Plan } from '@/lib/alumna/precios';

const plan = (id: string, recommended = false) => ({ id, key: id, name: `Paquete ${id}`, price: '$1,450', mi: '$181 por clase', lines: [], recommended }) as unknown as Plan;

describe('los paquetes al centro (crítica 1, C6)', () => {
  it('cada tarjeta de 54cqw y se detiene al centro; el recomendado lleva su marca para abrir ahí', () => {
    const h = renderToStaticMarkup(<PlanCards plans={[plan('1'), plan('8', true), plan('12')]} />);
    expect(h.match(/data-recomendado=""/g)).toHaveLength(1);
    expect(h).toMatch(/<li[^>]*data-recomendado=""[^>]*>[\s\S]*Paquete 8/);
    expect(h.match(/w-\[54cqw\]/g)).toHaveLength(3);
    expect(h.match(/snap-center/g)).toHaveLength(3);
    expect(h).not.toContain('snap-start');
    expect(h).toContain('px-[23cqw]');
  });
});
