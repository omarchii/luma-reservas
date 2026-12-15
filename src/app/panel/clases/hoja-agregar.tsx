'use client';

import { BellOff, Calendar, Moon, Plus, Sun } from 'lucide-react';
import { useEffect, useRef, useState, useTransition, type CSSProperties } from 'react';
import { toast } from 'sonner';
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
import { coachDelTurno, conTachadas, errorAlAgregar, horaInicial, noSeAgrego, queDa, tachaComo, textoDa, textoListoAgregar } from '@/lib/panel/clases/agregar';
import { APOYO_AGREGAR, noTieneCuenta, sinCuentaDe } from '@/lib/panel/clases/apoyo';
import { coachesPorRenglon } from '@/lib/panel/clases/mover';
import { dejaVieja, intentar } from '@/lib/panel/clases/textos';
import { diaDeLaClase } from '@/lib/panel/reservar';
import { cn } from '@/lib/utils';
import { abrirClaseAction, cuadroAbrirAction, deshacerClaseExtraAction } from './actions';
import { useContextoDeClases, type PropsDeHoja } from './contexto';
import { focoPerdido, ligaDeClase, ligaDelDia } from './guardar-abrir-ya';
import { Etiqueta, PULSO, TarjetaCoach, useAlCambiar, useDespierta, useRejilla } from './elegir';
import { TiraDeHoras } from './tira-horas';
import { useLoDeAtras } from './use-reloj';

/**
 * «Agregar una clase» (bloque 8, `agregar8`, p8-clases.js:195-215; spec 6.2, D-50, D-55 y D-65): a cualquier hora en punto de
 * 6:00 AM a 9:00 PM, en la tira de horas, que abre en la primera hora de siempre libre (sin ninguna, «Elige la hora»).
 * Arriba, el boleto con la coach. La coach del turno viene elegida. Desde un hueco de la semana llega con su `hora`. Un
 * solo renglón de apoyo y con ✕, sin «Mejor no» (D-69; crítica 1, 2026-12-15); mientras guarda, sin ✕. Pide `clases.abrir`
 * (la entrada solo sale con él y el servidor lo vuelve a revisar). «Listo» con «Deshacer» mientras nadie la haya reservado
 * (sección 11).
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
      titulo={TITULO}
      // 540 en computadora (b1-anc, p1-linea.css:228): caben las cinco coaches, de 88 cada una. Con seis en el renglón
      // (`coachesPorRenglon`), 632: cada tarjeta sigue de 88 y «Mary Tere» y «Da la mañana» no parten en dos renglones.
      // Arriba, lo del dibujo (32 hasta el ícono y 16 del título al boleto) ya lo pone la `Sheet` en toda ventana.
      // El 6 va entre comillas: `[data-columnas=6]` no es un selector válido y Tailwind lo dejaba vacío (`:has(:is())`); la
      // ventana se quedaba en 540, «Mary Tere» partía en dos renglones y los botones fijos tapaban el renglón de apoyo.
      className={cn('lg:w-[min(33.75rem,calc(100vw-2.5rem))] lg:has-[[data-columnas="6"]]:w-[min(39.5rem,calc(100vw-2.5rem))]')}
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
        <CuadroAgregar cuadro={lectura.datos} pedida={hoja.hora} turno={hoja.turno} hoy={ventana.hoy} alAgregar={alAgregar} cerrar={cerrar} />
      )}
    </HojaD33>
  );
}

const TITULO = 'Agregar una clase';

/** Lo de adentro, ya leído el cuadro (exportado para sus pruebas). */
export function CuadroAgregar({ cuadro, pedida, turno, hoy, alAgregar, cerrar }: { cuadro: CuadroAbrir; pedida?: string; turno?: Turno; hoy: string; alAgregar: (classId: string) => void; cerrar: () => void }) {
  // Las que el servidor rechazó después de leer: otra clase a esa hora, o ya pasó o cerró su reserva.
  const [tomadas, setTomadas] = useState<ReadonlySet<string>>(() => new Set());
  const [pasadas, setPasadas] = useState<ReadonlySet<string>>(() => new Set());
  const [hora, setHora] = useState<string | null>(() => horaInicial(cuadro.horas, pedida, turno));
  // La última que se eligió: si al guardar se tacha y se suelta, la coach no cambia de turno.
  const [ultima, setUltima] = useState(hora);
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

  const horas = conTachadas(cuadro.horas, tomadas, pasadas);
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
      // «Alguien acaba de agregar una clase a las 8:00 PM. Elige otra hora.»: esa hora queda tachada, con su motivo, y se suelta.
      const tacha = r ? tachaComo(r) : null;
      if (tacha) {
        (tacha === 'paso' ? setPasadas : setTomadas)((s) => new Set(s).add(time));
        setHora(null);
      }
      setError(errorAlAgregar(r, perdida));
    });
  };

  // Efectos al elegir (vuelta 3): la hora del boleto entra con un pulso y el botón principal despierta.
  const boleto = useRef<HTMLDivElement>(null);
  useAlCambiar(hora, () => boleto.current?.querySelector('h3')?.animate(PULSO, { duration: 220, easing: CURVA_UI_CSS }));
  const despierta = useDespierta(hora !== null && coach !== null);

  const principal =
    !hora || !coach ? (
      // Se puede enfocar apagado: cuando la hora se tacha al guardar, el foco no se pierde.
      <Button ref={despierta} disabled focusableWhenDisabled>
        {hora ? 'Elige quién la da' : 'Elige la hora'}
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

  // Un solo renglón (bloque 8, punto 13): el error va en su lugar (`error`, con su triángulo); si no, que la coach no tiene
  // cuenta (no le llega el aviso); si no, el de siempre.
  const sinCuenta = sinCuentaDe(coach);
  const { celular: enCelular, computadora: enComputadora } = coachesPorRenglon(cuadro.coaches.length);
  return (
    <>
      {/* Mientras guarda, sin ✕ (`Sheet`, `sinSalida`); lo demás del encabezado, el de la hoja. */}
      <CambiaEncabezado icono={<Plus />} titulo={TITULO} sinSalida={!guardando} />
        <CuerpoHojaD33
        boleto={
          // El título del boleto de 30 (`.b8-bol h3`, p8-clases.css:31), no de 32.
          <div ref={boleto} className="[&_h3]:text-[1.875rem]">
            <BoletoClase dia={diaDeLaClase(cuadro.fecha, hoy)} hora={hora} coach={coach} />
          </div>
        }
        apoyo={[
          sinCuenta !== null ? (
            <Pie key="cuenta" icono={<BellOff />}>
              {noTieneCuenta(sinCuenta)}
            </Pie>
          ) : (
            <Pie key="solo" icono={<Calendar />}>
              {APOYO_AGREGAR}
            </Pie>
          ),
        ]}
        error={error}
        // Sin «Mejor no»: se sale con la ✕ (D-69; crítica 1, 2026-12-15).
        botones={<BotonesHoja enFila principal={principal} />}
      >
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
