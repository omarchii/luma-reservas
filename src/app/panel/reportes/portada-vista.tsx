import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Hueso } from '@/components/panel/forma';
import { Aro, porCiento } from '@/components/panel/reportes/aro';
import { Comparacion } from '@/components/panel/reportes/comparacion';
import { ETIQUETA, TARJETA, TarjetaReporte } from '@/components/panel/reportes/tarjeta';
import { hrefReporte } from '@/lib/panel/reportes/direccion';
import { conQueSeCompara, frase, ningunoSeAcabo, paquetesATiempo, periodoEnLista, renglonSeCompleta, sinClases } from '@/lib/panel/reportes/textos';
import { ocupacion, type ReporteClases } from '@/lib/reportes/clases';
import type { ReportePaquetes } from '@/lib/reportes/paquetes';
import { periodoDe, type Periodo } from '@/lib/reportes/periodo-fechas';
import { plural } from '@/lib/text';
import { cn } from '@/lib/utils';
import { ParteNoCargo } from './parte-no-cargo';

/*
 * La portada de Reportes (dibujo, punto 1, y su vuelta chica, 1, 2, 5 y 8): un número por parte, y cada tarjeta lleva a la
 * suya. Pura: recibe lo leído y pinta.
 */

/** Lo leído de una parte: `mal` si no cargó; sin ella (undefined) si a la persona no le toca. */
export type Lectura<T> = T | 'mal';
type DePaquetes = Pick<ReportePaquetes, 'ultimoMes' | 'primeraClase' | 'renuevaDias'> & { aTiempoHoy: readonly unknown[] };
export type PortadaVistaProps = {
  hoy: string;
  /** Este mes: el de la ocupación. */
  mes: Periodo;
  clases?: Lectura<Pick<ReporteClases, 'total' | 'anterior'>>;
  /** De los grupos solo se dice cuántas son. */
  alumnas?: Lectura<{ sinVenir: readonly unknown[]; noHanVuelto: readonly unknown[] }>;
  paquetes?: Lectura<DePaquetes>;
};

/** Una debajo de otra; desde 768 px (`md`, igual que los aros de Clases), dos a la par (usuario, 2026-12-29). Los cortes van en rem (`md` y 1101 px): Tailwind no ordena uno en px después de `ventana`, que va en rem, y ganaría `ventana`. */
const A_LA_PAR = 'grid gap-3.5 ventana:gap-5 md:grid-cols-[1fr_1fr]';
/** Las tres (`b-por`, rep-b.css): la ocupación a la izquierda con las otras dos a un lado; hasta 1100, arriba y a todo lo ancho. */
const REJILLA = `${A_LA_PAR} min-[68.8125rem]:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] min-[68.8125rem]:grid-rows-[auto_auto]`;
/** El lugar de la ocupación en esa rejilla, y su aire en computadora y tableta. */
const GRANDE = 'ventana:col-span-full ventana:p-10 min-[68.8125rem]:col-span-1 min-[68.8125rem]:row-span-2';

/** Lo que dice la ocupación junto a su aro. */
const DICE_OCUPACION = 'flex min-w-0 flex-col items-center gap-2.5 ventana:items-stretch ventana:gap-4';
const FRASE = 'font-heading text-[1.25rem] leading-[1.25] text-balance ventana:text-[1.625rem]';

export function PortadaVista({ hoy, mes, clases, alumnas, paquetes }: PortadaVistaProps) {
  return (
    // Sin una parte (z-p1 y z-p2, rep-r.css): la ocupación sola, a todo lo ancho; las otras dos, parejas.
    <div className={cn('reporte-entra', !clases ? A_LA_PAR : alumnas || paquetes ? REJILLA : 'grid')}>
      {clases && <Clases leido={clases} mes={mes} hoy={hoy} sola={!alumnas && !paquetes} />}
      {alumnas && <Alumnas leido={alumnas} />}
      {paquetes && <Paquetes leido={paquetes} hoy={hoy} />}
    </div>
  );
}

function Clases({ leido, mes, hoy, sola }: { leido: Exclude<PortadaVistaProps['clases'], undefined>; mes: Periodo; hoy: string; sola: boolean }) {
  const lugar = sola ? 'ventana:p-10' : GRANDE;
  if (leido === 'mal') return <NoCargo id="portada-clases" titulo="Ocupación" className={lugar} />;
  const ahora = ocupacion(leido.total);
  return (
    <Tarjeta id="portada-clases" href={hrefReporte('clases', null)} className={cn(lugar, 'items-center text-center ventana:flex-row ventana:gap-10 ventana:text-left')}>
      <Aro tamano="grande" pct={ahora.pct} valor={porCiento(ahora.pct)} debajo={ahora.pct === null ? undefined : `${ahora.n} de ${ahora.de}`} />
      <div className={DICE_OCUPACION}>
        <Etiqueta de="este mes">Ocupación</Etiqueta>
        <p className={FRASE}>{ahora.pct === null ? sinClases(mes) : frase(ahora.pct, ahora.n)}</p>
        <Comparacion con={conQueSeCompara(mes, hoy)} antes={leido.anterior && ocupacion(leido.anterior).pct} ahora={ahora.pct} />
        <Ver>Ver clases</Ver>
      </div>
    </Tarjeta>
  );
}

