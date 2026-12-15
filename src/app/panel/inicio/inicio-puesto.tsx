'use client';

import { Globe, Lock } from 'lucide-react';
import { EYEBROW_CLASS } from '@/components/kit/page-head';
import { RenglonDato } from '@/components/kit/renglon-dato';
import { Hueso } from '@/components/panel/forma';
import { usePublish } from '@/components/publish/publish-provider';
import { LOS_PUBLICA, PIDESELO, TU_PANEL, avisaPorPublicar, cambiosPorPublicar, type DosEnPc } from '@/lib/panel/inicio-puesto';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { cn } from '@/lib/utils';

// Las clases enteras, para que Tailwind las lea. La caja es la tarjeta cuando va una sola; con dos, cada renglón es la suya.
const CAJA = 'grid rounded-card bg-surface px-5 py-2 shadow-card lg:px-6 lg:py-2.5';
const CAJA_DOS = {
  tab: 'min-[600px]:max-lg:gap-3 min-[600px]:max-lg:rounded-none min-[600px]:max-lg:bg-transparent min-[600px]:max-lg:p-0 min-[600px]:max-lg:shadow-none',
  siempre: 'lg:gap-6 lg:rounded-none lg:bg-transparent lg:p-0 lg:shadow-none',
  angosto: 'lg:@max-[43rem]:gap-6 lg:@max-[43rem]:rounded-none lg:@max-[43rem]:bg-transparent lg:@max-[43rem]:p-0 lg:@max-[43rem]:shadow-none',
  'muy-angosto': 'lg:@max-[51.75rem]:gap-6 lg:@max-[51.75rem]:rounded-none lg:@max-[51.75rem]:bg-transparent lg:@max-[51.75rem]:p-0 lg:@max-[51.75rem]:shadow-none',
};
const COLUMNAS_DOS = {
  tab: 'min-[600px]:max-lg:grid-cols-2',
  siempre: 'lg:grid-cols-2',
  angosto: 'lg:@max-[43rem]:grid-cols-2',
  'muy-angosto': 'lg:@max-[51.75rem]:grid-cols-2',
};
/**
 * Cada renglón mide su lugar (`RenglonDato` quita el ícono si no cabe) y, en dos tarjetas, es la suya, al centro por alto.
 * En tableta no mide el suyo: a 600 cada tarjeta deja 230 por dentro y el ícono se iría, pero el dibujo lo trae en todos
 * los anchos (`.pn .p13-tp>.d-tj{display:flex;align-items:center}`, p13-faltantes.css:61; ninguna regla quita `.d-ci`).
 * Con letra «Más grande» sí mide el suyo, como el kit en todo el panel: a 600 y 768 el ícono se va antes que partir el título en cinco renglones.
 */
const FILA = '@container min-[600px]:max-lg:[container-type:normal] min-[600px]:max-lg:[[data-letra=mas-grande]_&]:[container-type:inline-size] min-w-0 [&+&]:border-t';
const FILA_DOS = {
  tab: 'min-[600px]:max-lg:flex min-[600px]:max-lg:items-center min-[600px]:max-lg:rounded-card min-[600px]:max-lg:bg-surface min-[600px]:max-lg:px-5 min-[600px]:max-lg:py-2 min-[600px]:max-lg:shadow-card min-[600px]:max-lg:border-t-0!',
  siempre: 'lg:flex lg:items-center lg:rounded-card lg:bg-surface lg:px-6 lg:py-2.5 lg:shadow-card lg:border-t-0!',
  angosto: 'lg:@max-[43rem]:flex lg:@max-[43rem]:items-center lg:@max-[43rem]:rounded-card lg:@max-[43rem]:bg-surface lg:@max-[43rem]:px-6 lg:@max-[43rem]:py-2.5 lg:@max-[43rem]:shadow-card lg:@max-[43rem]:border-t-0!',
  'muy-angosto': 'lg:@max-[51.75rem]:flex lg:@max-[51.75rem]:items-center lg:@max-[51.75rem]:rounded-card lg:@max-[51.75rem]:bg-surface lg:@max-[51.75rem]:px-6 lg:@max-[51.75rem]:py-2.5 lg:@max-[51.75rem]:shadow-card lg:@max-[51.75rem]:border-t-0!',
};
/** Una sola tarjeta en tableta: al centro, con tope de 440 (`.p13-tab .p13-tp.uno`, p13-faltantes.css:63). */
const SOLA_TAB = 'min-[600px]:max-lg:w-[min(100%,27.5rem)] min-[600px]:max-lg:justify-self-center';

/** «Tu página»: una tarjeta con sus renglones o, donde toca, una tarjeta por renglón (`DosEnPc`). */
export function ListaDePuesto({ filas, dosEnPc, className, oculta }: { filas: React.ReactNode[]; dosEnPc: DosEnPc; className?: string; oculta?: boolean }) {
  const dos = filas.length > 1;
  return (
    <ul aria-hidden={oculta || undefined} className={cn(CAJA, CAJA_DOS.tab, CAJA_DOS[dosEnPc], dos && [COLUMNAS_DOS.tab, COLUMNAS_DOS[dosEnPc]], className)}>
      {filas.map((f, i) => (
        <li key={i} className={cn(FILA, FILA_DOS.tab, FILA_DOS[dosEnPc], !dos && SOLA_TAB)}>
          {f}
        </li>
      ))}
    </ul>
  );
}

/**
 * Los renglones de abajo del Inicio de un puesto sin clases ni alumnas (spec 5.3; `.d-tj.b3-tj`, p3-linea.css:41-42: 8 y 20
 * de aire, 10 y 24 en computadora): «Hay N cambios por publicar» (sin botón, solo a quien cambia la página sin publicarla y
 * mientras haya cambios: el mismo número que la tarjeta de 5.2, de `usePublish`) y «Tu panel enseña…», siempre. En celular y
 * tableta, el título «Tu página» encima solo con el primero (el antetítulo de `sec()`, libre-d.js:21, como el de `Marco`, al
 * centro en tableta); en computadora no lleva título a la vista.
 */
