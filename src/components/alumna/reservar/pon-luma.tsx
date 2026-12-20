'use client';

import { Check, ChevronDown, Ellipsis, EllipsisVertical, Share, SquarePlus, createLucideIcon, type LucideIcon } from 'lucide-react';
import { Fragment, useSyncExternalStore, type ReactNode } from 'react';
import { AButton } from '@/components/alumna/button';
import { ADesplegable } from '@/components/alumna/desplegable';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import { estaInstalada } from '@/lib/alumna/instalada';
import { ANDROID_STEPS, NO_APARECE, PASOS_IPHONE, installDevice, installLead, type IconoSafari, type InstallDevice, type IphoneDevice, type Pedazo } from '@/lib/alumna/instalar';
import { cn } from '@/lib/utils';

/** Las tres líneas de Safari 27 (`lineas` de mas-3e-l.js): dos largas y una corta, como en el iPhone del usuario. Lucide no la trae así. */
const TresLineas = createLucideIcon('tres-lineas', [
  ['path', { d: 'M3 6h18', key: 'l1' }],
  ['path', { d: 'M3 12h18', key: 'l2' }],
  ['path', { d: 'M3 18h12', key: 'l3' }],
]);

/** Los íconos de Android, en el orden de ANDROID_STEPS (src/lib/alumna/instalar.ts). */
const ICONOS_ANDROID: LucideIcon[] = [EllipsisVertical, SquarePlus, Check];

/** Un paso ya listo para pintarse con `PasosLista` (Android y «Desde otra app»). */
export type Paso = { que: ReactNode; donde: string; icon: LucideIcon };

/** Los pasos de Android, con lo que toca en negritas. */
export function pasosDeAndroid(): Paso[] {
  return ANDROID_STEPS.map((p, i) => ({
    que: (
      <>
        {p.verbo} <b className="font-medium">{p.que}</b>
      </>
    ),
    donde: p.donde,
    icon: ICONOS_ANDROID[i],
  }));
}

const ICONO_SAFARI: Record<IconoSafari | 'agregar', LucideIcon> = { lineas: TresLineas, puntos: Ellipsis, compartir: Share, agregar: SquarePlus };
/** La letra de lo que copia la pantalla del iPhone (`font: … system-ui, -apple-system, sans-serif`). */
const SISTEMA = 'font-[system-ui,-apple-system,sans-serif]';
/** Blanco con su línea fina, como los botones de Safari (`.gl-ped u`, `.gl-men`, `.gl-agr`). */
const PIEZA = 'bg-(--a-card) text-ink shadow-[0_0_0_1px_rgb(44_44_44/0.14)]';
const CIRCULO = cn('grid size-9 shrink-0 place-items-center rounded-full', PIEZA);

/** El ícono de 17 con trazo 1.9 (`.gl-pasos .gl-ped .ic`). */
function IconoPedazo({ n }: { n: IconoSafari | 'agregar' }) {
  const I = ICONO_SAFARI[n];
  return <I aria-hidden className="size-[17px] shrink-0" strokeWidth={1.9} />;
}

/** El pedazo de pantalla donde se toca (`.gl-ped`). Con la lista a 330 px o menos se va la palabra y queda el ícono. */
function PedazoDe({ p }: { p: Pedazo }) {
  switch (p.tipo) {
    case 'circulos':
      return (
        <span className="flex items-center gap-1.5 text-sm text-(--a-txt2)">
          {p.iconos.map((n, i) => (
            <Fragment key={n}>
              {i > 0 ? <em className="not-italic">o</em> : null}
              <span className={CIRCULO}>
                <IconoPedazo n={n} />
              </span>
            </Fragment>
          ))}
        </span>
      );
    case 'menu':
      return (
        <span className={cn('flex h-9 items-center gap-[7px] rounded-[10px] px-2.5 text-xs leading-none font-normal', PIEZA, SISTEMA, '@max-[330px]:w-9 @max-[330px]:justify-center @max-[330px]:px-0')}>
          <IconoPedazo n={p.icono} />
          <em className="whitespace-nowrap not-italic @max-[330px]:hidden">{p.texto}</em>
        </span>
      );
    case 'ver-mas':
      return (
        <span className={cn('flex flex-col items-center gap-[3px] text-[11px] leading-none text-ink', SISTEMA)}>
          <span className={cn(CIRCULO, 'size-[30px] @max-[330px]:size-9')}>
            <ChevronDown aria-hidden className="size-[17px] shrink-0" strokeWidth={1.9} />
          </span>
          <em className="whitespace-nowrap not-italic @max-[330px]:hidden">Ver más</em>
        </span>
      );
    case 'agregar':
      return <span className={cn('flex h-9 items-center rounded-[18px] px-4 text-xs leading-none font-semibold', PIEZA, SISTEMA)}>Agregar</span>;
  }
}

