'use client';

import { BellOff, Calendar, Moon, Sun } from 'lucide-react';
import { useEffect, useRef, useState, useTransition, type CSSProperties } from 'react';
import { toast } from 'sonner';
import { Pista } from '@/components/kit/pista';
import { BoletoClase } from '@/components/panel/boleto-clase';
import { Forma } from '@/components/panel/forma';
import { BotonesHoja, CambiaEncabezado, CuerpoHojaD33, HojaD33, Pie, useHojaAbierta } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { NoSeLeyo } from '@/components/panel/no-se-leyo';
import { useLectura } from '@/components/panel/use-lectura';
import { Button } from '@/components/ui/button';
import type { Turno } from '@/lib/booking/turno';
import { CURVA_UI_CSS } from '@/lib/curva';
import type { CuadroAbrir } from '@/lib/equipo/cuadro-abrir';
import { conDetalle } from '@/lib/panel/ajustes-comun';
import {
  anotarPerdida, coachDelTurno, conTachadas, errorAlAgregar, horaInicial, loQueFalta, noSeAgrego, opcionesCada, queDa, tachaComo, textoChoques, textoDa, textoListoAgregar, textoListoTodos, todosLos,
  type Cada,
} from '@/lib/panel/clases/agregar';
import { noTieneCuenta, sinCuentaDe } from '@/lib/panel/clases/apoyo';
import { coachesPorRenglon } from '@/lib/panel/clases/mover';
import { dejaVieja, intentar } from '@/lib/panel/clases/textos';
import { diaDeLaClase } from '@/lib/panel/reservar';
import { cn } from '@/lib/utils';
import { abrirClaseAction, agregarAlHorarioAction, choquesAgregarAlHorarioAction, cuadroAbrirAction, deshacerAgregarAlHorarioAction, deshacerClaseExtraAction } from './actions';
import { useContextoDeClases, type PropsDeHoja } from './contexto';
import { focoPerdido, ligaDeClase, ligaDelDia } from './guardar-abrir-ya';
import { Etiqueta, PULSO, TarjetaCoach, useAlCambiar, useDespierta, useRejilla } from './elegir';
import { TiraDeHoras } from './tira-horas';
import { useLoDeAtras } from './use-reloj';

/**
 * «Agregar una clase» (bloque 8, `agregar8`; spec 6.2, D-50, D-55 y D-65; crítica 1, F2·2, `c1agr`, c1-a.js:259-279): a
 * cualquier hora en punto de 6:00 AM a 9:00 PM, en la tira de horas, que abre en la primera hora de siempre libre (sin
 * ninguna, «Elige la hora»). Arriba, el boleto con la coach; sin ícono arriba (con la pista nueva no cabía). Con
 * `horario.editar`, la pista «Solo esta semana» / «Todos los lunes» bajo el boleto (spec §5 y §12). Un solo renglón de apoyo:
 * el error, las fechas que se quedan como están, que la coach no tiene cuenta o ninguno. Con ✕, sin «Mejor no» (D-69);
 * mientras guarda, sin ✕. «Listo» con «Deshacer».
 */
