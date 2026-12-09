import { cn } from '@/lib/utils';

/** Lo que entra al llegar a la vista (D-47): la clase `.rise` (4.3). `i`: su lugar, para entrar un poco después (hasta 4). */
export function Entra({ i = 0, className, children }: { i?: number; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn('rise', className)} style={{ '--i': Math.min(i, 4) } as React.CSSProperties}>
      {children}
    </div>
  );
}
