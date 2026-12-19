import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { PageHead } from '@/components/kit/page-head';
import { Hueso } from '@/components/panel/forma';
import { CELDA, TITULO, TITULOS } from './tabla-clases';

/**
 * Cargando con la forma de lo que llega (bloque 14, E1; `p14eForma`, p14-e.js:16-30, y p14-e.css:3-8): donde va tabla
 * (42rem de contenedor o más, como la lista), la tarjeta de la tabla con sus títulos de verdad en un renglón y seis
 * renglones armados como los de verdad (el mismo relleno de celda y un círculo de 40 en bloque donde va el lápiz, sin alto
 * fijo: miden lo mismo que la tabla). Donde van tarjetas (celular de dos en dos, tableta a 600 de tres en tres), seis
 * tarjetas como las de verdad con tres huesos. Sin «Paquete nuevo» ni el pie hasta que llega.
 *
 * Los huesos de cada columna no pasan de lo que mide lo de verdad (248, 59, 52, 40, 66 y 40): a 1024 con el menú abierto
 * la tabla solo tiene 6 de sobra. En rem, para que crezcan con la letra como lo de verdad.
 */
const PRIMERA = [248, 92, 70, 196, 76, 74];
const TARJETA = ['54%', '38%', '46%', '62%', '42%', '50%'];
const rem = (px: number) => `${px / 16}rem`;

export default function CargandoPaquetes() {
  return (
    <AnchoPagina className="cargando-tarde flex flex-col gap-4 lg:gap-6">
      <PageHead eyebrow="Ajustes" eyebrowPhoneOnly title="Paquetes" />
      <div className="@container/paqs">
        {/* Tarjetas (b3-vit y b3-pq con p14e-hq): 12 entre ellas, alto mínimo 164, al centro, 10 entre los huesos. */}
        <div role="status" aria-busy="true" aria-label="Cargando" className="grid grid-cols-2 gap-3 @min-[30rem]/paqs:grid-cols-3 @min-[42rem]/paqs:hidden">
          {TARJETA.map((ancho, i) => (
            <div key={i} className="flex min-h-41 w-full flex-col items-center justify-center gap-2.5 rounded-card bg-surface px-2 py-[1.125rem] shadow-card">
              <Hueso alto={16} ancho={ancho} />
              <Hueso alto={28} ancho="46%" />
              <Hueso alto={12} ancho="72%" />
            </div>
          ))}
        </div>
        {/* La tabla (b3-tab con p14e-ht): la misma tarjeta y los mismos títulos que `Tabla`, sin partir. */}
        <div role="status" aria-busy="true" aria-label="Cargando" className="hidden rounded-card bg-surface p-5 py-4 shadow-card @min-[42rem]/paqs:block lg:p-6">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                {TITULOS.map((t) => (
                  <th key={t} scope="col" className={TITULO}>
                    {t}
                  </th>
                ))}
                <th scope="col" className="w-11 pr-0 pl-2" />
              </tr>
            </thead>
            <tbody>
              {PRIMERA.map((ancho, i) => (
                <tr key={i}>
                  <th scope="row" className="border-t border-line px-2 py-3 text-left font-normal">
                    <Hueso alto={16} ancho={rem(ancho)} />
                  </th>
                  <td className={CELDA}>
                    <Hueso alto={14} ancho={rem(59)} />
                  </td>
                  <td className={CELDA}>
                    <Hueso alto={14} ancho={rem(52)} />
                  </td>
                  <td className={CELDA}>
                    <Hueso alto={14} ancho={rem(40)} />
                  </td>
                  <td className={CELDA}>
                    <Hueso alto={20} ancho={rem(66)} />
                  </td>
                  <td className="w-11 border-t border-line py-3 pr-0 pl-2">
                    <Hueso alto={40} ancho={rem(40)} className="rounded-full" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AnchoPagina>
  );
}
