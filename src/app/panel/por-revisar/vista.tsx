'use client';

import { Banknote, ChevronRight, CircleCheck, CircleHelp, Clock, Landmark, RotateCw, TriangleAlert, type LucideIcon } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useState } from 'react';
import { Avatar } from '@/components/kit/avatar';
import { Eyebrow, TITULO_PAGINA } from '@/components/kit/page-head';
import { Pista } from '@/components/kit/pista';
import { LIGA } from '@/components/kit/renglon-dato';
import { Button } from '@/components/ui/button';
import type { ActionResult } from '@/lib/action-result';
import { CURVA_UI } from '@/lib/curva';
import { formatMXN } from '@/lib/formato-dinero';
import type { IconoEstado } from '@/lib/panel/por-revisar/frases';
import type { CosaDeLaVista, RevisadaDeLaVista } from '@/lib/panel/por-revisar/vista';
import { cn } from '@/lib/utils';
import { NadaTeEspera } from '../inicio/te-esperan';
import { HojaYaLoRevise, type InicialHoja } from './hoja-ya-lo-revise';

export type Ver = 'porrevisar' | 'revisado';

/** Los íconos de «cómo está» (p16-lucide.js y, el reloj y el aviso, p13-lucide.js: `reloj` es `clock`; `aviso`, `triangle-alert`). */
const ICONO: Record<IconoEstado, LucideIcon> = {
  banknote: Banknote,
  landmark: Landmark,
  'circle-help': CircleHelp,
  'circle-check': CircleCheck,
  'rotate-cw': RotateCw,
  clock: Clock,
  'triangle-alert': TriangleAlert,
};

/** La tarjeta (`.d-tj`, libre-d.css:5 y 63): blanca, con su sombra; 20 de relleno, 24 en computadora. */
const TARJETA = 'rounded-card bg-surface shadow-card';
/** En tableta (600 a 1023) todo va en una columna de 560 al centro (`.p16-tab`, p16.css:12); también «Cargando» y «No se pudo cargar». */
export const COLUMNA_POR_REVISAR = 'min-[600px]:max-lg:mx-auto min-[600px]:max-lg:w-full min-[600px]:max-lg:max-w-[35rem]';

type Props = {
  cosas: CosaDeLaVista[];
  revisadas: RevisadaDeLaVista[];
  /** La vista con la que abre (`?ver=revisado`). */
  ver: Ver;
  /** `caja.reembolsar`: sin él, la misma lista con sus ligas y sin «Ya lo revisé» (DIBUJO-q §4.8). */
  puedeRevisar: boolean;
  /**
   * «Ver la venta» (T8): la dirección del recibo de una venta, sin el id (`${rutaDeVenta}/${ventaId}`); se abre en otra
   * pestaña. Sale solo si la venta tiene recibo vigente. El muestrario no la pasa: ahí la liga no sale.
   */
  rutaDeVenta?: string;
  /** Solo el muestrario y las pruebas: lo que ya salió de la lista, y la hoja abierta en un paso. */
  quitadasInicial?: string[];
  hojaInicial?: { id: string } & InicialHoja;
  accion?: (input: { id: string; nota: string }) => Promise<ActionResult>;
};

/**
 * «Por revisar» (H7, T4; p16rev, p16.js:79-93; DIBUJO-q §4, 3 a 11 y 15). El título y la pista con «Por revisar · N» y «Ya
 * revisado»: en celular y tableta a lo ancho, cada letrero al centro de su pastilla; en computadora, a la derecha del
 * título, con «Dinero» arriba. Las tarjetas de una en una con 14; en computadora de dos en dos (400 como mínimo, 20 entre
 * ellas) y de una en una cuando no caben; con una sola, una columna de 560. Nada sale solo: sale con «Ya lo revisé».
 */
