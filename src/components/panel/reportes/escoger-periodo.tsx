'use client';

import { Calendar, CalendarDays, CalendarRange, CalendarSearch, Calendars, ChevronDown, ChevronRight, type LucideIcon } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useId, useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactNode } from 'react';
import { CajaGrande, claseDeCaja, DentroDeCaja } from '@/components/panel/caja-grande';
import { CampoFecha, useCalendario } from '@/components/panel/campo-fecha';
import { Desplegable, OpcionDeLista } from '@/components/panel/desplegable';
import { BotonesHoja, CuerpoHojaD33, HojaD33 } from '@/components/panel/hoja-d33';
import { Aro } from '@/components/publish/spinner';
import { Button } from '@/components/ui/button';
import { describedBy } from '@/lib/aria-campo';
import { dayMonth, studioDate } from '@/lib/booking/time';
import { diaDeMes } from '@/lib/fechas-es';
import { leerPeriodo } from '@/lib/panel/reportes/direccion';
import { botonDeFechas, conBorrador, opcionesDePeriodo, ponerFecha, type DosFechas, type IconoDePeriodo, type OpcionDePeriodo } from '@/lib/panel/reportes/opciones-periodo';
import { nombrePeriodo, renglonPeriodo, type MesParaEscoger } from '@/lib/panel/reportes/textos';
import type { Seleccion } from '@/lib/reportes/periodo-fechas';
import { useDesktop } from '@/lib/use-desktop';
import { cn } from '@/lib/utils';
import { BajarCargando } from './bajar-excel';
import { CabezaReporte } from './cabeza';
import { useEsperaDePeriodo, yaTarda } from './espera';
import { ETIQUETA } from './tarjeta';

/** Los pasos de la hoja: la lista, los meses de «Otro mes» y las dos fechas. */
export type PasoDePeriodo = 'lista' | 'meses' | 'fechas';

const TITULO: Record<PasoDePeriodo, string> = { lista: '¿Qué periodo quieres ver?', meses: 'Otro mes', fechas: 'Otras fechas' };
const ICONO: Record<IconoDePeriodo, LucideIcon> = { semana: CalendarRange, 'este-mes': CalendarDays, mes: Calendar, 'otro-mes': Calendars, fechas: CalendarSearch };
const SIN_FECHAS: DosFechas = { desde: '', hasta: '' };

/** El botón del periodo (`r-per`, rep-comun.css). */
const BOTON =
  'inline-flex min-h-11 items-center gap-2 rounded-full bg-surface px-4 text-[0.9375rem] font-medium shadow-card outline-none transition-[scale,color] duration-[160ms] ease-ui focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink active:scale-[.97] motion-reduce:transition-none lg:hover:text-em';

/** `espera`: la rueda en el lugar del calendario, del mismo tamaño (`s-gi`, rep-s.css), para que el botón no cambie de ancho. */
function DentroDelBoton({ nombre, abierta = false, espera = false }: { nombre: string; abierta?: boolean; espera?: boolean }) {
  return (
    <>
      {espera ? (
        <span className="grid size-[1.125rem] shrink-0 animate-[luma-pop_.2s_var(--e-ui)_backwards] text-em">
          <Aro className="size-full" />
        </span>
      ) : (
        <CalendarDays aria-hidden className="size-[1.125rem] shrink-0 text-em" strokeWidth={1.8} />
      )}
      <span>{nombre}</span>
      <ChevronDown aria-hidden strokeWidth={1.8} className={cn('size-[1.125rem] shrink-0 transition-[rotate] duration-200 ease-ui motion-reduce:transition-none', abierta && 'rotate-180')} />
    </>
  );
}

export type EscogerPeriodoProps = {
  /** El día de Cancún con que se armó la pantalla. */
  hoy: string;
  /** El día 1 de cada mes con clases dadas, del más reciente al más viejo (`mesesDeReportes`). */
  meses: readonly string[];
  /** Solo el muestrario: abierta en ese paso y con esas fechas. */
  inicial?: { paso: PasoDePeriodo; fechas?: DosFechas };
};

