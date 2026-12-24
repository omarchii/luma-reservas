'use client';

import { Banknote, ChevronRight, CircleCheck, CircleHelp, Clock, Landmark, RotateCw, TriangleAlert, type LucideIcon } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useState } from 'react';
import { Eyebrow, TITULO_PAGINA } from '@/components/kit/page-head';
import { Pista } from '@/components/kit/pista';
import { LIGA } from '@/components/kit/renglon-dato';
import { Button } from '@/components/ui/button';
import type { ActionResult } from '@/lib/action-result';
import { CURVA_UI } from '@/lib/curva';
import type { DevueltoFuera } from '@/lib/dinero/devuelto-fuera';
import type { IconoEstado } from '@/lib/panel/por-revisar/frases';
import type { CosaDeLaVista, RevisadaDeLaVista } from '@/lib/panel/por-revisar/vista';
import { cn } from '@/lib/utils';
import { NadaTeEspera } from '../inicio/te-esperan';
import { DatosDeCosa } from './datos-de-cosa';
import { HojaYaLoRevise, type InicialHoja } from './hoja-ya-lo-revise';
import { HojaYaSeDevolvio, type InicialDevuelto } from './hoja-ya-se-devolvio';
import { BOTON_DEVUELTO, delMismoPago } from './logica-devuelto';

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
/** En dos columnas o más: los cuatro renglones de la rejilla, cada parte pegada arriba del suyo (las ligas y los botones, abajo). */
const ALINEADA = '@min-[51.25rem]/cosas:row-span-4 @min-[51.25rem]/cosas:grid @min-[51.25rem]/cosas:grid-cols-1 @min-[51.25rem]/cosas:grid-rows-subgrid @min-[51.25rem]/cosas:items-start';
/** En tableta (600 a 1023) todo va en una columna de 560 al centro (`.p16-tab`, p16.css:12); también «Cargando» y «No se pudo cargar». */
export const COLUMNA_POR_REVISAR = 'min-[600px]:max-lg:mx-auto min-[600px]:max-lg:w-full min-[600px]:max-lg:max-w-[35rem]';

type Props = {
  cosas: CosaDeLaVista[];
  revisadas: RevisadaDeLaVista[];
  /** La vista con la que abre (`?ver=revisado`). */
  ver: Ver;
  /** `caja.reembolsar`: sin él, la misma lista con sus ligas y sin «Ya lo revisé» ni «Ya se devolvió» (DIBUJO-q §4.8; DIBUJO-v §3). */
  puedeRevisar: boolean;
  /**
   * «Ver la venta» (T8): la dirección del recibo de una venta, sin el id (`${rutaDeVenta}/${ventaId}`); se abre en otra
   * pestaña. Sale solo si la venta tiene recibo vigente. El muestrario solo la pasa en «Ya se devolvió»; en sus demás vistas la liga no sale.
   */
  rutaDeVenta?: string;
  /** Solo el muestrario y las pruebas: lo que ya salió de la lista, y la hoja abierta en un paso. */
  quitadasInicial?: string[];
  hojaInicial?: { id: string } & InicialHoja;
  devueltoInicial?: { id: string } & InicialDevuelto;
  accion?: (input: { id: string; nota: string }) => Promise<ActionResult>;
  accionDevuelto?: (input: { id: string }) => Promise<ActionResult<DevueltoFuera>>;
};

/** `.c-bt.sec.d-ch` (libre-d.css:102): 44 de alto, 20 a los lados, 14. */
const BOTON_TARJETA = 'h-11 px-5 text-[0.875rem]';

/**
 * «Por revisar» (H7, T4; p16rev, p16.js:79-93; DIBUJO-q §4, 3 a 11 y 15). El título y la pista con «Por revisar · N» y «Ya
 * revisado»: en celular y tableta a lo ancho, cada letrero al centro de su pastilla; en computadora, a la derecha del
 * título, con «Dinero» arriba. Las tarjetas de una en una con 14; en computadora de dos en dos (400 como mínimo, 20 entre
 * ellas) y de una en una cuando no caben; con una sola, una columna de 560. Nada sale solo: sale con «Ya lo revisé» o,
 * en un pago de más, con «Ya se devolvió» (DIBUJO-v).
 */
