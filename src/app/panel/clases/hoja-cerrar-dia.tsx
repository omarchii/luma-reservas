'use client';

import { Bell, CalendarX, Clock, Lock, LockOpen, RefreshCw, Users } from 'lucide-react';
import { useEffect, useRef, useState, useTransition, type CSSProperties } from 'react';
import { toast } from 'sonner';
import { Pista } from '@/components/kit/pista';
import { Forma } from '@/components/panel/forma';
import { BotonesHoja, CambiaEncabezado, CuerpoHojaD33, HojaD33, NumeroGrande, NumerosGrandes, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { NoSeLeyo } from '@/components/panel/no-se-leyo';
import { useLectura } from '@/components/panel/use-lectura';
import { Button } from '@/components/ui/button';
import { timeLabel } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import {
  NADA_QUE_CERRAR,
  OPCIONES_PARTE,
  botonCerrar,
  botonReabrir,
  empezadas,
  partesParaCerrar,
  quePasa,
  seCierran,
  tituloCerrar,
  tituloReabrir,
  yaEmpezo,
  type Parte,
} from '@/lib/panel/clases/cerrar';
import { APOYO_REABRIR } from '@/lib/panel/clases/apoyo';
import { turnosDe } from '@/lib/panel/clases/dia';
import { cn } from '@/lib/utils';
import { diaAction } from './actions';
import { useContextoDeClases, type PropsDeHoja } from './contexto';
import { ligaDelDia } from './guardar-abrir-ya';
import { alConfirmarCerrar, alConfirmarReabrir, type PantallaDeCerrar } from './guardar-cerrar';
import { CampoMensaje } from './mensaje';
import { useLoDeAtras } from './use-reloj';

/** «Cerrar este día» y «Volver a abrir…» (bloque 1, `cerrarP`, p1-linea.js:340-358; spec 6.2). */
export function HojaCerrarDia({ hoja, open, onOpenChange }: PropsDeHoja<'cerrar-dia' | 'reabrir'>) {
  return hoja.tipo === 'reabrir' ? (
    <Reabrir dia={hoja.dia} parte={hoja.parte} ids={hoja.ids} horas={hoja.horas} open={open} onOpenChange={onOpenChange} />
  ) : (
    <Cerrar dia={hoja.dia} open={open} onOpenChange={onOpenChange} />
  );
}

type Abierta = { open: boolean; onOpenChange: (open: boolean) => void };
/** Lo que comparten las dos hojas para guardar (`guardar-cerrar.ts`); cada una pone dónde va su error. */
type Guardado = Omit<PantallaDeCerrar, 'error' | 'releida'>;

/**
 * Cerrar o volver a abrir quita de la pantalla el botón que abrió la hoja: al bajar, el foco va al día (también si lo de atrás
 * se va a volver a leer porque cambió). Si la cerraron
 * mientras guardaba, el foco ya había regresado a ese botón y se va al día en cuanto sale bien.
 */
function useGuardado(dia: string, open: boolean, onOpenChange: (open: boolean) => void): [Guardado, () => HTMLElement | true] {
  const atras = useLoDeAtras(open);
  const [abrio] = useState(() => (typeof document === 'undefined' ? null : document.activeElement));
  const ocupada = useRef(false);
  const perdida = useRef(false);
  /** El botón que abrió la hoja se va, o puede irse. */
  const seVa = useRef(false);
  const aLaVista = useRef(true);
  useEffect(() => {
    aLaVista.current = open;
    return () => {
      aLaVista.current = false;
    };
  }, [open]);
  const guardado: Guardado = {
    ocupada,
    perdida,
    aLaVista: () => aLaVista.current,
    ahora: () => new Date(),
    listo: (texto) => {
      seVa.current = true;
      // Si lo que quedó fue el intento sin respuesta, `refrescar` viene después.
      atras.alDia();
      avisarListo(texto);
      if (!aLaVista.current && [abrio, document.body].includes(document.activeElement)) ligaDelDia(document, dia)?.focus({ preventScroll: true });
    },
    aviso: (texto) => toast.error(texto),
    refrescar: () => {
      seVa.current = true;
      atras.quedoViejo();
    },
    cerrar: () => onOpenChange(false),
  };
  return [guardado, () => ((seVa.current || abrio?.isConnected === false) && ligaDelDia(document, dia)) || true];
}

/**
 * «¿Cerrar el …?» (D-69; crítica 1, 2026-12-15): si el día tiene alumnas (a alguna le llega el aviso), sin ✕ como la de volver
 * a abrir: se sale con «No, dejarlo abierto», Esc, tocando afuera o bajándola. Si no tiene, con ✕ y sin «No, dejarlo abierto»
 * (lo decide `PreguntaCerrar`). Cargando, si no se pudo leer o si ya no queda nada que cerrar, como antes: sin ✕.
 */
function Cerrar({ dia, open, onOpenChange }: Abierta & { dia: string }) {
  const { ventana } = useContextoDeClases();
  const [guardado, finalFocus] = useGuardado(dia, open, onOpenChange);
  const [intento, setIntento] = useState(0);
  // Se lee al abrir, no se toma de la pantalla: pudo cambiar. Cada apertura nace de nuevo (`key={vez}`, `hojas.tsx`).
  const lectura = useLectura(`${dia}|${intento}`, () => diaAction(dia));
  return (
    <HojaD33 open={open} onOpenChange={onOpenChange} finalFocus={finalFocus} icono={<Lock />} titulo={tituloCerrar(dia, ventana.hoy)} botones={null}>
      {!lectura || lectura.tipo === 'cargando' ? (
        <Forma renglones={3} alto={48} />
      ) : lectura.tipo === 'error' ? (
        <NoSeLeyo mensaje={lectura.mensaje} alReintentar={() => setIntento((n) => n + 1)} salir="No, dejarlo abierto" alSalir={guardado.cerrar} />
      ) : (
        <PreguntaCerrar dia={dia} leidas={lectura.datos} guardado={guardado} />
      )}
    </HojaD33>
  );
}

/**
 * Qué parte se cierra, el día dibujado con lo que se cancela tachado, cuántas clases y alumnas son y el mensaje. Todo se cuenta
 * con la hora de la pantalla: si la primera empieza con la hoja abierta, deja de tacharse. Se exporta para probarla.
 */
export function PreguntaCerrar({ dia, leidas, guardado }: { dia: string; leidas: ClaseEquipo[]; guardado: Guardado }) {
  const { ventana, ahora } = useContextoDeClases();
  const [clases, setClases] = useState(leidas);
  const [elegida, setElegida] = useState<Parte>('dia');
  const [mensaje, setMensaje] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();
  // Un intento sin respuesta pudo haberse guardado y avisado: hasta saberlo, ni la parte ni el mensaje cambian.
  const [sinRespuesta, setSinRespuesta] = useState(false);
  const fija = guardando || sinRespuesta;

  const partes = partesParaCerrar(clases, ahora);
  const parte = partes.includes(elegida) ? elegida : 'dia';
  const pasa = quePasa(clases, parte, ahora);
  const ya = yaEmpezo(empezadas(clases, parte, ahora));
  const [habia] = useState(pasa.clases > 0);
  if (pasa.clases === 0) return <NadaQueCerrar guardado={guardado} enfocar={habia} />;
  // ¿Lo que se cierra tiene alumnas? Las que reciben el aviso si se cierra la parte elegida (las que tienen lugar y la que
  // canceló tarde y le costó; `quePasa`): lo decide lo que se cierra, no el día entero (el usuario, 2026-12-15). Con alumnas se
  // pregunta con su «No, dejarlo abierto» y sin ✕; sin ellas, con ✕ y sin el «No» (D-69; crítica 1, 2026-12-15). Al cambiar de
  // parte, se turnan. Mientras guarda, sin ✕.
  const conAlumnas = pasa.avisadas > 0;

  const ids = seCierran(clases, parte, ahora).map((c) => c.id);
  const cerrar = () => {
    if (guardado.ocupada.current) return;
    // Fuera de la transición, para que se quite ya: así dos fallos seguidos con el mismo texto se vuelven a mecer y a anunciar.
    setError(null);
    empezar(async () => {
      await alConfirmarCerrar(
        { dia, parte, hoy: ventana.hoy, ids, reason: pasa.avisadas > 0 ? mensaje.trim() || undefined : undefined },
        { ...guardado, releida: setClases, error: setError },
      );
      setSinRespuesta(guardado.perdida.current);
    });
  };

  return (
    <>
      <CambiaEncabezado icono={<Lock />} titulo={tituloCerrar(dia, ventana.hoy)} sinSalida={!conAlumnas && !guardando} />
        <CuerpoHojaD33
        // En celular, 14 entre las piezas (`.b1-h:has(.b1-td)`, p1-linea.css:205).
        className="max-lg:gap-3.5"
        apoyo={[
          ...(ya
            ? [
                <Pie key="ya" icono={<Clock />}>
                  {ya}
                </Pie>,
              ]
            : []),
          ...(pasa.tarde
            ? [
                <Pie key="tarde" icono={<Bell />}>
                  {pasa.tarde}
                </Pie>,
              ]
            : []),
        ]}
        error={error}
        // Junto a los botones: en el dibujo va debajo de los renglones, o del error si falló (p1-linea.js:355-356).
        sobreBotones={pasa.avisadas > 0 ? <CampoMensaje etiqueta="Qué les decimos" valor={mensaje} alCambiar={setMensaje} soloLectura={fija} /> : null}
        botones={
          <BotonesHoja
            principal={
              // Carbón, como el dibujo (decidido por el usuario, duda 18), aunque la spec 3 pida lo irreversible en #a23b2d.
              <Button onClick={cerrar} loading={guardando}>
                {guardando ? 'Cerrando…' : botonCerrar(parte)}
              </Button>
            }
            secundario={
              conAlumnas ? (
                // Mientras guarda, apagado: ya no lo deja abierto.
                <Button variant="outline" onClick={guardado.cerrar} disabled={guardando}>
                  No, dejarlo abierto
                </Button>
              ) : undefined
            }
          />
        }
      >
        {partes.length > 1 ? (
          <Pista
            options={OPCIONES_PARTE}
            value={parte}
            onChange={(p) => {
              setElegida(p);
              setError(null);
            }}
            disabled={fija}
            label="Qué se cierra"
            className="lg:self-center"
          />
        ) : null}
        <DiaDibujado
          horas={clases
            .filter((c) => c.status === 'programada')
            .map((c) => ({ id: c.id, time: c.time, sale: ids.includes(c.id), empezo: c.startsAt.getTime() <= ahora.getTime() }))}
        />
        <NumerosGrandes enFila>
          <NumeroGrande valor={pasa.clases} etiqueta={pasa.clases === 1 ? 'clase se cancela' : 'clases se cancelan'} icono={<CalendarX />} />
          {pasa.recuperan > 0 ? (
            <NumeroGrande valor={pasa.recuperan} etiqueta={pasa.recuperan === 1 ? 'alumna recupera su clase' : 'alumnas recuperan su clase'} icono={<RefreshCw />} />
          ) : (
            <NumeroGrande valor={0} etiqueta="alumnas con lugar" icono={<Users />} />
          )}
        </NumerosGrandes>
      </CuerpoHojaD33>
    </>
  );
}

/** Ya no queda ninguna por cancelar (otra persona lo cerró, o ya empezaron todas): se dice, y lo de atrás se vuelve a leer al irse la hoja. */
function NadaQueCerrar({ guardado, enfocar }: { guardado: Guardado; enfocar: boolean }) {
  const avisado = useRef(false);
  useEffect(() => {
    if (avisado.current) return;
    avisado.current = true;
    guardado.refrescar();
  }, [guardado]);
  return (
    <CuerpoHojaD33
      error={NADA_QUE_CERRAR}
      botones={
        <BotonesHoja
          principal={
            // Si la pregunta ya estaba, su botón se fue con el foco: pasa a este.
            <Button onClick={guardado.cerrar} autoFocus={enfocar}>
              Regresar
            </Button>
          }
        />
      }
    />
  );
}

/** Una hora del día dibujado: `sale`, se cancela (tachada); `empezo`, ya empezó y se queda (su raya en tierra). */
type HoraDibujada = { id: string; time: string; sale?: boolean; empezo?: boolean };

/**
 * El día dibujado (`b1-td`, p1-linea.css:121-126): las horas por turno; las que se cancelan, sin fondo y tachadas; la que ya
 * empezó, con su raya en tierra. Al cerrar, todas las del día en pie; al volver a abrir, solo las que regresan, enteras (bloque 8,
 * `reabrir8`). El tachado es una raya que crece (200 ms); con movimiento reducido sale de una vez. Los lugares de 48 se aprietan si
 * la hoja es angosta o la letra grande, y con menos los turnos van uno sobre otro. Lo mismo lo dicen los números, los renglones o
 * el título, así que el lector no lo lee.
 */
function DiaDibujado({ horas }: { horas: readonly HoraDibujada[] }) {
  return (
    <div aria-hidden data-dia-dibujado className="@container">
      <div className="flex justify-center gap-x-[1.125rem] gap-y-2.5 @max-[16.5rem]:flex-wrap">
        {turnosDe(horas).map(({ turno, clases: suyas }) => (
          // El rótulo y sus horas comparten el centro (`reabrir8`): con una o dos horas en el turno, la rejilla solo tiene esas
          // columnas, así que no queda la pastilla a la izquierda y el rótulo en medio.
          <div key={turno} className="flex min-w-0 flex-col items-center gap-1.5">
            <p className="text-center text-[0.75rem] font-semibold tracking-[.14em] text-muted-ink uppercase">{turno === 'manana' ? 'Mañana' : 'Tarde'}</p>
            <div className="grid max-w-full grid-cols-[repeat(var(--horas),minmax(0,3rem))] gap-1.5" style={{ '--horas': Math.min(suyas.length, 3) } as CSSProperties}>
              {suyas.map((c) => {
                const sale = !!c.sale;
                return (
                  <span
                    key={c.id}
                    data-hora={c.time}
                    data-sale={sale || undefined}
                    className={cn(
                      'grid h-10 place-items-center rounded-[0.875rem] text-[0.9375rem] font-medium @max-[18.5rem]:text-[0.8125rem]',
                      sale
                        ? 'text-muted-ink shadow-[inset_0_0_0_1px_var(--line-2)]'
                        : c.empezo
                          ? 'bg-surface shadow-[var(--sh-card),inset_0_-2.5px_0_var(--em)]'
                          : 'bg-surface shadow-card',
                    )}
                  >
                    <span
                      className={cn(
                        "relative after:absolute after:inset-x-0 after:top-1/2 after:h-px after:origin-left after:bg-current after:transition-[scale] after:duration-200 after:ease-ui after:content-[''] motion-reduce:after:transition-none",
                        sale ? 'after:scale-x-100' : 'after:scale-x-0',
                      )}
                    >
                      {timeLabel(c.time).replace(/ [AP]M$/, '')}
                    </span>
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * «¿Volver a abrir…?» (spec 6.2; bloque 8, `reabrir8`, D-65): las horas que regresan con la pieza de «¿Cerrar el día?», un solo
 * renglón de apoyo (si falla, el error en su lugar, D-54) y sin ✕: se sale con «No, dejarlo cerrado», Esc, tocando afuera o
 * bajándola. Las clases vuelven vacías: a nadie se le vuelve a reservar ni se le avisa. Pide `clases.abrir` (la entrada solo sale
 * con él y el servidor lo vuelve a revisar).
 */
function Reabrir({ dia, parte, ids, horas, open, onOpenChange }: Abierta & { dia: string; parte: Parte; ids: string[]; horas: string[] }) {
  const { ventana } = useContextoDeClases();
  const [guardado, finalFocus] = useGuardado(dia, open, onOpenChange);
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();
  const cual = { dia, parte, hoy: ventana.hoy };
  const reabrir = () => {
    if (guardado.ocupada.current) return;
    setError(null);
    empezar(() => alConfirmarReabrir({ ...cual, ids }, { ...guardado, error: setError }));
  };
  return (
    <HojaD33 open={open} onOpenChange={onOpenChange} finalFocus={finalFocus} icono={<LockOpen />} titulo={tituloReabrir(cual)} botones={null}>
      <CuerpoHojaD33
        // En celular, 14 entre las piezas, como al cerrar (`.b1-h:has(.b1-td)`, p1-linea.css:204).
        className="max-lg:gap-3.5"
        apoyo={[
          <Pie key="vacias" icono={<Users />}>
            {APOYO_REABRIR}
          </Pie>,
        ]}
        error={error}
        botones={
          <BotonesHoja
            principal={
              <Button onClick={reabrir} loading={guardando}>
                {guardando ? 'Abriendo…' : botonReabrir(parte)}
              </Button>
            }
            secundario={
              <Button variant="outline" onClick={guardado.cerrar} disabled={guardando}>
                {parte === 'dia' ? 'No, dejarlo cerrado' : 'No, dejarla cerrada'}
              </Button>
            }
          />
        }
      >
        <DiaDibujado horas={horas.map((time) => ({ id: time, time }))} />
      </CuerpoHojaD33>
    </HojaD33>
  );
}