export function HojaAgregar({ hoja, open, onOpenChange }: PropsDeHoja<'agregar'>) {
  const { ventana, permisos } = useContextoDeClases();
  const [intento, setIntento] = useState(0);
  // Sin `open` en la clave: el proveedor (`hojas.tsx`) le pone `key={vez}`, así que cada apertura nace de nuevo y lee otra
  // vez (tras agregar, la hora sale tachada sin recargar); al cerrar, la hoja baja con lo que tenía, sin el cargando.
  const lectura = useLectura(`${hoja.dia}|${hoja.hora ?? ''}|${intento}`, () => cuadroAbrirAction(hoja.dia));
  const cerrar = () => onOpenChange(false);
  // Desde un hueco de la semana, el hueco se vuelve clase y se va con el foco: al cerrar, va a la clase nueva o, si aún no
  // llega, a su día. Si la hoja se cerró mientras guardaba, el foco regresó al hueco: al llegar la clase, pasa a ella.
  const agregada = useRef<string | null>(null);
  const porEnfocar = useRef<string | null>(null);
  const alAgregar = (classId: string) => {
    if (hoja.hora) agregada.current = porEnfocar.current = classId;
  };
  useEffect(() => {
    if (open || !porEnfocar.current) return;
    const liga = ligaDeClase(document, hoja.dia, porEnfocar.current);
    if (!liga) return; // la lectura nueva (trae otra `ventana`) aún no llega
    porEnfocar.current = null;
    if (focoPerdido(document)) liga.focus({ preventScroll: true });
  }, [open, ventana, hoja.dia]);
  return (
    <HojaD33
      open={open}
      onOpenChange={onOpenChange}
      finalFocus={() => (agregada.current && (ligaDeClase(document, hoja.dia, agregada.current) ?? ligaDelDia(document, hoja.dia))) || true}
      // Sin el ícono de arriba y con el título al centro (c1-a.js:257).
      icono={null}
      centrado
      titulo={TITULO}
      // 540 en ventana, tableta y computadora (b1-anc, p1-linea.css:228; `.p9-tab .d-hoja.d-dlg.c1a-ag`, c1-a.css:96): caben
      // las cinco coaches, de 88 cada una. Con seis en el renglón de computadora (`coachesPorRenglon`), 632. El 6 va entre
      // comillas: `[data-columnas=6]` no es un selector válido.
      // En ventana, 24 arriba y abajo en lugar de 32 y 28 (`.c1a-pro:is(.pc,.p9-tab) .d-hoja.d-dlg.c1a-ag`, c1-a.css:98); con
      // los botones fijos, los 24 los ponen ellos (`CuerpoHojaD33`, abajo).
      className={cn(
        'ventana:w-[min(33.75rem,calc(100vw-2.5rem))] lg:has-[[data-columnas="6"]]:w-[min(39.5rem,calc(100vw-2.5rem))]',
        'ventana:[&>div:not([data-desplaza]):has(h2)]:pt-6 ventana:[&>[data-desplaza]:not(:has([data-botones=fijos]))]:pb-6',
      )}
      // Con ✕ y sin «Mejor no» (D-69; crítica 1, 2026-12-15): también cargando y si no se pudo leer. Mientras guarda la
      // quita `CuadroAgregar`.
      sinSalida
      botones={null}
    >
      {!lectura || lectura.tipo === 'cargando' ? (
        <Forma renglones={4} alto={64} />
      ) : lectura.tipo === 'error' ? (
        <NoSeLeyo mensaje={lectura.mensaje} alReintentar={() => setIntento((n) => n + 1)} conEquis />
      ) : (
        <CuadroAgregar
          cuadro={lectura.datos}
          pedida={hoja.hora}
          turno={hoja.turno}
          hoy={ventana.hoy}
          alAgregar={alAgregar}
          cerrar={cerrar}
          conHorario={permisos.has('horario.editar')}
        />
      )}
    </HojaD33>
  );
}

const TITULO = 'Agregar una clase';