export function RenglonesDePuesto({ permisos, dosEnPc }: { permisos: PermissionKey[]; dosEnPc: DosEnPc }) {
  const { view } = usePublish();
  return <VistaRenglonesDePuesto cambios={avisaPorPublicar(new Set(permisos)) ? view.count : 0} dosEnPc={dosEnPc} />;
}

/** Los renglones con su número ya decidido. El muestrario la usa para enseñar «sin cambios» y «Hay 1». */
export function VistaRenglonesDePuesto({ cambios: n, dosEnPc }: { cambios: number; dosEnPc: DosEnPc }) {
  // Los renglones del kit (`.b3-r`, p3-linea.css:44-49): el círculo de 40 con su ícono de 20 y trazo 1.8.
  const filas = [
    ...(n > 0 ? [<RenglonDato key="cambios" icono={<Globe strokeWidth={1.8} />} titulo={cambiosPorPublicar(n)} apoyo={LOS_PUBLICA} />] : []),
    // Su título en renglones parejos, en todos los anchos (decisión del usuario, 2026-12-13, ELECCIONES-P13, A5).
    <RenglonDato key="panel" icono={<Lock strokeWidth={1.8} />} titulo={<span className="block text-balance">{TU_PANEL}</span>} apoyo={PIDESELO} />,
  ];
  // Sin cambios por publicar, «Tu panel enseña…» va solo y sin título propio (5.3).
  if (n === 0) return <ListaDePuesto filas={filas} dosEnPc={dosEnPc} />;
  return (
    <section aria-labelledby="ini-tu-pagina" className="flex min-w-0 flex-col gap-3">
      <h2 id="ini-tu-pagina" className={cn(EYEBROW_CLASS, 'mt-0.5 flex min-h-7 items-center min-[600px]:max-lg:justify-center lg:sr-only')}>
        Tu página
      </h2>
      <ListaDePuesto filas={filas} dosEnPc={dosEnPc} />
    </section>
  );
}

// ---------- Cargando (bloque 13, parte 14: `ini13` con `carga`, p13-faltantes.js:212-226; p13-faltantes.css:69-87) ----------

/** El saludo mientras carga: un hueso de 132 de alto (184 en computadora) y radio 24 (`.p13-hb`). */
export function HuesoDelSaludo() {
  return <Hueso alto={132} className="rounded-[1.5rem] lg:h-[11.5rem]!" />;
}

/**
 * «Hacer algo» mientras carga: el título (88 × 12 en un renglón de 28; en computadora, 96 × 16 en uno de 24, dentro de la
 * tarjeta) y un círculo de 64 con un hueso de 44 × 12 debajo por atajo, con el mismo reparto que los de verdad (`.p13-hc`).
 * En computadora, la misma rejilla que `LISTA_PUESTO` (hacer-algo.tsx): 16 y 12 y, si la tarjeta mide menos de 284 por
 * dentro (1024 con el menú abierto), 4 entre sí (`@container (max-width:283px){.pn.pc .p13-haz{gap:12px 4px}}`,
 * p13-faltantes.css:56-57), para que al cargar no brinque de renglón.
 */
export function HuesosDeHacerAlgo({ atajos }: { atajos: number }) {
  return (
    <div aria-hidden className="cargando-tarde flex min-w-0 flex-col gap-3 lg:gap-3.5 lg:rounded-card lg:bg-surface lg:p-6 lg:shadow-card">
      <div className="flex h-7 items-center min-[600px]:max-lg:justify-center lg:h-6">
        <Hueso alto={12} ancho="5.5rem" className="lg:h-4! lg:w-24!" />
      </div>
      <div className="@container">
        <div className="flex justify-around gap-2 min-[600px]:max-lg:justify-center min-[600px]:max-lg:gap-0 lg:flex-wrap lg:justify-start lg:gap-x-4 lg:gap-y-3 lg:@max-[284px]:gap-x-1">
          {Array.from({ length: atajos }, (_, i) => (
            <span key={i} className="flex min-w-[5.25rem] flex-col items-center gap-3 pb-1 min-[600px]:max-lg:w-[6.5rem] min-[600px]:max-lg:min-w-0">
              <Hueso alto={64} ancho="4rem" className="rounded-full" />
              <Hueso alto={12} ancho="2.75rem" />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * «Tu página» mientras carga: un solo renglón, la forma de lo más común (sin cambios por publicar; si los hay, llega uno más).
 * Círculo de 40 y dos huesos (62 % × 14 y 88 % × 12); 96 de alto donde el renglón de verdad parte en más líneas (celular y la
 * columna derecha de computadora), 64 en tableta y a todo lo ancho (`.p13-hf`).
 */
export function HuesosDeTuPagina({ dosEnPc, enColumna }: { dosEnPc: DosEnPc; enColumna: boolean }) {
  const fila = (
    <span className={cn('flex w-full items-center gap-3 py-2', enColumna ? 'min-h-24' : 'min-h-24 lg:min-h-16', 'min-[600px]:max-lg:min-h-16')}>
      <Hueso alto={40} ancho="2.5rem" className="flex-none rounded-full" />
      <span className="flex flex-1 flex-col gap-2">
        <Hueso alto={14} ancho="62%" />
        <Hueso alto={12} ancho="88%" />
      </span>
    </span>
  );
  return <ListaDePuesto filas={[fila]} dosEnPc={dosEnPc} className="pointer-events-none" oculta />;
}
