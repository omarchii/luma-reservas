import { cn } from '@/lib/utils';
import { Arco } from './arco';

/**
 * Vacío de la línea (c-tro y b5-arco: libre-c.css:44-48, p5-linea.css:14-17): el arco blanco con su ícono en tierra,
 * el título, una línea y, si hace falta, un botón. `level` (el título) 2 para un vacío de pantalla, 3 dentro de una
 * tarjeta, 1 cuando el vacío es toda la pantalla y no hay otro título. `enTarjeta` pone el arco en marfil y sin sombra
 * (para que se vea sobre la tarjeta; si no se da, lo toma de `level` 3); `sinArco`, el ícono suelto de 34.
 */
export function EmptyState({
  title,
  children,
  action,
  icon,
  level = 2,
  enTarjeta,
  sinArco = false,
  className,
}: {
  title: React.ReactNode;
  children?: React.ReactNode;
  action?: React.ReactNode;
  /** Ícono de lucide dentro del arco (30 px, trazo 1.5, en tierra). */
  icon?: React.ReactNode;
  level?: 1 | 2 | 3;
  /** El arco en marfil y sin sombra, para un vacío dentro de una tarjeta; por omisión, cuando `level` es 3. */
  enTarjeta?: boolean;
  /** El ícono suelto de 34, sin arco: libre-c.css:45. */
  sinArco?: boolean;
  className?: string;
}) {
  const Heading = level === 1 ? 'h1' : level === 2 ? 'h2' : 'h3';
  const marfil = enTarjeta ?? level === 3;
  return (
    <div className={cn('mx-auto flex max-w-[27.5rem] flex-col items-center gap-2 px-6 py-11 text-center', className)}>
      {sinArco ? (
        <span aria-hidden className="text-em [&_svg]:size-[2.125rem] [&_svg]:stroke-[1.5]">
          {icon}
        </span>
      ) : (
        <Arco icon={icon} enTarjeta={marfil} />
      )}
      <Heading className="font-heading text-[1.3125rem] leading-[1.2]">{title}</Heading>
      {children && <div className="max-w-[20rem] text-[0.9375rem] text-muted-ink">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