export function VistaPorRevisar({ cosas, revisadas, ver, puedeRevisar, rutaDeVenta, quitadasInicial, hojaInicial, accion }: Props) {
  const [vista, setVista] = useState<Ver>(ver);
  const [quitadas, setQuitadas] = useState<ReadonlySet<string>>(() => new Set(quitadasInicial));
  const deInicio = hojaInicial ? (cosas.find((c) => c.id === hojaInicial.id) ?? null) : null;
  const [hoja, setHoja] = useState({ cosa: deInicio, abierta: deInicio !== null, vez: 0 });
  const lista = cosas.filter((c) => !quitadas.has(c.id));
  const n = lista.length;

  const cambiar = (v: Ver) => {
    setVista(v);
    // En la dirección, para volver a la misma vista al recargar o al regresar (sin pedir otra vez la página).
    const url = new URL(window.location.href);
    if (v === 'revisado') url.searchParams.set('ver', 'revisado');
    else url.searchParams.delete('ver');
    window.history.replaceState(null, '', url);
  };

  return (
    <div className={cn('flex flex-col gap-4 lg:gap-6', COLUMNA_POR_REVISAR)}>
      <TituloPorRevisar>
        <Pista<Ver>
          label="Qué se ve"
          options={[
            { value: 'porrevisar', label: n ? `Por revisar · ${n}` : 'Por revisar' },
            { value: 'revisado', label: 'Ya revisado' },
          ]}
          value={vista}
          onChange={cambiar}
          // En celular y tableta, las dos pastillas del mismo ancho (`.pn.cel.p16 .p16-ps button{flex:1}`, p16.css:8).
          className="max-lg:[&>button]:basis-0"
        />
      </TituloPorRevisar>
      {vista === 'revisado' ? (
        <Rejilla una={revisadas.length === 1}>
          {revisadas.map((r, i) => (
            <Tarjeta key={r.id} i={i} c={r} rutaDeVenta={rutaDeVenta}>
              {/* La nota en la letra de las citas y quién · cuándo (`.p16-no`, p16.css:37-40). */}
              <div className="flex flex-col gap-2 border-t border-line pt-3.5">
                <p className="font-heading text-[1.0625rem] leading-[1.35] text-pretty">{r.nota}</p>
                <em className="flex items-center gap-2 text-[0.875rem] text-muted-ink not-italic">
                  <CircleCheck aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />
                  <span>{r.por}</span>
                </em>
              </div>
            </Tarjeta>
          ))}
        </Rejilla>
      ) : n === 0 ? (
        // Vacía: la pieza de «Nada te espera» del Inicio, en su tarjeta (`.p16-vc{padding:8px 16px}`, p16.css:40); en
        // computadora manda `.pn.pc .d-tj{padding:24px}` (libre-d.css:63, más específica).
        <div className={cn(TARJETA, 'px-4 py-2 lg:p-6')}>
          <NadaTeEspera titulo="Nada por revisar" renglon="Si un pago no cuadra, aparece aquí." />
        </div>
      ) : (
        <Rejilla una={n === 1}>
          {lista.map((c, i) => (
            <Tarjeta
              key={c.id}
              i={i}
              c={c}
              rutaDeVenta={rutaDeVenta}
              boton={
                puedeRevisar ? (
                  // `.c-bt.sec.d-ch` (libre-d.css:102): 44 de alto, 20 a los lados, 14; a la derecha (`.p16-ya`).
                  <Button variant="secondary" aria-haspopup="dialog" className="ml-auto h-11 px-5 text-[0.875rem]" onClick={() => setHoja((h) => ({ cosa: c, abierta: true, vez: h.vez + 1 }))}>
                    Ya lo revisé
                  </Button>
                ) : null
              }
            >
              {c.estado ? <Estado estado={c.estado} /> : null}
            </Tarjeta>
          ))}
        </Rejilla>
      )}
      {puedeRevisar ? (
        <HojaYaLoRevise
          abierta={hoja.abierta}
          cosa={hoja.cosa}
          vez={hoja.vez}
          inicial={hoja.vez === 0 ? hojaInicial : undefined}
          accion={accion}
          alCerrar={() => setHoja((h) => ({ ...h, abierta: false }))}
          alQuitar={(id) => setQuitadas((q) => new Set(q).add(id))}
        />
      ) : null}
    </div>
  );
}

/**
 * El título (`.p16-tit`, p16.css:4-5): 30 en celular y tableta; en computadora el de la línea, con «Dinero» arriba y la pista
 * (`children`) a la derecha (`titulo('Dinero', …)`, `.d-tit`, libre-d.css:55). También en «Cargando» y «No se pudo cargar».
 */
export function TituloPorRevisar({ children }: { children?: React.ReactNode }) {
  return (
    <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-5">
      <div className="min-w-0 pt-1 lg:pt-0">
        <Eyebrow className="max-lg:hidden">Dinero</Eyebrow>
        <h1 className={cn(TITULO_PAGINA, 'max-lg:text-[1.875rem] lg:mt-1')}>Por revisar</h1>
      </div>
      {children}
    </header>
  );
}

/** La lista (`.p16-li`, p16.css:9-11): de una en una con 14; en computadora, de dos en dos (400 como mínimo) con 20, o una columna de 560. */
function Rejilla({ una, children }: { una: boolean; children: React.ReactNode }) {
  return (
    <div className={cn('grid grid-cols-1 items-stretch gap-3.5 lg:mt-2 lg:gap-5', una ? 'lg:grid-cols-[minmax(0,35rem)]' : 'lg:grid-cols-[repeat(auto-fit,minmax(25rem,1fr))]')}>
      {children}
    </div>
  );
}

