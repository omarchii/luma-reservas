import { Mail, Pause } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { EstadoDeCuenta } from './personas';

/**
 * El estado con ícono y palabra, sin caja (`estH`, p5-cuentas.js:202; `b5-se` y `b5h-viv`, p5-linea.css:223, 305-307):
 * 14/500; activa, un punto de 7 y la letra secundaria; «Invitación enviada» y «Desactivada», en tierra con su ícono.
 */
export function EstadoCuenta({ estado, className }: { estado: EstadoDeCuenta; className?: string }) {
  const base = 'inline-flex items-center gap-[0.3125rem] self-start text-sm leading-[1.3] font-medium';
  if (estado === 'activa') {
    return (
      <small className={cn(base, 'text-muted-ink', className)}>
        <i aria-hidden className="size-[0.4375rem] rounded-full bg-muted-ink" />
        Activa
      </small>
    );
  }
  const Icono = estado === 'invitada' ? Mail : Pause;
  return (
    <small className={cn(base, 'text-em', className)}>
      <Icono aria-hidden className="size-4" strokeWidth={1.8} />
      {estado === 'invitada' ? 'Invitación enviada' : 'Desactivada'}
    </small>
  );
}
