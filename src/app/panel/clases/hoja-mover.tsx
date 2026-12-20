'use client';

import { ArrowRight, ArrowRightLeft, BellOff, Calendar, Clock, Users } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState, useTransition, type CSSProperties } from 'react';
import { toast } from 'sonner';
import { Forma } from '@/components/panel/forma';
import { BotonesHoja, CambiaEncabezado, CuerpoHojaD33, HojaD33, Pie, useHojaAbierta } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { RenglonEnPago } from '@/components/panel/renglon-en-pago';
import { NoSeLeyo } from '@/components/panel/no-se-leyo';
import { useLectura } from '@/components/panel/use-lectura';
import { Button } from '@/components/ui/button';
import type { ActionResult } from '@/lib/action-result';
import { laHora, timeLabel } from '@/lib/booking/time';
import { CURVA_UI } from '@/lib/curva';
import type { CoachesDeLaClase } from '@/lib/equipo/coaches-clase';
import type { ClaseEquipo, LugarEnPago } from '@/lib/equipo/dia';
import type { ParaMover } from '@/lib/equipo/para-mover';
import { textoDa } from '@/lib/panel/clases/agregar';
import { APOYO_MOVER, apoyoCoach, noTieneCuenta } from '@/lib/panel/clases/apoyo';
import { alumnasConLugar } from '@/lib/panel/clases/cancelar-clase';
import { elDia } from '@/lib/panel/clases/dia';
import {
  NO_ESTA,
  SIN_HORAS,
  SIN_OTRA_COACH,
  alCambiarCoach,
  alMover,
  cambioMientras,
  coachesPorRenglon,
  etiquetaCambio,
  loQuitaDeLaLista,
  pasaLaHora,
  quedaLibre,
  seSigueMoviendo,
  subCoach,
  subMover,
  tachaParaMover,
  tiraParaMover,
  type AlTerminar,
} from '@/lib/panel/clases/mover';
import { dejaVieja, intentar, sinDetalle } from '@/lib/panel/clases/textos';
import type { LoDeAtras } from '@/lib/panel/releer-con-red';
import { cn } from '@/lib/utils';
import { cambiarCoachAction, coachesDeLaClaseAction, moverClaseAction, paraMoverAction } from './actions';
import { useContextoDeClases, useGuardando, type PropsDeHoja } from './contexto';
import { Etiqueta, TarjetaCoach, useDespierta, useRejilla } from './elegir';
import { TiraDeHoras } from './tira-horas';
import { useLoDeAtras } from './use-reloj';

/**
 * «Mover la clase» y «¿Quién da la clase?» (bloque 1, `moverP`, p1-linea.js:318-338; spec 6.2). Al abrir se lee cómo está la
 * clase ahora (la de la pantalla puede ser vieja: otra persona la movió, la canceló o alguien reservó) y con eso se arma la
 * hoja. Piden `clases.mover` y `clases.coach` (la entrada solo sale con ellos y el servidor los vuelve a revisar). Sin
 * «Deshacer»: a las alumnas ya se les avisó.
 * La ✕ (D-69; crítica 1, 2026-12-15): si a alguna alumna le llega el aviso, se pregunta con su «No, dejarla…» y sin ✕; si a
 * ninguna, con ✕ y sin el «No», como «Cerrar este día». Sin horas libres o sin otra coach, y si no se pudo leer, solo avisa:
 * con ✕ y sin botones. Cargando, sin ✕, como antes; mientras guarda, sin ✕.
 */
export function HojaMover(props: PropsDeHoja<'mover' | 'coach'>) {
  return props.hoja.tipo === 'mover' ? <HojaHora {...props} /> : <HojaCoach {...props} />;
}

const DEJARLA_AHI = 'No, dejarla donde está';
const DEJARLA_ASI = 'No, dejarla como está';
const TITULO_MOVER = 'Mover la clase';
const TITULO_COACH = '¿Quién da la clase?';

