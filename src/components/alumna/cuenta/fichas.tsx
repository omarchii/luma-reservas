import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { ET } from '@/components/alumna/et';
import { saldoFichas, saldoTexto, type Saldo } from '@/lib/alumna/saldo';
import { cn } from '@/lib/utils';

/**
 * «Tu paquete» de Tu cuenta: el número de clases que te quedan y una ficha por clase (llenas las que quedan).
 * Lleva a Paquetes. Sirve igual en celular y en computadora. Las fichas son adorno: el lector de pantalla oye
 * el número y el texto juntos en el nombre del enlace.
 */
export function PaqueteFichas({ saldo, className }: { saldo: Saldo; className?: string }) {
  const { big, title, sub } = saldoTexto(saldo);
  const fichas = saldoFichas(saldo);
  const sinPaquete = saldo.kind === 'nunca' || saldo.kind === 'terminado';
  // Sin paquete, sin el 0: «Tu paquete: aún sin paquete. Elige el tuyo» (como `aria` de tu-paquete.ts).
  const nombre = saldo.kind === 'nunca' ? 'Tu paquete: aún sin paquete. Elige el tuyo. Ver paquetes' : `Tu paquete: ${big === '∞' ? 'Ilimitado' : `${big} ${title}`}, ${sub.charAt(0).toLowerCase()}${sub.slice(1)}. Ver paquetes`;
  return (
    <Link
      href="/paquetes"
      aria-label={nombre}
      className={cn('flex flex-col gap-3.5 rounded-[20px] bg-(--a-card) p-5 shadow-(--a-card-shadow) outline-none focus-visible:ring-2 focus-visible:ring-ink lg:gap-3 lg:rounded-[24px] lg:border lg:border-transparent', className)}
    >
      <span className={cn(ET, 'hidden lg:block')}>Tu paquete</span>
      <span className="flex items-center gap-3.5 lg:gap-4">
        <span aria-hidden data-saldo-num className="font-heading text-[52px] leading-none lg:text-[56px]">
          {big}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 leading-[1.3]">
          <b className="font-medium lg:leading-[25.5px]">{title}</b>
          <span className="text-sm text-(--a-txt2)">{sub}</span>
        </span>
        {sinPaquete ? <b aria-hidden className="text-sm font-medium">Ver paquetes</b> : null}
        <ChevronRight aria-hidden className="size-[18px] shrink-0 text-(--a-txt2)" strokeWidth={1.6} />
      </span>
      {fichas ? (
        <span aria-hidden className="flex items-center gap-2">
          <span data-fichas className={cn('min-w-0 flex-1 gap-1.5', fichas.total > 8 ? 'grid grid-cols-8' : 'flex')}>
            {Array.from({ length: fichas.total }, (_, i) => (
              <span key={i} data-llena={i < fichas.llenas ? '' : undefined} className={cn('h-2.5 flex-1 rounded-full', i < fichas.llenas ? 'bg-ink' : 'shadow-[inset_0_0_0_1.5px_rgb(44_44_44/0.3)]')} />
            ))}
          </span>
          {fichas.mas > 0 ? <span className="text-sm font-medium text-(--a-txt2)">+{fichas.mas}</span> : null}
        </span>
      ) : null}
    </Link>
  );
}
