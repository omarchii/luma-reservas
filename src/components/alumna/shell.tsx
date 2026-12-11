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
    <div data-alumna-shell className="min-h-dvh bg-background lg:grid lg:max-[1200px]:grid-cols-[76px_minmax(0,1fr)] min-[1200px]:grid-cols-[232px_minmax(0,1fr)]">
      <SideMenu alumna={alumna} pass={pass} />
      <div className="relative min-w-0">
        <main className="pb-(--a-bottom)">{children}</main>
      </div>
      <Dock />
    </div>
  );
}

/**
 * El contenido de una pantalla con cuenta (`.pc-hoja` del diseño): al centro y, si la hay, la columna derecha de
 * 372 px con una línea fina a su izquierda. En celular, uno abajo del otro. Nada crece con el monitor.
 * La columna del centro va `relative`: el aviso de «Listo» (`AvisoListo`) toma de ella su centro.
 */
export function AppColumns({
  children,
  rail,
  railLabel,
  railDesktopOnly = false,
  soloRailEnCelular = false,
}: {
  children: ReactNode;
  rail?: ReactNode;
  /** El nombre de la columna derecha para el lector de pantalla («Tu día», «Tu reserva»). */
  railLabel?: string;
  /** Sin columna derecha en celular (el horario: en el diseño no existe). */
  railDesktopOnly?: boolean;
  /** Solo la columna derecha en celular, con el padding de arriba del centro (Elegir qué me avisan: tarea 19). */
  soloRailEnCelular?: boolean;
}) {
  // Cuando en celular es la página entera (Elegir qué me avisan), su `h1` no va en un `complementary`: es una sección.
  const Rail = soloRailEnCelular ? 'section' : 'aside';
  return (
    <div className={cn('mx-auto w-full max-w-[1192px] lg:grid lg:min-h-dvh', rail ? 'lg:grid-cols-[minmax(0,1fr)_372px]' : null)}>
      <div className={cn('relative min-w-0 flex-col gap-6 px-5 pt-[calc(env(safe-area-inset-top)+20px)] pb-8 lg:flex lg:px-10 lg:pt-11 lg:pb-16', soloRailEnCelular ? 'hidden' : 'flex')}>{children}</div>
      {rail ? (
        <Rail
          aria-label={railLabel}
          className={cn(
            'flex-col gap-6 px-5 pb-8 lg:px-8 lg:pt-11 lg:pb-12 lg:shadow-[-1px_0_0_var(--a-hair)] lg:has-[.ap-r]:pt-7 lg:has-[.ap-r]:pb-7',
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
