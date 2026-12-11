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
 * «Para celebrar hoy» (spec 5.4; `.b4-cas`, p4-linea.css:3-17): un círculo por alumna, con su seña, y al tocarla se abre lo
 * suyo. En celular se desliza de lado; en computadora baja de renglón. Sin nadie, la sección no sale.
 */
export function VistaCelebrar({ datos, quien, permisos, destinos = destinosDeHoja(permisos) }: PropsVista<'celebrar'> & { /** Solo el muestrario: con las pantallas que aún no existen. */ destinos?: DestinosDeHoja }) {
  // La que se tocó se queda al cerrar: la hoja la sigue pintando mientras baja.
  const [tocada, setTocada] = useState<Celebrar | null>(null);
  const [abierta, setAbierta] = useState(false);
  if (datos.length === 0) return null;
  return (
    <Marco id="celebrar" titulo="Para celebrar hoy" cuenta={datos.length}>
      {/* `data-desliza`: el gesto de regresar no empieza aquí (use-regresar-deslizando.ts). El aire de arriba y de abajo (2 y 4 en
          el dibujo) va más grande, con margen negativo: lo que se desliza corta, y la sombra no cabía. */}
      <ul
        data-desliza=""
        className="relative -mx-6 -mt-4 -mb-3 flex gap-1 overflow-x-auto overscroll-x-contain px-5 [scrollbar-width:none] pt-4.5 pb-4 lg:mx-0 lg:mt-0 lg:-mb-1 lg:flex-wrap lg:gap-x-2.5 lg:gap-y-2 lg:overflow-visible lg:p-0 [&::-webkit-scrollbar]:hidden"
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

/** Una alumna (`.b4-ca`): el círculo de 60 con su foto o su inicial, la seña abajo a la derecha, quién, su seña escrita y
 * cuándo. Un nombre largo baja de renglón; los 2 de cada lado son para que dos seguidas no se lean como una línea. */
function Una({ x, conApellido, alTocar }: { x: Celebrar; conApellido: boolean; alTocar: () => void }) {
  const Icono = ICONO_SENA[x.sena];
  const quien = conApellido ? `${x.alumna.name} ${x.alumna.lastName}` : x.alumna.name;
  const sena = senaEscrita(x);
  const cuando = cuandoViene(x);
  return (
    // Con el teclado, la que toma el foco se centra: el navegador la dejaba a medias en la tira.
    <li className="w-21 shrink-0 lg:w-24" onFocus={(e) => e.target.matches(':focus-visible') && e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center' })}>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`${quien}, ${sena}, ${cuando}`}
        onClick={alTocar}
        className="group flex min-h-[7.375rem] w-full flex-col items-center gap-px rounded-[1rem] px-0.5 py-1 text-center outline-none focus-visible:outline-2 focus-visible:outline-ink focus-visible:outline-solid"
      >
        <span className="relative mb-[0.4375rem] motion-safe:transition-[scale] motion-safe:duration-[160ms] motion-safe:ease-ui motion-safe:group-active:scale-[.92]">
          <Avatar
            name={x.alumna.name}
            src={x.alumna.image}
            className="size-15 bg-surface text-[1.3125rem] font-medium shadow-card transition-colors duration-200 group-active:bg-arena motion-reduce:transition-none lg:bg-background lg:shadow-[inset_0_0_0_1px_var(--line)] lg:group-hover:bg-arena"
          />
          <span aria-hidden className="absolute -right-[5px] -bottom-[5px] grid size-[1.6875rem] place-items-center rounded-full bg-background text-em shadow-[inset_0_0_0_1px_var(--line)] lg:bg-surface">
            <Icono className="size-[0.9375rem]" strokeWidth={1.8} />
          </span>
        </span>
        <span className="max-w-full text-[0.875rem] leading-[1.3] font-medium text-balance wrap-anywhere transition-colors duration-200 motion-reduce:transition-none lg:group-hover:text-em">
          {quien}
        </span>
        <span className="text-[0.78125rem] leading-[1.35] text-muted-ink">{sena}</span>
        <span className="text-[0.78125rem] leading-[1.35] text-muted-ink">{cuando}</span>
      </button>
    </li>
  );
}