/**
 * El periodo de un reporte (dibujo de Reportes, punto 2, y su vuelta chica, 5 a 7): el botón y, al tocarlo, una hoja en
 * celular, una ventana en tableta y una lista bajo el botón en computadora. Escoger cierra y cambia la dirección con push:
 * Atrás regresa al periodo anterior. Mientras llega, el botón dice el pedido, y la lista lo marca (`EsperaDePeriodo`).
 */
export function EscogerPeriodo({ hoy, meses, inicial }: EscogerPeriodoProps) {
  const { periodo: visto, pedido, fase, pedir } = useEsperaDePeriodo();
  const periodo = pedido ?? visto;
  const escritorio = useDesktop(); // `null` antes de saberlo: como celular
  const [abierta, setAbierta] = useState(!!inicial);
  const [paso, setPaso] = useState<PasoDePeriodo>(inicial?.paso ?? 'lista');
  const [fechas, setFechas] = useState<DosFechas>(inicial?.fechas ?? SIN_FECHAS);
  // Lo que se teclea en un campo a la vista. Se confirma al salir o con Enter: a medio año «0002» ya es una fecha válida.
  const [borrador, setBorrador] = useState<{ caja: keyof DosFechas; dia: string } | null>(null);
  const puesta = useRef<HTMLButtonElement>(null);
  const idError = useId();
  const { opciones, otroMes } = opcionesDePeriodo(periodo, hoy, meses);
  const vistas = borrador ? conBorrador(fechas, borrador.caja, borrador.dia, hoy) : fechas;
  const boton = botonDeFechas(vistas, hoy);
  const largo = botonDeFechas(fechas, hoy).largo; // el error espera a que se confirme

  // Cada vez abre en la lista y sin fechas; al cerrarse, lo de adentro se queda mientras se va.
  const alCambiar = (abre: boolean) => {
    if (abre) {
      setPaso('lista');
      setFechas(SIN_FECHAS);
      setBorrador(null);
    }
    setAbierta(abre);
  };
  const ver = (s: Seleccion | null) => {
    setAbierta(false);
    pedir(s);
  };

  const dentro: Record<PasoDePeriodo, () => ReactNode> = {
    lista: () => <Opciones opciones={opciones} puestaRef={puesta} alEscoger={(va) => ('paso' in va ? setPaso(va.paso) : ver(va.ver))} />,
    meses: () => <Meses anos={otroMes ?? []} puesto={periodo.tipo === 'mes' && !periodo.enCurso ? periodo.desde : null} alEscoger={(dia) => ver({ tipo: 'mes', dia })} />,
    fechas: () => (
      <div className="grid grid-cols-2 gap-3">
        {(['desde', 'hasta'] as const).map((caja) => (
          <CajaDeFecha
            key={caja}
            etiqueta={caja === 'desde' ? 'Del' : 'Al'}
            valor={borrador?.caja === caja ? borrador.dia : fechas[caja]}
            max={hoy}
            error={largo ? idError : null}
            linea={escritorio === true}
            alCambiar={(dia) => setFechas((f) => ponerFecha(f, caja, dia, hoy))}
            alTeclear={(dia) => setBorrador({ caja, dia })}
            alConfirmar={() => {
              if (borrador?.caja !== caja) return;
              setFechas((f) => ponerFecha(f, caja, borrador.dia, hoy));
              setBorrador(null);
            }}
          />
        ))}
      </div>
    ),
  };
  const cuerpo = (
    <Paso key={paso} titulo={TITULO[paso]} toma={paso !== (inicial?.paso ?? 'lista')}>
      {dentro[paso]()}
    </Paso>
  );
  // «Otras fechas» lleva su botón y, si pasan de un año, su error solo.
  const pie =
    paso === 'fechas'
      ? {
          error: largo ? 'Escoge un año o menos.' : null,
          idError,
          botones: (
            <BotonesHoja
              principal={
                // Con dos años en el texto no cabe en un renglón: el botón crece.
                <Button disabled={!boton.listo} onClick={() => ver({ tipo: 'fechas', ...vistas })} className="h-auto min-h-12 max-w-full py-2 text-balance whitespace-normal">
                  {boton.texto}
                </Button>
              }
            />
          ),
        }
      : { botones: null };
  const enBoton = <DentroDelBoton nombre={nombrePeriodo(periodo, hoy)} abierta={abierta} espera={yaTarda(fase)} />;
  const ocupado = !!pedido || undefined;

  if (escritorio === true) {
    return (
      <Desplegable
        abierta={abierta}
        onOpenChange={alCambiar}
        boton={{ className: BOTON, children: enBoton, 'aria-busy': ocupado }}
        titulo={paso === 'lista' ? 'Periodo' : TITULO[paso]}
        tituloALaVista={paso !== 'lista'}
        alinear="end"
        initialFocus={puesta}
        className={cn(paso !== 'lista' && 'flex flex-col gap-4 py-5')}
      >
        <CuerpoHojaD33 {...pie}>{cuerpo}</CuerpoHojaD33>
      </Desplegable>
    );
  }
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-expanded={abierta} aria-busy={ocupado} onClick={() => alCambiar(true)} className={BOTON}>
        {enBoton}
      </button>
      {/* Sin ícono y con ✕ (D-67: es para escoger), como el filtro de Alumnas. */}
      <HojaD33 open={abierta} onOpenChange={alCambiar} icono={null} titulo={TITULO[paso]} centrado sinSalida {...pie}>
        {paso === 'lista' ? <div className="rounded-card bg-surface px-5 py-3 shadow-card">{cuerpo}</div> : cuerpo}
      </HojaD33>
    </>
  );
}

