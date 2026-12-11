import { cn } from '@/lib/utils';

/**
 * El ícono de la app como queda en el teléfono: el elegido en Ajustes › Ícono. `src` es su dirección
 * (`archivosIcono(await iconoParaServir(db)).apple`, la lee la página). Mide 44 con radio 12; otro tamaño, con
 * `className` (tamaño y radio van en la caja). Parte D de la 4c: una línea fina por dentro, encima del ícono, para que el
 * marfil no se pierda en la tarjeta blanca; no lo achica (va en `::after`: la sombra de un `<img>` queda debajo de la
 * imagen y un borde le quitaría 2 px).
 */
export function IconoApp({ src, className }: { src: string; className?: string }) {
  return (
    <span
      className={cn(
        'relative block size-11 shrink-0 overflow-hidden rounded-[12px] after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:shadow-[inset_0_0_0_1px_var(--a-hair)]',
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className="block size-full" />
    </span>
  );
}
