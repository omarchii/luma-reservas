import Link from 'next/link';
import type { ReactNode } from 'react';
import { AlumnasReporteVista, CabezaDeAlumnas } from '@/app/panel/reportes/alumnas/alumnas-reporte-vista';
import { CabezaDeClases, ClasesVista } from '@/app/panel/reportes/clases/clases-vista';
import { CabezaDePaquetes, PaquetesReporteVista } from '@/app/panel/reportes/paquetes/paquetes-reporte-vista';
import { HuesosDePortada, PortadaVista } from '@/app/panel/reportes/portada-vista';
import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { CabezaReporte } from '@/components/panel/reportes/cabeza';
import { CabezaCargando } from '@/components/panel/reportes/escoger-periodo';
import { EsperaDePeriodo, LoDelPeriodo } from '@/components/panel/reportes/espera';
import { HuesosDeReporte } from '@/components/panel/reportes/huesos';
import { puertaDelMuestrario } from '../datos';
import { CLASES, mesesDe } from './datos';
import { ALUMNAS } from './datos-alumnas';
import { PAQUETES } from './datos-paquetes';
import { PORTADA } from './datos-portada';
import { ComoEnSuLugar, NoCargo } from './muestra';

type Buscado = Record<string, string | string[] | undefined>;
/** Una parte de Reportes en el muestrario: su nombre, sus estados (los del dibujo) y cómo se pinta uno. */
type Parte = { nombre: string; /** Se abre desde el menú: sin «dónde estás». */ madre?: true; estados: string[]; pinta: (estado: string) => ReactNode };

function Clases({ estado }: { estado: string }) {
  if (estado === 'mal-clases' || estado === 's-falla') return <NoCargo titulo="Clases" />;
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
    <EsperaDePeriodo parte="clases" periodo={c.periodo} hoy={c.hoy} inicial={c.espera}>
      <AnchoPagina className="flex flex-col gap-6">
        <CabezaDeClases periodo={c.periodo} hoy={c.hoy} meses={mesesDe(c.hoy)} inicial={c.hoja} />
        <LoDelPeriodo>
          <ClasesVista reporte={c.reporte} periodo={c.periodo} hoy={c.hoy} abre={c.abre} />
        </LoDelPeriodo>
      </AnchoPagina>
    </EsperaDePeriodo>
  );
}

function Paquetes({ estado }: { estado: string }) {
  const p = PAQUETES[estado];
  return (
    <EsperaDePeriodo parte="paquetes" periodo={p.periodo} hoy={p.hoy} inicial={p.espera}>
      <AnchoPagina className="flex flex-col gap-6">
        <CabezaDePaquetes periodo={p.periodo} hoy={p.hoy} meses={mesesDe(p.hoy)} />
        <LoDelPeriodo>
          <PaquetesReporteVista reporte={p.reporte} periodo={p.periodo} hoy={p.hoy} />
        </LoDelPeriodo>
      </AnchoPagina>
    </EsperaDePeriodo>
  );
}

function Alumnas({ estado }: { estado: string }) {
  if (estado === 'mal-alumnas') return <NoCargo titulo="Alumnas" />;
  const a = ALUMNAS[estado] ?? ALUMNAS.alumnas;
  return (
    <AnchoPagina className="flex flex-col gap-6">
      <CabezaDeAlumnas hoy={a.hoy} />
      {estado === 'carga-alumnas' ? <HuesosDeReporte /> : <AlumnasReporteVista reporte={a.reporte} hoy={a.hoy} inicial={a.inicial} />}
    </AnchoPagina>
  );
}

function Portada({ estado }: { estado: string }) {
  if (estado === 'mal-portada') return <NoCargo titulo="Reportes" portada />;
  return (
    <AnchoPagina className="flex flex-col gap-6">
      <CabezaReporte titulo="Reportes" portada />
      {estado === 'carga-portada' ? <HuesosDePortada /> : <PortadaVista {...PORTADA[estado]} />}
    </AnchoPagina>
  );
}

/** Cada parte, con sus datos en su propio archivo. */
const PARTES: Record<string, Parte> = {
  portada: { nombre: 'Portada', madre: true, estados: [...Object.keys(PORTADA), 'carga-portada', 'mal-portada'], pinta: (estado) => <Portada estado={estado} /> },
  clases: { nombre: 'Clases', estados: [...Object.keys(CLASES), 'carga-clases', 'mal-clases', 's-falla'], pinta: (estado) => <Clases estado={estado} /> },
  alumnas: { nombre: 'Alumnas', estados: [...Object.keys(ALUMNAS), 'carga-alumnas', 'mal-alumnas'], pinta: (estado) => <Alumnas estado={estado} /> },
  paquetes: { nombre: 'Paquetes', estados: Object.keys(PAQUETES), pinta: (estado) => <Paquetes estado={estado} /> },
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
        {parte.madre ? null : <ComoEnSuLugar parte={parte.nombre} />}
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
