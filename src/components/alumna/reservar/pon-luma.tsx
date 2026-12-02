'use client';

import { Check, ChevronDown, Ellipsis, EllipsisVertical, Share, SquarePlus, type LucideIcon } from 'lucide-react';
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { AButton } from '@/components/alumna/button';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import { installDevice, type InstallDevice } from '@/lib/alumna/instalar';
import { cn } from '@/lib/utils';

const PASOS: Record<InstallDevice, [ReactNode, string, LucideIcon][]> = {
  iphone: [
    [<>Toca <b className="font-medium">•••</b></>, 'Abajo, junto a la dirección', Ellipsis],
    [<>Elige <b className="font-medium">Compartir</b></>, 'Se abre una lista', Share],
    [<>Toca <b className="font-medium">Agregar a inicio</b></>, 'Baja un poco en la lista', SquarePlus],
    [<>Toca <b className="font-medium">Agregar</b></>, 'Arriba, a la derecha', Check],
  ],
  android: [
    [<>Toca <b className="font-medium">los tres puntos</b></>, 'Arriba, a la derecha', EllipsisVertical],
    [<>Elige <b className="font-medium">Agregar a pantalla principal</b></>, 'En algunos teléfonos dice «Instalar app»', SquarePlus],
    [<>Toca <b className="font-medium">Instalar</b></>, 'Queda junto a tus otras apps', Check],
  ],
};

const instalada = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** El aparato donde se puede instalar, o null (en el servidor, antes de hidratar, ya instalada o en computadora). */
export function useInstallDevice(): InstallDevice | null {
  return useSyncExternalStore(
    () => () => {},
    () => installDevice(navigator.userAgent, instalada()),
    () => null,
  );
}

/**
 * Los pasos para poner LÜMA en el inicio (`instalar` de WAqhy…, paso 11), con «¿No te aparece…?» en iPhone.
 * **El 2f** los usa en `/cuenta/instalar`.
 */
export function InstallSteps({ device }: { device: InstallDevice }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <ol className="flex flex-col">
        {PASOS[device].map(([que, donde, Icon], i) => (
          <li key={i} className="flex items-center gap-3.5 py-3 not-first:border-t not-first:border-(--a-hair)">
            <i aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-ink text-sm font-medium text-background not-italic">
              {i + 1}
            </i>
            <span className="flex min-w-0 flex-1 flex-col">
              <span>{que}</span>
              <span className="text-sm text-(--a-txt2)">{donde}</span>
            </span>
            <Icon aria-hidden className="size-5 shrink-0 text-(--a-txt2)" strokeWidth={1.6} />
          </li>
        ))}
      </ol>
      {device === 'iphone' ? (
        <div className="rounded-[16px] bg-(--a-card)">
          <button type="button" aria-expanded={abierto} aria-controls="no-aparece" onClick={() => setAbierto((v) => !v)} className="flex w-full items-center justify-between gap-4 rounded-[16px] px-6 py-5 text-left font-medium outline-none focus-visible:ring-2 focus-visible:ring-ink">
            <span>¿No te aparece «Agregar a inicio»?</span>
            <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-background">
              <ChevronDown className={cn('size-[18px] transition-transform duration-300 motion-reduce:transition-none', abierto && 'rotate-180')} />
            </span>
          </button>
          <div id="no-aparece" hidden={!abierto} className="flex flex-col gap-1 px-6 pb-5">
            <b className="font-medium">Está al final de la lista</b>
            <p className="text-sm text-(--a-txt2)">Baja hasta el final y toca «Editar acciones». Ahí activa «Agregar a inicio»: desde entonces te aparece en la lista.</p>
          </div>
        </div>
      ) : null}
    </>
  );
}

/** La hoja «Pon LÜMA en tu inicio.» */
export function PonLumaSheet({ open, device, onClose }: { open: boolean; device: InstallDevice; onClose: () => void }) {
  return (
    <ASheet open={open} onClose={onClose}>
      <ASheetHeader compact title="Pon LÜMA en tu inicio." lead={device === 'iphone' ? 'En iPhone · 4 toques' : 'En Android · 3 toques'} />
      <InstallSteps device={device} />
      <AButton block onClick={onClose}>
        Entendido
      </AButton>
    </ASheet>
  );
}