function Alumnas({ leido }: { leido: Exclude<PortadaVistaProps['alumnas'], undefined> }) {
  if (leido === 'mal') return <NoCargo id="portada-alumnas" titulo="Alumnas" />;
  return (
    <Tarjeta id="portada-alumnas" href="/panel/reportes/alumnas">
      <DeAlumnas sinVenir={leido.sinVenir.length} noHanVuelto={leido.noHanVuelto.length} />
    </Tarjeta>
  );
}

function DeAlumnas({ sinVenir, noHanVuelto }: { sinVenir: number; noHanVuelto: number }) {
  const NUMERO = 'flex flex-col gap-1.5 leading-[1.25]';
  const CIFRA = 'font-heading text-[2.5rem] leading-[1.1] font-normal ventana:text-[3rem]';
  return (
    <>
      <Etiqueta de="hoy">Alumnas</Etiqueta>
      <div className="grid grid-cols-[1fr_1fr] gap-5">
        <div className={NUMERO}>
          <b className={CIFRA}>{sinVenir}</b>
          <span className="text-[1rem] text-muted-ink">sin venir</span>
        </div>
        <div className={cn(NUMERO, 'border-l border-line pl-5')}>
          <b className={CIFRA}>{noHanVuelto}</b>
          <span className="text-[1rem] text-muted-ink">no han vuelto</span>
        </div>
      </div>
      {/* En una columna, abajo queda el mismo aire que arriba: el alto de la liga (44) sobra bajo su letra (usuario, 2026-12-30). */}
      <Ver className="max-md:-mb-3">Ver alumnas</Ver>
    </>
  );
}

const FILA = 'flex-row items-center gap-6';
const DICE = 'flex min-w-0 flex-col gap-2';
const CUANTOS = 'text-[1rem] text-muted-ink';

/** La renovación del último mes completo (spec 4b §7.2); si todavía no hay ninguno, cuántos paquetes siguen a tiempo. */
function Paquetes({ leido, hoy }: { leido: Exclude<PortadaVistaProps['paquetes'], undefined>; hoy: string }) {
  if (leido === 'mal') return <NoCargo id="portada-paquetes" titulo="Renovación" />;
  if (!leido.ultimoMes) {
    const [n, primera] = [leido.aTiempoHoy.length, leido.primeraClase];
    return (
      <Tarjeta id="portada-paquetes" href={hrefReporte('paquetes', null)} className={FILA}>
        <Aro tamano="medio" pct={0} tierra={n > 0 ? 100 : 0} valor={n} />
        <div className={DICE}>
          <Etiqueta>Renovación</Etiqueta>
          <p className={CUANTOS}>{paquetesATiempo(n)}</p>
          {primera && <p className="text-[0.875rem] text-muted-ink">{renglonSeCompleta(primera, leido.renuevaDias, hoy)}</p>}
          <Ver>Ver paquetes</Ver>
        </div>
      </Tarjeta>
    );
  }
  const { mes, renovacion: r, anterior } = leido.ultimoMes;
  const suyo = { tipo: 'mes', dia: mes.desde } as const;
  const periodo = periodoDe(suyo, hoy)!; // un mes que ya pasó siempre se entiende
  return (
    <Tarjeta id="portada-paquetes" href={hrefReporte('paquetes', suyo)} className={FILA}>
      <Aro tamano="medio" pct={r.pct} valor={porCiento(r.pct)} />
      <div className={DICE}>
        <Etiqueta de={periodoEnLista(periodo, hoy)}>Renovación</Etiqueta>
        <p className={CUANTOS}>{r.de === 0 ? ningunoSeAcabo(periodo, hoy) : `${r.si} de ${plural(r.de, 'paquete', 'paquetes')}`}</p>
        <Comparacion con={conQueSeCompara(periodo, hoy)} antes={anterior?.pct} ahora={r.pct} />
        <Ver>Ver paquetes</Ver>
      </div>
    </Tarjeta>
  );
}

