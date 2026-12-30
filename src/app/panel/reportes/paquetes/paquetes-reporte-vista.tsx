import { Aro, porCiento } from '@/components/panel/reportes/aro';
import { BajarDelPeriodo } from '@/components/panel/reportes/bajar-excel';
import { CabezaReporte } from '@/components/panel/reportes/cabeza';
import { Comparacion } from '@/components/panel/reportes/comparacion';
import { EscogerPeriodo, type EscogerPeriodoProps } from '@/components/panel/reportes/escoger-periodo';
import { RenglonDelPeriodo } from '@/components/panel/reportes/espera';
import { FilaAlumna } from '@/components/panel/reportes/fila-alumna';
import { ListaCorta } from '@/components/panel/reportes/lista-corta';
import { ETIQUETA, TarjetaReporte, TituloDeTarjeta } from '@/components/panel/reportes/tarjeta';
import { hrefDeAlumna } from '@/lib/panel/alumnas/direccion';
import type { BotonDeBajar } from '@/lib/panel/reportes/acceso';
import { conQueSeCompara, nadieTomoMuestra, ningunoSeAcabo, periodoEnLista, renglonPaquete, renglonPeriodo } from '@/lib/panel/reportes/textos';
import type { Proporcion, RenglonRenovacion, ReportePaquetes } from '@/lib/reportes/paquetes';
import type { Periodo } from '@/lib/reportes/periodo-fechas';
import { cn } from '@/lib/utils';

/*
 * Paquetes, en Reportes (dibujo de Reportes, punto 8, y su vuelta chica, 5, 6 y 9). Pura: recibe el reporte y pinta. El por
 * ciento es el del reporte; aquí no se vuelve a sumar nada.
 */

/** Va dentro de `EsperaDePeriodo`. */
export function CabezaDePaquetes({ periodo, boton, preparando, ...p }: EscogerPeriodoProps & { periodo: Periodo; boton: BotonDeBajar; /** Solo el muestrario. */ preparando?: boolean }) {
  return (
    <CabezaReporte titulo="Paquetes" renglon={<RenglonDelPeriodo>{renglonPeriodo(periodo, p.hoy)}</RenglonDelPeriodo>}>
      <EscogerPeriodo {...p} />
      <BajarDelPeriodo archivo="paquetes" boton={boton} inicial={preparando ? 'preparando' : undefined} />
    </CabezaReporte>
  );
}

/** Dos tarjetas (`b-par`, rep-b.css): lado a lado desde 901 px; las listas, desde 1101 (rep-v.css, 9). */
const PAR = 'grid grid-cols-[minmax(0,1fr)] items-start gap-5';
const RUEDAS = cn(PAR, 'min-[901px]:grid-cols-2');
const LISTAS = cn(PAR, 'min-[1101px]:grid-cols-2');

export function PaquetesReporteVista({ reporte: r, periodo, hoy }: { reporte: ReportePaquetes; periodo: Periodo; hoy: string }) {
  const con = conQueSeCompara(periodo, hoy);
  const noRenovaron = r.renglones.filter((x) => x.resultado === 'no_renovo');
  return (
    <div className="reporte-entra flex flex-col gap-6">
      <div className={RUEDAS}>
        <Rueda id="renovacion" titulo="Renovación" si="Renovaron" no="No renovaron" son={r.renovacion} antes={r.anterior} con={con} ninguna={ningunoSeAcabo(periodo, hoy)} />
        <Rueda id="de-muestra" titulo="De muestra a paquete" si="Compraron" no="No compraron" son={r.muestra} antes={r.muestraAnterior} con={con} ninguna={nadieTomoMuestra(periodo, hoy)} />
      </div>
      <div className={LISTAS}>
        <Lista id="a-tiempo" titulo="Todavía a tiempo" de="hoy" filas={r.aTiempoHoy} nadie="Nadie." hoy={hoy} />
        <Lista id="no-renovaron" titulo="No renovaron" de={periodoEnLista(periodo, hoy)} filas={noRenovaron} nadie={r.renovacion.aTiempo > 0 ? 'Nadie por ahora: siguen a tiempo.' : 'Nadie.'} hoy={hoy} />
      </div>
    </div>
  );
}

type RuedaProps = { id: string; titulo: string; si: string; no: string; son: Proporcion; antes: Proporcion | null; con: string; ninguna: string };

/**
 * Una rueda y lo que cuenta (`b-pq`). Mientras alguna siga a tiempo no hay por ciento, porque saldría inflado (spec §7.2):
 * «11 de 18» y ese pedazo en tierra. Sin ninguna en el periodo, un renglón.
 */
function Rueda({ id, titulo, si, no, son, antes, con, ninguna }: RuedaProps) {
  const etiqueta = <p id={id} className={ETIQUETA}>{titulo}</p>;
  if (son.de === 0) {
    return (
      <TarjetaReporte aria-labelledby={id} className="gap-2.5">
        {etiqueta}
        <p className="text-[0.9375rem] text-muted-ink">{ninguna}</p>
      </TarjetaReporte>
    );
  }
  const deCuantas = `${son.si} de ${son.de}`;
  const parte = (n: number) => (100 * n) / son.de;
  return (
    <TarjetaReporte aria-labelledby={id} className="min-[1101px]:flex-row min-[1101px]:items-center min-[1101px]:gap-7">
      <Aro
        tamano="paquetes"
        className="self-center"
        pct={parte(son.si)}
        tierra={parte(son.aTiempo)}
        valor={son.aTiempo > 0 ? deCuantas : porCiento(son.pct)}
        debajo={son.aTiempo > 0 ? si.toLowerCase() : deCuantas}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-3.5">
        {etiqueta}
        <ul className="flex flex-col text-[0.9375rem] text-muted-ink [&>li+li]:border-t [&>li+li]:border-line">
          <Cuenta color="bg-ink" n={son.si}>{si}</Cuenta>
          {son.aTiempo > 0 ? <Cuenta color="bg-em" n={son.aTiempo}>Todavía a tiempo</Cuenta> : null}
          <Cuenta color="bg-hueso" n={son.no}>{no}</Cuenta>
        </ul>
        <Comparacion con={con} antes={antes?.pct} ahora={son.pct} />
      </div>
    </TarjetaReporte>
  );
}

/** Un renglón de la rueda, con su color (`b-ley`). */
function Cuenta({ color, n, children }: { color: string; n: number; children: string }) {
  return (
    <li className="flex min-h-10 items-center gap-2.5">
      <i aria-hidden className={cn('h-1.5 w-[1.125rem] shrink-0 rounded-[3px]', color)} />
      {children}
      <strong className="ml-auto font-semibold text-ink">{n}</strong>
    </li>
  );
}

function Lista({ id, titulo, de, filas, nadie, hoy }: { id: string; titulo: string; de: string; filas: RenglonRenovacion[]; nadie: string; hoy: string }) {
  return (
    <TarjetaReporte aria-labelledby={id}>
      <TituloDeTarjeta id={id} apoyo={filas.length > 0 ? `${de}, ${filas.length}` : de}>
        {titulo}
      </TituloDeTarjeta>
      <ListaCorta nadie={nadie}>
        {filas.map((x) => (
          <FilaAlumna key={x.packageId} nombre={x.nombre} detalle={renglonPaquete(x, hoy)} href={hrefDeAlumna(x.studentId)} telefono={x.telefono} desactivada={!x.activa} />
        ))}
      </ListaCorta>
    </TarjetaReporte>
  );
}
