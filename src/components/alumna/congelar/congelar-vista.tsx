'use client';

import { useState } from 'react';
import { AvisoListo } from '@/components/alumna/aviso-listo';
import { CabeceraCelular, EtConLiga, H1 } from '@/components/alumna/camino/camino-vista';
import { Copo } from '@/components/alumna/copo';
import { ET } from '@/components/alumna/et';
import { estadoCongelar, paqueteLinea } from '@/lib/alumna/calendario-pausa';
import type { PaqueteCongelable } from '@/lib/alumna/congelar';
import { RETIRADA_TOAST } from '@/lib/alumna/mis-clases-textos';
import { cn } from '@/lib/utils';
import { PausaEstado } from './pausa-estado';
import { PausaForm } from './pausa-form';

/*
 * Congela tu paquete (`PINTA.cong`, una sola página): el formulario o el estado de su pausa. En celular, la cabecera
 * con el círculo para regresar y 16 px entre piezas (`.pag`); en computadora, sin columna, «Mis clases · Congelar»
 * arriba, 24 px entre piezas (`.pc-main`) y el copo en un círculo blanco de 64 px a la derecha del título (`.d2-cpt`).
 */
export function CongelarVista({ p, quedan, today, pausaDiasMax }: { p: PaqueteCongelable | null; quedan: number; today: string; pausaDiasMax: number }) {
  /** Recién mandada: «Solicitud enviada.» en lugar de «en revisión». */
  const [enviada, setEnviada] = useState(false);
  /** Recién retirada: el aviso de «listo» (abajo). */
  const [retirada, setRetirada] = useState(0);
  /** «Pedir otras fechas» desde «No se pudo». */
  const [otra, setOtra] = useState(false);
  const estado = estadoCongelar(p, today);
  const conFormulario = !!p && (estado === 'pedir' || (estado === 'no' && otra));

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      <CabeceraCelular href="/mis-clases" label="Regresar a Mis clases" />
      {p && conFormulario ? (
        <>
          <div className="flex items-center justify-between gap-6 lg:max-w-[920px]">
            <div className="flex flex-col gap-2">
              <EtConLiga href="/mis-clases" liga="Mis clases" className="hidden lg:block">
                Congelar
              </EtConLiga>
              <p className={cn(ET, 'lg:hidden')}>{paqueteLinea(p, quedan)}</p>
              <h1 className={cn(H1, '[&_em]:not-italic')}>
                Congela tu <em>paquete</em>
              </h1>
              <p className="hidden text-(--a-txt2) lg:block">{paqueteLinea(p, quedan)}</p>
            </div>
            <span aria-hidden className="hidden size-16 shrink-0 place-items-center rounded-full bg-(--a-card) shadow-(--a-card-shadow) lg:grid">
              <Copo className="size-[30px] text-(--a-copo)" strokeWidth={1.4} />
            </span>
          </div>
          <PausaForm p={p} today={today} pausaDiasMax={pausaDiasMax} onEnviando={setEnviada} />
        </>
      ) : (
        <>
          <EtConLiga href="/mis-clases" liga="Mis clases" className="hidden lg:block">
            Congelar
          </EtConLiga>
          <PausaEstado
            estado={estado === 'revision' && enviada ? 'enviada' : (estado as Exclude<typeof estado, 'pedir'>)}
            p={p}
            today={today}
            onPedirOtra={() => setOtra(true)}
            onRetirada={() => {
              setEnviada(false);
              setRetirada((n) => n + 1);
            }}
          />
        </>
      )}
      <AvisoListo aviso={retirada ? { texto: RETIRADA_TOAST, arriba: false, n: retirada } : null} onClose={() => setRetirada(0)} />
    </div>
  );
}
