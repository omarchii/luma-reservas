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

const pinta = (icon?: ReactNode, sinSalida?: boolean) =>
  renderToStaticMarkup(
    <Sheet open onOpenChange={() => {}} title="Reservar por una alumna" description="Le avisamos." icon={icon} sinSalida={sinSalida}>
      contenido
    </Sheet>,
  );
const cerrar = (html: string) => html.match(/<button class="([^"]*)" aria-label="Cerrar"/)![1].split(' ');

describe('la ✕ de la hoja (D-66: solo donde no hay otra salida)', () => {
  it('por omisión no se pinta, con ícono o sin él; la manija para bajarla se queda en todas', () => {
    for (const html of [pinta(), pinta(<svg />)]) {
      expect(html).not.toContain('aria-label="Cerrar"');
      expect(html).toContain('cursor-grab');
    }
  });

  it('con `sinSalida`, en su esquina: 44 a 12 de la orilla en celular, a 16 desde 600; 40 en computadora (linea.css:3092-3094)', () => {
    for (const html of [pinta(undefined, true), pinta(<svg />, true)]) {
      expect(cerrar(html)).toEqual(expect.arrayContaining(['absolute', 'top-3', 'right-3', 'ventana:top-4', 'ventana:right-4', 'lg:size-10', 'size-11']));
      expect(html).toContain('cursor-grab');
    }
  });

  it('con la ✕, el título se aparta de ella: 36 a cada lado si va al centro (con ícono), a la derecha si no (hojas.css:68)', () => {
    expect(pinta(<svg />, true).match(/<div class="(min-w-0 flex-1[^"]*)"/)![1].split(' ')).toContain('px-9');
    const sinIcono = pinta(undefined, true).match(/<div class="(min-w-0 flex-1[^"]*)"/)![1].split(' ');
    expect(sinIcono).toContain('pr-9');
    expect(sinIcono).not.toContain('px-9');
    const sinX = pinta(<svg />).match(/<div class="(min-w-0 flex-1[^"]*)"/)![1].split(' ');
    expect(sinX).not.toContain('px-9');
  });

  it('con `centrado`, sin ícono el título va al centro como con él (y 36 a cada lado con la ✕); sin la prop, a la izquierda', () => {
    const titulo = (html: string) => html.match(/<div class="(min-w-0 flex-1[^"]*)"/)![1].split(' ');
    const centrado = (sinSalida?: boolean) =>
      renderToStaticMarkup(
        <Sheet open onOpenChange={() => {}} title="¿A quiénes quieres ver?" centrado sinSalida={sinSalida}>
          contenido
        </Sheet>,
      );
    expect(titulo(centrado())).toEqual(expect.arrayContaining(['flex', 'flex-col', 'items-center', 'text-center']));
    expect(titulo(centrado(true))).toContain('px-9');
    expect(centrado()).not.toContain('data-icono');
    expect(titulo(pinta(undefined))).not.toContain('text-center');
  });

  it('el orden del lector y del foco: título, línea de apoyo, ✕, contenido', () => {
    for (const html of [pinta(undefined, true), pinta(<svg />, true)]) {
      const orden = ['Reservar por una alumna', 'Le avisamos.', 'aria-label="Cerrar"', 'contenido'].map((s) => html.indexOf(s));
      expect(orden).toEqual([...orden].sort((a, b) => a - b));
      expect(orden).not.toContain(-1);
    }
  });

  it('con ícono, el título va a todo el ancho y en renglones parejos', () => {
    const html = pinta(<svg />);
    expect(html).not.toContain('<span aria-hidden="true" class="size-11 shrink-0">');
    expect(html).toMatch(/<h2 class="[^"]*text-balance/);
  });
});

describe('la hoja y la ventana (D-64 y D-66)', () => {
  const popup = (html: string) => html.match(/^<div class="([^"]*)"/)![1].split(' ');

  it('en celular sube de abajo y nunca pasa de 85 % del alto', () => {
    const c = popup(pinta());
    expect(c).toEqual(expect.arrayContaining(['fixed', 'bottom-0', 'max-h-[85dvh]']));
    expect(c.join(' ')).not.toContain('94dvh');
  });

  it('desde 600 (no desde 1024) es ventana de 460 al centro, nunca a menos de 20 de la orilla, sin manija', () => {
    const html = pinta();
    const c = popup(html);
    expect(c).toEqual(expect.arrayContaining(['ventana:top-1/2', 'ventana:left-1/2', 'ventana:w-[min(28.75rem,calc(100vw-2.5rem))]', 'ventana:max-h-[86dvh]', 'ventana:rounded-[1.5rem]']));
    expect(c.filter((k) => /^lg:(inset|top|left|w-|max-h|rounded)/.test(k))).toEqual([]);
    expect(html).toMatch(/cursor-grab[^"]*ventana:hidden/);
  });

  it('en tableta, nunca más de 560, y entra subiendo 24 px en 250 ms y sale bajando 12 en 200 (plantilla.html:188-196)', () => {
    const c = popup(pinta());
    expect(c).toEqual(
      expect.arrayContaining([
        'ventana:max-lg:max-w-[min(35rem,calc(100vw-2.5rem))]',
        'ventana:max-lg:duration-[250ms]',
        'ventana:max-lg:ease-[cubic-bezier(.2,.7,.2,1)]',
        'ventana:max-lg:data-starting-style:translate-y-[calc(-50%+1.5rem)]',
        'ventana:max-lg:data-ending-style:translate-y-[calc(-50%+0.75rem)]',
        'ventana:max-lg:data-ending-style:duration-200',
        'ventana:max-lg:data-ending-style:ease-in',
      ]),
    );
  });

  it('en computadora, como antes: solo opacidad en 250 ms; con «Reducir movimiento», nada', () => {
    const c = popup(pinta());
    expect(c).toEqual(expect.arrayContaining(['lg:transition-opacity', 'lg:duration-[250ms]', 'lg:data-starting-style:-translate-y-1/2', 'lg:data-ending-style:-translate-y-1/2', 'motion-reduce:transition-none']));
  });

  it('el ancho de quien la usa gana desde 600 (HojaD33 pide 500)', () => {
    const html = renderToStaticMarkup(
      <Sheet open onOpenChange={() => {}} title="x" className="ventana:w-[min(31.25rem,calc(100vw-2.5rem))]">
        y
      </Sheet>,
    );
    const c = popup(html);
    expect(c).toContain('ventana:w-[min(31.25rem,calc(100vw-2.5rem))]');
    expect(c).not.toContain('ventana:w-[min(28.75rem,calc(100vw-2.5rem))]');
  });
});
