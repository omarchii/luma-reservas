'use client';

import { Calendar } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useId, useState } from 'react';
import { Avatar } from '@/components/kit/avatar';
import { EYEBROW_CLASS } from '@/components/kit/page-head';
import { Pista, moverEn } from '@/components/kit/pista';
import { BotonesHoja, HojaD33, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { useLectura } from '@/components/panel/use-lectura';
import { Button } from '@/components/ui/button';
import type { CoachView } from '@/lib/alumna/horario';
import type { TurnoHorario } from '@/lib/equipo/horario';
import { brinco, conDetalle, intentar, loNuevo, textoDeFallo } from '@/lib/panel/ajustes-comun';
import { useVentana } from '@/lib/use-ventana';
import { cn } from '@/lib/utils';
import { guardarHorarioAction, vistaPreviaHorarioAction } from '../actions';
import {
  CAMBIA_ALGO,
  DIAS,
  EN_EL_TURNO,
  alternarHora,
  apoyoDelTurno,
  apoyoDelTurnoEnCelular,
  botonDelTurno,
  conFecha,
  eleccionEn,
  etiquetaHora,
  fechaCorta,
  hoyDelTurno,
  opcionesDeHora,
  textoListo,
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
 * La hoja de un turno (`horHoja`, p3-linea.js:121-130): quién, a qué horas y desde cuándo, con la vista previa de la 2b
 * (duda 6). Guardar ya pide reconstruir la web (`guardarHorarioAction` pasa por `conLaWeb`). Sin «Deshacer».
 */
export function HojaTurno({ turno: deLaPagina, opciones, coaches, hoy, open, onOpenChange, alChocar }: Props) {
  // Mientras guarda y al cerrarse, el turno de antes: si no, al llegar lo nuevo el botón cambiaría de letra en la bajada.
  const [congelado, setCongelado] = useState<TurnoHorario | null>(null);
  const turno = congelado ?? deLaPagina;
  const quieta = useReducedMotion();
  const idQuien = useId();
  const idHoras = useId();
  const idDesde = useId();
  const [eleccion, setEleccion] = useState<Eleccion>(() => eleccionEn(turno, opciones[0], coaches));
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  // Tras «Alguien cambió esto…», nada que guardar hasta que se toque algo: el error tapa los renglones de apoyo, y un segundo
  // toque quitaría sin decirlo el cambio que la otra persona guardó para después.
  const [trasChoque, setTrasChoque] = useState(false);
  const boton = trasChoque ? CAMBIA_ALGO : botonDelTurno(turno, eleccion, hoy);
  // Puente hasta B2 (la hoja con un renglón por coach): la coach elegida da todas las horas, como hasta hoy.
  const entrada = {
    weekday: turno.weekday,
    turno: turno.turno,
    desde: eleccion.desde,
    horas: eleccion.coachId ? eleccion.horas.map((hora) => ({ hora, coachId: eleccion.coachId! })) : [],
  };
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
  // En celular, un renglón de apoyo como máximo (D-64 y D-66; `turno.pro`, def/ajustes.cjs del bloque 10): sin consecuencia,
  // «Hoy: José · …» bajo el título; con una, ella abajo, junto al botón, y el de arriba se quita; con error, el error solo.
  // En tableta y computadora, los textos de hoy. `null` antes de saberlo: como celular (`HojaD33`).
  const enCelular = useVentana() !== true;
  const apoyo = enCelular ? [apoyoDelTurnoEnCelular(turno, eleccion, datos, hoy)].filter((t) => t !== null) : apoyoDelTurno(turno, eleccion, datos, hoy);
  const fallo = error ?? impide;
  const verHoy = !enCelular || (apoyo.length === 0 && !fallo);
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
    avisarListo(textoListo(turno, eleccion, coaches, hoy));
  }

  return (
    <HojaD33
      open={open}
      // Mientras guarda no se cierra: la respuesta, al llegar, cerraría otra hoja abierta después.
      onOpenChange={(o) => (o || !guardando) && onOpenChange(o)}
      // Con ✕ y sin «No, dejarlo así»: la hoja solo sale, no se pierde nada guardado (D-69; crítica 1, 2026-12-15). Mientras
      // guarda, sin ✕.
      sinSalida={!guardando}
      icono={<Calendar />}
      titulo={`${DIAS[turno.weekday]} ${EN_EL_TURNO[turno.turno]}`}
      bajoTitulo={verHoy ? hoyDelTurno(turno, coaches) : undefined}
      // 520 desde 600, como la ventana de computadora (`.b3-hh`, tableta.css:11; D-66). En celular con «Más grande» sale el
      // ícono de arriba (ELECCIONES-P10, «Hoja por hoja»): el círculo de la `Sheet` lleva `data-icono`.
      className="ventana:w-[min(32.5rem,calc(100vw-2.5rem))] max-ventana:[[data-letra=mas-grande]_&]:[&_[data-icono]]:hidden"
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
        <h3 id={idQuien} className={ETIQUETA}>
          ¿Quién da la clase?
        </h3>
        {/* En un renglón, sin partir (`.b3-qs`, linea.css:1699 del bloque 10): con «Más grande» cada coach se aprieta hasta lo que
            mide su nombre, en vez de bajar a otro renglón (el dibujo de 390 «Más grande»). */}
        <div role="radiogroup" aria-labelledby={idQuien} className="flex justify-center gap-1">
          {coaches.map((c, k) => {
            const on = c.id === eleccion.coachId;
            return (
              <motion.button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={on}
                tabIndex={on || (!eleccion.coachId && k === 0) ? 0 : -1}
                onClick={() => cambiar({ ...eleccion, coachId: c.id })}
                onKeyDown={(ev) => {
                  const j = moverEn(ev.key, k, coaches.length - 1);
                  if (j === null) return;
                  ev.preventDefault();
                  cambiar({ ...eleccion, coachId: coaches[j].id });
                  (ev.currentTarget.parentElement?.children[j] as HTMLElement | undefined)?.focus();
                }}
                {...brinco(quieta, on)}
                // 64 de ancho que se pueden apretar, `8px 2px` de relleno (`.b3-q`, linea.css:1700). Nunca menos que su nombre:
                // un nombre largo no se encima con el de al lado.
                className={cn(
                  'flex w-16 min-w-fit flex-col items-center gap-1 rounded-[1rem] px-0.5 py-2 leading-[1.4] outline-none focus-visible:ring-2 focus-visible:ring-ink',
                  on && 'bg-surface shadow-[inset_0_0_0_1.5px_var(--ink)]',
                )}
              >
                <Avatar name={c.name} src={c.photo} className="size-10" />
                <span className="text-[0.8125rem] whitespace-nowrap">{c.short}</span>
              </motion.button>
            );
          })}
        </div>

        <h3 id={idHoras} className={ETIQUETA}>
          A qué horas
        </h3>
        {/* En un renglón (`.b1-seg.b3-hs`, linea.css:1703): con «Más grande» las cinco no caben en lo de adentro de la hoja y,
            como en el dibujo, se salen parejo hacia sus orillas. En celular el renglón llega de orilla a orilla de la hoja: solo
            si ni así caben (una hora de más guardada fuera del turno), la última baja, en vez de cortarse contra la orilla. */}
        <div role="group" aria-labelledby={idHoras} className="flex flex-wrap justify-center gap-[5px] max-ventana:-mx-6">
          {opcionesDeHora(turno.turno, eleccion.horas).map((h) => {
            const on = eleccion.horas.includes(h);
            return (
              <motion.button
                key={h}
                type="button"
                aria-pressed={on}
                onClick={() => cambiar({ ...eleccion, horas: alternarHora(eleccion.horas, h) })}
                {...brinco(quieta, on)}
                className={cn(
                  'min-h-11 rounded-full bg-surface px-3 text-[0.9375rem] font-medium whitespace-nowrap shadow-card outline-none focus-visible:ring-2 focus-visible:ring-ink',
                  on && 'bg-ink text-background shadow-none',
                )}
              >
                {etiquetaHora(h)}
              </motion.button>
            );
          })}
        </div>

        <h3 id={idDesde} className={ETIQUETA}>
          Desde cuándo
        </h3>
        <Pista
          options={opciones.map((f) => ({ value: f, label: fechaCorta(f, hoy) }))}
          value={eleccion.desde}
          onChange={(desde) => cambiar(conFecha(turno, eleccion, desde, coaches))}
          labelledBy={idDesde}
          // En celular no se estira de lado a lado: lo que mide en uno de 390, al centro (.b1-seg, p1-linea.css:47). Desde 600, en la
          // ventana de 520, a lo ancho como en computadora (D-66).
          className="max-w-[21.375rem] self-center ventana:max-w-full"
        />
      </div>
    </HojaD33>
  );
}
