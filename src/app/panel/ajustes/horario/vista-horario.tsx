'use client';

import { Globe, Lock, Pencil, Plus, User } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useState, type CSSProperties } from 'react';
import { Avatar } from '@/components/kit/avatar';
import { EYEBROW_CLASS } from '@/components/kit/page-head';
import { Button } from '@/components/ui/button';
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
  diasTexto,
  domingoCerrado,
  elTurno,
  gruposDelTurno,
  horasCortas,
  horasLargas,
} from './logica';

const TURNOS: readonly Turno[] = ['manana', 'tarde'];
/** Los siete días, siempre (crítica 1, F3·1: el domingo sale aunque esté cerrado). */
const SIETE = [0, 1, 2, 3, 4, 5, 6];
const DOMINGO = 6;
/** El turno con el que entra cada parte (`.rise`). */
const orden = (n: number) => ({ '--i': n }) as CSSProperties;

/**
 * Lo que llegó con «Alguien cambió esto mientras lo veías.»: vale mientras la página siga trayendo la misma lectura (`de`).
 * Se compara la lectura y no la marca: si al final el turno vuelve a quedar como al abrir, la marca es otra vez la de antes.
 */
type Choque<T> = { de: HorarioEquipo; actual: T };

export function VistaHorario({ horario, hoy }: { horario: HorarioEquipo; hoy: string }) {
  const quieta = useReducedMotion();
  const [diaCel, setDiaCel] = useState(() => weekdayOf(hoy));
  // «Abrir los domingos» (F3·1, `dom: abre`, c1-b.js:146-150): el domingo sale con sus turnos vacíos; se guarda al darle su
  // primer turno. Sin horas, al recargar vuelve a salir cerrado.
  const [domingoAbierto, setDomingoAbierto] = useState(false);
  const cerrado = domingoCerrado(horario) && !domingoAbierto;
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
  const abrirDomingos = () => {
    setDomingoAbierto(true);
    setDiaCel(DOMINGO);
  };
  const estaCerrado = (d: number) => d === DOMINGO && cerrado;
  const clasesDe = (d: number) => clasesDelDia(horario, d);

  return (
    <>
      {/* La entrada va en el de afuera, que siempre está: en una parte que se esconde por el ancho, cambiar de ancho la repetiría. */}
      <div className="rise" style={orden(1)}>
        {/* Celular y tableta: los siete días arriba (`.c1b-dias`, c1-b.css:26-28) y los dos turnos del elegido. */}
        <section aria-label="El horario por día" className="@container flex flex-col gap-4 lg:hidden">
          <div role="group" aria-label="Días de la semana" className="grid grid-cols-7 gap-[5px]">
            {SIETE.map((d) => {
              const on = d === diaCel;
              const cer = estaCerrado(d);
              return (
                <motion.button
                  key={d}
                  type="button"
                  data-dia={d}
                  aria-pressed={on}
                  aria-label={`${DIAS[d]}, ${cer ? 'cerrado' : clasesTexto(clasesDe(d))}`}
                  onClick={() => setDiaCel(d)}
                  {...brinco(quieta, on)}
                  className={cn(
                    'flex h-16 flex-col items-center justify-center gap-[3px] rounded-full bg-surface shadow-card outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2',
                    on && 'bg-ink text-background shadow-none',
                  )}
                >
                  <span className={cn('text-xs leading-none font-semibold tracking-[.06em]', on ? 'text-background' : 'text-muted-ink')}>{DIAS_CORTOS[d].toUpperCase()}</span>
                  {cer ? (
                    // El candado de 18 en tierra; elegido, del color del texto (`.c1b-dias button svg.i`, :27-28).
                    <Lock aria-hidden className={cn('size-[1.125rem]', on ? 'text-background' : 'text-hi')} strokeWidth={1.8} />
                  ) : (
                    <b className="font-heading text-lg leading-none font-normal">{clasesDe(d)}</b>
                  )}
                </motion.button>
              );
            })}
          </div>
          <h2 className={cn(EYEBROW_CLASS, 'mt-1')}>
            {DIAS[diaCel]}
            {estaCerrado(diaCel) ? null : ` · ${clasesDe(diaCel) > 0 ? clasesTexto(clasesDe(diaCel)) : 'Sin clases'}`}
          </h2>
          {estaCerrado(diaCel) ? (
            // El domingo cerrado en celular (`.d-tj.c1b-cerj` y `.c1b-cer`, c1-b.css:43-47).
            <section aria-label="Domingo" className="flex flex-col items-center gap-2 rounded-card bg-surface px-5 pt-7 pb-6 text-center shadow-card">
              <Lock aria-hidden className="size-5 text-hi" strokeWidth={1.8} />
              <b className="text-base font-medium">Cerrado</b>
              <Button variant="secondary" className="mt-2" onClick={abrirDomingos}>
                Abrir los domingos
              </Button>
            </section>
          ) : (
            // Los dos turnos (`.c1b-tus`, :29-30): uno debajo del otro; en tableta, lado a lado; arriba, sin estirarse.
            <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 @min-[36rem]:grid-cols-2">
              {TURNOS.map((t) => (
                <TarjetaTurno key={`${diaCel}-${t}`} t={turno(diaCel, t)} coaches={horario.coaches} hoy={hoy} onAbrir={() => abrir(diaCel, t)} />
              ))}
            </div>
          )}
        </section>

        {/*
          Computadora: la semana completa en siete columnas (`.c1b-sem`, c1-b.css:48-62); el domingo cerrado, angosto, de 92.
          A 1024, de cuatro por renglón (`.p13-a1024 .c1b-sem`, :54): el contenido ahí no llega a 56rem y a 1280 sí (la semana
          de Clases ya cabe en siete a 1024 con 47.25rem, así que mide entre 756 y 896; a 1280, 256 más).
          Lo apretado de 1280 (`.p13-a1280`, :91-92 y 118) solo hasta 66rem: a 1280 con el menú abierto el contenido mide 968; con
          el menú cerrado (1104) y a 1440 ya cabe con las medidas de siempre, como el dibujo a 1440.
        */}
        <section aria-label="La semana" className="@container/semana hidden lg:block">
          <div
            className={cn(
              'grid grid-cols-4',
              cerrado ? 'gap-3 @min-[56rem]/semana:grid-cols-[repeat(6,minmax(0,1fr))_5.75rem]' : 'gap-2.5 @min-[56rem]/semana:grid-cols-7',
            )}
          >
            {SIETE.map((d) =>
              estaCerrado(d) ? (
                // `.c1b-dcer` (:50-53 y 119): sin fondo, con línea; «Cerrado» y «Abrir» al centro.
                <section key={d} aria-labelledby={`dia-${d}`} className="flex flex-col gap-2.5 rounded-[1.5rem] px-1.5 pt-4 pb-3 shadow-[inset_0_0_0_1px_var(--line)]">
                  <h3 id={`dia-${d}`} className="text-center font-heading text-[1.0625rem] leading-[1.2] font-normal">
                    {DIAS[d]}
                  </h3>
                  <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
                    <Lock aria-hidden className="size-5 text-hi" strokeWidth={1.8} />
                    <b className="text-sm font-medium">Cerrado</b>
                    {/* `.c1b-lg` (:20-23): liga de 44 de alto; al pasar el ratón, en tierra; al apretar, .96. */}
                    <button
                      type="button"
                      aria-label="Abrir los domingos"
                      onClick={abrirDomingos}
                      className="inline-flex min-h-11 items-center gap-2 px-2 text-sm font-medium text-ink outline-none transition-[color,scale] duration-200 ease-ui hover:text-hi focus-visible:ring-2 focus-visible:ring-ink motion-safe:active:scale-[.96]"
                    >
                      Abrir
                    </button>
                  </div>
                </section>
              ) : (
                <section
                  key={d}
                  aria-labelledby={`dia-${d}`}
                  // Con el domingo abierto, el día se aprieta (`.c1b-sem:not(.cer) .d-tj.b3-dia{padding:16px 8px 8px}`, :62).
                  className={cn('flex flex-col gap-2.5 rounded-card bg-surface shadow-card', cerrado ? 'px-3 pt-4 pb-3' : 'px-2 pt-4 pb-2')}
                >
                  <h3 id={`dia-${d}`} className="px-1 font-heading text-[1.1875rem] leading-[1.2] font-normal">
                    {DIAS[d]}
                  </h3>
                  {TURNOS.map((t) => (
                    <BloqueTurno
                      key={t}
                      t={turno(d, t)}
                      coaches={horario.coaches}
                      hoy={hoy}
                      onAbrir={() => abrir(d, t)}
                      // `.c1b-sem:not(.cer) .b3-bl{padding:12px 8px}` (:61); con el domingo cerrado, a 1280, 10 a los lados (:118).
                      relleno={cerrado ? 'p-3 @min-[56rem]/semana:@max-[66rem]/semana:px-2.5' : 'px-2 py-3'}
                    />
                  ))}
                </section>
              ),
            )}
          </div>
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

/** La línea «Cambia el lun 28» (duda nueva: cambios guardados para después): entra al aparecer (`.c1b-cam`, c1-b.css:31). */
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

/** Lo que se toca: se hunde y cambia de color. Una sola lista de propiedades: dos `transition-…` se pisan y gana una. */
const TOCAR =
  'outline-none transition-[scale,background-color,border-color,color] duration-200 ease-ui focus-visible:ring-2 focus-visible:ring-ink motion-safe:active:scale-[.98] motion-reduce:transition-none';

type Grupo = { coach: CoachView | undefined; horas: string[] };
const gruposDe = (coaches: readonly CoachView[], t: TurnoHorario): Grupo[] =>
  gruposDelTurno(t.hoy).map((g) => ({ coach: coaches.find((c) => c.id === g.coachId), horas: g.horas }));
/** «Cambiar el lunes en la tarde: José, 6:00 PM; Andy, 7:00 y 8:00 PM. Cambia el lun 28» */
const etiquetaDelTurno = (t: TurnoHorario, grupos: Grupo[], cambio: string | null) =>
  `Cambiar el ${DIAS[t.weekday].toLowerCase()} ${EN_EL_TURNO[t.turno]}: ${grupos.map((g) => `${g.coach?.short ?? 'sin coach'}, ${horasLargas(g.horas)}`).join('; ')}${cambio ? `. ${cambio}` : ''}`;

/** La tarjeta de un turno en celular: con una coach, la de hoy; con dos o más, un renglón por coach (`c1bTarjeta`, c1-b.js:131-137). */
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
  const grupos = gruposDe(coaches, t);
  if (grupos.length > 1) {
    return (
      <button
        type="button"
        data-turno={`${t.weekday}-${t.turno}`}
        onClick={onAbrir}
        aria-label={etiquetaDelTurno(t, grupos, cambio)}
        // `.d-tj.c1b-tu` (c1-b.css:35-41): arriba el turno y el lápiz; un renglón de 44 por coach.
        className={cn(TOCAR, 'flex w-full flex-col items-stretch gap-2 rounded-card bg-surface px-5 pt-[1.125rem] pb-4 text-left shadow-card')}
      >
        <span className="flex items-center justify-between">
          <span className={EYEBROW_CLASS}>{NOMBRE_TURNO[t.turno]}</span>
          <Pencil aria-hidden className="size-[1.125rem] shrink-0 text-muted-ink" strokeWidth={1.8} />
        </span>
        {grupos.map((g) => (
          <span key={g.coach?.id ?? g.horas[0]} className="flex min-h-11 items-center gap-3">
            <Avatar name={g.coach?.name ?? '?'} src={g.coach?.photo} className="size-10 shrink-0" />
            <b className="min-w-0 flex-1 font-heading text-[1.1875rem] leading-[1.2] font-normal">{g.coach?.short ?? 'sin coach'}</b>
            <span className="text-[0.9375rem] whitespace-nowrap text-muted-ink">{horasCortas(g.horas)}</span>
          </span>
        ))}
        {cambio && <Cambio texto={cambio} />}
      </button>
    );
  }
  const [{ coach, horas }] = grupos;
  return (
    <button
      type="button"
      data-turno={`${t.weekday}-${t.turno}`}
      onClick={onAbrir}
      aria-label={etiquetaDelTurno(t, grupos, cambio)}
      className={cn(TOCAR, 'flex w-full items-center gap-4 rounded-card bg-surface p-5 text-left leading-[1.4] shadow-card')}
    >
      {/* La foto de 60×80 con radio 16; sin foto, la inicial en serif de 26 (.d-ft.gr, libre-d.css:10-12). */}
      <Avatar name={coach?.name ?? '?'} src={coach?.photo} className="h-20 w-15 rounded-[1rem] font-heading text-[1.625rem] font-normal" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={EYEBROW_CLASS}>{NOMBRE_TURNO[t.turno]}</span>
        <b className="font-heading text-2xl leading-[1.15] font-normal">{coach?.short ?? 'sin coach'}</b>
        {/* Sin lugar (letra grande en un celular chico): primero se va el lápiz; si aún no caben, las horas bajan de renglón. */}
        <span className="text-[0.9375rem] text-balance whitespace-nowrap text-muted-ink @max-[20rem]:whitespace-normal">{horasLargas(horas)}</span>
        {cambio && <Cambio texto={cambio} />}
      </span>
      <Pencil aria-hidden className="size-[1.125rem] shrink-0 text-muted-ink @max-[20rem]:hidden" strokeWidth={1.8} />
    </button>
  );
}

/** Un turno en la tarjeta de su día, en computadora (`c1bBloque`, c1-b.js:139-144; .b3-bl, p3-linea.css:91-97). */
function BloqueTurno({ t, coaches, hoy, onAbrir, relleno }: { t: TurnoHorario; coaches: CoachView[]; hoy: string; onAbrir: () => void; relleno: string }) {
  const cambio = cambioGuardado(t, hoy);
  const comun = cn(TOCAR, 'flex min-h-[7.625rem] w-full flex-col items-start gap-[3px] rounded-[1rem] text-left leading-[1.4]', relleno);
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
  const grupos = gruposDe(coaches, t);
  if (grupos.length > 1) {
    return (
      <button
        type="button"
        data-turno={`${t.weekday}-${t.turno}`}
        onClick={onAbrir}
        aria-label={etiquetaDelTurno(t, grupos, cambio)}
        // `.b3-bl.c1b-bl{gap:8px}` y `.c1b-bl-r` (c1-b.css:55-60); a 1280, 6 entre foto y nombre y la foto de 26 (:91-92).
        // Sin lugar (tres horas de una coach, «8, 9 y 10 AM», a 1280 con el menú abierto y el domingo cerrado): las horas bajan
        // bajo la foto en vez de salirse de la tarjeta.
        className={cn(comun, 'gap-2 bg-background hover:bg-arena')}
      >
        <span className={EYEBROW_CLASS}>{NOMBRE_TURNO[t.turno]}</span>
        {grupos.map((g) => (
          <span key={g.coach?.id ?? g.horas[0]} className="flex max-w-full min-w-0 flex-wrap items-center gap-x-2 gap-y-1 @min-[56rem]/semana:@max-[66rem]/semana:gap-x-1.5">
            <Avatar name={g.coach?.name ?? '?'} src={g.coach?.photo} className="m-0 size-[1.875rem] shrink-0 bg-arena text-[0.8125rem] @min-[56rem]/semana:@max-[66rem]/semana:size-[1.625rem]" />
            <span className="flex min-w-0 flex-col leading-[1.25]">
              <b className="text-sm whitespace-nowrap">{g.coach?.short ?? 'sin coach'}</b>
              <em className="text-[0.8125rem] whitespace-nowrap text-muted-ink not-italic">{horasCortas(g.horas)}</em>
            </span>
          </span>
        ))}
        {cambio && <Cambio texto={cambio} />}
      </button>
    );
  }
  const [{ coach, horas }] = grupos;
  return (
    <button
      type="button"
      data-turno={`${t.weekday}-${t.turno}`}
      onClick={onAbrir}
      aria-label={etiquetaDelTurno(t, grupos, cambio)}
      className={cn(comun, 'bg-background hover:bg-arena')}
    >
      <span className={EYEBROW_CLASS}>{NOMBRE_TURNO[t.turno]}</span>
      <Avatar name={coach?.name ?? '?'} src={coach?.photo} className="mt-1 mb-0.5 size-9 bg-arena" />
      <b className="text-[0.9375rem] font-semibold">{coach?.short ?? 'sin coach'}</b>
      <span className="text-[0.8125rem] whitespace-nowrap text-muted-ink">{horasCortas(horas)}</span>
      {cambio && <Cambio texto={cambio} />}
    </button>
  );
}
