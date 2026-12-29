import Link from 'next/link';
import type { ReactNode } from 'react';
import { CabezaDeClases, ClasesVista } from '@/app/panel/reportes/clases/clases-vista';
import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { CabezaCargando } from '@/components/panel/reportes/escoger-periodo';
import { HuesosDeReporte } from '@/components/panel/reportes/huesos';
import { puertaDelMuestrario } from '../datos';
import { CLASES, mesesDe } from './datos';
import { ComoEnSuLugar, NoCargo } from './muestra';

type Buscado = Record<string, string | string[] | undefined>;
/** Una parte de Reportes en el muestrario: su nombre, sus estados (los del dibujo) y cómo se pinta uno. */
type Parte = { nombre: string; estados: string[]; pinta: (estado: string) => ReactNode };

function Clases({ estado }: { estado: string }) {
  if (estado === 'mal-clases') return <NoCargo titulo="Clases" />;
  if (estado === 'carga-clases') {
    return (
      <AnchoPagina className="flex flex-col gap-6">
        <CabezaCargando titulo="Clases" hoy={CLASES.clases.hoy} />
        <HuesosDeReporte />
      </AnchoPagina>
    );
  }
  const c = CLASES[estado];
  return (
    <AnchoPagina className="flex flex-col gap-6">
      <CabezaDeClases periodo={c.periodo} hoy={c.hoy} meses={mesesDe(c.hoy)} inicial={c.hoja} />
      <ClasesVista reporte={c.reporte} periodo={c.periodo} hoy={c.hoy} abre={c.abre} />
    </AnchoPagina>
  );
}

/** Otra parte (Alumnas, Paquetes, la portada) se agrega aquí, con sus datos en su propio archivo. */
const PARTES: Record<string, Parte> = {
  clases: { nombre: 'Clases', estados: [...Object.keys(CLASES), 'carga-clases', 'mal-clases'], pinta: (estado) => <Clases estado={estado} /> },
};

/** `?parte=clases&estado=p4-tres`: ese estado, con los números y el día del dibujo. Sin estado, la lista de todos. */
export default async function Page({ searchParams }: { searchParams: Promise<Buscado> }) {
  await puertaDelMuestrario();
  const sp = await searchParams;
  const parte = Object.entries(PARTES).find(([k]) => k === sp.parte)?.[1];
  const estado = parte?.estados.find((e) => e === sp.estado);
  if (parte && estado) {
    return (
      <>
        <ComoEnSuLugar parte={parte.nombre} />
        {parte.pinta(estado)}
      </>
    );
  }
  return (
    <AnchoPagina className="flex flex-col gap-6">
      <h1 className="text-[1.75rem]">Reportes</h1>
      {Object.entries(PARTES).map(([k, p]) => (
        <ul key={k} aria-label={p.nombre} className="flex flex-col gap-2">
          {p.estados.map((e) => (
            <li key={e}>
              <Link href={`/panel/muestrario/reportes?parte=${k}&estado=${e}`}>
                {p.nombre}: {e}
              </Link>
            </li>
          ))}
        </ul>
      ))}
    </AnchoPagina>
  );
}
