'use client';

import { useState } from 'react';
import { AvisoListo } from '@/components/alumna/aviso-listo';
import { CampanaPc } from '@/components/alumna/avisos/campana';
import { CabeceraCelular, H1 } from '@/components/alumna/cabecera';
import { Copo } from '@/components/alumna/copo';
import { CuentaMigas } from '@/components/alumna/cuenta/cabeza';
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
 * arriba, 24 px entre piezas (`.pc-main`), la campana sola en su renglón (`.pc-top`) y el copo en un círculo blanco de 64 px a la derecha del título (`.d2-cpt`).
 */
/** «Mis clases · Congelar» de computadora: la misma pieza de migas que las hijas de Cuenta (la liga de 14 en 500, `b-cong-1280`). */
const MIS_CLASES = { href: '/mis-clases', nombre: 'Mis clases' };

export function CongelarVista({ p, today, pausaDiasMax }: { p: PaqueteCongelable | null; today: string; pausaDiasMax: number }) {
  /** Recién mandada: «Solicitud enviada.» en lugar de «en revisión». */
  const [enviada, setEnviada] = useState(false);
  /** Recién retirada: el aviso de «listo». */
  const [retirada, setRetirada] = useState(0);
  /** «Pedir otras fechas» desde «No se pudo». */
  const [otra, setOtra] = useState(false);
  const estado = estadoCongelar(p, today);
  const conFormulario = !!p && (estado === 'pedir' || (estado === 'no' && otra));

  return (
    // `lg:flex-1`: llena el alto de la página, para que «No se pudo» quede al centro también a lo alto (B6).
    <div className="flex flex-col gap-4 lg:flex-1 lg:gap-6">
      <CabeceraCelular href="/mis-clases" label="Regresar a Mis clases" />
      {/* Computadora: la campana sola, arriba en la orilla derecha de la página y fuera de los 920 px (`.ln.pc .pc-top`
          de mas-comp2.css: `margin:-24px 0 -20px`), en el mismo lugar con el formulario y con los estados. */}
      <div className="-mt-6 -mb-5 hidden justify-end lg:flex">
        <CampanaPc />
      </div>
      {p && conFormulario ? (
        <>
          {/* B4 (3e): desde 1440 el título y el formulario van al centro (antes, a la izquierda en todo ancho). */}
          <div className="flex items-center justify-between gap-6 lg:max-w-[920px] min-[1440px]:mx-auto min-[1440px]:w-full">
            <div className="flex flex-col gap-2">
              <p className={cn(ET, 'hidden lg:block')}>
                <CuentaMigas et="Congelar" regresa={MIS_CLASES} />
              </p>
              <p className={cn(ET, 'lg:hidden')}>{paqueteLinea(p)}</p>
              <h1 className={cn(H1, '[&_em]:not-italic')}>
                Congela tu <em>paquete</em>
              </h1>
              <p className="hidden text-(--a-txt2) lg:block">{paqueteLinea(p)}</p>
            </div>
            {/* El copo solo, al final de los 920 px y centrado con el título (`.d2-cong .pc-tit` y `.d2-cpt`). */}
            <span aria-hidden className="hidden size-16 shrink-0 place-items-center rounded-full bg-(--a-card) shadow-(--a-card-shadow) lg:grid">
              <Copo className="size-[30px] text-(--a-copo)" strokeWidth={1.4} />
            </span>
          </div>
          {/* Al tocar un motivo o un día se cierra el aviso de «Retiraste tu solicitud…»: ya está pidiendo otra (revisión del
              2026-12-05, I1). */}
          <PausaForm p={p} today={today} pausaDiasMax={pausaDiasMax} onEnviando={setEnviada} onTocar={() => setRetirada(0)} />
        </>
      ) : (
        <>
          {/* Computadora: «Mis clases · Congelar». */}
          <p className={cn(ET, 'hidden lg:block')}>
            <CuentaMigas et="Congelar" regresa={MIS_CLASES} />
          </p>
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
      <AvisoListo aviso={retirada ? { texto: RETIRADA_TOAST, n: retirada } : null} onClose={() => setRetirada(0)} titulo="congelar" />
    </div>
  );
}
