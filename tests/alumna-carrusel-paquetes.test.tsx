import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PlanCards } from '@/components/alumna/horario/precios';
import type { Plan } from '@/lib/alumna/precios';

const plan = (id: string, recommended = false) => ({ id, key: id, name: `Paquete ${id}`, price: '$1,450', mi: '$181 por clase', lines: [], recommended }) as unknown as Plan;

describe('los paquetes al centro solo en celular (crítica 1, C6)', () => {
  it('en celular cada tarjeta de 54cqw y se detiene al centro; el recomendado lleva su marca para abrir ahí', () => {
    const h = renderToStaticMarkup(<PlanCards plans={[plan('1'), plan('8', true), plan('12')]} />);
    expect(h.match(/data-recomendado=""/g)).toHaveLength(1);
    expect(h).toMatch(/<li[^>]*data-recomendado=""[^>]*>[\s\S]*Paquete 8/);
    expect(h.match(/max-\[600px\]:w-\[54cqw\]/g)).toHaveLength(3);
    expect(h.match(/max-\[600px\]:snap-center/g)).toHaveLength(3);
    expect(h).toContain('max-[600px]:px-[23cqw]');
    expect(h).not.toMatch(/(?<!max-\[600px\]:)(w-\[54cqw\]|snap-center|px-\[23cqw\])/);
  });
  it('desde 600 (tableta) como estaba: de 232, se detienen al principio, con 24 a los lados', () => {
    const h = renderToStaticMarkup(<PlanCards plans={[plan('1'), plan('8', true), plan('12')]} />);
    expect(h.match(/ w-\[232px\] /g)).toHaveLength(3);
    expect(h.match(/ snap-start /g)).toHaveLength(3);
    expect(h).toMatch(/ px-6 /);
    expect(h).toContain('min-[600px]:scroll-px-6');
  });
});
