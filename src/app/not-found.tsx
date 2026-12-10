import type { Metadata } from 'next';
import Link from 'next/link';
import { aButton } from '@/components/alumna/button';

export const metadata: Metadata = { title: 'No encontramos esa página · LÜMA Pilates' };

/** Para las dos direcciones y los dos anchos (panel y app de las alumnas): todo al centro, con la foto del estudio arriba. */
export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-6 py-16 text-center">
      <div className="flex w-full max-w-sm flex-col lg:max-w-[440px] items-center gap-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/reservas/estudio-arcos.webp" alt="El salón del estudio, con sus espejos de arco" className="aspect-[4/3] w-full max-w-[300px] rounded-[999px_999px_24px_24px] object-cover" />
        <div className="flex flex-col items-center gap-3">
          <p className="text-xs leading-[18px] font-semibold tracking-[.2em] text-ink/75 uppercase">Página no encontrada</p>
          {/* 30 y 40 px, en rem: en el panel crece con la letra que elige la persona. */}
          <h1 className="font-heading text-[1.875rem] leading-[1.1] tracking-[-0.025em] text-ink lg:text-[2.5rem]">Uy, aquí no hay nada.</h1>
          <p className="text-lg leading-[1.625] text-ink/75">Puede que la dirección esté mal escrita o que ya no exista.</p>
        </div>
        <Link href="/" className={aButton({ className: 'min-w-[200px]' })}>
          Ir al inicio
        </Link>
      </div>
    </main>
  );
}
