import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

/* «Reserva hecha» en computadora (`o-hecha-1280`, y la de `/clase/<id>/hecha`, que es la misma ventana): abre con el foco en su
   título, sin aro en «Ver mis clases», como «¿Te recordamos tu clase?» (`te-recordamos.tsx`). */

const visto = vi.hoisted(() => ({ foco: undefined as unknown, titulo: undefined as unknown, tab: undefined as unknown }));
vi.mock('@base-ui/react/dialog', () => {
  const Pasa = ({ children }: { children?: React.ReactNode }) => <>{children}</>;
  return {
    Dialog: {
      Root: Pasa,
      Portal: Pasa,
      Backdrop: () => null,
      Popup: ({ initialFocus, children }: { initialFocus?: unknown; children?: React.ReactNode }) => {
        visto.foco = initialFocus;
        return <div role="dialog">{children}</div>;
      },
      Title: ({ ref, tabIndex, className, children }: { ref?: unknown; tabIndex?: number; className?: string; children?: React.ReactNode }) => {
        visto.titulo = ref;
        visto.tab = tabIndex;
        return <h2 className={className}>{children}</h2>;
      },
      Description: Pasa,
      Close: Pasa,
    },
  };
});
vi.mock('next/navigation', () => ({ usePathname: () => '/', useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock('@/lib/use-desktop', () => ({ useDesktop: () => true }));
vi.mock('@/components/alumna/reservar/te-recordamos', () => ({ TeRecordamos: () => null }));
vi.mock('@/components/alumna/reservar/pon-luma', () => ({ useInstallDevice: () => null, PonLumaSheet: () => null }));
vi.mock('@/app/alumna/_acciones/avisos', () => ({ pushKeyAction: vi.fn(), removeDeviceAction: vi.fn(), saveDeviceAction: vi.fn() }));

import { ReservaHecha } from '@/components/alumna/reservar/hecha';
import type { Hecha } from '@/lib/alumna/hecha';

const hecha = {
  date: '2026-11-30',
  time: '10:00',
  duration: 50,
  reformer: 3,
  first: false,
  day: { long: 'Lunes 30 de noviembre' },
  coach: { id: 'k1', name: 'Mary Tere', short: 'Mary Tere', photo: null },
  quedan: { label: 'Te quedan', value: '7 clases' },
  notas: [],
  frase: 'Te mandamos la confirmación a tu correo.',
} as unknown as Hecha;

describe('Reserva hecha, la ventana de computadora', () => {
  it('el foco al abrir va a su título, que lo recibe sin aro; los dos botones siguen dentro de la ventana', () => {
    for (const recibo of [undefined, { renglon: 'r', frase: 'Tu recibo va en camino.' }]) {
      visto.foco = visto.titulo = visto.tab = undefined;
      const html = renderToStaticMarkup(<ReservaHecha hecha={hecha} name="Sofía" icono="/i.png" recibo={recibo} />);
      expect(visto.foco).toBeDefined();
      expect(visto.foco).toBe(visto.titulo);
      expect(visto.tab).toBe(-1);
      expect(html).toMatch(/<h2 class="[^"]*\boutline-none\b[^"]*">Te esperamos, Sofía\.<\/h2>/);
      const ventana = html.slice(html.indexOf('role="dialog"'));
      expect(ventana).toContain('Ver mis clases');
      expect(ventana).toContain('Seguir en el horario');
    }
  });
});