/** El rótulo del día en la tarjeta de mover (`.b1-cam em`, p1-linea.css:100; interlineado 1.4 del panel, panel.css:3). */
const ROTULO_DEL_DIA = 'text-[0.75rem] leading-[1.4] font-semibold tracking-[.14em] uppercase not-italic';

/**
 * La hora de hoy en la tarjeta de mover: a 30 y entera sin hora nueva; a 24 y tachada con hora nueva (p8-clases.css:67,
 * p1-linea.css:101-103). `leading-none` va después del tamaño: twMerge lo quita si el tamaño viene detrás, y la columna
 * crecía (la tarjeta medía ~100 en vez de 88 y brincaba al elegir).
 */
export function claseHoraDeHoy(conNueva: boolean) {
  return cn('font-heading font-normal whitespace-nowrap', conNueva ? 'text-[1.5rem] line-through decoration-[1.5px]' : 'text-[1.875rem]', 'leading-none');
}

type Hoja = PropsDeHoja<'mover' | 'coach'>;

/** Lo de atrás, viejo también si lo que se leyó al abrir no es lo que la pantalla enseña o el servidor dijo por qué no se puede. */
function useAtras(open: boolean, vieja: boolean) {
  const atras = useLoDeAtras(open);
  useEffect(() => {
    if (vieja) atras.quedoViejo();
  }, [vieja, atras]);
  return atras;
}

/**
 * «Mover la clase». `leer`: lo que pide al abrir (`paraMoverAction`); el muestrario pone uno de prueba, con la escena del
 * dibujo y sin servidor.
 */
export function HojaHora({ hoja, open, onOpenChange, leer = paraMoverAction }: Hoja & { leer?: (classId: string) => Promise<ActionResult<ParaMover>> }) {
  const [intento, setIntento] = useState(0);
  // Sin `open` en la clave: cada apertura nace de nuevo (`key={vez}`, `hojas.tsx`) y, al cerrar, baja con lo que tenía.
  const lectura = useLectura(`${hoja.clase.id}|${intento}`, () => leer(hoja.clase.id));
  const cerrar = () => onOpenChange(false);
  const leida = lectura?.tipo === 'lista' ? lectura.datos.delDia.find((x) => x.id === hoja.clase.id) : undefined;
  const c = leida ?? hoja.clase;
  const bajoTitulo = subMover(c.coach.short, alumnasConLugar(c));
  const atras = useAtras(
    open,
    lectura?.tipo === 'lista' ? cambioMientras(hoja.clase, leida && { time: leida.time, coachId: leida.coach.id, status: leida.status }) : lectura?.tipo === 'error' && !sinDetalle(lectura.mensaje),
  );
  return (
    <HojaD33
      open={open}
      onOpenChange={onOpenChange}
      icono={<Clock />}
      titulo={TITULO_MOVER}
      bajoTitulo={bajoTitulo}
      bajoTituloSoloPc
      // Si no se pudo leer, solo avisa: con ✕ (D-69; crítica 1, 2026-12-15).
      sinSalida={lectura?.tipo === 'error'}
      // Ya leída, la ✕ la decide lo de adentro (`CambiaEncabezado`); cargando, sin ✕.
      // 540 en computadora (`b1-anc`, mover8): caben las 16 horas en dos renglones de ocho.
      className="lg:w-[min(33.75rem,calc(100vw-2.5rem))]"
      botones={null}
    >
      {!lectura || lectura.tipo === 'cargando' ? (
        <Forma renglones={3} alto={48} />
      ) : lectura.tipo === 'error' ? (
        <NoSeLeyo mensaje={lectura.mensaje} alReintentar={() => setIntento((n) => n + 1)} conEquis />
      ) : (
        <Mover
          bajoTitulo={bajoTitulo}
          clase={leida}
          delDia={lectura.datos.delDia}
          sinCuenta={lectura.datos.sinCuenta}
          cierraMinutos={lectura.datos.cierraMinutos}
          avisan={lectura.datos.avisara.alumnas + lectura.datos.avisara.enEspera}
          enPago={lectura.datos.lugaresEnPago}
          atras={atras}
          cerrar={cerrar}
        />
      )}
    </HojaD33>
  );
}

