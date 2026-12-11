'use client';

import { useState } from 'react';
import { Avatar } from '@/components/kit/avatar';
import type { Celebrar } from '@/lib/equipo/inicio/celebrar';
import { cuandoViene, senaEscrita } from './celebrar-textos';
import { HojaCelebrar, ICONO_SENA, destinosDeHoja, type DestinosDeHoja } from './hoja-celebrar';
import { Marco } from './marco';
import { seConfunde } from './nombres';
import type { PropsVista } from './vistas';

/**
 * «Para celebrar hoy» (spec 5.4; `.b4-cas`, p4-linea.css:3-17 y p9-inicio.css:60-62, 86-114): un círculo por alumna, con su
 * seña, y al tocarla se abre lo suyo. En celular se desliza de lado; en tableta va al centro si caben (si no, empieza en el
 * margen y se desliza); en computadora llena el ancho de su tarjeta (vuelta 4, círculos chicos: cinco por renglón si la
 * tarjeta da para eso) y baja de renglón. Sin nadie, la sección no sale.
 */
export function VistaCelebrar({ datos, quien, permisos, destinos = destinosDeHoja(permisos) }: PropsVista<'celebrar'> & { /** Solo el muestrario: con las pantallas que aún no existen. */ destinos?: DestinosDeHoja }) {
  // La que se tocó se queda al cerrar: la hoja la sigue pintando mientras baja.
  const [tocada, setTocada] = useState<Celebrar | null>(null);
  const [abierta, setAbierta] = useState(false);
  if (datos.length === 0) return null;
  return (
    <Marco id="celebrar" titulo="Para celebrar hoy" cuenta={datos.length}>
      {/* `data-desliza`: el gesto de regresar no empieza aquí (use-regresar-deslizando.ts). El aire de arriba y de abajo (2 y 4 en
          el dibujo) va más grande, con margen negativo: lo que se desliza corta, y la sombra no cabía. Sin espacio entre alumnas:
          el aire lo da el relleno de cada una (p9-inicio.css:87). En tableta, al centro si caben (`safe`: si no, desde el margen;
          p9-inicio.css:114). En computadora es la medida de sus partes (`@container/celebra`): 18 bajo el título, 16 entre
          renglones, y el renglón que no se llena va al centro (p9-inicio.css:94). */}
      <ul
        data-desliza=""
        className="relative -mx-6 -mt-4 -mb-3 flex overflow-x-auto overscroll-x-contain px-5 [scrollbar-width:none] pt-4.5 pb-4 min-[600px]:max-lg:justify-center-safe lg:@container/celebra lg:mx-0 lg:mt-0.5 lg:mb-0 lg:flex-wrap lg:justify-center lg:gap-y-4 lg:overflow-visible lg:p-0 [&::-webkit-scrollbar]:hidden"
      >
        {datos.map((x) => (
          <Una
            key={x.alumna.id}
            x={x}
            conApellido={seConfunde(x.alumna, datos.map((y) => y.alumna))}
            alTocar={() => {
              setTocada(x);
              setAbierta(true);
            }}
          />
        ))}
      </ul>
      {/* Siempre montada: si naciera abierta, la primera vez aparecería de golpe. */}
      <HojaCelebrar open={abierta} onOpenChange={setAbierta} x={tocada ?? datos[0]} quien={quien} permisos={permisos} destinos={destinos} />
    </Marco>
  );
}

/**
 * Una alumna (`.b4-ca`): el círculo con su foto o su inicial, la seña abajo a la derecha, quién, su seña escrita y cuándo.
 * En celular y tableta, 104 por alumna con 6 de relleno a cada lado: quedan 92 para el texto, que caben «Primera clase» con la
 * letra 6 % más ancha de Linux, y entre dos señas seguidas quedan 12 (p9-inicio.css:86-88). Todo en rem: con «Más grande»
 * crece con la letra. La seña y la hora no parten; el nombre largo parte en dos renglones y, si no cabe, se corta al
 * segundo (p9-inicio.css:61).
 *
 * En computadora (círculos chicos, p9-inicio.css:94-104) cada alumna ocupa una fracción igual del renglón (`--pr`): cinco si
 * la tarjeta mide 500 o más, cuatro de 400 a 499, tres de 300 a 399 y dos con menos (cada parte necesita 100: 92 para el texto
 * y 4 de relleno a cada lado). El círculo mide la mitad de su parte, entre 48 y 64 (`--av`); su letra, 35 % del círculo; la
 * seña, 38 % (entre 24 y 34), 4 hacia afuera.
 */
function Una({ x, conApellido, alTocar }: { x: Celebrar; conApellido: boolean; alTocar: () => void }) {
  const Icono = ICONO_SENA[x.sena];
  const quien = conApellido ? `${x.alumna.name} ${x.alumna.lastName}` : x.alumna.name;
  const sena = senaEscrita(x);
  const cuando = cuandoViene(x);
  return (
    // Con el teclado, la que toma el foco se centra: el navegador la dejaba a medias en la tira.
    <li
      className="w-26 shrink-0 lg:w-[calc(100%/var(--pr))] lg:[--av:clamp(3rem,calc(50cqw/var(--pr)),4rem)] lg:[--pr:2] lg:@min-[18.75rem]/celebra:[--pr:3] lg:@min-[25rem]/celebra:[--pr:4] lg:@min-[31.25rem]/celebra:[--pr:5]"
      onFocus={(e) => e.target.matches(':focus-visible') && e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center' })}>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`${quien}, ${sena}, ${cuando}`}
        onClick={alTocar}
        className="group flex min-h-[7.375rem] w-full flex-col items-center gap-px rounded-[1rem] px-1.5 py-1 text-center outline-none focus-visible:outline-2 focus-visible:outline-ink focus-visible:outline-solid lg:min-h-0 lg:px-1"
      >
        <span className="relative mb-[0.4375rem] lg:mb-[0.5625rem] motion-safe:transition-[scale] motion-safe:duration-[160ms] motion-safe:ease-ui motion-safe:group-active:scale-[.92]">
          <Avatar
            name={x.alumna.name}
            src={x.alumna.image}
            className="size-15 bg-surface text-[1.3125rem] font-medium shadow-card transition-colors duration-200 group-active:bg-arena motion-reduce:transition-none lg:size-(--av) lg:bg-background lg:text-[length:calc(var(--av)*.35)] lg:shadow-[inset_0_0_0_1px_var(--line)] lg:group-hover:bg-arena"
          />
          <span
            aria-hidden
            className="absolute -right-[5px] -bottom-[5px] grid size-[1.6875rem] place-items-center rounded-full bg-background text-em shadow-[inset_0_0_0_1px_var(--line)] lg:-right-1 lg:-bottom-1 lg:size-[clamp(1.5rem,calc(var(--av)*.38),2.125rem)] lg:bg-surface"
          >
            <Icono className="size-[0.9375rem] lg:size-[56%]" strokeWidth={1.8} />
          </span>
        </span>
        <span className="line-clamp-2 max-w-full text-[0.875rem] leading-[1.3] font-medium text-balance wrap-anywhere transition-colors duration-200 motion-reduce:transition-none lg:group-hover:text-em">
          {quien}
        </span>
        <span className="text-[0.78125rem] leading-[1.35] whitespace-nowrap text-muted-ink">{sena}</span>
        <span className="text-[0.78125rem] leading-[1.35] whitespace-nowrap text-muted-ink">{cuando}</span>
      </button>
    </li>
  );
}
