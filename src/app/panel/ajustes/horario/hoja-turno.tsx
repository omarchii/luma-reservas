'use client';

import { Calendar, Plus, Users } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useId, useState } from 'react';
import { Avatar } from '@/components/kit/avatar';
import { EYEBROW_CLASS } from '@/components/kit/page-head';
import { Pista } from '@/components/kit/pista';
import { PISTA_A_LO_ANCHO } from '@/components/kit/pista-estilos';
import { BotonesHoja, HojaD33, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { useLectura } from '@/components/panel/use-lectura';
import { Button } from '@/components/ui/button';
import type { CoachView } from '@/lib/alumna/horario';
import { SON_CUATRO } from '@/lib/booking/turno';
import type { TurnoHorario } from '@/lib/equipo/horario';
import { brinco, conDetalle, intentar, loNuevo, textoDeFallo } from '@/lib/panel/ajustes-comun';
import { useVentana } from '@/lib/use-ventana';
import { cn } from '@/lib/utils';
import { guardarHorarioAction, vistaPreviaHorarioAction } from '../actions';
import {
  CAMBIA_ALGO,
  DIAS,
  EN_EL_TURNO,
  agregarFila,
  apoyoDelTurno,
  apoyoDelTurnoEnCelular,
  botonDelTurno,
  conFecha,
  eleccionEn,
  estaLleno,
  etiquetaDeLaHora,
  etiquetaHora,
  fechaCorta,
  filasDe,
  opcionesDeHora,
  quienDa,
  textoListo,
  tocarHora,
  type Eleccion,
} from './logica';

// 8 menos de aire hacia lo suyo: la etiqueta queda más cerca de lo que nombra (.b1-h .d-et, p1-linea.css:18).
const ETIQUETA = `${EYEBROW_CLASS} -mb-2 text-center`;

/** Lo más que el botón espera la vista previa. Después se deja guardar, pero la lectura sigue: si llega, la hoja dice qué se queda igual. */
const TOPE_PREVIA = 5_000;

type Props = {
  turno: TurnoHorario;
  /** Las tres fechas que las alumnas aún no ven (`HorarioEquipo.fechas`, de `fechasSinVer`). */
  opciones: string[];
  coaches: CoachView[];
  /** Hoy en Cancún: una fecha de otro mes lleva su mes. */
  hoy: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Alguien lo cambió mientras: lo de ahora (`actual` del servidor). */
  alChocar: (actual: TurnoHorario) => void;
};

/**
 * La hoja de un turno (crítica 1, F3·2; `c1bTurno`, c1-b.js:180-203): «Quién y a qué horas», un renglón por coach con sus
 * horas (hasta cuatro, `MAX_COACHES_TURNO`), «Agregar» y «Desde cuándo», con la vista previa de la 2b (duda 6). Sin «Hoy: …»
 * bajo el título. Guardar ya pide reconstruir la web (`guardarHorarioAction` pasa por `conLaWeb`). Sin «Deshacer».
 */
export function HojaTurno({ turno: deLaPagina, opciones, coaches, hoy, open, onOpenChange, alChocar }: Props) {
  // Mientras guarda y al cerrarse, el turno de antes: si no, al llegar lo nuevo el botón cambiaría de letra en la bajada.
  const [congelado, setCongelado] = useState<TurnoHorario | null>(null);
  const turno = congelado ?? deLaPagina;
  const quieta = useReducedMotion();
  const idDesde = useId();
  const [eleccion, setEleccion] = useState<Eleccion>(() => eleccionEn(turno, opciones[0], coaches));
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  // Tras «Alguien cambió esto…», nada que guardar hasta que se toque algo: el error tapa los renglones de apoyo, y un segundo
  // toque quitaría sin decirlo el cambio que la otra persona guardó para después.
  const [trasChoque, setTrasChoque] = useState(false);
  const boton = trasChoque ? CAMBIA_ALGO : botonDelTurno(turno, eleccion, hoy);
  const entrada = { weekday: turno.weekday, turno: turno.turno, desde: eleccion.desde, horas: eleccion.horas };
  // La vista previa solo cuando hay algo que guardar; una respuesta vieja no pisa la de ahora (`useLectura`).
  const clave = boton.apagado ? null : JSON.stringify(entrada);
  const previa = useLectura(clave, () => vistaPreviaHorarioAction(entrada));
  // Ya se esperó bastante la vista previa de esta clave; con otra, se empieza a contar otra vez.
  const [vencida, setVencida] = useState(false);
  useEffect(() => {
    if (clave === null) return;
    const tope = setTimeout(() => setVencida(true), TOPE_PREVIA);
    return () => {
      clearTimeout(tope);
      setVencida(false);
    };
  }, [clave]);
  // Se guarda ya sabiendo qué se queda como está. Si la lectura falla sin decir por qué, se deja guardar.
  const leyendo = previa?.tipo === 'cargando' && !vencida;
  const datos = previa?.tipo === 'lista' ? previa.datos : null;
  // Lo que impide guardar: el encime con las clases ya creadas (`choque`) o un error de la entrada que dice qué pasó.
  const impide = datos?.choque ?? (previa?.tipo === 'error' && conDetalle(previa.mensaje) ? previa.mensaje : null);
  // En celular, un renglón de apoyo como máximo (D-64 y D-66): la consecuencia que más pesa; con error, el error solo. En
  // tableta y computadora, todas. `null` antes de saberlo: como celular (`HojaD33`).
  const enCelular = useVentana() !== true;
  const apoyo = enCelular ? [apoyoDelTurnoEnCelular(turno, eleccion, datos, hoy)].filter((t) => t !== null) : apoyoDelTurno(turno, eleccion, datos, hoy);
  const fallo = error ?? impide;
  const filas = filasDe(eleccion);
  const lleno = estaLleno(eleccion);
  const porAgregar = coaches.filter((c) => !filas.includes(c.id));
  // «Son cuatro…» solo si no hay otro renglón que decir (un renglón de apoyo como máximo; c1-b.js, `tope`).
  const tope = lleno && !fallo && apoyo.length === 0;
  const horas = opcionesDeHora(
    turno.turno,
    eleccion.horas.map((h) => h.hora),
  );
  const cambiar = (e: Eleccion) => {
    setEleccion(e);
    setError(null);
    setTrasChoque(false);
  };

  async function guardar() {
    setGuardando(true);
    setCongelado(turno);
    setError(null);
    const r = await intentar(() => guardarHorarioAction({ ...entrada, marca: turno.marca }));
    setGuardando(false);
    const nuevo = loNuevo<TurnoHorario>(r);
    if (nuevo) {
      // «Alguien cambió esto mientras lo veías.»: la pantalla y la hoja con lo de ahora, en la misma fecha.
      alChocar(nuevo);
      setEleccion(eleccionEn(nuevo, eleccion.desde, coaches));
      setTrasChoque(true);
    }
    if (!r || !r.ok) {
      setCongelado(null);
      setError(textoDeFallo(r));
      return;
    }
    onOpenChange(false);
    avisarListo(textoListo(turno, eleccion, hoy));
  }

  return (
    <HojaD33
      open={open}
      // Mientras guarda no se cierra: la respuesta, al llegar, cerraría otra hoja abierta después.
      onOpenChange={(o) => (o || !guardando) && onOpenChange(o)}
      // Con ✕ y sin «No, dejarlo así»: la hoja solo sale, no se pierde nada guardado (D-69). Mientras guarda, sin ✕.
      sinSalida={!guardando}
      icono={<Calendar />}
      titulo={`${DIAS[turno.weekday]} ${EN_EL_TURNO[turno.turno]}`}
      // 520 desde 600 (`.b3-hh`, tableta.css:11; D-66). En celular, sin el ícono de arriba y el título de 21
      // (`b1hoja(…, cl ? '' : 'cal', …)`, c1-b.js:200; `.d-hoja.c1b-hh>h2{font-size:21px}`, c1-b.css:90).
      className="ventana:w-[min(32.5rem,calc(100vw-2.5rem))] max-ventana:[&_[data-icono]]:hidden max-ventana:[&_h2]:text-[1.3125rem]"
      apoyo={apoyo.map((t) => (
        <Pie key={t} icono={<Calendar />}>
          {t}
        </Pie>
      ))}
      error={fallo}
      botones={
        <BotonesHoja
          principal={
            <Button onClick={guardar} disabled={boton.apagado || leyendo || !!impide} loading={guardando}>
              {guardando ? 'Guardando…' : boton.texto}
            </Button>
          }
        />
      }
    >
      <div className="flex flex-col gap-3.5">
        <h3 className={ETIQUETA}>Quién y a qué horas</h3>
        {/* Un renglón por coach (`.c1b-rs`, c1-b.css:64): la coach a la izquierda y sus horas (`.c1b-r`, :65). */}
        <div className="flex flex-col gap-2.5">
          {filas.map((id) => {
            const c = coaches.find((x) => x.id === id);
            if (!c) return null;
            return (
              <div key={id} role="group" aria-label={`Las horas de ${c.short}`} className="grid grid-cols-[3.875rem_minmax(0,1fr)] items-center gap-2">
                {/* `.c1b-r-q` (:66-68): foto de 36 y el nombre de 13 en un renglón. */}
                <span className="flex min-w-0 flex-col items-center gap-0.5">
                  <Avatar name={c.name} src={c.photo} className="size-9" />
                  <span className="text-[0.8125rem] leading-[1.2] whitespace-nowrap">{c.short}</span>
                </span>
                {/* `.c1b-hs` (:69): cinco por renglón, 4 entre ellas. */}
                <span className="grid grid-cols-5 gap-1">
                  {horas.map((h) => {
                    const quien = quienDa(eleccion, h);
                    const mia = quien === id;
                    return (
                      <motion.button
                        key={h}
                        type="button"
                        aria-pressed={mia}
                        aria-label={etiquetaDeLaHora(eleccion, h, id, coaches)}
                        onClick={() => cambiar(tocarHora(eleccion, h, id))}
                        {...brinco(quieta, mia)}
                        // `.c1b-h` (:70-76): en tarjeta; la suya en carbón; la de otra coach sin fondo, con línea y en gris.
                        className={cn(
                          'flex min-h-11 items-center justify-center rounded-full bg-surface shadow-card outline-none [transition:background-color_.25s,color_.25s,scale_.16s_var(--ease-ui)] focus-visible:ring-2 focus-visible:ring-ink motion-safe:active:scale-[.94]',
                          mia && 'bg-ink text-background shadow-none',
                          !mia && quien !== null && 'bg-transparent text-muted-ink shadow-[inset_0_0_0_1px_var(--line)]',
                        )}
                      >
                        <b className="text-[0.9375rem] leading-[1.1] font-medium tabular-nums">{etiquetaHora(h)}</b>
                      </motion.button>
                    );
                  })}
                </span>
              </div>
            );
          })}
        </div>
        {!lleno && porAgregar.length > 0 && (
          // «Agregar» y las coaches que faltan (`.c1b-ag`, :79-85), fuera de `.c1b-rs`: el aire de la hoja. Foto de 38 con su «+» de 18.
          <div className="flex min-h-11 flex-wrap items-center justify-center gap-2.5">
            <span className="text-sm font-medium text-muted-ink">Agregar</span>
            {porAgregar.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-label={`Agregar a ${c.short}`}
                onClick={() => cambiar(agregarFila(eleccion, c.id))}
                className="relative grid size-11 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ink motion-safe:transition-[scale] motion-safe:duration-[160ms] motion-safe:active:scale-[.94]"
              >
                <Avatar name={c.name} src={c.photo} className="size-[2.375rem]" />
                <i aria-hidden className="absolute -right-px -bottom-px grid size-[1.125rem] place-items-center rounded-full bg-surface shadow-[0_0_0_1px_var(--line)]">
                  <Plus className="size-3 text-hi" strokeWidth={2.2} />
                </i>
              </button>
            ))}
          </div>
        )}
        {tope && <Pie icono={<Users />}>{SON_CUATRO}</Pie>}

        <h3 id={idDesde} className={ETIQUETA}>
          Desde cuándo
        </h3>
        <Pista
          options={opciones.map((f) => ({ value: f, label: fechaCorta(f, hoy) }))}
          value={eleccion.desde}
          onChange={(desde) => cambiar(conFecha(turno, eleccion, desde, coaches))}
          labelledBy={idDesde}
          // A lo ancho de la hoja en todos los anchos (`.b1-seg.c1b-fs{align-self:stretch}`, c1-b.css).
          className={cn('self-stretch', PISTA_A_LO_ANCHO)}
        />
      </div>
    </HojaD33>
  );
}
