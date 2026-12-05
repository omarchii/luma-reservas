import { WifiOff, type LucideIcon } from 'lucide-react';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { cn } from '@/lib/utils';
import { AFieldError } from './field';

/**
 * El aviso del botón que falló (`.falla` del diseño): un renglón junto al botón, con ícono y letra en tierra, sin
 * líneas ni caja. El botón lo apunta con `aria-describedby={id}` y se marca con `failed`.
 *
 * H15 (2026-12-04): 16 px arriba y abajo. Sus padres son `flex flex-col gap-2` y en flex el margen se suma al gap:
 * 8 del gap + 8 de `my-2`. La prueba `tests/e2e/errores.alumna.ts` mide la distancia de verdad.
 * `className` es opcional y se suma a lo de siempre: el pie de una hoja (centrado) lo pone a todo el ancho y a la
 * izquierda con `w-full text-left` (`.e2-err` del dibujo). Sin él, sale igual que antes.
 */
export function AButtonError({ id, icon, className, children }: { id: string; icon?: LucideIcon; className?: string; children: React.ReactNode }) {
  return (
    <AFieldError id={id} icon={icon} className={cn('my-2', className)}>
      {children}
    </AFieldError>
  );
}

/** El aviso de «sin internet» de un botón: ya trae el ícono y el texto. */
export function ASinInternet({ id, className }: { id: string; className?: string }) {
  return (
    <AButtonError id={id} icon={WifiOff} className={className}>
      {ALUMNA_NETWORK_ERROR}
    </AButtonError>
  );
}
