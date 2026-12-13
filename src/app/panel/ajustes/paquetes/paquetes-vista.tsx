'use client';

import { CircleX, Globe, Lock, Pencil, Plus, Sparkle, Star, Ticket } from 'lucide-react';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { EmptyState } from '@/components/kit/empty-state';
import { Entra } from '@/components/kit/entra';
import { Pie } from '@/components/panel/hoja-d33';
import { Button } from '@/components/ui/button';
import type { LecturaPaquetes, PaqueteAjuste } from '@/lib/equipo/paquetes';
import { formatMXN } from '@/lib/formato-dinero';
import { DONDE_SALEN, SOLO_GERENCIA, TEXTO_SENA, VACIO_TITULO, clasesTexto, costoPorClase, detalleDe, senaDe, vacioTexto, vigenciaTexto, type Sena } from '@/lib/panel/ajustes/paquetes';
import { cn } from '@/lib/utils';
import { HojaPaquete } from './hoja-paquete';

const ICONO_SENA: Readonly<Record<Sena, ReactNode>> = { fuera: <CircleX />, recomendado: <Star />, muestra: <Sparkle /> };
/** La seña (p3-linea.css:49): 13 en tierra, ícono de 16 con 4 de espacio, sin partir. */
function SenaDe({ p }: { p: PaqueteAjuste }) {
  const s = senaDe(p);
  return s ? (
    <small className="inline-flex items-center gap-1 text-[0.8125rem] whitespace-nowrap text-em [&>svg]:size-4">
      {ICONO_SENA[s]}
      {TEXTO_SENA[s]}
    </small>
  ) : null;
}
/**
 * El que no se vende va apagado (`.b3-pq.off` y `tr.off`, p3-linea.css:147 y 159). El dibujo lo pone todo al .55, que deja la
 * letra en 3.4:1 y la seña en 2.3:1; aquí, como el día que ya pasó en la semana de Clases, la letra baja al .68 (4.5:1) y
 * la seña «No se vende» se queda en tierra.
 */
const APAGADO = '[--ink:rgb(44_44_44/.68)] [--muted-ink:rgb(44_44_44/.68)]';
const FOCO = 'outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

type Hoja = { id: string | null; abierta: boolean; n: number };

/**
 * Paquetes (p7 y p8). Con menos de 672 de contenedor, en tarjetas como las ve la alumna; con más, en tabla con el costo por
 * clase (también a 768: la tableta no está dibujada). Recepción, sin botones (spec 9).
 *
 * Sin ninguno a la venta, el tropiezo del dibujo (`vacio`: sin el pie ni «Solo Gerencia…») y, debajo, los que no se venden,
 * para poder volver a venderlos (bloque 13, parte 1); Recepción los ve sin tocarlos. A 600 de tableta, tarjetas de tres en
 * tres (parte 7).
 */
