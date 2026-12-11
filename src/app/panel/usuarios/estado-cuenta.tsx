import { CirclePause, Mail } from 'lucide-react';
import { cn } from '@/lib/utils';
import { textoDeInvitada, type EstadoDeCuenta } from './personas';

/**
 * El estado con ícono y palabra, sin caja, en la lista y en la cuenta de una persona (`estH`, p5-cuentas.js:202, la misma en
 * `perm7` y en `persona`; `b5-se` y `b5h-viv`, p5-linea.css:223, 305-307): 14/500; activa, un punto de 7 y la letra
 * secundaria; una invitada y «Desactivada», en tierra con su ícono de 18 (`svg.i.ch`, libre-linea.css:30). Donde no cabe, el
 * texto baja a otro renglón y el ícono no se encoge.
 */
export function EstadoCuenta({ estado, invitacionMandada = false, className }: { estado: EstadoDeCuenta; /** Solo cuenta en una invitada. */ invitacionMandada?: boolean; className?: string }) {
  const base = 'inline-flex items-center gap-[0.3125rem] self-start text-sm leading-[1.3] font-medium';
  if (estado === 'activa') {
    return (
      <small className={cn(base, 'text-muted-ink', className)}>
        <i aria-hidden className="size-[0.4375rem] rounded-full bg-muted-ink" />
        Activa
      </small>
    );
  }
  const Icono = estado === 'invitada' ? Mail : CirclePause;
  return (
    <small className={cn(base, 'text-em', className)}>
      <Icono aria-hidden className="size-[1.125rem] shrink-0" strokeWidth={1.8} />
      {estado === 'invitada' ? textoDeInvitada(invitacionMandada) : 'Desactivada'}
    </small>
  );
}