function HojaCoach({ hoja, open, onOpenChange }: Hoja) {
  const { ventana } = useContextoDeClases();
  const [intento, setIntento] = useState(0);
  const c = hoja.clase;
  const lectura = useLectura(`${c.id}|${intento}`, () => coachesDeLaClaseAction(c.id));
  const cerrar = () => onOpenChange(false);
  const atras = useAtras(
    open,
    lectura?.tipo === 'lista'
      ? cambioMientras(c, { time: lectura.datos.time, coachId: lectura.datos.actual.id, status: 'programada' })
      : lectura?.tipo === 'error' && !sinDetalle(lectura.mensaje),
  );
  const ahora = lectura?.tipo === 'lista' ? { time: lectura.datos.time, coach: lectura.datos.actual.short } : { time: c.time, coach: c.coach.short };
  const bajoTitulo = subCoach({ dia: c.localDate, hoy: ventana.hoy, ...ahora });
  return (
    <HojaD33 open={open} onOpenChange={onOpenChange} icono={<ArrowRightLeft />} titulo={TITULO_COACH} bajoTitulo={bajoTitulo} bajoTituloSoloPc sinSalida={lectura?.tipo === 'error'} botones={null}>
      {!lectura || lectura.tipo === 'cargando' ? (
        <Forma renglones={2} alto={96} />
      ) : lectura.tipo === 'error' ? (
        <NoSeLeyo mensaje={lectura.mensaje} alReintentar={() => setIntento((n) => n + 1)} conEquis />
      ) : (
        <Coach classId={c.id} dia={c.localDate} hoy={ventana.hoy} datos={lectura.datos} atras={atras} cerrar={cerrar} bajoTitulo={bajoTitulo} />
      )}
    </HojaD33>
  );
}

type Respuesta = ActionResult<{ notified: number }> | null;

/**
 * Guardar desde estas hojas: se manda una vez aunque la toquen dos; si la cerraron mientras guardaba, lo que pasó sale en un
 * aviso; `perdidas` son los valores con un intento que se quedó sin respuesta (pudo haberse guardado).
 */
function useGuardar(atras: LoDeAtras, cerrar: () => void) {
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();
  useGuardando(guardando);
  const ocupada = useRef(false);
  const perdidas = useRef(new Set<string>());
  const abierta = useHojaAbierta();
  const aLaVista = useRef(true);
  useEffect(() => {
    aLaVista.current = abierta;
    return () => {
      aLaVista.current = false;
    };
  }, [abierta]);

  const guardar = (valor: string, accion: () => Promise<Exclude<Respuesta, null>>, que: (r: Respuesta, perdida: boolean) => AlTerminar, alFallar: (r: Respuesta) => void) => {
    if (ocupada.current) return;
    ocupada.current = true;
    // Fuera de la transición, para que se quite ya: así dos fallos seguidos con el mismo texto se vuelven a mecer y a anunciar.
    setError(null);
    empezar(async () => {
      // No rechaza: sin red da `null`, así nada sube al `error.tsx`.
      const r = await intentar(accion);
      const fin = que(r, perdidas.current.has(valor));
      // Pudo haberse guardado, o el servidor dijo qué pasa (ya la movieron, la cancelaron, esa hora ya tiene clase): la pantalla
      // de atrás es vieja. Lo que sale bien la refresca solo.
      if (r?.ok) atras.alDia();
      else if (dejaVieja(r)) atras.quedoViejo();
      if ('listo' in fin) {
        avisarListo(fin.listo);
        if (aLaVista.current) cerrar();
        return;
      }
      ocupada.current = false;
      if (!r) perdidas.current.add(valor);
      if (!aLaVista.current) {
        toast.error(fin.aviso);
        return;
      }
      alFallar(r);
      setError(fin.error);
    });
  };
  /** Elegir otra cosa quita el error; mientras guarda, lo elegido no cambia. */
  const alElegir =
    <T,>(poner: (v: T) => void) =>
    (v: T) => {
      if (ocupada.current) return;
      poner(v);
      setError(null);
    };
  return { error, guardando, guardar, alElegir };
}

