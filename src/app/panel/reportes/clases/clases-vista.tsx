import { CalendarClock, CalendarX, CircleHelp, Info } from 'lucide-react';
import type { ReactNode } from 'react';
import { Tropiezo } from '@/app/panel/clases/tropiezo';
import { Aro, Raya, porCiento } from '@/components/panel/reportes/aro';
import { BajarDelPeriodo } from '@/components/panel/reportes/bajar-excel';
import { CabezaReporte } from '@/components/panel/reportes/cabeza';
import { Comparacion } from '@/components/panel/reportes/comparacion';
import { EscogerPeriodo, type EscogerPeriodoProps } from '@/components/panel/reportes/escoger-periodo';
import { RenglonDelPeriodo } from '@/components/panel/reportes/espera';
import { FilaAlumna } from '@/components/panel/reportes/fila-alumna';
import { ListaCorta } from '@/components/panel/reportes/lista-corta';
import { COLUMNAS, ETIQUETA, TarjetaReporte, TituloDeTarjeta } from '@/components/panel/reportes/tarjeta';
import { hrefDeAlumna } from '@/lib/panel/alumnas/direccion';
import type { BotonDeBajar } from '@/lib/panel/reportes/acceso';
import type { Celda, Lugar } from '@/lib/panel/reportes/rejilla';
import { conQueSeCompara, estudioCancelo, quienDio, renglonPeriodo, renglonRepite, sinClases } from '@/lib/panel/reportes/textos';
import { faltasDeCien, ocupacion, reservado, type Cuenta, type Parte, type ReporteClases } from '@/lib/reportes/clases';
import type { Periodo } from '@/lib/reportes/periodo-fechas';
import { plural } from '@/lib/text';
import { cn } from '@/lib/utils';
import { PorCoach, PorDiaYHora } from './horas';

/*
 * Clases, en Reportes (dibujo de Reportes, puntos 3 a 6, y su vuelta chica, 1, 3 y 4). Pura: recibe el reporte y pinta. Los
 * por cientos salen de `ocupacion`, `reservado` y `faltasDeCien`; aquí no se vuelve a sumar nada.
 */

type CabezaProps = EscogerPeriodoProps & {
  periodo: Periodo;
  boton: BotonDeBajar;
  /** false: sin clases dadas no hay nada que bajar. */
  hayClases: boolean;
  /** Solo el muestrario. */
  preparando?: boolean;
};

/** Va dentro de `EsperaDePeriodo`. */
export function CabezaDeClases({ periodo, boton, hayClases, preparando, ...p }: CabezaProps) {
  return (
    <CabezaReporte titulo="Clases" renglon={<RenglonDelPeriodo>{renglonPeriodo(periodo, p.hoy)}</RenglonDelPeriodo>}>
      <EscogerPeriodo {...p} />
      <BajarDelPeriodo archivo="clases" boton={boton} hay={hayClases} inicial={preparando ? 'preparando' : undefined} />
    </CabezaReporte>
  );
}

const celda = (h: Cuenta & { diaSemana: number; hora: string }): Celda => ({ dia: h.diaSemana, hora: h.hora, ...ocupacion(h) });
/** «12 clases · 3 faltas», «6 clases · sin faltas»: cada mitad entera en su renglón. */
const faltasEnTexto = (n: number) => (n > 0 ? plural(n, 'falta', 'faltas') : 'sin faltas');
const deCuantos = (p: Parte) => `${p.n} de ${p.de}`;

