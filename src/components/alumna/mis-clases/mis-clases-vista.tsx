'use client';

import { ArrowRightLeft, Users } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useAvisoAlVolver } from '@/components/alumna/aviso-al-volver';
import { AvisoListo, type Aviso } from '@/components/alumna/aviso-listo';
import { CampanaPc } from '@/components/alumna/avisos/campana';
import { aButton } from '@/components/alumna/button';
import { CabeceraCel } from '@/components/alumna/cabecera-cel';
import { ET } from '@/components/alumna/et';
import { ListaEsperaCelular, ListaEsperaComputadora, OfertasMisClases, enfocarTrasSalir } from '@/components/alumna/espera/mis-clases';
import { SALISTE, SALISTE_LISTO } from '@/lib/alumna/espera-textos';
import { AppColumns } from '@/components/alumna/shell';
import type { CoachView } from '@/lib/alumna/horario';
import type { MiClase, MisClases } from '@/lib/alumna/mis-clases';
import { notaCambia, paquetesVista, reservaFuera, vacio } from '@/lib/alumna/mis-clases-vista';
import { cn } from '@/lib/utils';
import { CancelarVentana } from './cancelar';
import { CaminoLinea } from './camino-linea';
import { ClaseBoleto, DespuesCelular, ProximaCelular, SinClases } from './clases';
import { PaqueteCelular, PaqueteColumna } from './paquete';
import { QuitarPausa } from './quitar-pausa';
import { TuClase, type TuClaseDatos } from './tu-clase';

type Props = {
  mis: MisClases;
  coaches: CoachView[];
  today: string;
  /** `?clase=<bookingId>`: «Tu clase» con su salón. */
  tuClase: TuClaseDatos | null;
  /** `?quitar=pausa&paquete=<id>` con una pausa aceptada de ese paquete. */
  quitar: { requestId: string; venceSiQuita: string } | null;
  /** `?cancelar=<bookingId>` de una clase que todavía no empieza (H9). */
  cancelar: MiClase | null;
};

/**
 * Mis clases (2d, `misArm` de mas-2d.js). Celular: la próxima en grande, el paquete, «Después», (la lista de espera
 * del 2e) y Tu camino. Computadora: un boleto por clase y Tu camino a la izquierda; el paquete y la nota a la
 * derecha. Los avisos de «listo» viven aquí: la página se repinta (`refresh()`) y cambia su dirección sin perderlos.
 */
