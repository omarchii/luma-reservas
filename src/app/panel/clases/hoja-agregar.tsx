'use client';

import { CalendarDays, ChevronDown, Moon, Plus, Sun } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { BoletoClase } from '@/components/panel/boleto-clase';
import { Forma } from '@/components/panel/forma';
import { BotonesHoja, CuerpoHojaD33, HojaD33, Pie, useHojaAbierta } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { NoSeLeyo } from '@/components/panel/no-se-leyo';
import { useLectura } from '@/components/panel/use-lectura';
import { Button } from '@/components/ui/button';
import type { CuadroAbrir } from '@/lib/equipo/cuadro-abrir';
import { CURVA_UI } from '@/lib/curva';
import {
  SOLO_ESTA_VEZ,
  UNA_EXTRA,
  coachDelTurno,
  conTachadas,
  deSiempreLibres,
  errorAlAgregar,
  etiquetaHora,
  horaInicial,
  noSeAgrego,
  otraAbierta,
  otrasHoras,
  pieTachadas,
  queDa,
  tachaLaHora,
  textoDa,
  textoListoAgregar,
} from '@/lib/panel/clases/agregar';
import { dejaVieja, intentar } from '@/lib/panel/clases/textos';
import { diaDeLaClase } from '@/lib/panel/reservar';
import { cn } from '@/lib/utils';
import { abrirClaseAction, cuadroAbrirAction, deshacerClaseExtraAction } from './actions';
import { useContextoDeClases, type PropsDeHoja } from './contexto';
import { focoPerdido, ligaDeClase, ligaDelDia } from './guardar-abrir-ya';
import { Etiqueta, OPCION, PastillaHora, TarjetaCoach, columnas, useRejilla } from './elegir';
import { useLoDeAtras } from './use-reloj';

/** Un tercio del renglón, menos los 8 de en medio (p6-linea.css:234). */
const TERCIO = 'shrink-0 grow-0 basis-[calc((100%-1rem)/3)]';

/**
 * «Agregar una clase» (bloque 6, `abrir6`; spec 6.2, D-50 y D-55): a cualquier hora en punto de 6:00 AM a 9:00 PM. Primero
 * las horas de siempre libres («De siempre», la primera ya elegida); «Otra hora» abre las demás, con las tachadas. La
 * coach del turno viene elegida. Desde un hueco de la semana llega con su `hora`. Pide `clases.abrir` (la entrada solo
 * sale con él y el servidor lo vuelve a revisar). «Listo» con «Deshacer» mientras nadie la haya reservado (sección 11).
 */
export function HojaAgregar({ hoja, open, onOpenChange }: PropsDeHoja<'agregar'>) {
  const { ventana } = useContextoDeClases();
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
      icono={<Plus />}
      titulo="Agregar una clase"
      bajoTitulo={UNA_EXTRA}
      bajoTituloSoloPc
      // 540 en computadora (b1-anc, p1-linea.css:228): caben las cinco coaches.
      className="lg:w-[min(33.75rem,calc(100vw-2.5rem))]"
      botones={null}
    >
      {!lectura || lectura.tipo === 'cargando' ? (
        <Forma renglones={4} alto={64} />
      ) : lectura.tipo === 'error' ? (
        <NoSeLeyo mensaje={lectura.mensaje} alReintentar={() => setIntento((n) => n + 1)} salir="Mejor no" alSalir={cerrar} />
      ) : (
        <Cuadro cuadro={lectura.datos} pedida={hoja.hora} hoy={ventana.hoy} alAgregar={alAgregar} cerrar={cerrar} />
      )}
    </HojaD33>
  );
}

