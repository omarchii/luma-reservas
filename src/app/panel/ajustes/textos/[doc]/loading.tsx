'use client';

import { useParams } from 'next/navigation';
import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { EYEBROW_CLASS, PageHead } from '@/components/kit/page-head';
import { Hueso } from '@/components/panel/forma';
import { CrumbName } from '@/components/shell/breadcrumbs';
import { TITULO_DE_RUTA, esDocRuta } from '@/lib/panel/textos-ajuste';
import { cn } from '@/lib/utils';

const ANCHOS = ['34%', '58%', '62%', '40%', '54%', '66%', '48%', '44%'];

/**
 * Un texto mientras carga (bloque 14, parte D9: `p14dHuesos`, p14-d.js:116-124; p14-d.css:56-66). Lo que ya se sabe va
 * puesto: el nombre del texto, «Secciones» y «Texto». Huesos con la forma de lo que llega: ocho renglones de 50, cada uno
 * con un círculo de 14 y una raya de 14; con dos columnas, además el editor de lo que abre (sin título, como el dibujo):
 * la caja (76 en computadora, 100 en tableta) y el botón de 208 × 48. Más angosto, solo la lista. El Permiso de salud, solo
 * su editor (la caja, 124 en celular y 76 desde 600), de 720 como máximo. «Última actualización», 232 × 14, sin la barra de
 * computadora (en el Permiso de salud no: la página solo la trae tras un cambio de fondo, y casi siempre no la lleva).
 */
export default function CargandoDocumento() {
  const { doc } = useParams<{ doc: string }>();
  const ruta = esDocRuta(doc) ? doc : 'terminos';
  const titulo = TITULO_DE_RUTA[ruta];
  const salud = ruta === 'salud';
  const editor = (
    <section aria-hidden className="flex flex-col gap-3.5 rounded-card bg-surface p-5 shadow-card lg:p-6">
      <div className="flex flex-col gap-1.5">
        <span className="text-[0.8125rem] leading-snug font-medium text-ink">Texto</span>
        {salud ? (
          <>
            <Hueso alto={124} className="w-full rounded-[1rem] ventana:hidden" />
            <Hueso alto={76} className="hidden w-full rounded-[1rem] ventana:block" />
          </>
        ) : (
          <>
            <Hueso alto={100} className="w-full rounded-[1rem] lg:hidden" />
            <Hueso alto={76} className="hidden w-full rounded-[1rem] lg:block" />
          </>
        )}
      </div>
      <div className="flex justify-center">
        <Hueso alto={48} ancho="13rem" className="rounded-[1.5rem]" />
      </div>
    </section>
  );
  return (
    <AnchoPagina role="status" className="cargando-tarde flex flex-col gap-4 lg:gap-6">
      <span className="sr-only">Cargando…</span>
      <CrumbName name={titulo} />
      <div className="flex flex-col gap-4">
        <PageHead eyebrow="Textos legales" eyebrowPhoneOnly title={titulo} />
        {/* El Permiso de salud no lo lleva mientras su versión no sea de un día (permiso-salud.tsx): sin hueso, no brinca. */}
        {salud ? null : (
          <p aria-hidden className="-mt-2 flex min-h-5 items-center lg:hidden">
            <Hueso alto={14} ancho="14.5rem" />
          </p>
        )}
      </div>
      {salud ? (
        <div className="ventana:max-w-[45rem]">{editor}</div>
      ) : (
        <div className="@container/textos">
          <div className="flex flex-col gap-4 min-[45rem]:grid min-[45rem]:grid-cols-[16.25rem_minmax(0,1fr)] min-[45rem]:items-start lg:gap-5 lg:@min-[47.5rem]/textos:grid-cols-[18.75rem_minmax(0,1fr)]">
            <section aria-hidden className="rounded-card bg-surface px-5 py-2 shadow-card lg:px-6 lg:py-2.5">
              <h2 className={cn(EYEBROW_CLASS, 'hidden pt-3 pb-1 min-[45rem]:block')}>Secciones</h2>
              {ANCHOS.map((w, i) => (
                <div key={i} className={cn('flex min-h-[50px] items-center gap-3.5', i > 0 && 'border-t border-border')}>
                  <Hueso alto={14} ancho="0.875rem" className="flex-none rounded-full" />
                  <Hueso alto={14} ancho={w} className="flex-none" />
                </div>
              ))}
            </section>
            <div className="hidden min-[45rem]:block">{editor}</div>
          </div>
        </div>
      )}
    </AnchoPagina>
  );
}