type Comun = { id: string; que: string | null; alumna: { id: string; nombre: string } | null; montoCents: number | null; cuando: string; ventaId: string | null; conRecibo: boolean };

/**
 * Una cosa (`.p16-co` sobre `.d-tj`, p16.css:18-34): la frase, quién con su inicial y cuánto, cuándo; lo de en medio
 * (`children`: cómo está o la nota) y abajo las ligas y el botón. Entra de abajo: 8 px en 220 ms, cada una 40 ms después
 * (p16.css:63-66); quieta con «menos movimiento».
 */
function Tarjeta({ c, i, rutaDeVenta, boton, children }: { c: Comun; i: number; rutaDeVenta?: string; boton?: React.ReactNode; children?: React.ReactNode }) {
  const quieta = useReducedMotion();
  const ficha = c.alumna ? `/panel/alumnas/${c.alumna.id}` : null;
  // Sin alumna, ni ficha ni venta; sin recibo vigente, tampoco la venta.
  const venta = c.alumna && c.ventaId && c.conRecibo && rutaDeVenta ? `${rutaDeVenta}/${c.ventaId}` : null;
  return (
    <motion.article
      initial={quieta ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: CURVA_UI, delay: Math.min(i, 4) * 0.04 }}
      className={cn(TARJETA, 'flex flex-col gap-3.5 p-5 text-left lg:p-6')}
    >
      {c.que ? <h3 className="text-lg leading-[1.3] font-medium text-pretty">{c.que}</h3> : null}
      <Datos c={c} />
      {children}
      {ficha || venta || boton ? (
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
          {ficha || venta ? (
            <span className="flex flex-wrap gap-x-[1.125rem]">
              {ficha ? <Liga href={ficha}>Ver su ficha</Liga> : null}
              {venta ? <Liga href={venta} aparte>Ver la venta</Liga> : null}
            </span>
          ) : null}
          {boton}
        </div>
      ) : null}
    </motion.article>
  );
}

/** Quién, cuánto y cuándo (`.p16-de`, p16.css:21-28): su inicial en el círculo arena de 44; sin alumna, el círculo de línea. */
function Datos({ c }: { c: Comun }) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3">
      {c.alumna ? (
        <Avatar name={c.alumna.nombre} className="row-span-2" />
      ) : (
        <span aria-hidden className="row-span-2 grid size-11 shrink-0 place-items-center rounded-full text-muted-ink shadow-[inset_0_0_0_1.5px_var(--line-2)]">
          <CircleHelp className="size-5" strokeWidth={1.8} />
        </span>
      )}
      {/* `.p16-n` (p16.css:25): 16 sin interlineado propio, con el 1.4 de la página (`.pn`, libre-linea.css:6). */}
      <b className="self-end text-base leading-[1.4] font-medium wrap-anywhere">{c.alumna ? c.alumna.nombre : 'No sabemos de quién\u00a0es'}</b>
      {c.montoCents !== null ? <b className="col-start-3 row-span-2 row-start-1 font-heading text-2xl leading-none font-normal whitespace-nowrap">{formatMXN(c.montoCents)}</b> : null}
      <em className="col-start-2 self-start text-[0.875rem] text-muted-ink not-italic">{c.cuando}</em>
    </div>
  );
}

/** Cómo está hoy ese dinero (`.p16-st`, p16.css:29-30): tras una línea fina, su ícono de 18 en tierra; sin caja ni pastilla. */
function Estado({ estado }: { estado: NonNullable<CosaDeLaVista['estado']> }) {
  const Icono = ICONO[estado.icono];
  return (
    <p className="flex items-start gap-2.5 border-t border-line pt-3.5 text-[0.9375rem] leading-[1.35]">
      <Icono aria-hidden className="mt-px size-[1.125rem] shrink-0 text-em" strokeWidth={1.8} />
      <span>{estado.frase}</span>
    </p>
  );
}

/**
 * La liga sin raya con su chevrón (`.p16-lg`, p16.css:33-34: 2 de espacio, chevrón de 16). Con `aparte` (el recibo, que es un
 * archivo y no una página), en otra pestaña y sin el router.
 */
function Liga({ href, aparte = false, children }: { href: string; aparte?: boolean; children: React.ReactNode }) {
  const dentro = (
    <>
      {children}
      <ChevronRight aria-hidden className="size-4" strokeWidth={1.8} />
    </>
  );
  const clase = cn(LIGA, 'gap-0.5');
  return aparte ? (
    <a href={href} target="_blank" rel="noopener" className={clase}>
      {dentro}
    </a>
  ) : (
    <Link href={href} className={clase}>
      {dentro}
    </Link>
  );
}