export function MisClasesVista({ mis, coaches, today, tuClase, quitar, cancelar }: Props) {
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const avisar = (texto: string, celular?: string) => setAviso((a) => ({ texto, celular, n: (a?.n ?? 0) + 1 }));
  // A6: salió bien de la lista de espera y el foco va al título de la lista o de la página. La página nueva puede llegar
  // justo antes o justo después: se enfoca al anunciar y otra vez si la lista cambia en el segundo siguiente (si el
  // renglón que se fue era el último, el título de la lista ya no existe). Desde una fila de la lista (4c, quinta página,
  // grupo 5, `h-av-lis-*`) sale el aviso de «Listo», que también lo dice el lector; con «No lo quiero» de un lugar
  // liberado, que no tiene dibujo, solo lo oye el lector, como antes.
  const [salida, setSalida] = useState(0);
  const [anuncio, setAnuncio] = useState(0);
  const enfocar = useRef(false);
  const salio = () => {
    enfocar.current = true;
    setSalida((n) => n + 1);
    setAnuncio((n) => n + 1);
  };
  const salioDeLista = () => {
    enfocar.current = true;
    setSalida((n) => n + 1);
    avisar(SALISTE_LISTO);
  };
  useEffect(() => {
    if (!enfocar.current) return;
    enfocarTrasSalir();
    const t = setTimeout(() => (enfocar.current = false), 1000);
    return () => clearTimeout(t);
  }, [salida, mis.espera]);
  /** Lo de las tarjetas del paquete: `null` al empezar «Retirar solicitud» o «Entendido» quita el aviso de antes. */
  const avisarTarjeta = (texto: string | null) => (texto === null ? setAviso(null) : avisar(texto));
  // Al abrir una hoja (Tu clase, Cancelar o Quitar la pausa) se quita el «listo» de antes, como en Mis datos del 2f
  // (casos 24 y 28 de Fable, repetidos en Mis clases el 2026-12-05): no queda encima de la hoja ni junto a un error
  // nuevo de lo que se haga en ella. Al terminar, la hoja avisa y se cierra: cerrarla no quita nada.
  const hoja = tuClase ? `clase:${tuClase.clase.bookingId}` : quitar ? `quitar:${quitar.requestId}` : cancelar ? `cancelar:${cancelar.bookingId}` : null;
  const [hojaAntes, setHojaAntes] = useState(hoja);
  if (hoja !== hojaAntes) {
    setHojaAntes(hoja);
    if (hoja) setAviso(null);
  }
  // El de «listo» de cambiar a otra clase (tarea 14), que termina aquí: por el mismo aviso que los de esta pantalla.
  useAvisoAlVolver(avisar);
  // También para las filas de la lista de espera (2e-espera), que traen lo mismo.
  const coachDe = (c: Pick<MiClase, 'coachId' | 'coachName'>) => coaches.find((x) => x.id === c.coachId) ?? { short: c.coachName.split(' ')[0], photo: null };
  const paquetes = paquetesVista(mis, today);
  const tuPaquete = paquetes.length > 1 ? 'Tus paquetes' : 'Tu paquete';
  const sin = vacio(mis, today);
  const h = mis.reglas.cancelarHoras;
  const [primera, ...resto] = mis.proximas;
  // En pausa también: ya puede reservar los días de después (decidido por el usuario el 2026-12-05); salvo que el día en
  // que vuelve a poder reservar caiga más allá de los días abiertos del horario (I2, opción a, 2026-12-05).
  const reservar = !mis.sinPaquete && !reservaFuera(mis, today);
  const camino = (
    <CaminoLinea tomadas={mis.camino.tomadas} siguiente={mis.camino.siguiente} faltan={mis.camino.faltan} metas={mis.camino.metas.map((m) => m.n)} />
  );

  return (
    <>
      <AppColumns
        railDesktopOnly
        railCompacto="siempre"
        railLabel={tuPaquete}
        rail={
          <>
            {paquetes.length > 0 ? (
              <>
                <h2 className={cn(ET, 'font-sans')}>{tuPaquete}</h2>
                {/* 12 px entre tarjetas; con tres a 1280 la última queda bajo la pantalla y la página se recorre. */}
                <div className="flex flex-col gap-3">
                  {paquetes.map((p) => (
                    <PaqueteColumna key={p.id} v={p} onAviso={avisarTarjeta} />
                  ))}
                </div>
              </>
            ) : null}
            {/* `.notas` (`NOTAS_PC`): una línea fina arriba, otra abajo y otra entre las dos; el ícono y el texto chico. La
                de la lista de espera (2e-espera) solo si está en alguna. */}
            <ul className="flex flex-col border-y border-(--a-hair)">
              <li className="flex items-start gap-3 py-3 text-sm leading-[1.4] text-(--a-txt2)">
                <ArrowRightLeft aria-hidden className="mt-px size-[18px] shrink-0 text-ink" />
                <span className="min-w-0 text-balance">{notaCambia(h)}</span>
              </li>
              {mis.espera.length > 0 ? (
                <li className="flex items-start gap-3 border-t border-(--a-hair) py-3 text-sm leading-[1.4] text-(--a-txt2)">
                  <Users aria-hidden className="mt-px size-[18px] shrink-0 text-ink" />
                  <span className="min-w-0 text-balance">Anotarte en una lista de espera no usa clases.</span>
                </li>
              ) : null}
            </ul>
          </>
        }
      >
        <CabeceraCel />
        {/* Computadora: `.pc-tit`, el renglón chico, el título y «Reservar otra clase» abajo a la derecha. En celular el
            título solo es para el lector de pantalla (como el dibujo) y no ocupa lugar en la columna. */}
        <header className="contents lg:flex lg:items-end lg:justify-between lg:gap-4">
          <div className="contents lg:flex lg:flex-col lg:gap-2">
            {/* Se apaga mientras está el aviso de «Listo» (4c, `e-av-mis-1280`): es lo único que queda debajo. */}
            <p data-apaga-con-aviso="pc" className={cn(ET, 'hidden lg:block')}>
              Tus reservas y tu paquete
            </p>
            <h1 id="mis-clases-t" tabIndex={-1} className="sr-only font-heading outline-none text-[40px] leading-[1.1] tracking-[-0.025em] lg:not-sr-only">Mis clases</h1>
          </div>
          {/* «Reservar otra clase» y la campana al final (`ponCamp` del diseño), 16 px entre los dos. Solo en computadora:
              en celular este `header` no ocupa lugar. */}
          <div className="hidden lg:flex lg:items-end lg:gap-4">
            {reservar ? (
              <Link href="/" className={aButton({ size: 'sm' })}>
                Reservar otra clase
              </Link>
            ) : null}
            <CampanaPc />
          </div>
        </header>

        {/* 2e-espera: su lugar liberado, arriba de todo (antes de «Tu próxima clase» o de los boletos, G14). */}
        <OfertasMisClases filas={mis.espera} coachDe={coachDe} today={today} ahora={mis.ahora} onAviso={(t) => avisar(t)} onSalio={salio} />

        {/* Celular (`.mis-g`): 16 px entre tarjetas. */}
        <div className="flex flex-col gap-4 lg:hidden">
          {primera ? <ProximaCelular c={primera} coach={coachDe(primera)} today={today} cancelarHoras={h} /> : <SinClases v={sin} />}
          {paquetes.map((p) => (
            <PaqueteCelular key={p.id} v={p} onAviso={avisarTarjeta} />
          ))}
          {resto.length > 0 ? <DespuesCelular clases={resto} coachDe={coachDe} today={today} /> : null}
          {/* 2e-espera: «Lista de espera», en su propio bloque. «Después» cuenta solo sus reservas. */}
          <ListaEsperaCelular filas={mis.espera} coachDe={coachDe} today={today} onAviso={(t) => avisar(t)} onSalio={salioDeLista} />
          {camino}
        </div>

        {/* Computadora */}
        <div className="hidden flex-col gap-6 lg:flex">
          {mis.proximas.length > 0 ? (
            <section aria-label="Tus clases" className="flex flex-col gap-3">
              {mis.proximas.map((c) => (
                <ClaseBoleto key={c.bookingId} c={c} coach={coachDe(c)} today={today} cancelarHoras={h} />
              ))}
            </section>
          ) : (
            <SinClases v={sin} />
          )}
          {/* 2e-espera: «Lista de espera», debajo de los boletos. */}
          <ListaEsperaComputadora filas={mis.espera} coachDe={coachDe} today={today} onAviso={(t) => avisar(t)} onSalio={salioDeLista} />
          {camino}
        </div>
        <AvisoListo aviso={aviso} onClose={() => setAviso(null)} />
      </AppColumns>

      {tuClase ? <TuClase key={tuClase.clase.bookingId} datos={tuClase} today={today} cancelarHoras={h} onHecho={(t) => avisar(t)} /> : null}
      {quitar ? (
        <QuitarPausa key={quitar.requestId} requestId={quitar.requestId} venceSiQuita={quitar.venceSiQuita} onHecho={(t) => avisar(t)} />
      ) : null}
      {cancelar ? (
        <CancelarVentana
          key={cancelar.bookingId}
          clase={cancelar}
          coach={coachDe(cancelar)}
          today={today}
          tardeGasta={mis.reglas.ilimitadoTardeGastaDia}
          cancelarHoras={h}
          onHecho={(t, cel) => avisar(t, cel)}
        />
      ) : null}
      <p role="status" className="sr-only">
        {anuncio > 0 ? <span key={anuncio}>{SALISTE}</span> : null}
      </p>
    </>
  );
}