/**
 * Los pasos de iPhone y iPad (`.gl-pasos` de la crítica 1): cada uno con su número, lo que hace (lo que toca en negritas y
 * sin partirse), dónde está y, a la derecha, el pedazo de pantalla donde se toca. La lista es contenedor: a 330 px o
 * menos el pedazo queda en su ícono. En la página (`/instalar`), 60 de alto y 8 de relleno en todos los anchos.
 * `junto`: en la hoja (`.gl-pon`), 56 de alto y 10 de relleno (en el dibujo, `.gg-pon .hoja .pasos li` gana sobre el 6
 * de `.gl-pon`); a 330 o menos (la hoja a 360) baja a 48, con el mismo relleno.
 * El pedazo no se lee (`aria-hidden`): repite lo que dice el paso.
 */
export function PasosIphone({ device, junto = false }: { device: IphoneDevice; junto?: boolean }) {
  return (
    // `role="list"`: sin los números del navegador, VoiceOver deja de decir que es una lista.
    <ol role="list" className="@container flex shrink-0 flex-col">
      {PASOS_IPHONE[device].map((p, i) => (
        <li
          key={i}
          className={cn(
            'flex items-center gap-3 not-first:border-t not-first:border-(--a-hair)',
            junto ? 'min-h-14 py-2.5 @max-[330px]:min-h-12' : 'min-h-[60px] py-2',
          )}
        >
          <i aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-ink text-sm font-medium text-background not-italic">
            {i + 1}
          </i>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="[&_b]:font-medium [&_b]:whitespace-nowrap">
              {p.que.map((x, j) => (typeof x === 'string' ? <Fragment key={j}>{x}</Fragment> : <b key={j}>{x.b}</b>))}
            </span>
            {p.donde ? <span className="text-sm leading-[1.45] text-balance text-(--a-txt2)">{p.donde}</span> : null}
          </span>
          {/* Un `div` (no `span`): las pruebas quitan lo que va en `aria-hidden` hasta su cierre, y aquí no hay otro `div` dentro. */}
          <div aria-hidden className="flex shrink-0 flex-col items-end">
            <PedazoDe p={p.pedazo} />
          </div>
        </li>
      ))}
    </ol>
  );
}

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
          <p.icon aria-hidden className="size-5 shrink-0 text-(--a-txt2)" strokeWidth={2} />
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
 * deslizando; «En iPhone · 5 toques» es su único renglón de apoyo; a 360 × 740 llega al tope de 85 % y lo de dentro
 * rueda, con «Entendido» pegado abajo y siempre a la vista (`.hoja>.pie`: 12 px arriba y el degradado de 12 px de
 * transparente a marfil).
 */
export function PonLumaSheet({ open, device, onClose }: { open: boolean; device: InstallDevice; onClose: () => void }) {
  return (
    <ASheet open={open} onClose={onClose}>
      <ASheetHeader compact sinCerrar title="Pon LÜMA en tu inicio." lead={installLead(device)} />
      {device === 'android' ? <PasosLista junto pasos={pasosDeAndroid()} /> : <PasosIphone junto device={device} />}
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