/** `abre`: solo el muestrario, la hora y la coach que ya vienen abiertas. */
export function ClasesVista({ reporte: r, periodo, hoy, abre }: { reporte: ReporteClases; periodo: Periodo; hoy: string; abre?: { hora?: Lugar; coach?: string } }) {
  if (r.total.clases === 0) {
    return (
      <Tropiezo
        icono={periodo.enCurso ? <CalendarClock aria-hidden /> : <CalendarX aria-hidden />}
        titulo={sinClases(periodo)}
        texto={r.canceladasPorEstudio > 0 ? estudioCancelo(r.canceladasPorEstudio) : undefined}
      />
    );
  }
  return (
    <div className="reporte-entra flex flex-col gap-6">
      <Numeros reporte={r} con={conQueSeCompara(periodo, hoy)} />
      <div className={COLUMNAS}>
        <div>
          <TarjetaReporte aria-labelledby="por-dia-y-hora">
            <TituloDeTarjeta id="por-dia-y-hora" apoyo="% de lugares llenos">
              Por día y hora
            </TituloDeTarjeta>
            <PorDiaYHora
              inicial={abre?.hora}
              celdas={r.porHora.map((h) => ({ ...celda(h), dice: [plural(h.clases, 'clase', 'clases'), quienDio(h.coaches), faltasEnTexto(h.faltaron)] }))}
            />
          </TarjetaReporte>
          <Avisos reporte={r} />
        </div>
        <div>
          <TarjetaReporte aria-labelledby="por-coach">
            <TituloDeTarjeta id="por-coach">Por coach</TituloDeTarjeta>
            <PorCoach
              inicial={abre?.coach}
              marco={r.porHora.map((h) => ({ dia: h.diaSemana, hora: h.hora }))}
              coaches={r.porCoach.map((c) => ({
                id: c.coachId,
                nombre: c.nombre,
                dice: `${plural(c.clases, 'clase', 'clases')} · ${faltasEnTexto(c.faltaron)}`,
                pct: ocupacion(c).pct,
                deCuantos: deCuantos(ocupacion(c)),
                horas: c.horas.map(celda),
              }))}
            />
          </TarjetaReporte>
          <TarjetaReporte aria-labelledby="quien-repite">
            <TituloDeTarjeta id="quien-repite" apoyo={r.quienRepite.length > 0 ? '2 o más veces' : undefined}>
              Quién repite
            </TituloDeTarjeta>
            <ListaCorta nadie="Nadie faltó ni canceló tarde 2 veces.">
              {r.quienRepite.map((x, i) => (
                <FilaAlumna key={x.studentId ?? i} nombre={x.nombre} detalle={renglonRepite(x)} href={x.studentId && hrefDeAlumna(x.studentId)} />
              ))}
            </ListaCorta>
          </TarjetaReporte>
        </div>
      </div>
    </div>
  );
}

/** Los cuatro números (`b-ns`, rep-b.css). Cuatro en fila si caben; si no, dos y dos. */
function Numeros({ reporte: r, con }: { reporte: ReporteClases; con: string }) {
  const [ocu, res, fal] = [ocupacion(r.total), reservado(r.total), faltasDeCien(r.total)];
  const CIFRA = 'font-heading text-[2.25rem] leading-[1.1] font-normal ventana:text-[2.5rem]';
  const CHICO = 'text-[0.875rem] ventana:text-[0.9375rem]';
  // Cuatro en fila, la comparación se parte pareja: que «73 %» no quede solo en su renglón.
  const COMPARA = `${CHICO} @min-[56rem]:text-balance`;
  // Cuatro en fila, «Cancelaron tarde» ocupa dos renglones: los dos los apartan y sus cifras quedan a la par (usuario, 2026-12-31).
  const ROTULO = cn(ETIQUETA, '@min-[56rem]:min-h-[2lh]');
  return (
    <TarjetaReporte aria-label="Los números del periodo" className="@container">
      <div className={NUMEROS}>
        <div className={CON_ARO}>
          <Aro tamano="medio" pct={ocu.pct} valor={porCiento(ocu.pct)} />
          <div>
            <p className={ETIQUETA}>Ocupación</p>
            <p className="text-[0.875rem] text-muted-ink ventana:text-[1rem]">{deCuantos(ocu)} lugares</p>
            <Comparacion con={con} antes={r.anterior && ocupacion(r.anterior).pct} ahora={ocu.pct} className={COMPARA} />
          </div>
        </div>
        <div className={CON_ARO}>
          <Aro tamano="medio" pct={res.pct} valor={porCiento(res.pct)} />
          <div>
            <p className={ETIQUETA}>Reservado</p>
            <p className="text-[0.875rem] text-muted-ink ventana:text-[1rem]">{deCuantos(res)}</p>
          </div>
        </div>
        <div className={SIN_ARO}>
          <p className={ROTULO}>Faltas</p>
          {fal.pct === null ? <Raya className={CIFRA} /> : <b className={CIFRA}>{fal.pct}</b>}
          <span className={cn(CHICO, 'text-muted-ink')}>
            {fal.pct === null ? (
              'Nadie reservó'
            ) : (
              <>
                de cada 100 reservas · <span className="whitespace-nowrap">{fal.n === 1 ? '1 faltó' : `${fal.n} faltaron`}</span>
              </>
            )}
          </span>
          <Comparacion con={con} antes={r.anterior && faltasDeCien(r.anterior).pct} ahora={fal.pct} unidad="de cada 100" className={COMPARA} />
        </div>
        <div className={SIN_ARO}>
          <p className={ROTULO}>Cancelaron tarde</p>
          <b className={CIFRA}>{r.total.cancelaronTarde}</b>
          <span className={cn(CHICO, 'text-muted-ink')}>{r.total.cancelaronTarde === 1 ? 'reserva' : 'reservas'}</span>
        </div>
      </div>
    </TarjetaReporte>
  );
}

