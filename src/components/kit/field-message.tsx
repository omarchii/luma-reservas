import { CircleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Mensaje de error debajo de un campo (kit .msg): dice qué falta en ese campo. El campo lo enlaza con
 * aria-describedby y lleva aria-invalid. Sin mensaje no pinta nada. Lleva role="alert" para que se anuncie
 * aunque el foco ya esté en el campo (al validar, el foco se queda ahí y el lector no relee la descripción).
 * En tierra (decisión 3: los errores de un campo, como en la alumna) y se mece una vez al aparecer (`.mece`).
 */
export function FieldMessage({ id, children, className }: { id: string; children?: React.ReactNode; className?: string }) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className={cn('mece flex items-start gap-2 text-[0.875rem] leading-[1.35] font-medium text-em', className)}>
      <CircleAlert aria-hidden className="size-5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
