import type { ReactNode } from 'react';
import { Dock } from '@/components/alumna/dock';
import { SideMenu } from '@/components/alumna/side-menu';
import { cn } from '@/lib/utils';

type Props = {
  alumna: { name: string; lastName: string };
  /** El saldo del menú de computadora y de Tu cuenta (lo pone el 2c). */
  pass?: ReactNode;
  children: ReactNode;
};

/**
 * El armazón de la app de la alumna. Celular: el contenido y la barra de abajo. Computadora: el menú de 232 px a la
 * izquierda (de 1024 a 1199 px, de 76 px con puros íconos) y el contenido, todo en marfil (`shellPc` en el diseño).
 */
export function AlumnaShell({ alumna, pass, children }: Props) {
  return (
    <div data-alumna-shell className="min-h-(--a-alto) bg-background lg:grid lg:max-[1200px]:grid-cols-[76px_minmax(0,1fr)] min-[1200px]:grid-cols-[232px_minmax(0,1fr)]">
      <SideMenu alumna={alumna} pass={pass} />
      <div className="relative min-w-0">
        <main className="pb-(--a-bottom)">{children}</main>
      </div>
      <Dock />
    </div>
  );
}

/** La columna derecha en computadora: su ancho (en la rejilla) y su aire (a los lados y entre piezas). */
const RAIL = {
  normal: { rejilla: 'lg:grid-cols-[minmax(0,1fr)_calc(372px*var(--ge,1))]', aire: 'lg:px-[calc(32px*var(--ge,1))]' },
  siempre: { rejilla: 'lg:grid-cols-[minmax(0,1fr)_calc(280px*var(--ge,1))]', aire: 'lg:gap-5 lg:px-[calc(24px*var(--ge,1))]' },
  'menu-angosto': {
    rejilla: 'lg:max-[1200px]:grid-cols-[minmax(0,1fr)_280px] min-[1200px]:grid-cols-[minmax(0,1fr)_calc(372px*var(--ge,1))]',
    aire: 'lg:max-[1200px]:gap-5 lg:max-[1200px]:px-6 min-[1200px]:px-[calc(32px*var(--ge,1))]',
  },
} as const;

/**
 * El contenido de una pantalla con cuenta (`.pc-hoja` del diseño): al centro y, si la hay, la columna derecha de
 * 372 px (280 si es compacta) con una línea fina a su izquierda. En celular, uno abajo del otro. Tope de 1208 hasta 2079 px; en monitor grande se ensancha con --ge (crítica 1, PC3, alumna.css). 1208 es lo que queda a 1440 junto al menú de 232 (el dibujo a 1440 llega a la orilla).
 * La columna del centro va `relative`: el aviso de «Listo» (`AvisoListo`) toma de ella su centro. `data-aviso-columna` la
 * señala para el aviso que pone el armazón («Gracias, Sofía…», `AvisoTrasTextos`).
 */
export function AppColumns({
  children,
  rail,
  railLabel,
  railDesktopOnly = false,
  soloRailEnCelular = false,
  railCompacto,
}: {
  children: ReactNode;
  rail?: ReactNode;
  /** El nombre de la columna derecha para el lector de pantalla («Tu día», «Tu reserva»). */
  railLabel?: string;
  /** Sin columna derecha en celular (el horario: en el diseño no existe). */
  railDesktopOnly?: boolean;
  /** Solo la columna derecha en celular, con el padding de arriba del centro (Elegir qué me avisan: tarea 19). */
  soloRailEnCelular?: boolean;
  /**
   * La columna derecha de 280 px con 24 a los lados y 20 entre piezas (D-63), para que manden las clases: `siempre`, en todo
   * ancho de computadora (Mis clases); `menu-angosto`, solo donde el menú mide 76 (menos de 1200).
   */
  railCompacto?: 'siempre' | 'menu-angosto';
}) {
  // Cuando en celular es la página entera (Elegir qué me avisan), su `h1` no va en un `complementary`: es una sección.
  const Rail = soloRailEnCelular ? 'section' : 'aside';
  const r = RAIL[railCompacto ?? 'normal'];
  return (
    <div className={cn('mx-auto w-full max-w-[calc(1208px*var(--ge,1))] lg:grid lg:min-h-(--a-alto)', rail ? r.rejilla : null)}>
      <div data-aviso-columna className={cn('relative min-w-0 flex-col gap-6 px-5 pt-[calc(env(safe-area-inset-top)+20px)] pb-8 lg:flex lg:gap-[calc(24px*var(--gh,1))] lg:px-[calc(40px*var(--ge,1))] lg:pt-11 lg:pb-16', soloRailEnCelular ? 'hidden' : 'flex')}>{children}</div>
      {rail ? (
        <Rail
          aria-label={railLabel}
          className={cn(
            'flex-col gap-6 px-5 pb-8 lg:pt-11 lg:pb-12 lg:shadow-[-1px_0_0_var(--a-hair)] lg:has-[.ap-r]:pt-7 lg:has-[.ap-r]:pb-7',
            r.aire,
            railDesktopOnly ? 'hidden lg:flex' : 'flex',
            soloRailEnCelular && 'pt-[calc(env(safe-area-inset-top)+20px)]',
          )}
        >
          {rail}
        </Rail>
      ) : null}
    </div>
  );
}
