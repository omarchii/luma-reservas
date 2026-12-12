'use client';

import { Check, EllipsisVertical, Share, SquarePlus, createLucideIcon, type LucideIcon } from 'lucide-react';
import { useSyncExternalStore, type ReactNode } from 'react';
import { AButton } from '@/components/alumna/button';
import { ADesplegable } from '@/components/alumna/desplegable';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import { INSTALL_STEPS, NO_APARECE, installDevice, installLead, type InstallDevice } from '@/lib/alumna/instalar';
import { cn } from '@/lib/utils';

/** El menú de la página de Safari 27: una hoja con dos renglones debajo (`gamenu` del dibujo, aproximado). Lucide no lo trae. */
const MenuDeLaPagina = createLucideIcon('menu-de-la-pagina', [
  ['rect', { x: '4', y: '4', width: '16', height: '10', rx: '1.5', key: 'hoja' }],
  ['path', { d: 'M4 17.5h16', key: 'renglon' }],
  ['path', { d: 'M4 20.5h9', key: 'renglon-corto' }],
]);

/**
 * Los «•••» de Safari 26 (`puntos` del dibujo): tres puntos de 2 de trazo. Los de lucide son aros de 1 de radio y, con su
 * trazo, salen gruesos y se ven casi en carbón; estos quedan en el gris claro del dibujo.
 */
const TresPuntos = createLucideIcon('tres-puntos', [['path', { d: 'M6 12h.01M12 12h.01M18 12h.01', strokeWidth: 2, key: 'puntos' }]]);

/** El ícono de cada paso, en el orden de INSTALL_STEPS (src/lib/alumna/instalar.ts). */
const ICONOS: Record<InstallDevice, LucideIcon[]> = {
  ios27: [MenuDeLaPagina, Share, SquarePlus, Check],
  ios26: [TresPuntos, Share, SquarePlus, Check],
  ios18: [Share, SquarePlus, Check],
  ios: [MenuDeLaPagina, Share, SquarePlus, Check],
  android: [EllipsisVertical, SquarePlus, Check],
};

/** Un paso ya listo para pintarse. */
export type Paso = { que: ReactNode; donde: string; icon: LucideIcon };

/** Lo que toca. «•••» solo se ve: el lector de pantalla dice «Más», como lo nombra el iPhone. */
function loQueToca(que: string): ReactNode {
  const [antes, despues] = que.split('•••');
  if (despues === undefined) return que;
  return (
    <>
      {antes}
      <span aria-hidden>•••</span>
      <span className="sr-only">Más</span>
      {despues}
    </>
  );
}

/** Los pasos de un aparato, con lo que toca en negritas. */
export function pasosDe(device: InstallDevice): Paso[] {
  return INSTALL_STEPS[device].map((p, i) => ({
    que: (
      <>
        {p.verbo} <b className="font-medium">{loQueToca(p.que)}</b>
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

/**
 * Pasos numerados (`.pasos` de linea.css). Los usan la hoja y `/instalar`. `junto`: con 10 px arriba y abajo en lugar de
 * 12, para que quepan en la hoja (`g-pon-*` de la 4c).
 */
export function PasosLista({ pasos, junto = false }: { pasos: Paso[]; junto?: boolean }) {
  return (
    // `role="list"`: sin los números del navegador, VoiceOver deja de decir que es una lista.
    <ol role="list" className="flex shrink-0 flex-col">
      {pasos.map((p, i) => (
        <li key={i} className={cn('flex items-center gap-3.5 not-first:border-t not-first:border-(--a-hair)', junto ? 'py-2.5' : 'py-3')}>
          <i aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-ink text-sm font-medium text-background not-italic">
            {i + 1}
          </i>
          <span className="flex min-w-0 flex-1 flex-col">
            <span>{p.que}</span>
            <span className="text-sm leading-[1.45] text-balance text-(--a-txt2)">{p.donde}</span>
          </span>
          <p.icon aria-hidden className="size-5 shrink-0 text-(--a-txt2)" strokeWidth={1.6} />
        </li>
      ))}
    </ol>
  );
}

/**
 * Lo de dentro de «¿No te aparece…?» y «¿No pasa nada al tocarlo?» (`.ac-i` de linea.css): 14 px con interlínea
 * 1.625, 12 px entre el título y el texto y 24 px abajo; el título en carbón y el texto en gris.
 */
export const AYUDA_ABIERTA = 'flex flex-col gap-3 pb-6 text-sm leading-[1.625] text-(--a-txt2) [&_b]:font-medium [&_b]:text-ink';

/**
 * «¿No te aparece «Agregar a Inicio»?», que se abre. Solo iPhone. `enHoja`: más chica para que quepa en la hoja (el
 * renglón con 14 × 20 px de aire y lo de dentro con `0 20px 20px`, `g-pon-*` de la 4c); en `/instalar`, como siempre.
 */
export function NoAparece({ enHoja = false }: { enHoja?: boolean }) {
  return (
    <ADesplegable id="no-aparece" pregunta={NO_APARECE.pregunta} chico={enHoja} className={cn(AYUDA_ABIERTA, enHoja && 'pb-5')}>
      <b>{NO_APARECE.titulo}</b>
      <p>{NO_APARECE.texto}</p>
    </ADesplegable>
  );
}

/**
 * La hoja «Pon LÜMA en tu inicio.» (`g-pon-*` de la 4c): sin ✕, «Entendido» es la salida (D-67) y en celular baja
 * deslizando; «En iPhone · 4 toques» es su único renglón de apoyo. Nada se encoge: si no cabe (a 360 × 740 con la ayuda
 * abierta), llega al tope de 85 % y lo de dentro rueda, con «Entendido» pegado abajo y siempre a la vista (`.hoja>.pie`:
 * 12 px arriba y el degradado de 12 px de transparente a marfil).
 */
export function PonLumaSheet({ open, device, onClose }: { open: boolean; device: InstallDevice; onClose: () => void }) {
  return (
    <ASheet open={open} onClose={onClose}>
      <ASheetHeader compact sinCerrar title="Pon LÜMA en tu inicio." lead={installLead(device)} />
      <PasosLista junto pasos={pasosDe(device)} />
      {device === 'android' ? null : (
        <div className="shrink-0">
          <NoAparece enHoja />
        </div>
      )}
      <div className="sticky -bottom-[calc(env(safe-area-inset-bottom)+24px)] -mb-[calc(env(safe-area-inset-bottom)+24px)] shrink-0 bg-[linear-gradient(180deg,transparent,var(--color-background)_12px)] pt-3 pb-[calc(env(safe-area-inset-bottom)+24px)] min-[600px]:-bottom-7 min-[600px]:-mb-7 min-[600px]:pb-7 lg:-bottom-5 lg:-mb-5 lg:pb-5">
        <AButton block onClick={onClose}>
          Entendido
        </AButton>
      </div>
    </ASheet>
  );
}