export function VistaPorRevisar({ cosas, revisadas, ver, puedeRevisar, rutaDeVenta, quitadasInicial, hojaInicial, devueltoInicial, accion, accionDevuelto }: Props) {
  const [vista, setVista] = useState<Ver>(ver);
  const [quitadas, setQuitadas] = useState<ReadonlySet<string>>(() => new Set(quitadasInicial));
  const idInicial = (hojaInicial ?? devueltoInicial)?.id;
  const deInicio = cosas.find((c) => c.id === idInicial) ?? null;
  const [hoja, setHoja] = useState<{ cual: 'revise' | 'devuelto'; cosa: CosaDeLaVista | null; abierta: boolean; vez: number }>({
    cual: devueltoInicial ? 'devuelto' : 'revise',
    cosa: deInicio,
    abierta: deInicio !== null,
    vez: 0,
  });
  const abrir = (cual: 'revise' | 'devuelto', cosa: CosaDeLaVista) => setHoja((h) => ({ cual, cosa, abierta: true, vez: h.vez + 1 }));
  const cerrar = () => setHoja((h) => ({ ...h, abierta: false }));
  const quitar = (ids: string[]) => setQuitadas((q) => new Set([...q, ...ids]));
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
              <div className="row-start-3 flex flex-col gap-2 border-t border-line pt-3.5">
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
              dosBotones={c.pagoPorAnotar !== null}
              botones={
                puedeRevisar ? (
                  <>
                    <Button variant="secondary" aria-haspopup="dialog" className={BOTON_TARJETA} onClick={() => abrir('revise', c)}>
                      Ya lo revisé
                    </Button>
                    {c.pagoPorAnotar ? (
                      <Button variant="secondary" aria-haspopup="dialog" className={BOTON_TARJETA} onClick={() => abrir('devuelto', c)}>
                        {BOTON_DEVUELTO}
                      </Button>
                    ) : null}
                  </>
                ) : null
              }
            >
              <Estado estado={c.estado} />
            </Tarjeta>
          ))}
        </Rejilla>
      )}
      {puedeRevisar ? (
        <>
          <HojaYaLoRevise
            abierta={hoja.abierta && hoja.cual === 'revise'}
            cosa={hoja.cosa}
            vez={hoja.vez}
            inicial={hoja.vez === 0 ? hojaInicial : undefined}
            accion={accion}
            alCerrar={cerrar}
            alQuitar={(id) => quitar([id])}
          />
          <HojaYaSeDevolvio
            abierta={hoja.abierta && hoja.cual === 'devuelto'}
            cosa={hoja.cosa}
            vez={hoja.vez}
            inicial={hoja.vez === 0 ? devueltoInicial : undefined}
            accion={accionDevuelto}
            alCerrar={cerrar}
            alQuitar={(cuales) => hoja.cosa && quitar(cuales === 'pago' ? delMismoPago(cosas, hoja.cosa) : [hoja.cosa.id])}
          />
        </>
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

/**
 * La lista (`.p16-li`, p16.css:9-11): de una en una con 14; en computadora, de dos en dos (400 como mínimo) con 20, o una
 * columna de 560. Con más de una tarjeta es el contenedor `cosas`: desde 51.25rem de ancho (dos de 25 y los 1.25 de en
 * medio: ya hay dos columnas) las tarjetas de un renglón comparten sus alturas (ver `Tarjeta`).
 */
function Rejilla({ una, children }: { una: boolean; children: React.ReactNode }) {
  return (
    <div className={cn('lg:mt-2', !una && '@container/cosas')}>
      <div className={cn('grid grid-cols-1 items-stretch gap-3.5 lg:gap-5', una ? 'lg:grid-cols-[minmax(0,35rem)]' : 'lg:grid-cols-[repeat(auto-fit,minmax(25rem,1fr))]')}>
        {children}
      </div>
    </div>
  );
}

type Comun = { id: string; que: string | null; alumna: { id: string; nombre: string } | null; montoCents: number | null; cuando: string; ventaId: string | null; conRecibo: boolean };

/**
 * Una cosa (`.p16-co` sobre `.d-tj`, p16.css:18-34): la frase, quién con su inicial y cuánto, cuándo; lo de en medio
 * (`children`: cómo está o la nota) y abajo las ligas y los botones. Entra de abajo: 8 px en 220 ms, cada una 40 ms después
 * (p16.css:63-66); quieta con «menos movimiento».
 *
 * En dos columnas o más (dibujo aprobado el 2026-12-24, 1798122201-2157), la tarjeta ocupa cuatro renglones de la rejilla y
 * toma de ella sus alturas (`subgrid`): 1, el título; 2, quién y cuánto; 3, la línea con la frase o la nota; 4, ligas y
 * botones. Así coinciden con los de al lado, tenga el título una línea o dos, sin alto fijo. Cada parte dice su renglón
 * (`row-start-*`, que en una columna no hace nada) para que la tarjeta sin título o sin frase no se recorra.
 */
function Tarjeta({ c, i, rutaDeVenta, botones, dosBotones = false, children }: { c: Comun; i: number; rutaDeVenta?: string; botones?: React.ReactNode; dosBotones?: boolean; children?: React.ReactNode }) {
  const quieta = useReducedMotion();
  const ficha = c.alumna ? `/panel/alumnas/${c.alumna.id}` : null;
  // Sin alumna, ni ficha ni venta; sin recibo vigente, tampoco la venta.
  const venta = c.alumna && c.ventaId && c.conRecibo && rutaDeVenta ? `${rutaDeVenta}/${c.ventaId}` : null;
  return (
    <motion.article
      initial={quieta ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: CURVA_UI, delay: Math.min(i, 4) * 0.04 }}
      className={cn(TARJETA, 'flex flex-col gap-3.5 p-5 text-left lg:p-6', ALINEADA)}
    >
      {c.que ? <h3 className="row-start-1 text-lg leading-[1.3] font-medium text-pretty">{c.que}</h3> : null}
      <DatosDeCosa c={c} className="row-start-2" />
      {children}
      {ficha || venta || botones ? (
        // Si no caben junto a las ligas, los botones bajan a su renglón, a 6; los dos juntos, en celular y tableta, a 10
        // (`.p16d-co .p16-ac`, p16d.css:6).
        <div className={cn('row-start-4 mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5', dosBotones && 'max-lg:gap-y-2.5')}>
          {ficha || venta ? (
            <span className="flex flex-wrap gap-x-[1.125rem]">
              {ficha ? <Liga href={ficha}>Ver su ficha</Liga> : null}
              {venta ? <Liga href={venta} aparte>Ver la venta</Liga> : null}
            </span>
          ) : null}
          {/* A la derecha, juntos, 8 entre ellos (`.p16d-bs`, p16d.css:4). */}
          {botones ? <span className="ml-auto flex flex-wrap justify-end gap-2">{botones}</span> : null}
        </div>
      ) : null}
    </motion.article>
  );
}

/**
 * Cómo está hoy ese dinero (`.p16-st`, p16.css:29-30): tras una línea fina, su ícono de 18 en tierra; sin caja ni pastilla. Si
 * cambia con la tarjeta ya puesta (se anotó una parte), la frase nueva entra de abajo: 6 px en 450 ms (`.p16d-nv`, p16d.css:19-22).
 */
function Estado({ estado }: { estado: CosaDeLaVista['estado'] }) {
  const quieta = useReducedMotion();
  const [primera] = useState(estado?.frase);
  // Sin frase: en dos columnas o más, solo la línea, donde la llevan las de al lado; en una, nada.
  if (!estado) return <span aria-hidden className="row-start-3 hidden border-t border-line @min-[51.25rem]/cosas:block" />;
  const Icono = ICONO[estado.icono];
  return (
    <p className="row-start-3 flex items-start gap-2.5 border-t border-line pt-3.5 text-[0.9375rem] leading-[1.35]">
      <Icono aria-hidden className="mt-px size-[1.125rem] shrink-0 text-em" strokeWidth={1.8} />
      <motion.span key={estado.frase} initial={quieta || estado.frase === primera ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: CURVA_UI }}>
        {estado.frase}
      </motion.span>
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