export function PaquetesVista({ lectura, conTerminos }: { lectura: LecturaPaquetes; conTerminos: boolean }) {
  const [hoja, setHoja] = useState<Hoja | null>(null);
  const puede = lectura.puedeCambiar;
  const lista = lectura.paquetes;
  const hayALaVenta = lista.some((p) => p.aLaVenta);
  const conNuevo = puede && hayALaVenta; // con el tropiezo, su botón ya es «Paquete nuevo»
  const abrir = (id: string | null) => setHoja((h) => ({ id, abierta: true, n: (h?.n ?? 0) + 1 }));
  const paquete = hoja?.id ? (lista.find((p) => p.id === hoja.id) ?? null) : null;
  return (
    <>
      {!puede && hayALaVenta ? (
        <Entra>
          {/* b3-solo (p3-linea.css:39-40): candado de 18 en tierra, 8 de espacio, 14 secundaria. */}
          <p className="flex items-center gap-2 text-sm text-muted-ink">
            <Lock aria-hidden className="size-[1.125rem] shrink-0 text-em" />
            {SOLO_GERENCIA}
          </p>
        </Entra>
      ) : null}
      {!hayALaVenta ? (
        <Entra>
          {/* El tropiezo (`tropiezo`, p1-linea.js:60-67): su botón, el secundario (como `NoSeCargo`). */}
          {/* Con la lista debajo, el tropiezo ya no ocupa toda la página (p13-faltantes.css:27-28). */}
          <EmptyState
            sinArco
            className={lista.length > 0 ? 'pt-2 pb-3 ventana:pt-3 ventana:pb-4' : undefined}
            level={2}
            icon={<Ticket />}
            title={VACIO_TITULO}
            action={
              puede ? (
                <Button variant="secondary" onClick={() => abrir(null)}>
                  Paquete nuevo
                </Button>
              ) : undefined
            }
          >
            <p>{vacioTexto(puede)}</p>
          </EmptyState>
        </Entra>
      ) : null}
      {lista.length > 0 ? (
        <div className="@container/paqs flex flex-col gap-4">
          <Vitrina lista={lista} puede={puede} conNuevo={conNuevo} onAbrir={abrir} className="@min-[42rem]/paqs:hidden" />
          <Tabla lista={lista} puede={puede} onAbrir={abrir} className="hidden @min-[42rem]/paqs:block" />
          {conNuevo ? (
            // b3-nv (p3-linea.css:150; p3-linea.js:182): el secundario al centro, debajo de la tabla.
            <Button variant="secondary" className="hidden self-center @min-[42rem]/paqs:inline-flex" onClick={() => abrir(null)}>
              <Plus aria-hidden />
              Paquete nuevo
            </Button>
          ) : null}
        </div>
      ) : null}
      {hayALaVenta ? <Pie icono={<Globe />}>{DONDE_SALEN}</Pie> : null}
      {hoja && (hoja.id === null || paquete) ? (
        <HojaPaquete key={hoja.n} paquete={paquete} recomendadoId={lista.find((p) => p.recomendado)?.id ?? null} conTerminos={conTerminos} open={hoja.abierta} onOpenChange={(o) => setHoja((h) => (h ? { ...h, abierta: o } : h))} />
      ) : null}
    </>
  );
}

/**
 * p7 (b3-vit y b3-pq, p3-linea.css:140-149): 2 columnas con 12 (3 desde 480 de contenido: la tableta de 600,
 * p13-faltantes.css:22); cada tarjeta de 164, al centro; la que no se vende, apagada.
 */
function Vitrina({ lista, puede, conNuevo, onAbrir, className }: { lista: PaqueteAjuste[]; puede: boolean; conNuevo: boolean; onAbrir: (id: string | null) => void; className?: string }) {
  const tarjeta = (p: PaqueteAjuste) =>
    cn(
      'flex h-full min-h-41 w-full flex-col items-center justify-center gap-0.5 rounded-card bg-surface px-2 py-[1.125rem] text-center text-ink shadow-card motion-safe:transition-[box-shadow,color,scale] motion-safe:duration-200 motion-safe:ease-ui',
      !p.aLaVenta && APAGADO,
      puede && cn(FOCO, 'motion-safe:active:scale-[.98] lg:hover:inset-ring-[1.5px] lg:hover:inset-ring-em'),
    );
  return (
    <ul className={cn('grid grid-cols-2 gap-3 @min-[30rem]/paqs:grid-cols-3', className)}>
      {lista.map((p, i) => {
        const dentro = (
          <>
            <b className="font-heading text-[1.0625rem] leading-[1.2] font-normal">{p.nombre}</b>
            <strong className="font-heading text-[1.875rem] leading-[1.2] font-normal">{formatMXN(p.precioCents)}</strong>
            <span className="text-sm whitespace-nowrap text-muted-ink">{detalleDe(p)}</span>
            {senaDe(p) ? (
              <span className="mt-1.5">
                <SenaDe p={p} />
              </span>
            ) : null}
          </>
        );
        return (
          <li key={p.id}>
            <Entra i={i} className="h-full">
              {puede ? (
                <button type="button" onClick={() => onAbrir(p.id)} className={tarjeta(p)}>
                  {dentro}
                </button>
              ) : (
                <div className={tarjeta(p)}>{dentro}</div>
              )}
            </Entra>
          </li>
        );
      })}
      {conNuevo ? (
        <li>
          <Entra i={lista.length} className="h-full">
            {/* b3-no (p3-linea.css:64-65, 149): punteada 1.5, 15/500 secundaria, 8 de espacio; al pasar el ratón, tierra. */}
            <button
              type="button"
              onClick={() => onAbrir(null)}
              className={cn(
                'flex h-full min-h-41 w-full flex-col items-center justify-center gap-2 rounded-card border-[1.5px] border-dashed border-line-2 text-[0.9375rem] font-medium text-muted-ink motion-safe:transition-[color,border-color,scale] motion-safe:duration-200 motion-safe:ease-ui motion-safe:active:scale-[.98] lg:hover:border-em lg:hover:text-em',
                FOCO,
              )}
            >
              <Plus aria-hidden className="size-5" />
              <span>Paquete nuevo</span>
            </button>
          </Entra>
        </li>
      ) : null}
    </ul>
  );
}