/**
 * `avisan`: a cuántas les llega el aviso si se mueve (las que tienen lugar y la fila, `paraMover`). `enPago`: los lugares
 * apartados mientras pagan, que se sueltan al mover (`ParaMover.lugaresEnPago`).
 */
type ParaElegir = { delDia: ClaseEquipo[]; sinCuenta: boolean; cierraMinutos: number; avisan: number; enPago?: LugarEnPago[]; atras: LoDeAtras; cerrar: () => void };

function Mover({ clase, bajoTitulo, ...resto }: ParaElegir & { clase: ClaseEquipo | undefined; bajoTitulo: string }) {
  const { atras, cerrar } = resto;
  const { ahora } = useContextoDeClases();
  // Solo al abrir: si empieza mientras se elige, lo dice el servidor al guardar.
  const [yaNo] = useState(() => seSigueMoviendo(clase, ahora));
  useEffect(() => {
    if (yaNo) atras.quedoViejo();
  }, [yaNo, atras]);
  // Solo avisa: con ✕ y sin botón (D-69; crítica 1, 2026-12-15).
  if (yaNo || !clase)
    return (
      <>
        <CambiaEncabezado icono={<Clock />} titulo={TITULO_MOVER} bajoTitulo={bajoTitulo} bajoTituloSoloPc sinSalida />
        <NoSeLeyo mensaje={yaNo ?? NO_ESTA} alReintentar={cerrar} conEquis />
      </>
    );
  return <ElegirHora clase={clase} ahora={ahora} {...resto} />;
}

/**
 * La tira del mismo día (bloque 8, punto 10; `mover8`, p8-clases.js:220-234): tachadas la hora que tiene hoy, las que ya
 * pasaron o ya cerraron su reserva y las que tienen clase. Un solo renglón de apoyo: el error va en su lugar; si no, que la
 * coach no tiene cuenta (no le llega el aviso); si no, el de siempre. Exportada para sus pruebas.
 */
