import { describe, expect, it } from 'vitest';
import { buttonVariants } from '@/components/ui/button';

describe('los botones de la línea', () => {
  it('el principal es carbón y apagado baja a .38', () => {
    const p = buttonVariants();
    expect(p).toContain('bg-primary');
    expect(p).toContain('opacity-38');
  });
  it('secundario, contorno y suave se ven igual: sin fondo y con línea marcada', () => {
    const s = buttonVariants({ variant: 'secondary' });
    expect(buttonVariants({ variant: 'outline' })).toBe(s);
    expect(buttonVariants({ variant: 'tint' })).toBe(s);
    expect(s).not.toMatch(/bg-tint|bg-sunk|bg-surface/);
    expect(s).toContain('bg-transparent');
    // Apagado pero enfocable (focusableWhenDisabled pone aria-disabled, no disabled): también se aclara.
    expect(s).toContain('aria-disabled:not-aria-busy:opacity-50');
  });
  it('la liga es de 14 aunque el tamaño sea el de 15', () => {
    expect(buttonVariants({ variant: 'link' })).toContain('text-[0.875rem]!');
  });
  it('lo que no tiene vuelta va en letra roja, sin fondo', () => {
    const d = buttonVariants({ variant: 'destructive' });
    expect(d).toContain('text-irreversible');
    expect(d).not.toMatch(/bg-err/);
  });
  it('el de ícono es un círculo blanco de 44 con sombra de tarjeta', () => {
    const i = buttonVariants({ variant: 'icono', size: 'icon' });
    expect(i).toContain('bg-surface');
    expect(i).toContain('shadow-card');
    expect(i).toContain('size-11');
  });
});
