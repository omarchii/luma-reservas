import { Phone, Shield, Sparkle, type LucideIcon } from 'lucide-react';
import { esPuestoDeSiempre, inicialDe, type PuestoDeSiempre } from '@/lib/puestos/nombres';
import { cn } from '@/lib/utils';

/**
 * El ícono de cada uno de los tres de siempre, el de las tarjetas de «Puestos» y de Agregar persona (`PI7`, p7-puesto.js:7:
 * escudo, teléfono y chispa). En todo Permisos van estos, también en el filtro, que en el bloque 5 traía casa y persona
 * (§24, punto 2; spec, renglón 763).
 */
export const ICONO_DE_PUESTO: Record<PuestoDeSiempre, LucideIcon> = { duena: Shield, recepcion: Phone, coach: Sparkle };

/** 32, 40 (`d-ci`, libre-d.css:20-21) y 52 (`b7-vac .d-ci`, p7-puesto.css:40); la inicial 14, 17 y 22 (`b7-in`, p7-puesto.css:30, 41). */
const TAMANOS = {
  sm: { caja: 'size-8', icono: 'size-4', letra: 'text-sm' },
  md: { caja: 'size-10', icono: 'size-5', letra: 'text-[1.0625rem]' },
  lg: { caja: 'size-[3.25rem]', icono: 'size-5', letra: 'text-[1.375rem]' },
} as const;

/**
 * El círculo de un puesto: marfil con línea fina y, dentro, su ícono (los tres) o la primera letra de su nombre, en serif
 * (uno agregado, decisión 23; `inicialDe`, lectura 10). Decorativo: su nombre siempre va escrito al lado.
 */
export function IconoPuesto({ clave, nombre, tamano = 'md', className }: { clave: string; nombre: string; tamano?: 'sm' | 'md' | 'lg'; className?: string }) {
  const t = TAMANOS[tamano];
  const Icono = esPuestoDeSiempre(clave) ? ICONO_DE_PUESTO[clave] : null;
  return (
    <span
      aria-hidden
      data-puesto={clave}
      className={cn('grid shrink-0 place-items-center rounded-full bg-background text-ink shadow-[inset_0_0_0_1px_var(--line)]', t.caja, className)}
    >
      {Icono ? <Icono className={t.icono} strokeWidth={1.8} /> : <span className={cn('font-heading leading-none', t.letra)}>{inicialDe(nombre)}</span>}
    </span>
  );
}
