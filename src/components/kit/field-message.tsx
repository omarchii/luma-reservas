import { CircleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Mensaje de error debajo de un campo (kit .msg): dice qué falta en ese campo. El campo lo enlaza con
 * aria-describedby y lleva aria-invalid. Sin mensaje no pinta nada.
 */
export function FieldMessage({ id, children, className }: { id: string; children?: React.ReactNode; className?: string }) {
  if (!children) return null;
  return (
    <p id={id} className={cn('flex items-start gap-[7px] text-base leading-[1.35] font-medium text-err', className)}>
      <CircleAlert aria-hidden className="mt-px size-[18px] shrink-0" />
      <span>{children}</span>
    </p>
  );
}
