import { cn } from '@/lib/utils';

/**
 * El ícono de la app como queda en el teléfono: el elegido en Ajustes › Ícono. `src` es su dirección
 * (`archivosIcono(await iconoParaServir(db)).apple`, la lee la página). Mide 44 con radio 12; otro tamaño, con
 * `className`. El borde fino: sobre una tarjeta blanca el marfil se pierde.
 */
export function IconoApp({ src, className }: { src: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" className={cn('size-11 shrink-0 rounded-[12px] border border-(--a-hair)', className)} />;
}
