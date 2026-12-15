import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Hecha } from '@/lib/alumna/hecha';

// «¿Te recordamos tu clase?» (grupos 16 y 17 de la quinta página de la 4c; texto del grupo 6 de la sexta): un solo renglón de apoyo en celular, tableta y
// computadora, y sin ✕ en ningún ancho (D-67: «Ahora no» ya es la salida). El portal no se pinta en el servidor: cada
// parte del diálogo es una etiqueta simple, en su mismo orden.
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
vi.mock('server-only', () => ({}));
vi.mock('@/components/kit/use-sheet-drag', () => ({ useSheetDrag: () => ({ dragging: false, style: undefined, handle: {}, reset: () => undefined }) }));

const { TeRecordamos } = await import('@/components/alumna/reservar/te-recordamos');

const hecha = { recordatorioHoras: 3, ejemplo: 'Tu clase es hoy a las 10:00 AM.' } as unknown as Hecha;
const pinta = (desktop: boolean) => {
  vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Macintosh)' });
  return renderToStaticMarkup(<TeRecordamos open desktop={desktop} hecha={hecha} icono="/i.png" onDone={() => undefined} />);
};

describe('«¿Te recordamos tu clase?»', () => {
  it.each([
    ['celular y tableta (la hoja, que en tableta es ventana)', false],
    ['computadora (la ventana de 520)', true],
  ])('en %s: un renglón de apoyo, con ✕ y sin «Ahora no» (D-69; crítica 1, 2026-12-15)', (_, desktop) => {
    const html = pinta(desktop);
    expect(html).toContain('3 horas antes, y si algo cambia.');
    expect(html).not.toContain('Te avisamos');
    expect(html).not.toContain('Nada de promociones');
    expect(html).toContain('aria-label="Cerrar"');
    expect(html).not.toContain('Ahora no');
  });

  it.each([
    ['celular y tableta', false],
    ['computadora', true],
  ])('en %s, la campana de «Sí, avísame» mide 16 px, no los 20 de los íconos de los botones', (_, desktop) => {
    const campana = /<svg[^>]*class="[^"]*lucide-bell[^"]*"/.exec(pinta(desktop))?.[0] ?? '';
    expect(campana).toContain('size-4!');
  });
});
