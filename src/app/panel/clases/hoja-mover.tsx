'use client';

import { ArrowRight, ArrowRightLeft, Bell, BellOff, CalendarDays, Clock, Users } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState, useTransition, type CSSProperties } from 'react';
import { toast } from 'sonner';
import { Forma } from '@/components/panel/forma';
import { BotonesHoja, CuerpoHojaD33, HojaD33, Pie, useHojaAbierta } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { NoSeLeyo } from '@/components/panel/no-se-leyo';
import { useLectura } from '@/components/panel/use-lectura';
import { Button } from '@/components/ui/button';
import type { ActionResult } from '@/lib/action-result';
import { laHora, timeLabel } from '@/lib/booking/time';
import { CURVA_UI } from '@/lib/curva';
import type { CoachesDeLaClase } from '@/lib/equipo/coaches-clase';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import type { ParaMover } from '@/lib/equipo/para-mover';
import { textoDa } from '@/lib/panel/clases/agregar';
import { apoyoCoach, noTieneCuenta } from '@/lib/panel/clases/apoyo';
import { alumnasConLugar } from '@/lib/panel/clases/cancelar-clase';
import { elDia } from '@/lib/panel/clases/dia';
import {
  NO_ESTA,
  SIN_HORAS,
  SIN_OTRA_COACH,
  TACHADAS_MOVER,
  alCambiarCoach,
  alMover,
  cambioMientras,
  avisoConFila,
  avisoMover,
  coachesPorRenglon,
  etiquetaCambio,
  horasParaMover,
  loQuitaDeLaLista,
  pasaLaHora,
  quedaLibre,
  seSigueMoviendo,
  subCoach,
  subMover,
  tachaParaMover,
  type AlTerminar,
} from '@/lib/panel/clases/mover';
import { dejaVieja, intentar, sinDetalle } from '@/lib/panel/clases/textos';
import type { LoDeAtras } from '@/lib/panel/releer-con-red';
import { cambiarCoachAction, coachesDeLaClaseAction, moverClaseAction, paraMoverAction } from './actions';
import { useContextoDeClases, useGuardando, type PropsDeHoja } from './contexto';
import { Etiqueta, PastillaHora, TarjetaCoach, useRejilla } from './elegir';
import { useLoDeAtras } from './use-reloj';

/**
 * «Mover la clase» y «¿Quién da la clase?» (bloque 1, `moverP`, p1-linea.js:318-338; spec 6.2). Al abrir se lee cómo está la
 * clase ahora (la de la pantalla puede ser vieja: otra persona la movió, la canceló o alguien reservó) y con eso se arma la
 * hoja. Piden `clases.mover` y `clases.coach` (la entrada solo sale con ellos y el servidor los vuelve a revisar). Sin
 * «Deshacer»: a las alumnas ya se les avisó.
 */
export function HojaMover(props: PropsDeHoja<'mover' | 'coach'>) {
  return props.hoja.tipo === 'mover' ? <HojaHora {...props} /> : <HojaCoach {...props} />;
}

const DEJARLA_AHI = 'No, dejarla donde está';
const DEJARLA_ASI = 'No, dejarla como está';

type Hoja = PropsDeHoja<'mover' | 'coach'>;

/** Lo de atrás, viejo también si lo que se leyó al abrir no es lo que la pantalla enseña o el servidor dijo por qué no se puede. */
function useAtras(open: boolean, vieja: boolean) {
  const atras = useLoDeAtras(open);
  useEffect(() => {
    if (vieja) atras.quedoViejo();
  }, [vieja, atras]);
  return atras;
}