export function ElegirHora({ clase: c, delDia, sinCuenta, cierraMinutos, avisan, enPago = [], ahora, atras, cerrar }: ParaElegir & { clase: ClaseEquipo; ahora: Date }) {
  const { ventana } = useContextoDeClases();
  const quieta = useReducedMotion();
  const [tomadas, setTomadas] = useState<ReadonlySet<string>>(() => new Set());
  const [pasadas, setPasadas] = useState<ReadonlySet<string>>(() => new Set());
  const [elegida, setElegida] = useState<string | null>(null);
  const { error, guardando, guardar, alElegir } = useGuardar(atras, cerrar);
  const horas = tiraParaMover(c, delDia, ahora, cierraMinutos, { tomadas, pasadas });
  // Si su hora pasa o alguien la toma, se suelta sola; mientras guarda, no.
  const hora = guardando || quedaLibre(horas, elegida) ? elegida : null;
  const elegir = alElegir(setElegida);
  const hayLibres = horas.some((h) => h.libre);
  const dia = c.localDate === ventana.hoy ? 'Hoy' : elDia(c.localDate);
  // Al elegir la hora, el botón despierta (vuelta 3).
  const despierta = useDespierta(hora !== null);
  // Con botón para mover y alumnas a las que les llega el aviso, su «No, dejarla donde está» y sin ✕; si no, con ✕ (D-69).
  const conBotones = hayLibres || !!error;
  const conNo = conBotones && avisan > 0;

  const mover = () => {
    if (!hora) return;
    const time = hora;
    guardar(
      time,
      () => moverClaseAction({ classId: c.id, time }),
      (r, perdida) => alMover(r, { de: c.time, a: time, perdida }),
      (r) => {
        if (tachaParaMover(r)) setTomadas((s) => new Set(s).add(time));
        if (pasaLaHora(r)) setPasadas((s) => new Set(s).add(time));
      },
    );
  };

  return (
    <>
      <CambiaEncabezado icono={<Clock />} titulo={TITULO_MOVER} bajoTitulo={subMover(c.coach.short, alumnasConLugar(c))} bajoTituloSoloPc sinSalida={!conNo && !guardando} />
    <CuerpoHojaD33
      apoyo={[
        !hayLibres ? (
          // Sin a dónde moverla, lo dice en lugar del de siempre.
          <Pie key="sin" icono={<Clock />}>
            {SIN_HORAS}
          </Pie>
        ) : sinCuenta ? (
          <Pie key="cuenta" icono={<BellOff />}>
            {noTieneCuenta(c.coach.short)}
          </Pie>
        ) : (
          <Pie key="mover" icono={<Users />}>
            {APOYO_MOVER}
          </Pie>
        ),
      ]}
      error={error}
      botones={
        conBotones ? (
          <BotonesHoja
            principal={
              hora ? (
                <Button ref={despierta} onClick={mover} loading={guardando}>
                  {guardando ? 'Moviendo…' : `Mover a ${laHora(hora)}`}
                </Button>
              ) : (
                // Se puede enfocar apagado: cuando la hora se suelta al guardar, el foco no se pierde.
                <Button ref={despierta} disabled focusableWhenDisabled>
                  Elige la hora
                </Button>
              )
            }
            secundario={
              conNo ? (
                <Button variant="outline" onClick={cerrar} disabled={guardando}>
                  {DEJARLA_AHI}
                </Button>
              ) : undefined
            }
          />
        ) : // Sin horas libres solo avisa: con ✕ y sin botones (D-69; crítica 1, 2026-12-15).
        null
      }
    >
      {/* De una hora a otra (b1-cam, p1-linea.css:98-104; en blanco, D-44, p6-linea.css:6): la de antes, tachada y más clara. */}
      <div role="img" aria-label={etiquetaCambio(c.time, hora)} className="@container/cambio rounded-[1.5rem] bg-surface shadow-card">
        {/* En una pantalla más angosta o con la letra grande, se achica antes que cortar la hora. */}
        <div
          aria-hidden
          className="flex items-center justify-center gap-[1.125rem] p-[1.125rem] text-center @max-[21.25rem]/cambio:gap-3 @max-[21.25rem]/cambio:px-2 @max-[19.25rem]/cambio:gap-2 @max-[19.25rem]/cambio:[&_b]:text-[1.25rem]"
        >
          {/*
            Sin hora nueva (vuelta 3, ★; p8-clases.css:66-67): la de hoy entera, a 30, sin tachar y sin aclarar (todavía es
            su hora). Con hora nueva, tachada a 24 y al .68 (el dibujo la pone al .5; se tiene que leer: al .68 da 4.9 sobre
            blanco); al elegir, se apaga en .3 s (b8-apaga, p8-clases.css:72).
          */}
          <motion.span
            initial={false}
            animate={{ opacity: hora ? 0.68 : 1 }}
            transition={{ duration: quieta ? 0 : 0.3, ease: CURVA_UI }}
            className="flex min-w-0 flex-col items-center gap-1.5"
          >
            <em className={ROTULO_DEL_DIA}>{dia}</em>
            <b className={claseHoraDeHoy(hora !== null)}>{timeLabel(c.time)}</b>
          </motion.span>
          <ArrowRight className="size-6 shrink-0 text-em" strokeWidth={1.6} />
          <span className="flex min-w-0 flex-col items-center gap-1.5">
            <em className={ROTULO_DEL_DIA}>{dia}</em>
            {hora ? (
              // Entra con un pulso (b5x-pop desde el 50 % 60 %, p8-clases.css:73).
              <motion.b
                key={hora}
                initial={quieta ? false : { scale: 0.9, opacity: 0.4 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.22, ease: CURVA_UI }}
                style={{ transformOrigin: '50% 60%' }}
                className="min-w-[7.5rem] font-heading text-[1.875rem] leading-none font-normal whitespace-nowrap @max-[19.25rem]/cambio:min-w-0"
              >
                {timeLabel(hora)}
              </motion.b>
            ) : (
              // El lugar de la nueva, en blanco: 92 × 30 con la línea de abajo punteada (`.b8-hueco`, p8-clases.css:68). Lo
              // dice la etiqueta del cuadro («…, sin hora elegida»).
              <b data-hueco="" className="block h-[1.875rem] w-[5.75rem] border-b-[1.5px] border-dashed border-[rgba(44,44,44,.45)]" />
            )}
          </span>
        </div>
      </div>
      <Etiqueta>Hora nueva</Etiqueta>
      <TiraDeHoras horas={horas} elegida={hora} alElegir={elegir} etiqueta="Hora nueva" centro={c.time} quieta={guardando} />
      {/* Entre lo afectado, antes de a quiénes les llega el aviso: un renglón por cada lugar apartado mientras pagan, con la
          forma del salón (respuesta 3 del usuario, ELECCIONES-COMPRA.md; T7), en tarjeta como la de la hora. */}
      {enPago.length > 0 ? (
        <ul className="flex flex-col gap-2.5">
          {enPago.map((p) => (
            <RenglonEnPago key={p.alumna.id} nombre={p.alumna.nombre} hasta={p.hasta} forma="tarjeta" />
          ))}
        </ul>
      ) : null}
    </CuerpoHojaD33>
    </>
  );
}

