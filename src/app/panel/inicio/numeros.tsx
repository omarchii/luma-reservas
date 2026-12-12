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
 * y se hunde; con el ratón encima, un gris apenas (libre-d.css:559-561). Mide 84 de alto, también con un renglón, como el dibujo
 * (p4-linea.css:21; con la letra «Más grande» crece con ella). El letrero no ensancha su columna (su caja no cuenta para el
 * ancho de la rejilla) y, donde su palabra más larga no cabe (un celular con la letra «Más grande»), achica su letra en vez de
 * salirse o cortarse: «paquetes» y «muestras», las más anchas, miden 4.1 veces su letra en Outfit en Windows, pero en Linux
 * (la CI) Chromium redondea cada letra a px enteros: «paquetes» llega a 4.56 según el tamaño (4.46 a 13 px). 21.5cqi deja
 * 4.65 letras, con aire en los dos; por eso en un celular de 320 su letra queda en 12.3 aunque sea la «normal». «muestras»
 * llega a 4.71 en Linux, pero solo entre 11 y 11.5 px, que su columna de «Para seguimiento» no alcanza. El número hace lo
 * mismo con el ancho de la rejilla: a 28 (35 con «Más grande») mientras quepan en un renglón «118 de 120» y dos números de
 * tres cifras (4.55 y 1.6 veces su letra en Windows, más los 16 entre columnas: 7.75 letras), y si no, cede lo justo. En Linux,
 * con cada cifra redondeada, esa fila pide hasta 12 px más: se apartan 14. Pasa en un celular angosto (a 320, 27 px).
 *
 * `pideAncho`: el de la columna ancha de «Cómo va el estudio» («lugares tomados hoy»). Su letrero sí cuenta para el ancho de
 * su columna, como en el dibujo (`minmax(max-content,1.25fr)`, p9-inicio.css:74): la columna mide lo que pide el letrero en un
 * renglón (120 a 13 px). Lo que pide no pasa de lo que deja a los otros dos cuadros 4.4 veces su letra para su palabra más
 * larga, más los 8 entre columnas (`100cqi - 8.15rem`, solo con las tres columnas; a 320 en Linux no les alcanza y su letra
 * cede un poco, arriba). El tope no puede ser menor: con «Más grande» a 390 deja 127, y «lugares tomados» pide 124 en Linux
 * y 120 en Windows para ir en dos renglones. Si no cabe en un renglón (la letra «Más grande», o un celular de 320), la
 * columna crece hasta ese tope y el letrero parte en dos de todos modos. `min-w-full` le
 * da todo el ancho de su columna aunque esta mida más por el número (no cuenta al pedir ancho). Su letra no achica: la columna
 * ancha mide 1.25 partes, nunca menos de 4.7 veces la letra del letrero, y «tomados» cabe.
 */
export function CuadroNumero({ href, valor, texto, pideAncho = false }: { href: string; valor: string | number; texto: string; pideAncho?: boolean }) {
  const letrero = 'leading-[1.35] text-muted-ink underline decoration-transparent underline-offset-4 motion-safe:transition-[text-decoration-color] motion-safe:duration-150 lg:group-hover:decoration-line-2';
  return (
    <Link
      href={href}
      className="group flex min-h-21 min-w-0 flex-1 flex-col items-center gap-0.5 rounded-[1rem] pt-2.5 pb-1.5 text-center outline-none hover:bg-ink/4 focus-visible:outline-2 focus-visible:outline-ink focus-visible:outline-solid active:bg-ink/11 active:shadow-[inset_0_2px_8px_rgb(0_0_0/0.14)] motion-safe:transition-[background-color,box-shadow] motion-safe:duration-150"
    >
      <b className="font-heading text-[min(1.75rem,calc((100cqi_-_1rem_-_14px)/7.75))] leading-[1.1] font-normal whitespace-nowrap">{valor}</b>{' '}
      {pideAncho ? (
        <span data-letrero="" className={`block min-w-full @min-[11rem]:max-w-[calc(100cqi_-_8.15rem)] text-[0.8125rem] ${letrero}`}>
          {texto}
        </span>
      ) : (
        <span className="@container/letrero w-full">
          <span data-letrero="" className={`block text-[min(0.8125rem,21.5cqi)] ${letrero}`}>
            {texto}
          </span>
        </span>
      )}
    </Link>
  );
}

/**
 * Cómo va el estudio (5.7): hasta tres números, cada uno con su permiso, y en 0 también salen. Sin el de dinero, los tres en un
 * renglón en todos los anchos, como «Para seguimiento», también con la letra «Más grande» en celular (los letreros achican su
 * letra si no caben; `CuadroNumero`): la primera columna, la de los lugares, es la ancha (1.25 partes contra 1 y 1, 8 entre
 * columnas), mide al menos lo que pide «lugares tomados hoy» en un renglón (`pideAncho`) y «22 de 30» no parte
 * (`.d-nums.p9-n3`, p9-inicio.css:74-75). En tableta cabe sin pedirla: tres iguales (:126). Con
 * dos o con uno se reparten el ancho; con la letra al 200 % ya no caben juntos y van uno por renglón. Un día sin clases dice
 * «0», no «0 de 0».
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
              ? '[--cols:minmax(max-content,1.25fr)_1fr_1fr] min-[600px]:max-lg:[--cols:repeat(3,minmax(0,1fr))]'
              : '[--cols:repeat(var(--n),minmax(0,1fr))]',
            '@min-[11rem]:grid-cols-(--cols)',
          )}
          style={tres ? undefined : ({ '--n': numeros.length } as React.CSSProperties)}
        >
          {numeros.map((n, i) => (
            <li key={n.texto} className="flex min-w-0">
              <CuadroNumero {...n} pideAncho={tres && i === 0} />
            </li>
          ))}
        </ul>
      </div>
    </Marco>
  );
};