/** Lo de un paso. Al pasar de la lista a otro, el foco entra aquí: el botón que se tocó ya no está. */
function Paso({ titulo, toma, children }: { titulo: string; toma: boolean; children: ReactNode }) {
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (toma) caja.current?.focus({ preventScroll: true });
  }, [toma]);
  return (
    <div ref={caja} role="group" aria-label={titulo} tabIndex={-1} className="outline-none">
      {children}
    </div>
  );
}

function Opciones({ opciones, puestaRef, alEscoger }: { opciones: OpcionDePeriodo[]; puestaRef: React.Ref<HTMLButtonElement>; alEscoger: (va: OpcionDePeriodo['va']) => void }) {
  return (
    <div className="flex flex-col">
      {opciones.map((o) => {
        const Icono = ICONO[o.icono];
        return (
          <OpcionDeLista
            key={o.clave}
            ref={o.puesta ? puestaRef : undefined}
            puesta={o.puesta}
            icono={<Icono className="size-5" strokeWidth={1.8} />}
            nombre={o.nombre}
            frase={o.frase}
            onClick={() => alEscoger(o.va)}
            className="transition-[scale] duration-[160ms] ease-ui active:scale-[.985] motion-reduce:transition-none"
            fin={'paso' in o.va ? <ChevronRight aria-hidden className="size-[1.125rem] shrink-0 text-muted-ink" strokeWidth={1.8} /> : null}
          />
        );
      })}
    </div>
  );
}