function Cuadro({ cuadro, pedida, hoy, alAgregar, cerrar }: { cuadro: CuadroAbrir; pedida?: string; hoy: string; alAgregar: (classId: string) => void; cerrar: () => void }) {
  const quieta = useReducedMotion();
  const esHoy = cuadro.fecha === hoy;
  const [tomadas, setTomadas] = useState<ReadonlySet<string>>(() => new Set());
  const [hora, setHora] = useState<string | null>(() => horaInicial(cuadro.horas, pedida));
  // La última que se eligió: si al guardar se tacha y se suelta, la coach no cambia de turno.
  const [ultima, setUltima] = useState(hora);
  const [otra, setOtra] = useState(() => otraAbierta(cuadro.horas, horaInicial(cuadro.horas, pedida)));
  const [elegida, setElegida] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();
  // Se toca una vez: se suelta solo si no salió (mientras la hoja baja, el botón sigue ahí).
  const ocupada = useRef(false);
  // Las horas con un intento que se quedó sin respuesta: pudo haberse guardado.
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

  const horas = conTachadas(cuadro.horas, tomadas);
  const sie = deSiempreLibres(horas);
  const otras = otrasHoras(horas);
  // Con una hora de «las demás» elegida no se cierra: se escondería la elegida.
  const verOtras = otra || otraAbierta(horas, hora);
  const tachadas = verOtras ? pieTachadas(horas, esHoy) : null;
  // La coach sigue al turno de la hora hasta que la persona elige una.
  const coachId = elegida ?? coachDelTurno(cuadro, hora ?? ultima);
  const coach = cuadro.coaches.find((c) => c.id === coachId) ?? null;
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
  const teclasSie = useRejilla(
    sie.map((h) => ({ value: h.time, libre: true })),
    hora,
    elegirHora,
    guardando,
  );
  const teclasOtras = useRejilla(
    otras.map((h) => ({ value: h.time, libre: h.libre })),
    hora,
    elegirHora,
    guardando,
  );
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
    // Fuera de la transición, para que se quite ya: así dos fallos seguidos con el mismo texto se vuelven a mecer y a anunciar.
    setError(null);
    empezar(async () => {
      // No rechaza: sin red da `null`, así nada sube al `error.tsx`.
      const r = await intentar(() => abrirClaseAction({ date: cuadro.fecha, time, coachId: coach.id }));
      if (r?.ok) {
        const { classId } = r.data;
        alAgregar(classId);
        atras.alDia();
        avisarListo(textoListoAgregar({ dia: cuadro.fecha, hoy, time, coach: coach.short }), () => deshacerClaseExtraAction({ classId }));
        if (aLaVista.current) cerrar();
        return;
      }
      ocupada.current = false;
      const perdida = perdidas.current.has(time) ? time : undefined;
      if (!r) perdidas.current.add(time);
      // Pudo haberse guardado, o a esa hora ya hay una clase que el día de atrás no enseña.
      if (dejaVieja(r)) atras.quedoViejo();
      if (!aLaVista.current) {
        toast.error(noSeAgrego(r, perdida));
        return;
      }
      // «Alguien acaba de agregar una clase a las 8:00 PM. Elige otra hora.»: esa hora queda tachada y se suelta.
      if (r && tachaLaHora(r)) {
        setTomadas((s) => new Set(s).add(time));
        setHora(null);
      }
      setError(errorAlAgregar(r, perdida));
    });
  };

  const principal =
    !hora || !coach ? (
      // Se puede enfocar apagado: cuando la hora se tacha al guardar, el foco no se pierde.
      <Button disabled focusableWhenDisabled>
        {hora ? 'Elige quién la da' : 'Elige la hora'}
      </Button>
    ) : (
      <Button onClick={agregar} loading={guardando}>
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

  return (
    <CuerpoHojaD33
      boleto={<BoletoClase dia={diaDeLaClase(cuadro.fecha, hoy)} hora={hora} coach={coach} />}
      apoyo={[
        <Pie key="solo" icono={<CalendarDays />}>
          {SOLO_ESTA_VEZ}
        </Pie>,
      ]}
      error={error}
      botones={
        <BotonesHoja
          enFila
          principal={principal}
          // No mientras guarda (p6-linea.js:117).
          secundario={
            guardando ? undefined : (
              <Button variant="outline" onClick={cerrar}>
                Mejor no
              </Button>
            )
          }
        />
      }
    >
      <Etiqueta>A qué hora</Etiqueta>
      {sie.length > 0 ? (
        // Al centro, tres por renglón (vuelta 2 del bloque 6, p6-linea.css:233-234).
        <div className="flex flex-wrap justify-center gap-2">
          {/* «Otra hora» va en el mismo renglón pero no es una de las opciones: el grupo no hace caja. */}
          <div role="radiogroup" aria-label="Las horas de siempre que están libres" aria-disabled={guardando || undefined} className="contents">
            {sie.map((h, i) => (
              <PastillaHora
                key={h.time}
                time={h.time}
                libre
                deSiempre
                on={hora === h.time}
                etiqueta={`${etiquetaHora(h, esHoy)}, de siempre`}
                alElegir={() => elegirHora(h.time)}
                teclas={teclasSie(i)}
                className={TERCIO}
              />
            ))}
          </div>
          <button
            type="button"
            aria-expanded={verOtras}
            onClick={() => setOtra(!verOtras)}
            className={cn(OPCION, TERCIO, 'flex min-h-16 min-w-fit flex-col items-center justify-center gap-[3px] rounded-[1.25rem] px-1 py-2 lg:hover:bg-arena', verOtras && 'bg-arena')}
          >
            <b className="text-[0.9375rem] leading-[1.15] font-medium whitespace-nowrap">Otra hora</b>
            <ChevronDown aria-hidden strokeWidth={1.8} className={cn('size-4 text-muted-ink transition-transform duration-200 ease-ui motion-reduce:transition-none', verOtras && 'rotate-180')} />
          </button>
        </div>
      ) : null}
      <AnimatePresence initial={false}>
        {verOtras ? (
          <motion.div
            key="otras"
            role="radiogroup"
            aria-label="Las demás horas"
            aria-disabled={guardando || undefined}
            initial={quieta ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={quieta ? undefined : { opacity: 0 }}
            transition={{ duration: 0.22, ease: CURVA_UI }}
            className="flex flex-wrap justify-center gap-1.5"
          >
            {otras.map((h, i) => (
              <PastillaHora
                key={h.time}
                chica
                time={h.time}
                libre={h.libre}
                on={hora === h.time}
                etiqueta={etiquetaHora(h, esHoy)}
                alElegir={() => elegirHora(h.time)}
                teclas={teclasOtras(i)}
                className="shrink-0 grow-0 basis-[calc((100%-1.125rem)/4)] lg:basis-[calc((100%-1.875rem)/6)]"
              />
            ))}
          </motion.div>
        ) : null}
      </AnimatePresence>
      {/* Pegado a las horas que explica (abre6, p6-linea.js:109). Con error no sale: el error va solo (D-54). */}
      {tachadas && !error ? <Pie icono={<CalendarDays />}>{tachadas}</Pie> : null}
      <Etiqueta>
        Quién la da{coach ? <span className="lg:hidden"> · {coach.short}</span> : null}
      </Etiqueta>
      <div role="radiogroup" aria-label="Quién la da" aria-disabled={guardando || undefined} className="grid gap-2" style={columnas(cuadro.coaches.length)}>
        {cuadro.coaches.map((c, i) => {
          const da = queDa(cuadro, c.id);
          return (
            <TarjetaCoach key={c.id} coach={c} on={c.id === coachId} etiqueta={`${c.short}, ${textoDa(da).toLowerCase()}`} alElegir={() => elegirCoach(c.id)} teclas={teclasCoach(i)}>
              {/* Computadora: su nombre y «Da la mañana» (sin sol ni luna, D-55, decisión 18). */}
              <b className="hidden max-w-full text-[0.9375rem] leading-[1.2] font-medium wrap-anywhere lg:block">{c.short}</b>
              <em className="hidden text-[0.75rem] leading-[1.2] text-muted-ink not-italic lg:block">{textoDa(da)}</em>
              {/* Celular: sin nombre; sol si da la mañana, luna si da la tarde y «Libre» las demás. */}
              <em className="grid min-h-[1.375rem] place-items-center text-[0.8125rem] leading-[1.2] text-muted-ink not-italic lg:hidden">
                {da === null ? (
                  'Libre'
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
  );
}
