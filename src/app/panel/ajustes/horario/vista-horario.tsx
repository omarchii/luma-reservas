'use client';

import { Globe, Pencil, Plus, User } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useState, type CSSProperties } from 'react';
import { Avatar } from '@/components/kit/avatar';
import { EYEBROW_CLASS } from '@/components/kit/page-head';
import type { CoachView } from '@/lib/alumna/horario';
import { weekdayOf } from '@/lib/booking/time';
import type { Turno } from '@/lib/booking/turno';
import { CURVA_UI } from '@/lib/curva';
import type { HorarioEquipo, TurnoHorario } from '@/lib/equipo/horario';
import { brinco } from '@/lib/panel/ajustes-comun';
import { SITE_HOST } from '@/lib/site-url';
import { cn } from '@/lib/utils';
import { HojaDias } from './hoja-dias';
import { HojaTurno } from './hoja-turno';
import {
  DIAS,
  DIAS_CORTOS,
  EN_EL_TURNO,
  NOMBRE_TURNO,
  cambioGuardado,
  clasesDelDia,
  clasesTexto,
  coachDe,
  diasTexto,
  diasVisibles,
  elTurno,
  horasCortas,
  horasDe,
  horasLargas,
} from './logica';

const TURNOS: readonly Turno[] = ['manana', 'tarde'];
/** El turno con el que entra cada parte (`.rise`). */
const orden = (n: number) => ({ '--i': n }) as CSSProperties;

/**
 * Lo que llegó con «Alguien cambió esto mientras lo veías.»: vale mientras la página siga trayendo la misma lectura (`de`).
 * Se compara la lectura y no la marca: si al final el turno vuelve a quedar como al abrir, la marca es otra vez la de antes.
 */
type Choque<T> = { de: HorarioEquipo; actual: T };

