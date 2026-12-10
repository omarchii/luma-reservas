'use client';

import { CalendarDays } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useId, useState } from 'react';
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
import { cn } from '@/lib/utils';
import { guardarHorarioAction, vistaPreviaHorarioAction } from '../actions';
import {
  DIAS,
  EN_EL_TURNO,
  alternarHora,
  apoyoDelTurno,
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

type Props = {
  turno: TurnoHorario;
  /** Las tres fechas que las alumnas aún no ven (`HorarioEquipo.fechas`, de `fechasSinVer`). */
  opciones: string[];
  coaches: CoachView[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Alguien lo cambió mientras: lo de ahora (`actual` del servidor). */
  alChocar: (actual: TurnoHorario) => void;
};

/**
 * La hoja de un turno (`horHoja`, p3-linea.js:121-130): quién, a qué horas y desde cuándo, con la vista previa de la 2b
 * (duda 6). Guardar ya pide reconstruir la web (`guardarHorarioAction` pasa por `conLaWeb`). Sin «Deshacer».
 */
export function HojaTurno({ turno: deLaPagina, opciones, coaches, open, onOpenChange, alChocar }: Props) {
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
  const boton = botonDelTurno(turno, eleccion);
  const entrada = { weekday: turno.weekday, turno: turno.turno, desde: eleccion.desde, coachId: eleccion.coachId, horas: eleccion.horas };
  // La vista previa solo cuando hay algo que guardar; una respuesta vieja no pisa la de ahora (`useLectura`).
  const previa = useLectura(!boton.apagado ? JSON.stringify(entrada) : null, () => vistaPreviaHorarioAction(entrada));
  const datos = previa?.tipo === 'lista' ? previa.datos : null;
  // Lo que impide guardar: el encime con las clases ya creadas (`choque`) o un error de la entrada que dice qué pasó.
  const impide = datos?.choque ?? (previa?.tipo === 'error' && conDetalle(previa.mensaje) ? previa.mensaje : null);
  const cambiar = (e: Eleccion) => {
    setEleccion(e);
    setError(null);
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
    }
    if (!r || !r.ok) {
      setCongelado(null);
      setError(textoDeFallo(r));
      return;
    }
    onOpenChange(false);
    avisarListo(textoListo(turno, eleccion, coaches));
  }

  return (
    <HojaD33
      open={open}
      onOpenChange={onOpenChange}
      icono={<CalendarDays />}
      titulo={`${DIAS[turno.weekday]} ${EN_EL_TURNO[turno.turno]}`}
      bajoTitulo={hoyDelTurno(turno, coaches)}
      className="lg:w-[min(32.5rem,calc(100vw-2.5rem))]"
      apoyo={apoyoDelTurno(turno, eleccion.desde, datos).map((t) => (
        <Pie key={t} icono={<CalendarDays />}>
          {t}
        </Pie>
      ))}
      error={error ?? impide}
      botones={
        <BotonesHoja
          principal={
            <Button onClick={guardar} disabled={boton.apagado || !!impide} loading={guardando}>
              {guardando ? 'Guardando…' : boton.texto}
            </Button>
          }
          secundario={
            <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={guardando}>
              No, dejarlo así
            </Button>
          }
        />
      }
    >
      <div className="flex flex-col gap-3.5">
        <h3 id={idQuien} className={ETIQUETA}>
          ¿Quién da la clase?
        </h3>
        <div role="radiogroup" aria-labelledby={idQuien} className="flex flex-wrap justify-center gap-1">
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
                className={cn(
                  'flex min-w-16 flex-col items-center gap-1 rounded-[1rem] px-1 py-2 leading-[1.4] outline-none focus-visible:ring-2 focus-visible:ring-ink',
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
        <div role="group" aria-labelledby={idHoras} className="flex flex-wrap justify-center gap-[5px]">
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
          options={opciones.map((f) => ({ value: f, label: fechaCorta(f) }))}
          value={eleccion.desde}
          onChange={(desde) => cambiar(conFecha(turno, eleccion, desde, coaches))}
          labelledBy={idDesde}
          className="self-center"
        />
      </div>
    </HojaD33>
  );
}