const NUMEROS = cn(
  // Desde 600, cada uno llena el alto de su renglón: su línea lo cubre entero y lo de adentro empieza arriba (usuario, 2026-12-30).
  'grid grid-cols-2 items-start gap-x-3.5 gap-y-5 ventana:items-stretch ventana:gap-x-7 ventana:gap-y-6',
  // En fila y justos, los tres últimos miden lo que ocupan y lo demás es de Ocupación; con espacio, el reparto del dibujo.
  '@min-[56rem]:grid-cols-[minmax(0,1fr)_15.375rem_10.75rem_8.625rem] @min-[66rem]:grid-cols-[minmax(0,2fr)_minmax(0,1.35fr)_minmax(0,1.1fr)_minmax(0,.9fr)]',
  // La línea entre uno y otro; el tercero, si abre renglón, no la lleva.
  '[&>div]:min-w-0 [&>div+div]:border-l [&>div+div]:border-line [&>div+div]:pl-3.5 ventana:[&>div+div]:pl-7',
  '@max-[56rem]:[&>div:nth-child(3)]:border-l-0 @max-[56rem]:[&>div:nth-child(3)]:pl-0',
);
/** El aro arriba de su texto; a un lado, desde 768 px (`md`, igual que la portada), los dos a la vez (usuario, 2026-12-29). Arriba, los dos aros a la misma altura aunque un texto sea más largo. */
const CON_ARO = 'flex flex-col items-start gap-2.5 md:flex-row md:items-center md:gap-[1.125rem] [&>div]:flex [&>div]:min-w-0 [&>div]:flex-col [&>div]:gap-2';
const SIN_ARO = 'flex flex-col gap-1.5 leading-[1.25]';

/** Los avisos chicos (`r-av`): ícono, letra y nada más. El que está en cero no sale. */
function Avisos({ reporte: { total, aproximadas, canceladasPorEstudio } }: { reporte: ReporteClases }) {
  const avisos: [ReactNode, string][] = [];
  if (total.sinMarcar > 0) avisos.push([<CircleHelp key="i" />, `En ${plural(total.sinMarcar, 'lugar', 'lugares')} nadie marcó si llegó; ${total.sinMarcar === 1 ? 'cuenta como que vino.' : 'cuentan como que vinieron.'}`]);
  if (aproximadas > 0) avisos.push([<Info key="i" />, `En ${plural(aproximadas, 'clase', 'clases')} los lugares son aproximados.`]);
  if (canceladasPorEstudio > 0) avisos.push([<CalendarX key="i" />, estudioCancelo(canceladasPorEstudio)]);
  if (avisos.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2 px-1 text-[0.875rem] leading-[1.4] text-muted-ink ventana:px-7">
      {avisos.map(([icono, texto]) => (
        <li key={texto} className="flex items-start gap-2 [&>svg]:mt-px [&>svg]:size-[1.125rem] [&>svg]:shrink-0 [&>svg]:stroke-[1.8] [&>svg]:text-em">
          {icono}
          <span>{texto}</span>
        </li>
      ))}
    </ul>
  );
}
