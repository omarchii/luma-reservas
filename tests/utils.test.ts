import { describe, expect, it } from 'vitest';
import { cn, esMezclaDeSombras } from '@/lib/utils';

describe('cn con las sombras y radios con nombre', () => {
  it('una sombra después reemplaza al anillo, como con la forma suelta', () => {
    expect(cn('shadow-line-ring', 'shadow-[0_0_0_3px_var(--em)]')).toBe('shadow-[0_0_0_3px_var(--em)]');
    expect(cn('shadow-line-ring', 'shadow-none')).toBe('shadow-none');
    expect(cn('shadow-card', 'shadow-win')).toBe('shadow-win');
    expect(cn('shadow-card', 'shadow-em')).toBe('shadow-card shadow-em');
    expect(cn('shadow-up', 'shadow-none')).toBe('shadow-none');
  });
  it('el anillo no se toma por color', () => {
    expect(cn('shadow-line-ring', 'shadow-em')).toBe('shadow-line-ring shadow-em');
  });
  it('rounded-card es un radio', () => {
    expect(cn('rounded-lg', 'rounded-card')).toBe('rounded-card');
  });
});

/* Las clases de ejemplo van con ‹ › en vez de corchetes: Tailwind lee tests/ y las metería al CSS. */
const clase = (s: string) => s.replaceAll('‹', '[').replaceAll('›', ']');

describe('cn con las mezclas de sombras (paso 4)', () => {
  it('una mezcla después reemplaza al anillo con nombre', () => {
    const mezcla = clase('shadow-‹var(--shadow),0_0_0_1px_var(--line)›');
    expect(cn('shadow-line-ring', mezcla)).toBe(mezcla);
    expect(cn('shadow-card', mezcla)).toBe(mezcla);
  });
  it('un color con comas sigue siendo color', () => {
    const color = clase('shadow-‹rgba(0,0,0,.5)›');
    expect(cn('shadow-card', color)).toBe(`shadow-card ${color}`);
  });
  it('soft y lift también son sombras', () => {
    expect(cn('shadow-line-ring', 'shadow-lift')).toBe('shadow-lift');
    expect(cn('shadow-soft', 'shadow-none')).toBe('shadow-none');
  });
  it('esMezclaDeSombras solo cuenta la coma de afuera de los paréntesis', () => {
    expect(esMezclaDeSombras(clase('‹var(--a),0_0_0_1px_red›'))).toBe(true);
    expect(esMezclaDeSombras(clase('‹rgba(0,0,0,.5)›'))).toBe(false);
    expect(esMezclaDeSombras(clase('‹var(--a)›'))).toBe(false);
    expect(esMezclaDeSombras('card')).toBe(false);
  });
});