/**
 * Lo de adentro de «¿Quién da la clase?» (bloque 8, `coach8`; D-65). Un solo renglón de apoyo: si la elegida no tiene cuenta
 * (no le llega el aviso), «… no tiene cuenta: avísale tú.»; si no, quién sigue después. El error toma su lugar
 * (`CuerpoHojaD33`). A las alumnas se les dice en el «Listo», no aquí.
 */
export function Coach({ classId, dia, hoy, datos, atras, cerrar, bajoTitulo }: { classId: string; dia: string; hoy: string; datos: CoachesDeLaClase; atras: LoDeAtras; cerrar: () => void; bajoTitulo: string }) {
  const [yaNoPueden, setYaNoPueden] = useState<ReadonlySet<string>>(() => new Set());
  const [elegida, setElegida] = useState<string | null>(null);
  const { error, guardando, guardar, alElegir } = useGuardar(atras, cerrar);
  const coaches = datos.coaches.filter((x) => !yaNoPueden.has(x.id));
  const coach = coaches.find((x) => x.id === elegida) ?? null;
  const elegir = alElegir(setElegida);
  const teclas = useRejilla(
    coaches.map((x) => ({ value: x.id, libre: true })),
    coach?.id ?? null,
    elegir,
    guardando,
  );
  const { celular, computadora } = coachesPorRenglon(coaches.length);
  // Al elegir quién la da, el botón despierta (vuelta 3); la coach entra con su pulso (`TarjetaCoach`).
  const despierta = useDespierta(coach !== null);
  // Con alumnas con lugar (a las que les llega el aviso), su «No, dejarla como está» y sin ✕; si no, con ✕ (D-69; crítica 1,
  // 2026-12-15). Sin otra coach solo avisa: con ✕ y sin botones. Mientras guarda, sin ✕.
  const conNo = coaches.length > 0 && datos.alumnas > 0;
  const encabezado = <CambiaEncabezado icono={<ArrowRightLeft />} titulo={TITULO_COACH} bajoTitulo={bajoTitulo} bajoTituloSoloPc sinSalida={!conNo && !guardando} />;

  const cambiar = () => {
    if (!coach) return;
    guardar(
      coach.id,
      () => cambiarCoachAction({ classId, coachId: coach.id }),
      (r, perdida) => alCambiarCoach(r, { dia, hoy, time: datos.time, coach: coach.short, perdida }),
      (r) => {
        if (loQuitaDeLaLista(r)) setYaNoPueden((s) => new Set(s).add(coach.id));
      },
    );
  };

  if (coaches.length === 0) {
    // No es un error: un renglón, sin alerta, sin botones y con ✕.
    return (
      <>
        {encabezado}
        <CuerpoHojaD33
          error={error}
          apoyo={[
            <Pie key="nadie" icono={<Users />}>
              {SIN_OTRA_COACH}
            </Pie>,
          ]}
          botones={null}
        />
      </>
    );
  }
  return (
    <>
    {encabezado}
    <CuerpoHojaD33
      apoyo={[
        coach?.sinCuenta ? (
          <Pie key="sin-cuenta" icono={<BellOff />}>
            {noTieneCuenta(coach.short)}
          </Pie>
        ) : (
          <Pie key="solo" icono={<Calendar />}>
            {apoyoCoach(datos.deSiempre)}
          </Pie>
        ),
      ]}
      error={error}
      botones={
        <BotonesHoja
          principal={
            coach ? (
              <Button ref={despierta} onClick={cambiar} loading={guardando}>
                {guardando ? 'Guardando…' : `Dejarle la clase a ${coach.short}`}
              </Button>
            ) : (
              <Button ref={despierta} disabled focusableWhenDisabled>
                Elige quién la da
              </Button>
            )
          }
          secundario={
            conNo ? (
              <Button variant="outline" onClick={cerrar} disabled={guardando}>
                {DEJARLA_ASI}
              </Button>
            ) : undefined
          }
        />
      }
    >
      {/*
        b1-coa (p1-linea.css:112): columnas iguales; con pocas, al centro y sin estirarse. Todas en un renglón, como coach8:
        hasta cinco en celular y seis en computadora (`coachesPorRenglon`). Cada tarjeta como b1-co (p1-linea.css:113-118 y 205), en los dos anchos: 12 arriba y abajo,
        2 a los lados, 8 bajo la foto y 4 entre el nombre y lo que da (`TarjetaCoach` trae en celular la de Agregar, b6-co).
      */}
      <div
        role="radiogroup"
        aria-label="Quién la da"
        aria-disabled={guardando || undefined}
        style={{ '--en-celular': celular, '--en-computadora': computadora } as CSSProperties}
        className="grid grid-cols-[repeat(var(--en-celular),minmax(0,7.5rem))] justify-center gap-2 lg:grid-cols-[repeat(var(--en-computadora),minmax(0,7.5rem))] [&>button]:gap-1 [&>button]:px-0.5 [&>button]:py-3 [&>button>:first-child]:mb-1"
      >
        {coaches.map((x, i) => {
          const queDa = x.manana && x.tarde ? 'todo' : x.manana ? 'manana' : x.tarde ? 'tarde' : null;
          // coach8: «Libre hoy», también si la clase es otro día (decisión del usuario del 2026-12-11).
          const da = textoDa(queDa);
          return (
            <TarjetaCoach key={x.id} coach={x} on={x.id === coach?.id} etiqueta={`${x.short}, ${da.toLowerCase()}`} alElegir={() => elegir(x.id)} teclas={teclas(i)}>
              <b className="max-w-full text-[0.9375rem] leading-[1.2] font-medium wrap-anywhere">{x.short}</b>
              <em className="text-[0.75rem] leading-[1.2] text-muted-ink not-italic">{da}</em>
            </TarjetaCoach>
          );
        })}
      </div>
    </CuerpoHojaD33>
    </>
  );
}
