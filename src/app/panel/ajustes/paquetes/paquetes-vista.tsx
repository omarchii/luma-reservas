'use client';

import { ChevronDown, CircleX, Globe, Info, Lock, Pencil, Plus, Sparkle, Star, Ticket, Users } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useRouter } from 'next/navigation';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/kit/empty-state';
import { Entra } from '@/components/kit/entra';
import { Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import { CURVA_UI } from '@/lib/curva';
import type { LecturaPaquetes, PaqueteAjuste } from '@/lib/equipo/paquetes';
import { formatMXN } from '@/lib/formato-dinero';
import { intentar, textoDeFallo } from '@/lib/panel/ajustes-comun';
import {
  A_LA_VENTA_MAX,
  DONDE_SALEN,
  HAY_TOPE,
  SOLO_GERENCIA,
  TEXTO_SENA,
  VACIO_TITULO,
  YA_NO_SE_VENDEN,
  clasesTexto,
  costoPorClase,
  detalleDe,
  listoOtraVez,
  senaDe,
  tienenTexto,
  vacioTexto,
  vigenciaTexto,
  type Sena,
} from '@/lib/panel/ajustes/paquetes';
import { cn } from '@/lib/utils';
import { ponerALaVentaAction } from '../actions';
import { HojaPaquete } from './hoja-paquete';
import { CELDA, TITULO, TITULOS } from './tabla-clases';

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
 * Con 10 a la venta, en lugar de «Paquete nuevo» (`.xf-tp`, p15n-a-zvc-ficha.js:52-53; 3c, F6): 15/1.4 en secundaria, hasta
 * 460, con su ícono de 20 en tierra a 8.
 */
const HayTope = () => (
  <p className="mx-auto mt-0.5 flex max-w-[28.75rem] items-start justify-center gap-2 text-left text-[0.9375rem] leading-[1.4] text-muted-ink">
    <Info aria-hidden className="mt-px size-5 shrink-0 text-em" />
    <span className="text-pretty">{HAY_TOPE}</span>
  </p>
);
const FOCO = 'outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

type Hoja = { id: string | null; abierta: boolean; n: number };

/**
 * Paquetes (p7 y p8; crítica 1, F5, vuelta 2). Arriba los que se venden: con menos de 672 de contenedor, en tarjetas como
 * las ve la alumna; con más, en tabla con el costo por clase. Debajo de todo, «Ya no se venden» con su número, siempre
 * cerrada al abrir y sin pestañas (`c1cPaq`, c1-c.js:166-182); sin ninguno, no sale. Recepción, sin botones (spec 9).
 * Sin ninguno a la venta, el tropiezo del dibujo y, debajo, «Ya no se venden». «Solo Gerencia los cambia.» sale siempre
 * para Recepción, primero, también sobre el tropiezo (c1-c.js:182). Con 10 a la venta se va «Paquete nuevo» y en su lugar
 * dice por qué (`xf-tope`; 3c, F6).
 */
export function PaquetesVista({ lectura, conTerminos }: { lectura: LecturaPaquetes; conTerminos: boolean }) {
  const router = useRouter();
  const [hoja, setHoja] = useState<Hoja | null>(null);
  const [volviendo, setVolviendo] = useState<string | null>(null);
  const puede = lectura.puedeCambiar;
  const lista = lectura.paquetes;
  const seVenden = lista.filter((p) => p.aLaVenta);
  const fuera = lista.filter((p) => !p.aLaVenta);
  const hayALaVenta = seVenden.length > 0;
  const tope = puede && seVenden.length >= A_LA_VENTA_MAX;
  const conNuevo = puede && hayALaVenta && !tope; // con el tropiezo, su botón ya es «Paquete nuevo»
  const abrir = (id: string | null) => setHoja((h) => ({ id, abierta: true, n: (h?.n ?? 0) + 1 }));
  const paquete = hoja?.id ? (lista.find((p) => p.id === hoja.id) ?? null) : null;
  /**
   * «Volver a vender» del renglón (`c1b-vv`, c1-b.js:48): sin abrir la hoja, y su «Listo» sin «Deshacer», como en la hoja.
   * Si falla, el aviso de error de siempre y la lista se vuelve a leer (decisiones al juntar, 8).
   */
  async function volverYa(p: PaqueteAjuste) {
    if (volviendo) return;
    setVolviendo(p.id);
    const r = await intentar(() => ponerALaVentaAction({ id: p.id, aLaVenta: true, marca: p.marca }));
    setVolviendo(null);
    if (r?.ok) {
      avisarListo(listoOtraVez(r.data.paquetes.find((x) => x.id === p.id)?.nombre ?? p.nombre));
      return;
    }
    router.refresh();
    toast.error(textoDeFallo(r && !r.ok ? r : null));
  }
  return (
    <>
      {!puede ? (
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
            className={fuera.length > 0 ? 'pt-2 pb-3 ventana:pt-3 ventana:pb-4' : undefined}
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
      {hayALaVenta ? (
        <div className="@container/paqs flex flex-col gap-4">
          <Vitrina lista={seVenden} puede={puede} conNuevo={conNuevo} tope={tope} onAbrir={abrir} className="@min-[42rem]/paqs:hidden" />
          <Tabla lista={seVenden} puede={puede} onAbrir={abrir} className="hidden @min-[42rem]/paqs:block" />
          {conNuevo ? (
            // b3-nv (p3-linea.css:150; p3-linea.js:182): el secundario al centro, debajo de la tabla.
            <Button variant="secondary" className="hidden self-center @min-[42rem]/paqs:inline-flex" onClick={() => abrir(null)}>
              <Plus aria-hidden />
              Paquete nuevo
            </Button>
          ) : null}
          {tope ? (
            <div className="hidden @min-[42rem]/paqs:block">
              <HayTope />
            </div>
          ) : null}
        </div>
      ) : null}
      {hayALaVenta ? <Pie icono={<Globe />}>{DONDE_SALEN}</Pie> : null}
      {fuera.length > 0 ? <YaNoSeVenden lista={fuera} puede={puede} volviendo={volviendo} onVolver={volverYa} onAbrir={abrir} /> : null}
      {/* Uno que se elimina deja la lista con la hoja ya cerrándose: se queda montada para que baje (su `base` no cambia). */}
      {hoja && (hoja.id === null || paquete || !hoja.abierta) ? (
        <HojaPaquete key={hoja.n} paquete={paquete} recomendadoId={lista.find((p) => p.recomendado)?.id ?? null} conTerminos={conTerminos} open={hoja.abierta} onOpenChange={(o) => setHoja((h) => (h ? { ...h, abierta: o } : h))} />
      ) : null}
    </>
  );
}

/**
 * p7 (b3-vit y b3-pq, p3-linea.css:140-149): 2 columnas con 12 (3 desde 480 de contenido: la tableta de 600,
 * p13-faltantes.css:22); cada tarjeta de 164, al centro. Va dentro de un `@container/paqs` (arriba o en «Ya no se venden»).
 */
function Vitrina({
  lista,
  puede,
  conNuevo,
  tope = false,
  onAbrir,
  abajo = (p) =>
    senaDe(p) ? (
      <span className="mt-1.5">
        <SenaDe p={p} />
      </span>
    ) : null,
  className,
}: {
  lista: PaqueteAjuste[];
  puede: boolean;
  conNuevo: boolean;
  /** Ya hay 10 a la venta: en el lugar de «Paquete nuevo», a todo lo ancho, dice por qué no está. */
  tope?: boolean;
  onAbrir: (id: string | null) => void;
  /** Debajo del detalle: la seña (arriba) o cuántas lo tienen (los que ya no se venden). */
  abajo?: (p: PaqueteAjuste) => ReactNode;
  className?: string;
}) {
  const tarjeta = cn(
    'flex h-full min-h-41 w-full flex-col items-center justify-center gap-0.5 rounded-card bg-surface px-2 py-[1.125rem] text-center text-ink shadow-card motion-safe:transition-[box-shadow,color,scale] motion-safe:duration-200 motion-safe:ease-ui',
    puede && cn(FOCO, 'motion-safe:active:scale-[.98] lg:hover:inset-ring-[1.5px] lg:hover:inset-ring-em'),
  );
  return (
    <ul className={cn('grid grid-cols-2 gap-3 @min-[30rem]/paqs:grid-cols-3', className)}>
      {lista.map((p, i) => {
        const dentro = (
          <>
            <b className="max-w-full font-heading text-[1.0625rem] leading-[1.2] font-normal wrap-break-word">{p.nombre}</b>
            <strong className="font-heading text-[1.875rem] leading-[1.2] font-normal">{formatMXN(p.precioCents)}</strong>
            <span className="text-sm whitespace-nowrap text-muted-ink">{detalleDe(p)}</span>
            {abajo(p)}
          </>
        );
        return (
          <li key={p.id}>
            <Entra i={i} className="h-full">
              {puede ? (
                <button type="button" onClick={() => onAbrir(p.id)} className={tarjeta}>
                  {dentro}
                </button>
              ) : (
                <div className={tarjeta}>{dentro}</div>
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
      {tope ? (
        <li className="col-span-full self-center">
          <HayTope />
        </li>
      ) : null}
    </ul>
  );
}

/**
 * Lo más que puede medir el nombre en la tabla: su contenedor menos el relleno de la tarjeta (2.5rem; 3rem en computadora) y
 * lo que piden las otras columnas con «Cada clase» en dos renglones (medido: 372 px; 406 con precios de $10,000 o más, o
 * 100 clases o más). Sin el lápiz (Recepción) sobran 3.5rem más.
 */
function restoDe(lista: readonly PaqueteAjuste[], puede: boolean) {
  const anchas = lista.some((p) => p.precioCents >= 1_000_000 || (p.clases ?? 0) >= 100);
  return `${(anchas ? 25.5 : 23.5) - (puede ? 0 : 3.5)}rem`;
}

/** b3-tab (p3-linea.css:151-159; en tableta 16 20, p13-faltantes.css:25): títulos y celdas en `tabla-clases.ts`, los mismos que el cargando. */
function Tabla({ lista, puede, onAbrir, className }: { lista: PaqueteAjuste[]; puede: boolean; onAbrir: (id: string) => void; className?: string }) {
  return (
    <div
      className={cn('rounded-card bg-surface p-5 py-4 shadow-card [--orla:2.5rem] lg:p-6 lg:[--orla:3rem]', className)}
      style={{ '--resto': restoDe(lista, puede) } as CSSProperties}
    >
      <table className="w-full border-collapse">
        <caption className="sr-only">Paquetes</caption>
        <thead>
          <tr>
            {TITULOS.map((t) => (
              // Como en el dibujo (p3-linea.css:152-153): si falta lugar, parte el título («Cada clase») y no el nombre.
              <th key={t} scope="col" className={cn(TITULO, 'whitespace-normal')}>
                {t}
              </th>
            ))}
            {puede ? (
              <th scope="col" className="w-11 pr-0 pl-2">
                <span className="sr-only">Cambiar</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {lista.map((p, i) => (
            <tr key={p.id} className="rise text-ink" style={{ '--i': Math.min(i, 4) } as CSSProperties}>
              {/* El nombre 16/500 con 10 a la derecha, en un renglón (p3-linea.css:153). Si no cabe ni con el título partido,
                  la seña baja debajo y, al final, parte el nombre (sin cortar). */}
              <th scope="row" className="border-t border-line px-2 py-3 text-left font-normal">
                <span className="flex w-max max-w-[calc(100cqw-var(--orla)-var(--resto))] flex-wrap items-center gap-x-2.5 gap-y-0.5">
                  <b className="min-w-0 text-base font-medium wrap-break-word">{p.nombre}</b>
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
                <td className="w-11 border-t border-line py-3 pr-0 pl-2">
                  <Lapiz p={p} onAbrir={onAbrir} />
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * El lápiz de 40 con línea fina (p3-linea.css:158); al pasar el ratón, tierra; al apretar se hunde. Adentro, de 16 con trazo
 * 1.8 (bloque 14, E2; p14-e.css:12): el círculo que se toca no cambia. Se llama «Cambiar …» también en «Ya no se venden»
 * (el dibujo le pone «Ver»): abre la misma hoja, que lo cambia.
 */
function Lapiz({ p, onAbrir, className }: { p: PaqueteAjuste; onAbrir: (id: string) => void; className?: string }) {
  return (
    <button
      type="button"
      aria-label={`Cambiar ${p.nombre}`}
      onClick={() => onAbrir(p.id)}
      className={cn(
        'grid size-10 place-items-center rounded-full bg-surface text-ink inset-ring inset-ring-line motion-safe:transition-[color,scale] motion-safe:duration-200 motion-safe:ease-ui motion-safe:active:scale-[.94] lg:hover:text-em',
        FOCO,
        className,
      )}
    >
      <Pencil aria-hidden className="size-4" strokeWidth={1.8} />
    </button>
  );
}

/** La tabla de los que ya no se venden (`c1bFuera`, c1-b.js:46-49): «Alumnas» en lugar de «Cada clase». */
const TITULOS_FUERA = ['Paquete', 'Clases', 'Vigencia', 'Alumnas', 'Precio'] as const;

/**
 * «Ya no se venden» (crítica 1, F5, vuelta 2; `c1cDes`, c1-c.js:162-164; `.c1c-des`, c1-c.css:18-28 y 36). Línea fina
 * arriba; el renglón de 56: «Ya no se venden» 17/500, su número 15 secundario y la flecha de 20 en tierra, que gira en .3 s;
 * la flecha a la orilla en celular y junto al número desde 600 (`:not(.pc):not(.p13-tab)`); en computadora, tierra al pasar.
 * Siempre cerrada al abrir la página y no se abre sola: al dejar de vender uno, solo cambia su número. Adentro, a 4 del
 * renglón, aparece subiendo 5 en .3 s (`c1c-en`); sin movimiento, aparece sin más. Tarjetas o tabla, como arriba (su
 * contenedor también se llama `paqs`: las tarjetas van de tres en tres a 600, como las de arriba).
 */
function YaNoSeVenden({
  lista,
  puede,
  volviendo,
  onVolver,
  onAbrir,
}: {
  lista: PaqueteAjuste[];
  puede: boolean;
  volviendo: string | null;
  onVolver: (p: PaqueteAjuste) => void;
  onAbrir: (id: string | null) => void;
}) {
  const [abierta, setAbierta] = useState(false);
  const quieto = useReducedMotion();
  return (
    <section aria-label={YA_NO_SE_VENDEN} className="flex flex-col border-t border-line">
      <h2>
        <button
          type="button"
          aria-expanded={abierta}
          onClick={() => setAbierta((a) => !a)}
          className={cn('flex min-h-14 w-full items-center gap-2.5 text-left text-ink transition-colors duration-200 lg:hover:text-em', FOCO)}
        >
          <b className="text-[1.0625rem] font-medium">{YA_NO_SE_VENDEN}</b>
          <span className="text-[0.9375rem] text-muted-ink tabular-nums">{lista.length}</span>
          <ChevronDown
            aria-hidden
            strokeWidth={1.8}
            className={cn('size-5 shrink-0 text-em max-ventana:ml-auto motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-ui', abierta && 'rotate-180')}
          />
        </button>
      </h2>
      {abierta ? (
        <motion.div
          initial={quieto ? false : { opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: CURVA_UI }}
          className="@container/paqs pt-1"
        >
          <Vitrina
            lista={lista}
            puede={puede}
            conNuevo={false}
            onAbrir={onAbrir}
            // `.b3-pq small.c1b-tie` (c1-b.css:12): la seña de siempre, en secundaria y con su ícono de alumnas.
            abajo={(p) => (
              <small className="mt-1.5 inline-flex items-center gap-1 text-[0.8125rem] whitespace-nowrap text-muted-ink [&>svg]:size-4">
                <Users aria-hidden />
                {tienenTexto(p.alumnas)}
              </small>
            )}
            className="@min-[42rem]/paqs:hidden"
          />
          <TablaFuera lista={lista} puede={puede} volviendo={volviendo} onVolver={onVolver} onAbrir={onAbrir} className="hidden @min-[42rem]/paqs:block" />
        </motion.div>
      ) : null}
    </section>
  );
}

/**
 * Los que ya no se venden, en tabla (`c1bFuera`, c1-b.js:46-49; `.c1b-tab`, c1-b.css:13-16): Alumnas con su número o
 * «Nadie»; para Gerencia, una columna de 196 a la derecha, sin partir, con «Volver a vender» (secundario de 40 de alto,
 * 16 de relleno y letra 14) y el lápiz a 8. Recepción, sin esa columna.
 */
function TablaFuera({
  lista,
  puede,
  volviendo,
  onVolver,
  onAbrir,
  className,
}: {
  lista: PaqueteAjuste[];
  puede: boolean;
  volviendo: string | null;
  onVolver: (p: PaqueteAjuste) => void;
  onAbrir: (id: string) => void;
  className?: string;
}) {
  return (
    <div className={cn('rounded-card bg-surface p-5 py-4 shadow-card lg:p-6', className)}>
      <table className="w-full border-collapse">
        <caption className="sr-only">{YA_NO_SE_VENDEN}</caption>
        <thead>
          <tr>
            {TITULOS_FUERA.map((t) => (
              <th key={t} scope="col" className={TITULO}>
                {t}
              </th>
            ))}
            {puede ? (
              <th scope="col" className="w-[12.25rem] pr-0 pl-2">
                <span className="sr-only">Volver a vender o cambiar</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {lista.map((p, i) => (
            <tr key={p.id} className="rise text-ink" style={{ '--i': Math.min(i, 4) } as CSSProperties}>
              <th scope="row" className="border-t border-line px-2 py-3 text-left font-normal">
                <b className="text-base font-medium wrap-anywhere">{p.nombre}</b>
              </th>
              <td className={CELDA}>{clasesTexto(p.clases)}</td>
              <td className={CELDA}>{vigenciaTexto(p.vigenciaDias)}</td>
              <td className={CELDA}>{p.alumnas || 'Nadie'}</td>
              <td className={cn(CELDA, !puede && 'w-11 pr-0')}>
                <strong className="font-heading text-xl font-normal">{formatMXN(p.precioCents)}</strong>
              </td>
              {puede ? (
                <td className="w-[12.25rem] border-t border-line py-3 pr-0 pl-2 text-right whitespace-nowrap">
                  <Button
                    variant="secondary"
                    className="h-10 min-w-0 px-4 align-middle text-sm"
                    loading={volviendo === p.id}
                    disabled={volviendo !== null && volviendo !== p.id}
                    onClick={() => onVolver(p)}
                  >
                    Volver a vender
                  </Button>
                  <Lapiz p={p} onAbrir={onAbrir} className="ml-2 inline-grid align-middle" />
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
