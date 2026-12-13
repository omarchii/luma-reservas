import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from '@/components/kit/confirm-dialog';

// El portal no se pinta en el servidor: cada parte es una etiqueta simple, en su mismo orden.
vi.mock('@base-ui/react/alert-dialog', () => {
  const Parte = (Tag: 'div' | 'h2' | 'p') =>
    function Parte({ className, children }: { className?: string; children?: ReactNode }) {
      return <Tag className={className}>{children}</Tag>;
    };
  const Pasa = ({ children }: { children?: ReactNode }) => <>{children}</>;
  return { AlertDialog: { Root: Pasa, Portal: Pasa, Backdrop: () => null, Popup: Parte('div'), Title: Parte('h2'), Description: Parte('p') } };
});

const pinta = () => renderToStaticMarkup(<ConfirmDialog open title="¿Salir sin guardar?" body="Se pierde lo que cambiaste." confirmLabel="Salir sin guardar" onConfirm={() => {}} onCancel={() => {}} />);
const popup = (html: string) => html.match(/^<div class="([^"]*)"/)![1].split(' ');

describe('la pregunta antes de salir o de lo que no tiene Deshacer (D-66)', () => {
  it('en celular, hoja de abajo de 85 % como máximo, con manija para bajarla (eso es «Cancelar»)', () => {
    const html = pinta();
    expect(popup(html)).toEqual(expect.arrayContaining(['fixed', 'bottom-0', 'max-h-[85dvh]', 'gap-3.5']));
    expect(html).toMatch(/cursor-grab[^"]*ventana:hidden/);
  });

  it('desde 600, la misma ventana de 460 que la hoja, con su entrada de tableta; nada desde 1024 en `lg:` de la forma', () => {
    const c = popup(pinta());
    expect(c).toEqual(expect.arrayContaining(['ventana:w-[min(28.75rem,calc(100vw-2.5rem))]', 'ventana:top-1/2', 'ventana:max-lg:data-starting-style:translate-y-[calc(-50%+1.5rem)]', 'ventana:px-8', 'ventana:pt-8', 'ventana:pb-7']));
    expect(c.filter((k) => /^lg:(inset|top|left|w-|px|pt|pb|rounded)/.test(k))).toEqual([]);
  });

  it('sin ✕ (trae «Cancelar») y los textos como estaban', () => {
    const html = pinta();
    expect(html).not.toContain('aria-label="Cerrar"');
    for (const t of ['¿Salir sin guardar?', 'Se pierde lo que cambiaste.', 'Salir sin guardar', 'Cancelar']) expect(html).toContain(t);
    expect(html).toContain('ventana:flex-row');
  });
});
