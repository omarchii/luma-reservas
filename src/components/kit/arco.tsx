import { cn } from '@/lib/utils';

/**
 * El arco con un ícono (dibujo `b5-arco`, p5-linea.css:14-17): 76×96, arriba redondo y abajo 14, ícono de 30 en tierra
 * con trazo 1.5. Blanco con sombra de tarjeta; dentro de una tarjeta (`enTarjeta`), marfil y sin sombra.
 * Lo usan `EmptyState` (y con él «sin acceso», 5.14), Publicar al día (5.7) y la Galería (5.6).
 */
export function Arco({ icon, enTarjeta = false, className }: { icon?: React.ReactNode; enTarjeta?: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'mb-2 grid h-24 w-[4.75rem] place-items-center rounded-t-full rounded-b-[0.875rem] text-em [&_svg]:size-[1.875rem] [&_svg]:stroke-[1.5]',
        enTarjeta ? 'bg-background' : 'bg-surface shadow-card',
        className,
      )}
    >
      {icon}
    </span>
  );
}
