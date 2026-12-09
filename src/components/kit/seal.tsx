import { cn } from '@/lib/utils';

/**
 * El ícono grande de las pantallas de un solo mensaje, como "Te lo mandamos" o "Este enlace ya no sirve" (c-fm-i,
 * libre-c.css:110): 40 px, trazo 1.5, en tierra y sin círculo de color. Decorativo: el título dice lo que pasa.
 * `tone` se queda por compatibilidad: en la línea todos van en tierra.
 */
export function Seal({ children, className }: { tone?: 'ok' | 'warn' | 'accent'; children: React.ReactNode; className?: string }) {
  return (
    <div aria-hidden className={cn('grid place-items-center text-em [&_svg]:size-10 [&_svg]:stroke-[1.5]', className)}>
      {children}
    </div>
  );
}
