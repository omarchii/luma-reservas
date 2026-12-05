'use client';

import { useState } from 'react';
import { AvisoListo } from '@/components/alumna/aviso-listo';
import { CampanaPc } from '@/components/alumna/avisos/campana';
import { CabeceraCelular, EtConLiga, H1 } from '@/components/alumna/cabecera';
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
export function CongelarVista({ p, today, pausaDiasMax }: { p: PaqueteCongelable | null; today: string; pausaDiasMax: number }) {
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
              <p className={cn(ET, 'lg:hidden')}>{paqueteLinea(p)}</p>
              <h1 className={cn(H1, '[&_em]:not-italic')}>
                Congela tu <em>paquete</em>
              </h1>
              <p className="hidden text-(--a-txt2) lg:block">{paqueteLinea(p)}</p>
            </div>
            {/* El copo y, al final, la campana (`ponCamp` del diseño): 24 px entre los dos y centrados con el título (`.d2-cong .pc-tit`). */}
            <div className="hidden shrink-0 items-center gap-6 lg:flex">
              <span aria-hidden className="grid size-16 shrink-0 place-items-center rounded-full bg-(--a-card) shadow-(--a-card-shadow)">
                <Copo className="size-[30px] text-(--a-copo)" strokeWidth={1.4} />
              </span>
              <CampanaPc />
            </div>
          </div>
          <PausaForm p={p} today={today} pausaDiasMax={pausaDiasMax} onEnviando={setEnviada} />
        </>
      ) : (
        <>
          {/* Computadora: «Mis clases · Congelar» y la campana al final del renglón. */}
          <div className="hidden lg:flex lg:items-center lg:justify-between lg:gap-4">
            <EtConLiga href="/mis-clases" liga="Mis clases">
              Congelar
            </EtConLiga>
            <CampanaPc />
          </div>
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