export function VistaHorario({ horario, hoy }: { horario: HorarioEquipo; hoy: string }) {
  const quieta = useReducedMotion();
  const dias = diasVisibles(horario);
  const [diaCel, setDiaCel] = useState(() => (dias.includes(weekdayOf(hoy)) ? weekdayOf(hoy) : dias[0]));
  const [choques, setChoques] = useState<Record<string, Choque<TurnoHorario>>>({});
  const [choqueDias, setChoqueDias] = useState<Choque<HorarioEquipo['abreDias']> | null>(null);
  // La hoja abierta: `vez` cambia en cada apertura y la hoja nace de nuevo (sin lo de la vez anterior).
  const [hoja, setHoja] = useState<{ weekday: number; turno: Turno; vez: number } | null>(null);
  const [hojaAbierta, setHojaAbierta] = useState(false);
  const [vezDias, setVezDias] = useState(0);
  const [diasAbierta, setDiasAbierta] = useState(false);

  /** El turno como se ve: el de la página o, si alguien lo cambió mientras y la página aún no lo trae, lo de ahora. */
  const turno = (weekday: number, t: Turno): TurnoHorario => {
    const c = choques[`${weekday}-${t}`];
    return c && c.de === horario ? c.actual : elTurno(horario, weekday, t);
  };
  const abreDias = choqueDias && choqueDias.de === horario ? choqueDias.actual : horario.abreDias;
  const opciones = (weekday: number) => horario.fechas.find((f) => f.weekday === weekday)?.opciones ?? [];
  const abrir = (weekday: number, t: Turno) => {
    setHoja({ weekday, turno: t, vez: (hoja?.vez ?? 0) + 1 });
    setHojaAbierta(true);
  };
  const alChocar = (actual: TurnoHorario) =>
    setChoques((c) => ({ ...c, [`${actual.weekday}-${actual.turno}`]: { de: horario, actual } }));

  return (
    <>
      {/* La entrada va en el de afuera, que siempre está: en una parte que se esconde por el ancho, cambiar de ancho la repetiría. */}
      <div className="rise" style={orden(1)}>
        {/* Celular y tableta (p3): los días arriba y los dos turnos del elegido. */}
        <section aria-label="El horario por día" className="@container flex flex-col gap-4 lg:hidden">
          <div role="group" aria-label="Días de la semana" className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${dias.length}, minmax(0, 1fr))` }}>
            {dias.map((d) => {
              const on = d === diaCel;
              const n = clasesDelDia(horario, d);
              return (
                <motion.button
                  key={d}
                  type="button"
                  data-dia={d}
                  aria-pressed={on}
                  aria-label={`${DIAS_CORTOS[d]}, ${clasesTexto(n)}`}
                  onClick={() => setDiaCel(d)}
                  {...brinco(quieta, on)}
                  className={cn(
                    'flex h-16 flex-col items-center justify-center gap-[3px] rounded-full bg-surface shadow-card outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2',
                    on && 'bg-ink text-background shadow-none',
                  )}
                >
                  <span className={cn('text-xs leading-none font-semibold tracking-[.06em]', on ? 'text-background' : 'text-muted-ink')}>{DIAS_CORTOS[d].toUpperCase()}</span>
                  <b className="font-heading text-lg leading-none font-normal">{n}</b>
                </motion.button>
              );
            })}
          </div>
          <h2 className={cn(EYEBROW_CLASS, 'mt-1')}>
            {DIAS[diaCel]} · {clasesTexto(clasesDelDia(horario, diaCel))}
          </h2>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 @min-[36rem]:grid-cols-2">
            {TURNOS.map((t) => (
              <TarjetaTurno key={`${diaCel}-${t}`} t={turno(diaCel, t)} coaches={horario.coaches} hoy={hoy} onAbrir={() => abrir(diaCel, t)} />
            ))}
          </div>
        </section>

        {/* Computadora (p4): la semana completa, un día por tarjeta. */}
        <section aria-label="La semana" className="hidden grid-cols-[repeat(auto-fit,minmax(8.625rem,1fr))] gap-3 lg:grid">
          {dias.map((d) => (
            <section key={d} aria-labelledby={`dia-${d}`} className="flex flex-col gap-2.5 rounded-card bg-surface px-3 pt-4 pb-3 shadow-card">
              <h3 id={`dia-${d}`} className="px-1 font-heading text-[1.1875rem] leading-[1.2] font-normal">
                {DIAS[d]}
              </h3>
              {TURNOS.map((t) => (
                <BloqueTurno key={t} t={turno(d, t)} coaches={horario.coaches} hoy={hoy} onAbrir={() => abrir(d, t)} />
              ))}
            </section>
          ))}
        </section>
      </div>

      <button
        type="button"
        onClick={() => {
          setVezDias((v) => v + 1);
          setDiasAbierta(true);
        }}
        className={cn(TOCAR, 'rise flex w-full items-center gap-3 rounded-card bg-surface px-5 py-3.5 text-left shadow-card lg:px-6')}
        style={orden(2)}
      >
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-background shadow-[inset_0_0_0_1px_var(--line)]">
          <User className="size-5" strokeWidth={1.8} />
        </span>
        <span className="flex-1 text-base leading-[1.3] font-medium text-balance">Las alumnas ven {diasTexto(abreDias.valor)}</span>
        <Pencil aria-hidden className="size-[1.125rem] shrink-0 text-muted-ink" strokeWidth={1.8} />
      </button>

      <p className="rise flex items-center justify-center gap-2 text-center text-sm leading-[1.35] text-muted-ink" style={orden(3)}>
        <Globe aria-hidden className="size-[1.125rem] shrink-0 text-hi" strokeWidth={1.8} />
        También es el horario que sale en {SITE_HOST}
      </p>

      {hoja && (
        <HojaTurno
          key={hoja.vez}
          turno={turno(hoja.weekday, hoja.turno)}
          opciones={opciones(hoja.weekday)}
          coaches={horario.coaches}
          hoy={hoy}
          open={hojaAbierta}
          onOpenChange={setHojaAbierta}
          alChocar={alChocar}
        />
      )}
      {vezDias > 0 && (
        <HojaDias
          key={vezDias}
          abreDias={abreDias}
          hoy={hoy}
          open={diasAbierta}
          onOpenChange={setDiasAbierta}
          alChocar={(actual) => setChoqueDias({ de: horario, actual })}
        />
      )}
    </>
  );
}

/** La línea «Cambia el lun 28» (duda nueva: cambios guardados para después): entra al aparecer. */
function Cambio({ texto }: { texto: string }) {
  const quieta = useReducedMotion();
  return (
    <motion.span
      initial={quieta ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: CURVA_UI }}
      className="text-[0.8125rem] leading-[1.3] font-medium text-balance text-hi"
    >
      {texto}
    </motion.span>
  );
}

const coachDelTurno = (coaches: readonly CoachView[], t: TurnoHorario) => coaches.find((c) => c.id === coachDe(t.hoy));
/** Lo que se toca: se hunde y cambia de color. Una sola lista de propiedades: dos `transition-…` se pisan y gana una. */
const TOCAR =
  'outline-none transition-[scale,background-color,border-color,color] duration-200 ease-ui focus-visible:ring-2 focus-visible:ring-ink motion-safe:active:scale-[.98] motion-reduce:transition-none';

/** La tarjeta de un turno en celular (`turnoTj`, p3-linea.js:106-110; .b3-tu, p3-linea.css:80-85). */
function TarjetaTurno({ t, coaches, hoy, onAbrir }: { t: TurnoHorario; coaches: CoachView[]; hoy: string; onAbrir: () => void }) {
  const cambio = cambioGuardado(t, hoy);
  if (t.hoy.length === 0) {
    return (
      <button
        type="button"
        data-turno={`${t.weekday}-${t.turno}`}
        onClick={onAbrir}
        aria-label={`Agregar clases el ${DIAS[t.weekday].toLowerCase()} ${EN_EL_TURNO[t.turno]}`}
        className={cn(TOCAR, 'flex min-h-[4.5rem] w-full flex-col items-center justify-center gap-1 rounded-card border-[1.5px] border-dashed border-line-2 px-4 text-[0.9375rem] font-medium text-muted-ink')}
      >
        <span className="flex items-center gap-2">
          <Plus aria-hidden className="size-5" strokeWidth={1.8} />
          Sin clases {EN_EL_TURNO[t.turno]} · Agregar
        </span>
        {cambio && <Cambio texto={cambio} />}
      </button>
    );
  }
  const coach = coachDelTurno(coaches, t);
  return (
    <button
      type="button"
      data-turno={`${t.weekday}-${t.turno}`}
      onClick={onAbrir}
      aria-label={`Cambiar el ${DIAS[t.weekday].toLowerCase()} ${EN_EL_TURNO[t.turno]}: ${coach?.short ?? 'sin coach'}, ${horasLargas(horasDe(t.hoy))}${cambio ? `. ${cambio}` : ''}`}
      className={cn(TOCAR, 'flex w-full items-center gap-4 rounded-card bg-surface p-5 text-left leading-[1.4] shadow-card')}
    >
      {/* La foto de 60×80 con radio 16; sin foto, la inicial en serif de 26 (.d-ft.gr, libre-d.css:10-12). */}
      <Avatar name={coach?.name ?? '?'} src={coach?.photo} className="h-20 w-15 rounded-[1rem] font-heading text-[1.625rem] font-normal" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={EYEBROW_CLASS}>{NOMBRE_TURNO[t.turno]}</span>
        <b className="font-heading text-2xl leading-[1.15] font-normal">{coach?.short ?? 'Elige quién la da'}</b>
        {/* Sin lugar (letra grande en un celular chico): primero se va el lápiz; si aún no caben, las horas bajan de renglón. */}
        <span className="text-[0.9375rem] text-balance whitespace-nowrap text-muted-ink @max-[20rem]:whitespace-normal">{horasLargas(horasDe(t.hoy))}</span>
        {cambio && <Cambio texto={cambio} />}
      </span>
      <Pencil aria-hidden className="size-[1.125rem] shrink-0 text-muted-ink @max-[20rem]:hidden" strokeWidth={1.8} />
    </button>
  );
}

/** Un turno en la tarjeta de su día, en computadora (`horTurnos`, p3-linea.js:117; .b3-bl, p3-linea.css:91-97). */
function BloqueTurno({ t, coaches, hoy, onAbrir }: { t: TurnoHorario; coaches: CoachView[]; hoy: string; onAbrir: () => void }) {
  const cambio = cambioGuardado(t, hoy);
  const comun = cn(TOCAR, 'flex min-h-[7.625rem] w-full flex-col items-start gap-[3px] rounded-[1rem] p-3 text-left leading-[1.4]');
  if (t.hoy.length === 0) {
    return (
      <button
        type="button"
        data-turno={`${t.weekday}-${t.turno}`}
        onClick={onAbrir}
        aria-label={`Agregar clases el ${DIAS[t.weekday].toLowerCase()} ${EN_EL_TURNO[t.turno]}`}
        className={cn(comun, 'border-[1.5px] border-dashed border-line-2 text-muted-ink hover:border-hi hover:text-hi')}
      >
        <span className={EYEBROW_CLASS}>{NOMBRE_TURNO[t.turno]}</span>
        <Plus aria-hidden className="mt-1 size-5" strokeWidth={1.8} />
        <span className="text-[0.8125rem] font-medium">Agregar</span>
        {cambio && <Cambio texto={cambio} />}
      </button>
    );
  }
  const coach = coachDelTurno(coaches, t);
  return (
    <button
      type="button"
      data-turno={`${t.weekday}-${t.turno}`}
      onClick={onAbrir}
      aria-label={`Cambiar el ${DIAS[t.weekday].toLowerCase()} ${EN_EL_TURNO[t.turno]}: ${coach?.short ?? 'sin coach'}, ${horasLargas(horasDe(t.hoy))}${cambio ? `. ${cambio}` : ''}`}
      className={cn(comun, 'bg-background hover:bg-arena')}
    >
      <span className={EYEBROW_CLASS}>{NOMBRE_TURNO[t.turno]}</span>
      <Avatar name={coach?.name ?? '?'} src={coach?.photo} className="mt-1 mb-0.5 size-9 bg-arena" />
      <b className="text-[0.9375rem] font-semibold">{coach?.short ?? 'Elige quién la da'}</b>
      <span className="text-[0.8125rem] whitespace-nowrap text-muted-ink">{horasCortas(horasDe(t.hoy))}</span>
      {cambio && <Cambio texto={cambio} />}
    </button>
  );
}