function HojaHora({ hoja, open, onOpenChange }: Hoja) {
  const [intento, setIntento] = useState(0);
  // Sin `open` en la clave: cada apertura nace de nuevo (`key={vez}`, `hojas.tsx`) y, al cerrar, baja con lo que tenía.
  const lectura = useLectura(`${hoja.clase.id}|${intento}`, () => paraMoverAction(hoja.clase.id));
  const cerrar = () => onOpenChange(false);
  const leida = lectura?.tipo === 'lista' ? lectura.datos.delDia.find((x) => x.id === hoja.clase.id) : undefined;
  const c = leida ?? hoja.clase;
  const atras = useAtras(
    open,
    lectura?.tipo === 'lista' ? cambioMientras(hoja.clase, leida && { time: leida.time, coachId: leida.coach.id, status: leida.status }) : lectura?.tipo === 'error' && !sinDetalle(lectura.mensaje),
  );
  return (
    <HojaD33 open={open} onOpenChange={onOpenChange} icono={<Clock />} titulo="Mover la clase" bajoTitulo={subMover(c.coach.short, alumnasConLugar(c))} bajoTituloSoloPc botones={null}>
      {!lectura || lectura.tipo === 'cargando' ? (
        <Forma renglones={3} alto={48} />
      ) : lectura.tipo === 'error' ? (
        <NoSeLeyo mensaje={lectura.mensaje} alReintentar={() => setIntento((n) => n + 1)} salir={DEJARLA_AHI} alSalir={cerrar} />
      ) : (
        <Mover clase={leida} delDia={lectura.datos.delDia} avisara={lectura.datos.avisara} atras={atras} cerrar={cerrar} />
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
  return (
    <HojaD33 open={open} onOpenChange={onOpenChange} icono={<ArrowRightLeft />} titulo="¿Quién da la clase?" bajoTitulo={subCoach({ dia: c.localDate, hoy: ventana.hoy, ...ahora })} bajoTituloSoloPc sinCerrar botones={null}>
      {!lectura || lectura.tipo === 'cargando' ? (
        <Forma renglones={2} alto={96} />
      ) : lectura.tipo === 'error' ? (
        <NoSeLeyo mensaje={lectura.mensaje} alReintentar={() => setIntento((n) => n + 1)} salir={DEJARLA_ASI} alSalir={cerrar} />
      ) : (
        <Coach classId={c.id} dia={c.localDate} hoy={ventana.hoy} datos={lectura.datos} atras={atras} cerrar={cerrar} />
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

function Mover({ clase, delDia, avisara, atras, cerrar }: { clase: ClaseEquipo | undefined; delDia: ClaseEquipo[]; avisara: ParaMover['avisara']; atras: LoDeAtras; cerrar: () => void }) {
  const { ahora } = useContextoDeClases();
  // Solo al abrir: si empieza mientras se elige, lo dice el servidor al guardar.
  const [yaNo] = useState(() => seSigueMoviendo(clase, ahora));
  useEffect(() => {
    if (yaNo) atras.quedoViejo();
  }, [yaNo, atras]);
  if (yaNo || !clase) return <NoSeLeyo mensaje={yaNo ?? NO_ESTA} alReintentar={cerrar} salir={DEJARLA_AHI} alSalir={cerrar} />;
  return <ElegirHora clase={clase} delDia={delDia} avisara={avisara} ahora={ahora} atras={atras} cerrar={cerrar} />;
}

function ElegirHora({ clase: c, delDia, avisara, ahora, atras, cerrar }: { clase: ClaseEquipo; delDia: ClaseEquipo[]; avisara: ParaMover['avisara']; ahora: Date; atras: LoDeAtras; cerrar: () => void }) {
  const { ventana } = useContextoDeClases();
  const quieta = useReducedMotion();
  const [tomadas, setTomadas] = useState<ReadonlySet<string>>(() => new Set());
  const [pasadas, setPasadas] = useState<ReadonlySet<string>>(() => new Set());
  const [elegida, setElegida] = useState<string | null>(null);
  const { error, guardando, guardar, alElegir } = useGuardar(atras, cerrar);
  const horas = horasParaMover(c, delDia, ahora, { tomadas, pasadas });
  // Si su hora pasa o alguien la toma, se suelta sola; mientras guarda, no.
  const hora = guardando || quedaLibre(horas, elegida) ? elegida : null;
  const elegir = alElegir(setElegida);
  const teclas = useRejilla(
    horas.map((h) => ({ value: h.time, libre: h.libre })),
    hora,
    elegir,
    guardando,
  );
  const hayLibres = horas.some((h) => h.libre);
  const hayTachadas = horas.some((h) => !h.libre);
  const aviso = avisoMover(alumnasConLugar(c));
  const conFila = avisoConFila(avisara);
  const dia = c.localDate === ventana.hoy ? 'Hoy' : elDia(c.localDate);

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
    <CuerpoHojaD33
      apoyo={[
        ...(hayLibres
          ? []
          : [
              <Pie key="sin" icono={<Clock />}>
                {SIN_HORAS}
              </Pie>,
            ]),
        ...(hayLibres && hayTachadas
          ? [
              <Pie key="tachadas" icono={<CalendarDays />}>
                {TACHADAS_MOVER}
              </Pie>,
            ]
          : []),
        ...(hayLibres && aviso
          ? [
              <Pie key="aviso" icono={<Users />}>
                {aviso}
              </Pie>,
            ]
          : []),
        ...(hayLibres && conFila
          ? [
              <Pie key="fila" icono={<Bell />}>
                {conFila}
              </Pie>,
            ]
          : []),
      ]}
      error={error}
      botones={
        hayLibres || error ? (
          <BotonesHoja
            principal={
              hora ? (
                <Button onClick={mover} loading={guardando}>
                  {guardando ? 'Moviendo…' : `Mover a ${laHora(hora)}`}
                </Button>
              ) : (
                // Se puede enfocar apagado: cuando la hora se suelta al guardar, el foco no se pierde.
                <Button disabled focusableWhenDisabled>
                  Elige la hora
                </Button>
              )
            }
            secundario={
              <Button variant="outline" onClick={cerrar} disabled={guardando}>
                {DEJARLA_AHI}
              </Button>
            }
          />
        ) : (
          <BotonesHoja principal={<Button onClick={cerrar}>{DEJARLA_AHI}</Button>} />
        )
      }
    >
      {/* De una hora a otra (b1-cam, p1-linea.css:98-104; en blanco, D-44, p6-linea.css:6): la de antes, tachada y más clara. */}
      <div role="img" aria-label={etiquetaCambio(c.time, hora)} className="@container/cambio rounded-[1.5rem] bg-surface shadow-card">
        {/* En una pantalla más angosta o con la letra grande, se achica antes que cortar la hora. */}
        <div
          aria-hidden
          className="flex items-center justify-center gap-[1.125rem] p-[1.125rem] text-center @max-[21.25rem]/cambio:gap-3 @max-[21.25rem]/cambio:px-2 @max-[19.25rem]/cambio:gap-2 @max-[19.25rem]/cambio:[&_b]:text-[1.25rem]"
        >
          {/* El dibujo la pone al .5; se tiene que leer: al .68 da 4.9 sobre blanco. */}
          <span className="flex min-w-0 flex-col items-center gap-1.5 opacity-[.68]">
            <em className="text-[0.75rem] leading-[1.2] font-semibold tracking-[.14em] uppercase not-italic">{dia}</em>
            <b className="font-heading text-[1.5rem] leading-none font-normal whitespace-nowrap line-through decoration-[1.5px]">{timeLabel(c.time)}</b>
          </span>
          <ArrowRight className="size-6 shrink-0 text-em" strokeWidth={1.6} />
          <span className="flex min-w-0 flex-col items-center gap-1.5">
            <em className="text-[0.75rem] leading-[1.2] font-semibold tracking-[.14em] uppercase not-italic">{dia}</em>
            {/* Cambia en su lugar, con un brinquito (b1-cam b[data-fxn], p6-linea.css:113). */}
            <motion.b
              key={hora ?? 'sin'}
              initial={quieta || !hora ? false : { scale: 0.94 }}
              animate={{ scale: 1 }}
              transition={{ duration: 0.22, ease: CURVA_UI }}
              className="min-w-[7.5rem] font-heading text-[1.875rem] leading-none font-normal whitespace-nowrap @max-[19.25rem]/cambio:min-w-0"
            >
              {hora ? timeLabel(hora) : '—'}
            </motion.b>
          </span>
        </div>
      </div>
      {horas.length > 0 ? (
        <>
          <Etiqueta>Hora nueva</Etiqueta>
          <div role="radiogroup" aria-label="Hora nueva" aria-disabled={guardando || undefined} className="flex flex-wrap justify-center gap-1.5">
            {horas.map((h, i) => (
              <PastillaHora
                key={h.time}
                chica
                time={h.time}
                libre={h.libre}
                on={hora === h.time}
                etiqueta={h.libre ? timeLabel(h.time) : `${timeLabel(h.time)}, ya hay clase`}
                alElegir={() => elegir(h.time)}
                teclas={teclas(i)}
                // Cuatro por renglón; en computadora, seis (como «Otra hora» de «Agregar una clase»).
                // En computadora, cinco y no seis (p1-linea.css): seis no caben en los 436 y la hora quedaba pegada a su orilla.
                className="shrink-0 grow-0 basis-[calc((100%-1.125rem)/4)] lg:basis-[calc((100%-1.5rem)/5)]"
              />
            ))}
          </div>
        </>
      ) : null}
    </CuerpoHojaD33>
  );
}

/**
 * Lo de adentro de «¿Quién da la clase?» (bloque 8, `coach8`; D-65). Un solo renglón de apoyo: si la elegida no tiene cuenta
 * (no le llega el aviso), «… no tiene cuenta: avísale tú.»; si no, quién sigue después. El error toma su lugar
 * (`CuerpoHojaD33`). A las alumnas se les dice en el «Listo», no aquí.
 */
export function Coach({ classId, dia, hoy, datos, atras, cerrar }: { classId: string; dia: string; hoy: string; datos: CoachesDeLaClase; atras: LoDeAtras; cerrar: () => void }) {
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
    // No es un error: un renglón, sin alerta, y un solo botón.
    return (
      <CuerpoHojaD33
        error={error}
        apoyo={[
          <Pie key="nadie" icono={<Users />}>
            {SIN_OTRA_COACH}
          </Pie>,
        ]}
        botones={<BotonesHoja principal={<Button onClick={cerrar}>{DEJARLA_ASI}</Button>} />}
      />
    );
  }
  return (
    <CuerpoHojaD33
      apoyo={[
        coach?.sinCuenta ? (
          <Pie key="sin-cuenta" icono={<BellOff />}>
            {noTieneCuenta(coach.short)}
          </Pie>
        ) : (
          <Pie key="solo" icono={<CalendarDays />}>
            {apoyoCoach(datos.deSiempre)}
          </Pie>
        ),
      ]}
      error={error}
      botones={
        <BotonesHoja
          principal={
            coach ? (
              <Button onClick={cambiar} loading={guardando}>
                {guardando ? 'Guardando…' : `Dejarle la clase a ${coach.short}`}
              </Button>
            ) : (
              <Button disabled focusableWhenDisabled>
                Elige quién la da
              </Button>
            )
          }
          secundario={
            <Button variant="outline" onClick={cerrar} disabled={guardando}>
              {DEJARLA_ASI}
            </Button>
          }
        />
      }
    >
      {/*
        b1-coa (p1-linea.css:112): columnas iguales; con pocas, al centro y sin estirarse. Con cuatro, las cuatro en un renglón
        también en celular (coach8). Cada tarjeta como b1-co (p1-linea.css:113-118 y 205), en los dos anchos: 12 arriba y abajo,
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
          // coach8: «Libre hoy» si la clase es hoy; otro día, «Libre» (el dibujo solo trae la de hoy).
          const da = queDa === null && dia === hoy ? 'Libre hoy' : textoDa(queDa);
          return (
            <TarjetaCoach key={x.id} coach={x} on={x.id === coach?.id} etiqueta={`${x.short}, ${da.toLowerCase()}`} alElegir={() => elegir(x.id)} teclas={teclas(i)}>
              <b className="max-w-full text-[0.9375rem] leading-[1.2] font-medium wrap-anywhere">{x.short}</b>
              <em className="text-[0.75rem] leading-[1.2] text-muted-ink not-italic">{da}</em>
            </TarjetaCoach>
          );
        })}
      </div>
    </CuerpoHojaD33>
  );
}
