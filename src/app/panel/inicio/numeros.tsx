import Link from 'next/link';
import { studioDate } from '@/lib/booking/time';
import { hrefDeFiltro, hrefDelDia } from '@/lib/equipo/inicio/enlaces';
import { textoDe } from '@/lib/equipo/inicio/textos';
import { cn } from '@/lib/utils';
import { Marco } from './marco';
import type { Vista } from './vistas';

/**
 * El cuadro de un número que se toca, en «Para seguimiento» y en «Cómo va el estudio» (`.d-nums.b4-3 button`, libre-d.css:127-131,
 * 296; p4-linea.css:20-22, 41): el número en serif, que no parte («22 de 30»), y su letrero de 13 debajo, a 10 de arriba. El
 * letrero no lleva raya; en computadora sale al pasar el ratón (`--line-2`, a 4; p9-inicio.css:5, 8). Al presionarlo se pone gris
 * y se hunde; con el ratón encima, un gris apenas (libre-d.css:559-561). El alto sale del texto: 84 con dos renglones, como el
 * dibujo, y menos con uno, para que no sobre aire abajo.
 */
export function CuadroNumero({ href, valor, texto }: { href: string; valor: string | number; texto: string }) {
  return (
    <Link
      href={href}
      className="group flex min-h-11 min-w-0 flex-1 flex-col items-center gap-0.5 rounded-[1rem] pt-2.5 pb-1.5 text-center outline-none hover:bg-ink/4 focus-visible:outline-2 focus-visible:outline-ink focus-visible:outline-solid active:bg-ink/11 active:shadow-[inset_0_2px_8px_rgb(0_0_0/0.14)] motion-safe:transition-[background-color,box-shadow] motion-safe:duration-150"
    >
      <b className="font-heading text-[1.75rem] leading-[1.1] font-normal whitespace-nowrap">{valor}</b>{' '}
      <span className="max-w-full text-[0.8125rem] leading-[1.35] text-muted-ink underline decoration-transparent underline-offset-4 motion-safe:transition-[text-decoration-color] motion-safe:duration-150 lg:group-hover:decoration-line-2">
        {texto}
      </span>
    </Link>
  );
}

/**
 * Cómo va el estudio (5.7): hasta tres números, cada uno con su permiso, y en 0 también salen. Sin el de dinero, los tres en un
 * renglón en todos los anchos, como «Para seguimiento»: la primera columna, la de los lugares, es la ancha (1.25 partes contra 1 y
 * 1, 8 entre columnas) y «22 de 30» no parte (`.d-nums.p9-n3`, p9-inicio.css:70-71). En tableta cabe sin pedirla: tres iguales
 * (:125). Donde los tres no caben sin que un letrero se salga (un celular angosto con la letra «Más grande»: menos de 17rem,
 * que crece con la letra), el primero toma su renglón y los otros dos van abajo. Con dos o con uno se reparten el ancho; con la
 * letra al 200 % ya no caben juntos y van uno por renglón. Un día sin clases dice «0», no «0 de 0».
 */
export const VistaNumeros: Vista<'numeros'> = ({ datos: { lugares, cuentas, sinVenirDias }, ahora }) => {
  const numeros: { href: string; valor: string | number; texto: string }[] = [];
  if (lugares) numeros.push({ href: hrefDelDia(studioDate(ahora)), valor: lugares.cupo ? `${lugares.tomados} de ${lugares.cupo}` : 0, texto: 'lugares tomados hoy' });
  if (cuentas && sinVenirDias !== null) {
    for (const clave of ['vencen_pronto', 'nuevas'] as const) numeros.push({ href: hrefDeFiltro(clave), valor: cuentas[clave], texto: textoDe(clave, cuentas[clave], sinVenirDias) });
  }
  if (!numeros.length) return null;
  const tres = numeros.length === 3;
  return (
    <Marco id="numeros" titulo="Cómo va el estudio" enTarjeta>
      <div className="@container">
        <ul
          className={cn(
            'grid gap-2',
            tres
              ? '[--cols:minmax(max-content,1.25fr)_1fr_1fr] @min-[11rem]:grid-cols-2 @min-[17rem]:grid-cols-(--cols) min-[600px]:max-lg:[--cols:repeat(3,minmax(0,1fr))]'
              : '[--cols:repeat(var(--n),minmax(0,1fr))] @min-[11rem]:grid-cols-(--cols)',
          )}
          style={tres ? undefined : ({ '--n': numeros.length } as React.CSSProperties)}
        >
          {numeros.map((n) => (
            <li key={n.texto} className={cn('flex min-w-0', tres && '@min-[11rem]:first:col-span-2 @min-[17rem]:first:col-span-1')}>
              <CuadroNumero {...n} />
            </li>
          ))}
        </ul>
      </div>
    </Marco>
  );
};
