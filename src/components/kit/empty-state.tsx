import { cn } from '@/lib/utils';

/**
 * Vacío con nicho (kit .empty .niche): un arco claro con luz cálida, el título, una explicación y,
 * si hace falta, un botón. `level` 2 para un vacío que ocupa la pantalla (título en serif) y 3 dentro
 * de una tarjeta (título en Outfit y nicho más chico, como en el kit). `level` 1 cuando el vacío es toda la
 * pantalla y no hay otro título (por ejemplo "Sin acceso").
 */
export function EmptyState({
  title,
  children,
  action,
  icon,
  level = 2,
  className,
}: {
  title: React.ReactNode;
  children?: React.ReactNode;
  action?: React.ReactNode;
  /** Ícono de lucide dentro del nicho (36 px, trazo fino). */
  icon?: React.ReactNode;
  level?: 1 | 2 | 3;
  className?: string;
}) {
  const Heading = level === 1 ? 'h1' : level === 2 ? 'h2' : 'h3';
  const small = level === 3;
  return (
    <div className={cn('mx-auto flex max-w-[440px] flex-col items-center gap-3 text-center', small ? 'px-5 py-4' : 'px-5 py-11', className)}>
      <div
        aria-hidden
        className={cn(
          'mb-2 grid place-items-center rounded-[999px_999px_14px_14px] text-ink [&_svg]:size-9 [&_svg]:stroke-[1.4]',
          small ? 'h-[104px] w-[84px]' : 'h-[150px] w-[120px]',
        )}
        style={{
          background: 'linear-gradient(180deg, rgb(var(--glow) / 0.75), rgb(var(--glow) / 0.16) 70%), var(--tint)',
          boxShadow: 'inset 0 -18px 28px -18px rgba(0, 0, 0, 0.2), 0 0 60px rgb(var(--glow) / 0.35)',
        }}
      >
        {icon}
      </div>
      <Heading className={level === 1 ? 'text-[34px]' : level === 2 ? 'text-2xl lg:text-[26px]' : 'text-lg leading-[1.3] font-medium'}>{title}</Heading>
      {children && <div className="text-base text-muted-foreground">{children}</div>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