/** b3-tab (p3-linea.css:151-159; en tableta 16 20, p13-faltantes.css:25): encabezados 12/600 en mayúsculas; celdas 12 8 con la línea arriba, 15, sin partir. */
const CELDA = 'border-t border-line px-2 py-3 text-left text-[0.9375rem] whitespace-nowrap';
function Tabla({ lista, puede, onAbrir, className }: { lista: PaqueteAjuste[]; puede: boolean; onAbrir: (id: string) => void; className?: string }) {
  return (
    <div className={cn('rounded-card bg-surface p-5 py-4 shadow-card lg:p-6', className)}>
      <table className="w-full border-collapse">
        <caption className="sr-only">Paquetes</caption>
        <thead>
          <tr>
            {['Paquete', 'Clases', 'Vigencia', 'Cada clase', 'Precio'].map((t) => (
              <th key={t} scope="col" className="px-2 pt-1.5 pb-2.5 text-left text-xs font-semibold tracking-[.12em] whitespace-nowrap text-muted-ink uppercase">
                {t}
              </th>
            ))}
            {puede ? (
              <th scope="col" className="w-11 pr-0">
                <span className="sr-only">Cambiar</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {lista.map((p, i) => (
            <tr key={p.id} className={cn('rise text-ink motion-safe:transition-colors', !p.aLaVenta && APAGADO)} style={{ '--i': Math.min(i, 4) } as CSSProperties}>
              {/* El nombre 16/500 con 10 a la derecha; si no cabe, la seña baja debajo (sin cortar). */}
              <th scope="row" className="border-t border-line px-2 py-3 text-left font-normal">
                <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                  <b className="text-base font-medium">{p.nombre}</b>
                  <SenaDe p={p} />
                </span>
              </th>
              <td className={CELDA}>{clasesTexto(p.clases)}</td>
              <td className={CELDA}>{vigenciaTexto(p.vigenciaDias)}</td>
              <td className={CELDA}>{costoPorClase(p)}</td>
              {/* Sin el lápiz (Recepción), el precio es la última: `td:last-child{width:44px;padding-right:0}` (p3-linea.css:157),
                  angosta y pegada a la orilla; lo que sobra se reparte entre las otras. */}
              <td className={cn(CELDA, !puede && 'w-11 pr-0')}>
                <strong className="font-heading text-xl font-normal">{formatMXN(p.precioCents)}</strong>
              </td>
              {puede ? (
                <td className="w-11 border-t border-line py-3 pr-0">
                  {/* El lápiz de 40 con línea fina (p3-linea.css:158); al pasar el ratón, tierra; al apretar se hunde. */}
                  <button
                    type="button"
                    aria-label={`Cambiar ${p.nombre}`}
                    onClick={() => onAbrir(p.id)}
                    className={cn(
                      'grid size-10 place-items-center rounded-full bg-surface text-ink inset-ring inset-ring-line motion-safe:transition-[color,scale] motion-safe:duration-200 motion-safe:ease-ui motion-safe:active:scale-[.94] lg:hover:text-em',
                      FOCO,
                    )}
                  >
                    <Pencil aria-hidden className="size-[1.125rem]" />
                  </button>
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
