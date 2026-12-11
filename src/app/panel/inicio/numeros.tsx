import Link from 'next/link';
import { studioDate } from '@/lib/booking/time';
import { hrefDeFiltro, hrefDelDia } from '@/lib/equipo/inicio/enlaces';
import { textoDe } from '@/lib/equipo/inicio/textos';
import { cn } from '@/lib/utils';
import { Marco } from './marco';
import type { Vista } from './vistas';

/**
 * El cuadro de un número que se toca, también el de «Para seguimiento» (`.d-nums button`, libre-d.css:127-131, 296, 455):
 * el número en serif y su texto debajo. Al presionarlo se pone gris y se hunde; con el ratón encima, un gris apenas
 * (libre-d.css:559-561).
 */
export function CuadroNumero({ href, valor, texto, className, claseTexto }: { href: string; valor: string | number; texto: string; className?: string; claseTexto?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        'group flex min-h-21 min-w-0 flex-1 flex-col items-center gap-0.5 rounded-[1rem] text-center outline-none hover:bg-ink/4 focus-visible:outline-2 focus-visible:outline-ink focus-visible:outline-solid active:bg-ink/11 active:shadow-[inset_0_2px_8px_rgb(0_0_0/0.14)] motion-safe:transition-[background-color,box-shadow] motion-safe:duration-150',
        className,
      )}
    >
      <b className="font-heading text-[1.75rem] leading-[1.1] font-normal">{valor}</b>{' '}
      <span className={cn('max-w-full text-muted-ink', claseTexto, 'leading-[1.35]')}>{texto}</span>
    </Link>
  );
}

/**
 * Cómo va el estudio (5.7): hasta tres números, cada uno con su permiso, y en 0 también salen. El dibujo trae cuatro, de
 * dos en dos; sin el de dinero, el de los lugares (el más ancho) toma su renglón entero para no dejar un hueco, y a lo
 * ancho van los tres juntos. Un día sin clases dice «0», no «0 de 0».
 */
export const VistaNumeros: Vista<'numeros'> = ({ datos: { lugares, cuentas, sinVenirDias }, ahora }) => {
  const numeros: { href: string; valor: string | number; texto: string }[] = [];
  if (lugares) numeros.push({ href: hrefDelDia(studioDate(ahora)), valor: lugares.cupo ? `${lugares.tomados} de ${lugares.cupo}` : 0, texto: 'lugares tomados hoy' });
  if (cuentas && sinVenirDias !== null) {
    for (const clave of ['vencen_pronto', 'nuevas'] as const) numeros.push({ href: hrefDeFiltro(clave), valor: cuentas[clave], texto: textoDe(clave, cuentas[clave], sinVenirDias) });
  }
  if (!numeros.length) return null;
  return (
    <Marco id="numeros" titulo="Cómo va el estudio" enTarjeta>
      <div className="@container">
        <ul className={cn('grid gap-2', numeros.length > 1 && '@min-[11rem]:grid-cols-2', numeros.length === 3 && '@min-[30rem]:grid-cols-3')}>
          {numeros.map((n) => (
            <li key={n.texto} className={cn('flex min-w-0', numeros.length === 3 && '@min-[11rem]:first:col-span-2 @min-[30rem]:first:col-span-1')}>
              <CuadroNumero {...n} className="px-1.5 pt-4 pb-2.5" claseTexto="text-sm" />
            </li>
          ))}
        </ul>
      </div>
    </Marco>
  );
};
