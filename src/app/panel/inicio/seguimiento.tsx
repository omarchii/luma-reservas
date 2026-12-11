import { hrefDeFiltro } from '@/lib/equipo/inicio/enlaces';
import { seguimientoDe, textoDe } from '@/lib/equipo/inicio/textos';
import { Marco } from './marco';
import { CuadroNumero } from './numeros';
import type { Vista } from './vistas';

/**
 * Para seguimiento (5.6): hasta tres números juntos, cada uno a Alumnas con su filtro puesto. Un grupo en 0 no sale y los
 * demás se reparten el ancho; sin ninguno, la sección no sale (`.d-nums.b4-3`, p4-linea.css:20-24, 41). Con la letra al
 * 200 % ya no caben juntos y van uno por renglón. El alto sale del texto: 84 con dos renglones, como el dibujo, y menos con
 * uno, para que no sobre aire abajo.
 */
export const VistaSeguimiento: Vista<'seguimiento'> = ({ datos: { cuentas, sinVenirDias } }) => {
  const grupos = cuentas && sinVenirDias !== null ? seguimientoDe(cuentas).map(({ clave, n }) => ({ clave, n, texto: textoDe(clave, n, sinVenirDias) })) : [];
  if (!grupos.length) return null;
  return (
    <Marco id="seguimiento" titulo="Para seguimiento" enTarjeta>
      <div className="@container">
        <ul className="grid gap-2 @min-[11rem]:grid-cols-[repeat(var(--n),minmax(0,1fr))]" style={{ '--n': grupos.length } as React.CSSProperties}>
          {grupos.map(({ clave, n, texto }) => (
            <li key={clave} className="flex min-w-0">
              <CuadroNumero
                href={hrefDeFiltro(clave)}
                valor={n}
                texto={texto}
                className="min-h-11 pt-2.5 pb-1.5"
                claseTexto="text-[0.8125rem] underline decoration-line-2 underline-offset-4 motion-safe:transition-[text-decoration-color] motion-safe:duration-150 lg:decoration-transparent lg:group-hover:decoration-line-2"
              />
            </li>
          ))}
        </ul>
      </div>
    </Marco>
  );
};