/** Toda la tarjeta es la liga (`a.b-tj`): en computadora sube 3 px bajo el cursor. */
function Tarjeta({ id, href, className, children }: { id: string; href: string; className?: string; children: ReactNode }) {
  return (
    <Link
      id={id}
      href={href}
      className={cn(
        TARJETA,
        'group/ver outline-none focus-visible:ring-2 focus-visible:ring-(--em) focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        'motion-safe:transition-[translate,box-shadow] motion-safe:duration-250 motion-safe:ease-ui lg:hover:shadow-[0_14px_34px_rgba(178,102,90,.12)] motion-safe:lg:hover:-translate-y-[3px] motion-safe:active:translate-y-px',
        className,
      )}
    >
      {children}
    </Link>
  );
}

/** «OCUPACIÓN · este mes». */
function Etiqueta({ de, children }: { de?: string; children: ReactNode }) {
  return (
    <p className={ETIQUETA}>
      {children}
      {de && <span className="font-normal tracking-[.04em] normal-case"> · {de}</span>}
    </p>
  );
}

/** «Ver clases ›» (`b-ver`): en celular no sale, la tarjeta entera ya se toca. */
function Ver({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <span className={cn('hidden min-h-11 items-center gap-2 text-[0.875rem] font-medium ventana:inline-flex lg:group-hover/ver:text-em', className)}>
      {children}
      <ChevronRight
        aria-hidden
        className="size-[1.125rem] text-muted-ink motion-safe:transition-[translate] motion-safe:duration-200 motion-safe:ease-ui lg:group-hover/ver:text-em motion-safe:lg:group-hover/ver:translate-x-[3px]"
        strokeWidth={1.8}
      />
    </span>
  );
}

function NoCargo({ id, titulo, className }: { id: string; titulo: string; className?: string }) {
  return (
    <TarjetaReporte aria-label={titulo} className={className}>
      <Etiqueta>{titulo}</Etiqueta>
      <ParteNoCargo tarjeta={id} />
    </TarjetaReporte>
  );
}

/**
 * Lo de una tarjeta, sin verse, para que la de los huesos mida lo mismo a cada ancho y no brinque al cargar (usuario,
 * 2026-12-30); encima, sus huesos, al centro.
 */
function Molde({ className, huesos, deHuesos = 'gap-3', children }: { className: string; huesos: ReactNode; deHuesos?: string; children: ReactNode }) {
  return (
    <div className="relative w-full">
      <div className={cn('invisible', className)}>{children}</div>
      <div className={cn('absolute inset-0 flex flex-col justify-center', deHuesos)}>{huesos}</div>
    </div>
  );
}

/** Cargando la portada: los huesos de sus tres tarjetas (`cargando`, rep-r-3.js), cada una del tamaño de la suya con datos comunes. */
export function HuesosDePortada() {
  const chica = (
    <>
      <Hueso alto={14} ancho="30%" />
      <Hueso alto={44} ancho="70%" />
      <Hueso alto={16} ancho="40%" />
    </>
  );
  return (
    <div className="flex flex-col gap-6">
      <p role="status" className="-my-3 text-[0.8125rem] leading-[1.4] text-muted-ink">
        Cargando los reportes…
      </p>
      <div aria-hidden className={REJILLA}>
        <TarjetaReporte className={cn(GRANDE, 'items-center ventana:flex-row ventana:gap-10')}>
          <Hueso alto={232} className="size-[11.75rem]! shrink-0 rounded-full ventana:size-[14.5rem]!" />
          <Molde
            className={DICE_OCUPACION}
            deHuesos="items-center gap-2.5 ventana:items-start ventana:gap-4"
            huesos={
              <>
                <Hueso alto={14} ancho="40%" />
                <Hueso alto={26} ancho="90%" />
                <Hueso alto={16} ancho="60%" />
              </>
            }
          >
            <Etiqueta de="este mes">Ocupación</Etiqueta>
            <p className={FRASE}>{frase(79, 79)}</p>
            <Comparacion con="En febrero" antes={75} ahora={79} />
            <Ver>Ver clases</Ver>
          </Molde>
        </TarjetaReporte>
        <TarjetaReporte>
          <Molde className="flex flex-col gap-4" huesos={chica}>
            <DeAlumnas sinVenir={7} noHanVuelto={12} />
          </Molde>
        </TarjetaReporte>
        <TarjetaReporte className="justify-center">
          <Molde className={cn('flex', FILA)} huesos={chica}>
            <Aro tamano="medio" pct={64} valor={porCiento(64)} />
            <div className={DICE}>
              <Etiqueta de="marzo">Renovación</Etiqueta>
              <p className={CUANTOS}>16 de 25 paquetes</p>
              <Comparacion con="En febrero" antes={61} ahora={64} />
              <Ver>Ver paquetes</Ver>
            </div>
          </Molde>
        </TarjetaReporte>
      </div>
    </div>
  );
}
