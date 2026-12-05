'use client';

import { Check, Ellipsis, EllipsisVertical, Share, SquarePlus, type LucideIcon } from 'lucide-react';
import { useSyncExternalStore, type ReactNode } from 'react';
import { AButton } from '@/components/alumna/button';
import { ADesplegable } from '@/components/alumna/desplegable';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import { INSTALL_STEPS, NO_APARECE, installDevice, installLead, type InstallDevice } from '@/lib/alumna/instalar';

/** El ícono de cada paso, en el orden de INSTALL_STEPS (src/lib/alumna/instalar.ts). */
const ICONOS: Record<InstallDevice, LucideIcon[]> = {
  iphone: [Ellipsis, Share, SquarePlus, Check],
  android: [EllipsisVertical, SquarePlus, Check],
};

/** Un paso ya listo para pintarse. */
export type Paso = { que: ReactNode; donde: string; icon: LucideIcon };

/** Los pasos de un aparato, con lo que toca en negritas. */
export function pasosDe(device: InstallDevice): Paso[] {
  return INSTALL_STEPS[device].map((p, i) => ({
    que: (
      <>
        {p.verbo} <b className="font-medium">{p.que}</b>
      </>
    ),
    donde: p.donde,
    icon: ICONOS[device][i],
  }));
}

/** ¿Ya la abrió desde su inicio? (`display-mode: standalone`, o `navigator.standalone` en iPhone.) Solo en el navegador. */
export const estaInstalada = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** El aparato donde se puede instalar, o null (en el servidor, antes de hidratar, ya instalada o en computadora). */
export function useInstallDevice(): InstallDevice | null {
  return useSyncExternalStore(
    () => () => {},
    () => installDevice(navigator.userAgent, estaInstalada()),
    () => null,
  );
}

/** Pasos numerados (`.pasos` de linea.css). Los usan la hoja y `/instalar`. */
export function PasosLista({ pasos }: { pasos: Paso[] }) {
  return (
    <ol className="flex flex-col">
      {pasos.map((p, i) => (
        <li key={i} className="flex items-center gap-3.5 py-3 not-first:border-t not-first:border-(--a-hair)">
          <i aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-ink text-sm font-medium text-background not-italic">
            {i + 1}
          </i>
          <span className="flex min-w-0 flex-1 flex-col">
            <span>{p.que}</span>
            <span className="text-sm text-(--a-txt2)">{p.donde}</span>
          </span>
          <p.icon aria-hidden className="size-5 shrink-0 text-(--a-txt2)" strokeWidth={1.6} />
        </li>
      ))}
    </ol>
  );
}

/** «¿No te aparece «Agregar a pantalla de inicio»?», que se abre. Solo iPhone. */
export function NoAparece() {
  return (
    <ADesplegable id="no-aparece" pregunta={NO_APARECE.pregunta} className="flex flex-col gap-1">
      <b className="font-medium">{NO_APARECE.titulo}</b>
      <p className="text-sm text-(--a-txt2)">{NO_APARECE.texto}</p>
    </ADesplegable>
  );
}

/** Los pasos para poner LÜMA en el inicio (`instalar` de WAqhy…, paso 11), con «¿No te aparece…?» en iPhone. */
export function InstallSteps({ device }: { device: InstallDevice }) {
  return (
    <>
      <PasosLista pasos={pasosDe(device)} />
      {device === 'iphone' ? <NoAparece /> : null}
    </>
  );
}

/** La hoja «Pon LÜMA en tu inicio.» */
export function PonLumaSheet({ open, device, onClose }: { open: boolean; device: InstallDevice; onClose: () => void }) {
  return (
    <ASheet open={open} onClose={onClose}>
      <ASheetHeader compact title="Pon LÜMA en tu inicio." lead={installLead(device)} />
      <InstallSteps device={device} />
      <AButton block onClick={onClose}>
        Entendido
      </AButton>
    </ASheet>
  );
}
