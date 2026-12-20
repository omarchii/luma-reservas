import { Layers2 } from 'lucide-react';
import type { Plan } from '@/lib/alumna/precios';
import { cn } from '@/lib/utils';

/** El sello del recomendado: tierra, sin carbón en la tarjeta (en toda la app). */
export function Sello({ className }: { className?: string }) {
  return <span className={cn('absolute -top-3 rounded-full bg-em px-4 py-1 text-xs leading-4 font-medium tracking-[.025em] whitespace-nowrap text-white uppercase', className)}>Recomendado</span>;
}

/** «Por ahora no hay paquetes a la venta.» (`sinPaquetes`). */
export function SinPaquetes() {
  return (
    <div className="flex items-center gap-3.5 rounded-[24px] bg-(--a-card) p-4 shadow-(--a-card-shadow)">
      <span aria-hidden className="grid size-6 shrink-0 place-items-center">
        <Layers2 className="size-5" strokeWidth={1.6} />
      </span>
      <span className="flex flex-col gap-0.5">
        <b className="font-medium">Por ahora no hay paquetes a la venta.</b>
        <span className="text-sm text-(--a-txt2)">Escríbenos y te ayudamos a conseguir el tuyo.</span>
      </span>
    </div>
  );
}

/** Celular: un renglón por paquete, en tarjeta. Con el 3 cada renglón abre la compra (y lleva su flecha). */
export function PlanesLista({ plans }: { plans: Plan[] }) {
  if (plans.length === 0) return <SinPaquetes />;
  return (
    <ul className="flex flex-col gap-2.5">
      {plans.map((p) => (
        <li key={p.id} className={cn('relative flex items-center gap-3 rounded-[24px] bg-(--a-card) p-4 shadow-(--a-card-shadow)', p.recommended && 'mt-3')}>
          {p.recommended ? <Sello className="left-4" /> : null}
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <b className="font-heading text-(length:--a-l-h3) leading-6 font-normal">{p.name}</b>
            <span className="text-sm text-(--a-txt2)">{p.detalle}</span>
          </span>
          <span className="flex shrink-0 flex-col items-end gap-0.5">
            <b className="font-heading text-(length:--a-l-precio) leading-[1.1] font-normal tabular-nums">{p.price}</b>
            <span className="text-sm text-(--a-txt2)">{p.por}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
