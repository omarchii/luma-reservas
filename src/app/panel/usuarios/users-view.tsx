'use client';

import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useLayoutEffect, useState } from 'react';
import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { PageHead } from '@/components/kit/page-head';
import { Pista } from '@/components/kit/pista';
import { buttonVariants } from '@/components/ui/button';
import { agregarPersonaHref, leerPermisos, permisosHref, type LadoPermisos } from '@/lib/puestos/direccion';
import { cn } from '@/lib/utils';
import { FiltroPuesto } from './filtro-puesto';
import { LadoPersonas, Llega } from './lado-personas';
import { AccionesPuestos, TarjetasPuestos } from './lado-puestos';
import { llegarDeDetras, loDeDetras } from './lista-detras';
import { filasDe, filtroElegido, opcionesDelFiltro, personasTexto, TODAS, type FilaPersona, type PuestoEnPermisos } from './personas';

const LADOS: { value: LadoPermisos; label: string }[] = [
  { value: 'personas', label: 'Personas' },
  { value: 'puestos', label: 'Puestos' },
];

/**
 * Permisos (spec, sección 9; bloque 5 `permH`, bloque 7 `perm7`): «Quién entra al panel», sin buscador. Arriba, la pista
 * «Personas | Puestos» (D-49) y, en el mismo renglón en computadora, el filtro y «Agregar persona» (o, en «Puestos», el botón de
 * B2); en celular, la pista a todo lo ancho y debajo lo demás (p7-puesto.css:5-14). El lado y el filtro viven en la dirección
 * y se cambian con history.replaceState, sin pedir nada al servidor (como el horario de la alumna, `params.ts`): al regresar de
 * otra pantalla, Permisos vuelve como estaba (decisión 21). Entrar desde Ajustes o el buscador (`/panel/usuarios`) abre en
 * «Personas» y «Todas». `detras`: se pinta detrás de la cuenta de una persona, en celular, con ese filtro (la dirección ya es
 * la de la persona); ahí, y al regresar de ella, no vuelve a entrar con su efecto.
 */
export function VistaPermisos({ filas, puestos, detras }: { filas: FilaPersona[]; puestos: PuestoEnPermisos[]; detras?: string }) {
  const q = useSearchParams();
  const { lado, puesto } = leerPermisos(detras === undefined ? q : new URLSearchParams(detras));
  const [quieta] = useState(() => detras !== undefined || loDeDetras() !== null);
  useLayoutEffect(() => {
    if (detras === undefined) llegarDeDetras();
  }, [detras]);
  const opciones = opcionesDelFiltro(puestos, filas);
  const elegido = filtroElegido(puesto, opciones);
  // Al llegar, lo de abajo entra después del título y del renglón; al cambiar de lado o de filtro entra solo, sin esperar.
  const [cambio, setCambio] = useState(false);
  const ir = (l: LadoPermisos, valor: string) => {
    if (l === lado && valor === elegido.valor) return;
    setCambio(true);
    window.history.replaceState(null, '', permisosHref({ lado: l, puesto: valor === TODAS ? null : valor }));
  };
  const n = filas.length;
  return (
    <AnchoPagina className="flex flex-col gap-6">
      {/* La frase va solo en computadora (p5-v2.js:207; p5-linea.css:271): en celular se quita (D-54). */}
      <PageHead
        className={quieta ? undefined : 'rise'}
        eyebrow="Ajustes"
        eyebrowPhoneOnly
        title="Quién entra al panel"
        descriptionDesktopOnly
        description={n === 1 ? '1 persona del equipo y lo que puede hacer.' : `${n} personas del equipo y lo que puede hacer cada una.`}
      />
      {/* El renglón y lo de abajo, a 16 en celular y 24 en computadora (p7 medido); el título, a lo suyo. */}
      <div className="flex flex-col gap-4 lg:gap-6">
        {/* Con z-10: lo de abajo también entra con `.rise` (cada uno, su propia capa) y taparía el menú del filtro. */}
        <Llega i={1} quieta={quieta} className="@container/arriba relative z-10">
          {/* Según lo que mide el renglón, no la pantalla: todo junto desde 640; a 1024 con la letra más grande, como en celular (la
              pista a todo lo ancho y abajo lo demás). Ahí, si el filtro y «Agregar persona» no caben juntos, ella baja a su
              renglón y lo llena (filtro-puesto.tsx dice cómo). */}
          <div className="flex flex-col gap-3.5 @min-[40rem]/arriba:flex-row @min-[40rem]/arriba:items-center">
            <Pista
              label="Qué ver"
              options={LADOS}
              value={lado}
              onChange={(l) => ir(l, elegido.valor)}
              // Las dos miden igual (116 o más en el renglón, p7-puesto.css:13): sin el aire de más que la pista reserva con `after`.
              className="lg:w-full lg:after:content-none [&>button]:flex-[1_1_0] @min-[40rem]/arriba:w-auto @min-[40rem]/arriba:flex-none @min-[40rem]/arriba:[container-type:normal] @min-[40rem]/arriba:[&>button]:min-w-[7.25rem]"
            />
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2.5 @min-[40rem]/arriba:flex-1 @min-[40rem]/arriba:flex-nowrap">
              {lado === 'personas' ? (
                <>
                  <FiltroPuesto opciones={opciones} elegido={elegido} alElegir={(v) => ir('personas', v)} />
                  <Link href={agregarPersonaHref()} className={cn(buttonVariants({ size: 'sm' }), 'grow px-4 @min-[40rem]/arriba:grow-0 lg:px-5')}>
                    <Plus aria-hidden />
                    Agregar persona
                  </Link>
                </>
              ) : (
                <AccionesPuestos cuantos={puestos.length} />
              )}
            </div>
          </div>
        </Llega>
        {/* Para el lector: cuántas quedaron al filtrar. */}
        <p role="status" className="sr-only">
          {lado === 'personas' && elegido.valor !== TODAS ? `${elegido.etiqueta}: ${personasTexto(elegido.cuantas)}` : ''}
        </p>
        {lado === 'personas' ? (
          <LadoPersonas key={elegido.valor} i={cambio ? 0 : 2} quieta={quieta && !cambio} filas={filasDe(filas, elegido.valor)} elegido={elegido} conAgregados={puestos.length > 3} />
        ) : (
          <TarjetasPuestos i={cambio ? 0 : 2} puestos={puestos} filas={filas} />
        )}
      </div>
    </AnchoPagina>
  );
}
