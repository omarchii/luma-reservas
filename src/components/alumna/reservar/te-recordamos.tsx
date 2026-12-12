'use client';

import { Bell } from 'lucide-react';
import { useState } from 'react';
import { AButton } from '@/components/alumna/button';
import { ET } from '@/components/alumna/et';
import { IconoApp } from '@/components/alumna/icono-app';
import { AModal, AModalDescription, AModalTitle } from '@/components/alumna/modal';
import { ASheet, ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
import type { Hecha } from '@/lib/alumna/hecha';
import { cn } from '@/lib/utils';
import { pedirPermisoDeAvisos } from './permiso-avisos';

/** El aviso de ejemplo, como sale en una Mac o en Windows (`.os-n`). */
function Ejemplo({ sistema, icono, texto }: { sistema: 'mac' | 'windows'; icono: string; texto: string }) {
  const mac = sistema === 'mac';
  return (
    <div
      className={cn(
        'flex w-full max-w-[360px] items-start gap-3 px-3.5 py-3 text-left text-[#1d1d1f]',
        mac
          ? 'rounded-[18px] bg-[rgb(246_246_246/0.94)] font-[-apple-system,BlinkMacSystemFont,"Helvetica_Neue",sans-serif] shadow-[0_8px_28px_rgb(0_0_0/0.18),0_0_0_0.5px_rgb(0_0_0/0.14)]'
          : 'rounded-[8px] bg-[#f3f3f3] font-["Segoe_UI",system-ui,sans-serif] shadow-[0_8px_24px_rgb(0_0_0/0.22),0_0_0_1px_rgb(0_0_0/0.08)]',
      )}
    >
      <IconoApp src={icono} className={mac ? 'size-9 rounded-[9px]' : 'size-8 rounded-[4px]'} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-[13px] leading-[1.35]">
        <b className="flex justify-between gap-3 font-semibold">
          LÜMA<i className="text-xs font-normal text-[rgb(0_0_0/0.5)] not-italic">{mac ? 'ahora' : 'reservas.lumapilates.mx'}</i>
        </b>
        {texto}
      </span>
    </div>
  );
}

type Props = { open: boolean; desktop: boolean; hecha: Hecha; /** La dirección del ícono elegido en Ajustes. */ icono: string; onDone: () => void };

/** «¿Te recordamos tu clase?» (`avisos` y `avisosPc`): hoja en celular, ventana de 520 px en computadora. */
export function TeRecordamos({ open, desktop, hecha, icono, onDone }: Props) {
  const [pidiendo, setPidiendo] = useState(false);
  const horas = `${hecha.recordatorioHoras} ${hecha.recordatorioHoras === 1 ? 'hora' : 'horas'}`;
  const lead = `Te avisamos ${horas} antes y si el estudio cambia o cancela tu clase. Nada de promociones.`;
  /** En celular, un solo renglón de apoyo (`e-hoj-rec-390` de la 4c). */
  const leadCel = `Te avisamos ${horas} antes y si algo cambia.`;
  const si = async () => {
    setPidiendo(true);
    await pedirPermisoDeAvisos();
    setPidiendo(false);
    onDone();
  };
  const botones = (
    <>
      <AButton block loading={pidiendo} onClick={si}>
        <Bell aria-hidden strokeWidth={1.6} />
        Sí, avísame
      </AButton>
      <AButton block variant="outline" onClick={onDone}>
        Ahora no
      </AButton>
    </>
  );
  if (desktop) {
    const mac = !/Windows/.test(navigator.userAgent);
    return (
      // La ✕ va en el renglón del título (`.hoja-c`): su centro queda donde el del círculo de 40 px del diseño.
      <AModal open={open} onClose={onDone} className="lg:w-[520px] lg:shadow-(--a-win)" closeClassName="top-[30px] right-[34px]">
        <div className="flex flex-col gap-4 px-9 pt-8 pb-7">
          <div className="flex flex-col gap-2 pr-14">
            <p className={ET}>En esta computadora</p>
            <AModalTitle className="font-heading text-[28px] leading-[1.1] tracking-normal">¿Te recordamos tu clase?</AModalTitle>
            <AModalDescription className="text-(--a-txt2)">{lead}</AModalDescription>
          </div>
          <div className="flex flex-col items-center gap-2.5 rounded-[16px] border border-ink/14 px-4 pt-3.5 pb-[18px]">
            <p className="text-sm text-(--a-txt2)">Así se ve en {mac ? 'tu Mac' : 'Windows'}</p>
            <Ejemplo sistema={mac ? 'mac' : 'windows'} icono={icono} texto={hecha.ejemplo} />
          </div>
          <div className="flex flex-col gap-2 pt-3">{botones}</div>
        </div>
      </AModal>
    );
  }
  return (
    <ASheet open={open} onClose={onDone}>
      {/* Sin ✕: «Ahora no» ya es la salida (D-67); se sigue bajando deslizando, con Esc o tocando fuera. */}
      <ASheetHeader
        compact
        sinCerrar
        step={<p className={ET}>Con la app en tu inicio</p>}
        title="¿Te recordamos tu clase?"
        lead={
          <>
            <span className="min-[600px]:hidden">{leadCel}</span>
            <span className="max-[600px]:hidden">{lead}</span>
          </>
        }
      />
      <div className="flex items-center gap-3 rounded-[24px] border border-transparent bg-(--a-card) p-4 shadow-(--a-card-shadow)">
        <IconoApp src={icono} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm leading-[21px] text-(--a-txt2)">
          <b className="flex justify-between gap-2 text-base leading-6 font-medium text-ink">
            LÜMA<i className="text-sm font-normal text-(--a-txt2) not-italic">ahora</i>
          </b>
          {hecha.ejemplo}
        </span>
      </div>
      <ASheetFooter className="items-stretch">{botones}</ASheetFooter>
    </ASheet>
  );
}
