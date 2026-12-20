import Link from 'next/link';
import type { ReactNode } from 'react';
import { aButton } from '@/components/alumna/button';
import { Marca } from '@/components/alumna/marca';
import { cn } from '@/lib/utils';

/**
 * «Uy, aquí no hay nada.» (D-60): la misma forma para la app de las alumnas y para el panel. «LÜMA» arriba y, al centro,
 * la foto del estudio, el texto y el botón a la entrada de ese lado (`ir`); debajo del botón, lo que sume cada uno.
 * `tableta`: de 600 a 1023, la columna de tableta del dibujo (`.tel.tab`, 560 con 20 por lado): el texto cabe en un
 * renglón (`e-404-768`). Solo la alumna tiene ese dibujo; el panel sigue con su columna de 384.
 */
export function PaginaNoExiste({ ir, tableta = false, children }: { ir: string; tableta?: boolean; children?: ReactNode }) {
  return (
    // Dentro del marco de la alumna (su 404), el alto de la pantalla sin el zoom del monitor grande (--a-alto, crítica 1,
    // PC3); en el panel no existe y vale 100dvh.
    <div className="flex min-h-(--a-alto,100dvh) flex-col">
      {/* `.cab` del dibujo: 72 de alto en celular y 80 en computadora, con la marca en la columna de 1120. */}
      <header className="flex min-h-[calc(env(safe-area-inset-top)+72px)] items-center px-5 pt-[env(safe-area-inset-top)] lg:min-h-20 lg:px-[max(40px,calc((100%-1120px)/2))]">
        <Marca />
      </header>
      <main className={cn('mx-auto flex w-full max-w-sm flex-1 flex-col items-center justify-center gap-6 px-5 pt-2 pb-[72px] text-center lg:max-w-[440px] lg:px-0 lg:pt-6', tableta && 'min-[600px]:max-lg:max-w-none')}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/reservas/estudio-arcos.webp" alt="El salón del estudio, con sus espejos de arco" className="aspect-[4/3] w-full max-w-[300px] rounded-[999px_999px_24px_24px] object-cover" />
        <div className="flex flex-col items-center gap-3">
          <p className="text-xs leading-[18px] font-semibold tracking-[.2em] text-ink/75 uppercase">Página no encontrada</p>
          {/* 30 y 40 px, en rem: en el panel crece con la letra que elige la persona. */}
          <h1 className="font-heading text-[1.875rem] leading-[1.1] tracking-[-0.025em] text-ink lg:text-[2.5rem]">Uy, aquí no hay nada.</h1>
          <p className="text-lg leading-[1.625] text-balance text-ink/75">Puede que la liga esté incompleta o que la página ya no exista.</p>
        </div>
        <div className="flex flex-col items-center gap-1">
          <Link href="/" className={aButton({ className: 'min-w-[200px]' })}>
            {ir}
          </Link>
          {children}
        </div>
      </main>
    </div>
  );
}