/** «Otro mes»: un botón por mes, por año (`v-ms`, rep-v.css). */
function Meses({ anos, puesto, alEscoger }: { anos: { ano: string; meses: MesParaEscoger[] }[]; puesto: string | null; alEscoger: (dia: string) => void }) {
  return (
    <div className="flex flex-col gap-5">
      {anos.map(({ ano, meses }) => (
        <div key={ano} role="group" aria-label={ano} className="flex flex-col gap-2.5">
          <p className={cn(ETIQUETA, 'text-center leading-[1.4]')}>{ano}</p>
          <div className="grid grid-cols-4 gap-2">
            {meses.map((m) => {
              const on = m.dia === puesto;
              return (
                <button
                  key={m.dia}
                  type="button"
                  aria-pressed={on}
                  aria-label={m.nombre}
                  onClick={() => alEscoger(m.dia)}
                  className={cn(
                    'grid min-h-12 place-items-center rounded-full text-center text-[0.9375rem] font-medium outline-none transition-[scale,color,background-color] duration-[160ms] ease-ui focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink active:scale-95 motion-reduce:transition-none lg:min-h-11',
                    on ? 'bg-ink text-luma-ivory' : 'bg-surface shadow-card lg:shadow-[inset_0_0_0_1px_var(--line)] lg:hover:text-em',
                  )}
                >
                  {m.corto}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

type CajaDeFechaProps = {
  etiqueta: 'Del' | 'Al';
  valor: string;
  max: string;
  error: string | null;
  linea: boolean;
  /** Se escogió en el calendario. */
  alCambiar: (dia: string) => void;
  /** Con el campo a la vista: lo que lleva tecleado ('' si está a medias) y, al salir o con Enter, que ya es esa. */
  alTeclear: (dia: string) => void;
  alConfirmar: () => void;
};

/** Una de las dos fechas (`z-fe`, rep-r.css): toda la caja abre el calendario del aparato, como en la hoja «Ajustar». */
function CajaDeFecha({ etiqueta, valor, max, error, linea, alCambiar, alTeclear, alConfirmar }: CajaDeFechaProps) {
  const { campo, sinCalendario, abrir } = useCalendario();
  const icono = <Calendar aria-hidden />;
  const elCampo = (
    <CampoFecha
      ref={campo}
      aLaVista={sinCalendario}
      aria-label={etiqueta}
      aria-invalid={!!error || undefined}
      aria-describedby={describedBy(error)}
      max={max}
      value={valor}
      {...(sinCalendario
        ? {
            onChange: (e: ChangeEvent<HTMLInputElement>) => alTeclear(e.target.value),
            onBlur: alConfirmar,
            onKeyDown: (e: KeyboardEvent) => e.key === 'Enter' && alConfirmar(),
          }
        : { onChange: (e: ChangeEvent<HTMLInputElement>) => e.target.value && alCambiar(e.target.value) })}
    />
  );
  if (sinCalendario) {
    return <CajaGrande icono={icono} valor={<span className="relative self-stretch">{elCampo}</span>} etiqueta={etiqueta} mal={!!error} linea={linea} />;
  }
  return (
    <div className="relative min-w-0">
      <button
        type="button"
        onClick={abrir}
        aria-label={`${etiqueta}${valor ? ` ${diaDeMes(valor)} de ${valor.slice(0, 4)}` : ''}. Elegir fecha`}
        aria-describedby={describedBy(error)}
        className={cn(claseDeCaja({ mal: !!error, linea }), 'w-full outline-none transition-[scale,box-shadow] duration-[160ms] ease-ui focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink active:scale-[.975] motion-reduce:transition-none')}
      >
        <DentroDeCaja
          icono={icono}
          valor={
            valor ? (
              <b className="font-heading text-[1.75rem] leading-[1.1] font-normal whitespace-nowrap">
                {dayMonth(valor)}
                <small className="ml-1.5 font-sans text-[0.875rem] leading-none font-medium">{valor.slice(0, 4)}</small>
              </b>
            ) : (
              <b className="font-heading text-[1.75rem] leading-[1.1] font-normal text-muted-ink">Elegir</b>
            )
          }
          etiqueta={etiqueta}
        />
      </button>
      {elCampo}
    </div>
  );
}

/**
 * La cabeza de una parte con periodo mientras llega lo demás (`loading.tsx`): el título, su renglón y los botones, que
 * todavía no se tocan. Lo saca de la dirección, así que no brinca cuando llega la de verdad.
 */
export function CabezaCargando({ titulo, parte, hoy = studioDate(new Date()) }: { titulo: string; parte: 'clases' | 'paquetes'; /** Solo el muestrario. */ hoy?: string }) {
  const sp = useSearchParams();
  const p = leerPeriodo(Object.fromEntries(sp), hoy);
  return (
    <CabezaReporte titulo={titulo} renglon={renglonPeriodo(p, hoy)}>
      <span className={BOTON}>
        <DentroDelBoton nombre={nombrePeriodo(p, hoy)} />
      </span>
      <BajarCargando parte={parte} />
    </CabezaReporte>
  );
}
