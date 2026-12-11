import { Phone, Shield, Sparkle, type LucideIcon } from 'lucide-react';
import { esPuestoDeSiempre, inicialDe, type PuestoDeSiempre } from '@/lib/puestos/nombres';
import { cn } from '@/lib/utils';

/**
 * El ícono de cada uno de los tres de siempre, el de las tarjetas de «Puestos» y de Agregar persona (`PI7`, p7-puesto.js:7:
 * escudo, teléfono y chispa). En todo Permisos van estos, también en el filtro, que en el bloque 5 traía casa y persona
 * (§24, punto 2; spec, renglón 763).
 */
export const ICONO_DE_PUESTO: Record<PuestoDeSiempre, LucideIcon> = { duena: Shield, recepcion: Phone, coach: Sparkle };

/**
 * El signo de un puesto, sin su círculo: el ícono de los tres o la primera letra del nombre, en serif (uno agregado). Para
 * donde el lugar ya pinta el círculo (el ícono de una hoja D-33, una acción de «Su cuenta»). `className` pone la medida:
 * la de un ícono (`size-5`) y la de la letra (`text-[1.0625rem]`); cada uno toma la suya.
 */
export function SignoPuesto({ clave, nombre, className }: { clave: string; nombre: string; className?: string }) {
  const Icono = esPuestoDeSiempre(clave) ? ICONO_DE_PUESTO[clave] : null;
  if (Icono) return <Icono aria-hidden className={className} strokeWidth={1.8} />;
  return (
    // `leading-none` al final: antes de la medida de la letra, `cn` lo quita y la letra queda hasta 6 px abajo del centro.
    <span aria-hidden className={cn('grid place-content-center font-heading', className, 'leading-none')}>
      {inicialDe(nombre)}
    </span>
  );
}

/** 32, 40 (`d-ci`, libre-d.css:20-21) y 52 (`b7-vac .d-ci`, p7-puesto.css:40); la inicial 14, 17 y 22 (`b7-in`, p7-puesto.css:30, 41). */
const TAMANOS = {
  sm: { caja: 'size-8', signo: 'size-4 text-sm' },
  md: { caja: 'size-10', signo: 'size-5 text-[1.0625rem]' },
  lg: { caja: 'size-[3.25rem]', signo: 'size-5 text-[1.375rem]' },
} as const;

/**
 * El círculo de un puesto: marfil con línea fina y, dentro, su ícono (los tres) o la primera letra de su nombre, en serif
 * (uno agregado, decisión 23; `inicialDe`, lectura 10). Decorativo: su nombre siempre va escrito al lado.
 */
export function IconoPuesto({ clave, nombre, tamano = 'md', className }: { clave: string; nombre: string; tamano?: 'sm' | 'md' | 'lg'; className?: string }) {
  const t = TAMANOS[tamano];
  return (
    <span
      aria-hidden
      data-puesto={clave}
      className={cn('grid shrink-0 place-items-center rounded-full bg-background text-ink shadow-[inset_0_0_0_1px_var(--line)]', t.caja, className)}
    >
      <SignoPuesto clave={clave} nombre={nombre} className={t.signo} />
    </span>
  );
}
