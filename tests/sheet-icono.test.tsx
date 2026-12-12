import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { Sheet } from '@/components/kit/sheet';

// El portal de la hoja no se pinta en el servidor: aquí cada parte es una etiqueta simple, en su mismo orden.
vi.mock('@base-ui/react/dialog', () => {
  const Parte = (Tag: 'div' | 'h2' | 'p' | 'button') =>
    function Parte({ className, children, 'aria-label': label }: { className?: string; children?: ReactNode; 'aria-label'?: string }) {
      return (
        <Tag className={className} aria-label={label}>
          {children}
        </Tag>
      );
    };
  const Pasa = ({ children }: { children?: ReactNode }) => <>{children}</>;
  return { Dialog: { Root: Pasa, Portal: Pasa, Backdrop: () => null, Popup: Parte('div'), Title: Parte('h2'), Description: Parte('p'), Close: Parte('button') } };
});

const pinta = (icon?: ReactNode, sinCerrar?: boolean) =>
  renderToStaticMarkup(
    <Sheet open onOpenChange={() => {}} title="Reservar por una alumna" description="Le avisamos." icon={icon} sinCerrar={sinCerrar}>
      contenido
    </Sheet>,
  );
const cerrar = (html: string) => html.match(/<button class="([^"]*)" aria-label="Cerrar"/)![1].split(' ');

describe('el encabezado de la hoja', () => {
  it('con ícono: el título va a todo el ancho, en renglones parejos, y la ✕ sale del renglón sin moverse', () => {
    const html = pinta(<svg />);
    // Sin el hueco del ancho de la ✕ a la izquierda.
    expect(html).not.toContain('<span aria-hidden="true" class="size-11 shrink-0">');
    expect(html).toMatch(/<h2 class="[^"]*text-balance/);
    // Los mismos márgenes del encabezado: 24 en celular; 32 y 32 en computadora.
    expect(cerrar(html)).toEqual(expect.arrayContaining(['absolute', 'top-0', 'right-6', 'lg:top-8', 'lg:right-8']));
  });

  it('sin ícono, como siempre: la ✕ en el renglón del título', () => {
    const html = pinta();
    expect(html).not.toContain('text-balance');
    expect(cerrar(html)).not.toContain('absolute');
  });

  it('el orden del lector y del foco: título, línea de apoyo, ✕, contenido', () => {
    for (const html of [pinta(), pinta(<svg />)]) {
      const orden = ['Reservar por una alumna', 'Le avisamos.', 'aria-label="Cerrar"', 'contenido'].map((s) => html.indexOf(s));
      expect(orden).toEqual([...orden].sort((a, b) => a - b));
      expect(orden).not.toContain(-1);
    }
  });

  it('`sinCerrar` (DESIGN_RULES §6, la hoja que ya trae su «No…»): sin ✕, con ícono o sin él; la manija para bajarla se queda', () => {
    for (const html of [pinta(undefined, true), pinta(<svg />, true)]) {
      expect(html).not.toContain('aria-label="Cerrar"');
      expect(html).toContain('cursor-grab');
      expect(html.indexOf('Reservar por una alumna')).toBeLessThan(html.indexOf('contenido'));
    }
  });
});