/** Lo de adentro, ya leído el cuadro (exportado para sus pruebas). `conHorario`: puede tocar el horario de siempre (`horario.editar`). */
export function CuadroAgregar({
  cuadro,
  pedida,
  turno,
  hoy,
  alAgregar,
  cerrar,
  conHorario = false,
}: {
  cuadro: CuadroAbrir;
  pedida?: string;
  turno?: Turno;
  hoy: string;
  alAgregar: (classId: string) => void;
  cerrar: () => void;
  conHorario?: boolean;
}) {
  // Las que el servidor rechazó después de leer: otra clase a esa hora, o ya pasó o cerró su reserva.
  const [tomadas, setTomadas] = useState<ReadonlySet<string>>(() => new Set());
  const [pasadas, setPasadas] = useState<ReadonlySet<string>>(() => new Set());
  const [hora, setHora] = useState<string | null>(() => horaInicial(cuadro.horas, pedida, turno));
  // La última que se eligió: si al guardar se tacha y se suelta, la coach no cambia de turno.
  const [ultima, setUltima] = useState(hora);
  const [elegida, setElegida] = useState<string | null>(null);
  // «Solo esta semana» (una clase extra) o «Todos los lunes» (entra al horario de siempre). Empieza en la de siempre.
  const [cada, setCada] = useState<Cada>('una');
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();
  // Se toca una vez: se suelta solo si no salió (mientras la hoja baja, el botón sigue ahí).
  const ocupada = useRef(false);
  // Los intentos que se quedaron sin respuesta, con su elección y su hora (`anotarPerdida`): pudieron haberse guardado.
  const perdidas = useRef(new Set<string>());
  // Si la cerraron mientras guardaba, el resultado sale en un aviso y no aquí.
  const abierta = useHojaAbierta();
  const atras = useLoDeAtras(abierta);
  const aLaVista = useRef(true);
  useEffect(() => {
    aLaVista.current = abierta;
    return () => {
      aLaVista.current = false;
    };
  }, [abierta]);

  const todas = conHorario && cada === 'todas';
  const horas = conTachadas(cuadro.horas, tomadas, pasadas);
  // La coach sigue al turno de la hora hasta que la persona elige una.
  const coachId = elegida ?? coachDelTurno(cuadro, hora ?? ultima);
  const coach = cuadro.coaches.find((c) => c.id === coachId) ?? null;

  // Con «Todos los lunes», antes de guardar: las fechas ya armadas que se quedan como están y, si lo hay, lo que no deja
  // guardar (spec §5). Sin respuesta o con un error sin detalle, no dice nada: al guardar, el servidor lo vuelve a revisar.
  const previa = useLectura(todas && hora && coach ? `${cuadro.fecha}|${hora}|${coach.id}` : null, () =>
    choquesAgregarAlHorarioAction({ date: cuadro.fecha, time: hora!, coachId: coach!.id }),
  );
  const choques = previa?.tipo === 'lista' ? textoChoques(previa.datos.choques) : null;
  const impide = previa?.tipo === 'lista' ? previa.datos.impide : previa?.tipo === 'error' && conDetalle(previa.mensaje) ? previa.mensaje : null;

  // Mientras guarda, lo elegido no cambia.
  const elegirHora = (t: string) => {
    if (ocupada.current) return;
    setHora(t);
    setUltima(t);
    setError(null);
  };
  const elegirCoach = (id: string) => {
    if (ocupada.current) return;
    setElegida(id);
    setError(null);
  };
  const elegirCada = (c: Cada) => {
    if (ocupada.current) return;
    setCada(c);
    setError(null);
  };
  const teclasCoach = useRejilla(
    cuadro.coaches.map((c) => ({ value: c.id, libre: true })),
    coachId,
    elegirCoach,
    guardando,
  );

  const agregar = () => {
    if (!hora || !coach || ocupada.current) return;
    ocupada.current = true;
    const time = hora;
    const siempre = todas;
    // Fuera de la transición, para que se quite ya: así dos fallos seguidos con el mismo texto se vuelven a mecer y a anunciar.
    setError(null);
    empezar(async () => {
      // No rechaza: sin red da `null`, así nada sube al `error.tsx`.
      const r = siempre
        ? await intentar(() => agregarAlHorarioAction({ date: cuadro.fecha, time, coachId: coach.id }))
        : await intentar(() => abrirClaseAction({ date: cuadro.fecha, time, coachId: coach.id }));
      if (r?.ok) {
        atras.alDia();
        if ('deshacer' in r.data) {
          const { classId, deshacer } = r.data;
          if (classId) alAgregar(classId);
          avisarListo(textoListoTodos({ dia: cuadro.fecha, time, coach: coach.short }), () => deshacerAgregarAlHorarioAction(deshacer));
        } else {
          const { classId } = r.data;
          alAgregar(classId);
          avisarListo(textoListoAgregar({ dia: cuadro.fecha, hoy, time, coach: coach.short }), () => deshacerClaseExtraAction({ classId }));
        }
        if (aLaVista.current) cerrar();
        return;
      }
      ocupada.current = false;
      // Un intento perdido a esta hora: el choque puede ser la suya; «ya hay otra clase», solo si ese fue con «Todos».
      const { perdida, conTodos } = anotarPerdida(perdidas.current, siempre ? 'todas' : 'una', time, r);
      // Pudo haberse guardado, o a esa hora ya hay una clase que el día de atrás no enseña.
      if (dejaVieja(r)) atras.quedoViejo();
      if (!aLaVista.current) {
        toast.error(noSeAgrego(r, perdida, conTodos));
        return;
      }
      // «Alguien acaba de agregar una clase a las 8:00 PM. Elige otra hora.»: esa hora queda tachada, con su motivo, y se suelta.
      const tacha = r ? tachaComo(r) : null;
      if (tacha) {
        (tacha === 'paso' ? setPasadas : setTomadas)((s) => new Set(s).add(time));
        setHora(null);
      }
      setError(errorAlAgregar(r, perdida, conTodos));
    });
  };

  // Efectos al elegir (vuelta 3): la hora del boleto entra con un pulso y el botón principal despierta.
  const boleto = useRef<HTMLDivElement>(null);
  useAlCambiar(hora, () => boleto.current?.querySelector('h3')?.animate(PULSO, { duration: 220, easing: CURVA_UI_CSS }));
  const despierta = useDespierta(hora !== null && coach !== null);

  const principal =
    !hora || !coach ? (
      // Se puede enfocar apagado: cuando la hora se tacha al guardar, el foco no se pierde. Apagado a .45
      // (`.d-hoja.c1a-ag .c-bt.pri[disabled]`, c1-a.css:102).
      <Button ref={despierta} disabled focusableWhenDisabled className="disabled:not-aria-busy:opacity-45 aria-disabled:not-aria-busy:opacity-45">
        {loQueFalta(hora, coach?.id ?? null)}
      </Button>
    ) : (
      <Button ref={despierta} onClick={agregar} loading={guardando}>
        {guardando ? (
          'Agregando…'
        ) : (
          <>
            {/* Celular: corto, porque el nombre ya va en «Quién la da · Cami» (D-55); computadora: con su nombre. */}
            <span className="lg:hidden">Agregar clase</span>
            <span className="hidden lg:inline">Agregar la clase con {coach.short}</span>
          </>
        )}
      </Button>
    );

  // Un solo renglón (c1-a.js:264-266): el error va en su lugar (`error`, con su triángulo; también lo que no deja guardar
  // «Todos los lunes»); si no, las fechas que se quedan como están; si no, que la coach no tiene cuenta; si no, ninguno.
  const sinCuenta = sinCuentaDe(coach);
  const { celular: enCelular, computadora: enComputadora } = coachesPorRenglon(cuadro.coaches.length);
  return (
    <>
      {/* Mientras guarda, sin ✕ (`Sheet`, `sinSalida`); lo demás del encabezado, el de la hoja. */}
      <CambiaEncabezado icono={null} centrado titulo={TITULO} sinSalida={!guardando} />
      <CuerpoHojaD33
        // 14 entre piezas en celular y 12 en ventana (c1-a.css:95 y 98). En ventana, 24 bajo los botones fijos (c1-a.css:98).
        // En celular, el renglón de apoyo y el error parten a 272 de letra (`.c1a-pro.cel .d-hoja :is(.c-err,.b1-pie) span`,
        // c1-a.css:92); el error lleva su triángulo de 20 y 8 en la misma línea: 300 en todo.
        className="gap-3.5 ventana:gap-3 ventana:[&>[data-botones='fijos']]:pb-6 max-ventana:[&>div>p>span]:max-w-[17rem] max-ventana:[&>[role=alert]]:max-w-[18.75rem]"
        boleto={
          // El título del boleto de 30 (`.b8-bol h3`, p8-clases.css:31), no de 32. Con «Todos los lunes», el día dice eso. Sin
          // coach (un día sin turno, como el domingo para un evento), la silueta en lugar de la foto (c1-a.js:269).
          <div ref={boleto} className="[&_h3]:text-[1.875rem]">
            <BoletoClase dia={todas ? todosLos(cuadro.fecha) : diaDeLaClase(cuadro.fecha, hoy)} hora={hora} coach={coach} silueta />
          </div>
        }
        apoyo={
          choques !== null && todas
            ? [
                <Pie key="choques" icono={<Calendar />}>
                  {choques}
                </Pie>,
              ]
            : sinCuenta !== null
              ? [
                  <Pie key="cuenta" icono={<BellOff />}>
                    {noTieneCuenta(sinCuenta)}
                  </Pie>,
                ]
              : []
        }
        error={error ?? (todas ? impide : null)}
        // Sin «Mejor no»: se sale con la ✕ (D-69; crítica 1, 2026-12-15).
        botones={<BotonesHoja enFila principal={principal} />}
      >
        {conHorario ? (
          // «Cada cuándo» (`.c1a-cada`, c1-a.css:88-91): al centro en ventana, a lo ancho en celular; 15 y 44 de alto (ya
          // los da la pista); 18 a los lados en ventana (`.b5x-ps button`), sin el relleno calculado de computadora (como la pista
          // de `vista-clase.tsx`).
          <Pista
            options={opcionesCada(cuadro.fecha)}
            value={cada}
            onChange={elegirCada}
            label="Cada cuándo"
            disabled={guardando}
            className="self-stretch ventana:inline-flex ventana:w-auto ventana:self-center ventana:[container-type:normal] ventana:[&>button]:px-[1.125rem] lg:after:content-none"
          />
        ) : null}
        <Etiqueta>A qué hora</Etiqueta>
        <TiraDeHoras horas={horas} elegida={hora} alElegir={elegirHora} etiqueta="A qué hora" centro={ultima} quieta={guardando} />
        <Etiqueta>
          Quién la da{coach ? <span className="lg:hidden"> · {coach.short}</span> : null}
        </Etiqueta>
        {/*
          Todas en un renglón, como `agregar8` (b1-co5, p1-linea.css:227): hasta cinco en celular y seis en computadora
          (`coachesPorRenglon`); con más, renglones parejos.
        */}
        <div
          role="radiogroup"
          aria-label="Quién la da"
          aria-disabled={guardando || undefined}
          data-columnas={enComputadora}
          style={{ '--en-celular': enCelular, '--en-computadora': enComputadora } as CSSProperties}
          className="grid grid-cols-[repeat(var(--en-celular),minmax(0,1fr))] gap-2 lg:grid-cols-[repeat(var(--en-computadora),minmax(0,1fr))]"
        >
          {cuadro.coaches.map((c, i) => {
            const da = queDa(cuadro, c.id);
            return (
              <TarjetaCoach key={c.id} coach={c} on={c.id === coachId} etiqueta={`${c.short}, ${textoDa(da).toLowerCase()}`} alElegir={() => elegirCoach(c.id)} teclas={teclasCoach(i)}>
                {/* Computadora: su nombre y «Da la mañana» (sin sol ni luna, D-55, decisión 18). */}
                <b className="hidden max-w-full text-[0.9375rem] leading-[1.2] font-medium wrap-anywhere lg:block">{c.short}</b>
                <em className="hidden text-[0.75rem] leading-[1.2] text-muted-ink not-italic lg:block">{textoDa(da)}</em>
                {/* Celular: sin nombre; sol si da la mañana, luna si da la tarde y «Libre hoy» las demás (decisión del usuario del 2026-12-11). */}
                <em className="grid min-h-[1.375rem] place-items-center text-[0.8125rem] leading-[1.2] text-muted-ink not-italic lg:hidden">
                  {da === null ? (
                    textoDa(da)
                  ) : (
                    <span aria-hidden className="flex gap-0.5 text-em [&>svg]:size-5 [&>svg]:stroke-[1.8]">
                      {da !== 'tarde' ? <Sun /> : null}
                      {da !== 'manana' ? <Moon /> : null}
                    </span>
                  )}
                </em>
              </TarjetaCoach>
            );
          })}
        </div>
      </CuerpoHojaD33>
    </>
  );
}
