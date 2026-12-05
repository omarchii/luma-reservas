import { ChevronLeft, Clock } from 'lucide-react';
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { aButton } from '@/components/alumna/button';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ET } from '@/components/alumna/et';
import { Marca } from '@/components/alumna/marca';
import { AppColumns } from '@/components/alumna/shell';
import { aTextLink, aTextLinkFija } from '@/components/alumna/text-link';
import type { Camino } from '@/lib/alumna/camino';
import { LO_TUYO_DESDE, desdeTexto, sellosVista, ultimosMeses } from '@/lib/alumna/camino-vista';
import type { CoachView } from '@/lib/alumna/horario';
import { horarioTexto } from '@/lib/alumna/mis-clases-textos';
import { dayLabelShort, timeLabel } from '@/lib/booking/time';
import { cn } from '@/lib/utils';
import { Sello } from './sello';

/** `.tj` de la línea: tarjeta blanca con 16 px de relleno. */
export const TARJETA = 'flex flex-col rounded-[24px] border border-transparent bg-(--a-card) p-4 shadow-(--a-card-shadow)';
/** `.t3`: el título de una tarjeta. */
export const H2 = 'font-heading text-xl leading-6 [text-wrap:balance]';
/** `.t1`: 30 px en celular, 40 en computadora. */
export const H1 = 'font-heading text-[30px] leading-[1.1] tracking-[-0.025em] [text-wrap:balance] lg:text-[40px]';
/** `.ch`: el texto chico. */
const CH = 'text-sm leading-[1.45] text-(--a-txt2)';

/** La cabecera de celular de las páginas hijas (`.cab` con `.circ`): el círculo carbón para regresar y «LÜMA». */
export function CabeceraCelular({ href, label }: { href: string; label: string }) {
  return (
    <div className="flex items-center gap-3 lg:hidden">
      <Link
        href={href}
        aria-label={label}
        className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-background outline-none transition-colors duration-300 hover:bg-em focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none"
      >
        <ChevronLeft aria-hidden className="size-4" strokeWidth={2} />
      </Link>
      <Marca className="ml-1" />
    </div>
  );
}

/** El renglón chico de arriba con su liga («Mis clases · Tu camino»): la liga, en minúsculas y con su línea en celular (`.et .lnk`). */
export function EtConLiga({ href, liga, children, className }: { href: string; liga: string; children: ReactNode; className?: string }) {
  return (
    <p className={cn(ET, className)}>
      <Link href={href} className={cn(aTextLink, aTextLinkFija, 'align-middle text-xs tracking-normal normal-case')}>
        <span>{liga}</span>
      </Link>{' '}
      · {children}
    </p>
  );
}

/** El número del título, que sube contando. */
function Cuenta({ n }: { n: number }) {
  return (
    <>
      <b aria-hidden className="a-cuenta mr-[.08em] text-[1.7em] leading-[.9] font-normal tabular-nums" style={{ '--a-h': n } as CSSProperties} />
      <span className="sr-only">{n}</span>
    </>
  );
}

function Sellos({ camino, today, cortos }: { camino: Camino; today: string; cortos: Record<string, string> }) {
  const v = sellosVista(camino.metas, today, cortos);
  const logradas = v.filter((s) => s.estado === 'rec' || s.estado === 'on').length;
  return (
    <section aria-labelledby="sellos-t" className={`${TARJETA} gap-4`}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="sellos-t" className={H2}>
          Tus sellos
        </h2>
        <span className={CH}>
          {logradas} de {v.length}
        </span>
      </div>
      <ul className="grid grid-cols-3 gap-x-2 gap-y-5 lg:grid-cols-6">
        {v.map((s, i) => (
          <li key={s.n} className="flex flex-col items-center gap-2.5 text-center">
            <Sello n={s.n} estado={s.estado} giro={s.giro} retraso={`${(i * 0.16 + 0.25).toFixed(2)}s`} />
            <span className="flex flex-col gap-px text-sm leading-[1.35]">
              <span className="sr-only">{`Meta de ${s.n} ${s.n === 1 ? 'clase' : 'clases'}${s.estado === 'rec' || s.estado === 'on' ? ', lograda' : ''}:`}</span>
              {s.fuerte ? <b className="font-medium">{s.fuerte}</b> : null}
              <span className={CH}>{s.suave}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className={CH}>
        {camino.tomadas === 0
          ? 'Cada meta deja un sello con la fecha de esa clase. El primero llega con tu primera clase.'
          : logradas === v.length
            ? 'Lograste los seis sellos. ¡Qué constancia!'
            : 'Cada sello guarda la fecha y la coach de la clase con la que llegaste.'}
      </p>
    </section>
  );
}

/** Con una o dos clases no sale (el dibujo con una clase no lo trae): sale junto con «Lo tuyo». */
function MesAMes({ camino }: { camino: Camino }) {
  const meses = ultimosMeses(camino.meses);
  if (meses.length === 0 || camino.tomadas < LO_TUYO_DESDE) return null;
  const max = Math.max(1, ...meses.map((m) => m.n));
  return (
    <section aria-labelledby="mes-t" className={`${TARJETA} gap-3.5`}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="mes-t" className={H2}>
          Mes a mes
        </h2>
        <span className={CH}>clases tomadas</span>
      </div>
      <div role="img" aria-label={meses.map((m) => `${m.label.toLowerCase()} ${m.n}`).join(', ')} className="flex h-[132px] items-end gap-3">
        {meses.map((m, i) => (
          <span key={m.label + i} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
            <b className="font-heading text-[15px] font-normal">{m.n}</b>
            {/* `.d2-mm u`: el 62 % de los 132 px del cuadro para el mes con más clases. */}
            <span
              className="a-d2-crece w-full max-w-11 rounded-t-[8px] rounded-b-[3px] bg-ink"
              style={{ height: `${Math.max(6, (m.n / max) * 0.62 * 132).toFixed(1)}px`, '--a-d': `${(i * 0.07 + 0.4).toFixed(2)}s` } as CSSProperties}
            />
            <i className="text-[11px] font-semibold tracking-[.08em] text-(--a-txt2) not-italic">{m.label}</i>
          </span>
        ))}
      </div>
    </section>
  );
}

/** Un renglón de `.d2-ty` (`.rg`): la línea fina arriba, 12 px arriba y abajo, al menos 64 px. */
const RENGLON = 'flex min-h-16 items-center gap-3 border-t border-(--a-hair) py-3 first-of-type:mt-3';
/** `.d2-ty-n`: el cuadro de arena de 48 px. */
const CUADRO = 'grid size-12 shrink-0 place-items-center rounded-[12px] bg-(--a-sand)';

/** Su coach, su reformer y su horario (lectura 8). Con pocas clases, la nota. */
function LoTuyo({ camino, coaches, donde }: { camino: Camino; coaches: Map<string, CoachView>; /** Va dos veces (celular y columna): ids distintos. */ donde: 'cel' | 'pc' }) {
  if (camino.tomadas === 0) return null;
  if (camino.tomadas < LO_TUYO_DESDE || !camino.coach || !camino.reformer || !camino.horario) {
    return (
      <p className="flex items-start gap-3 border-y border-(--a-hair) py-3.5 text-sm leading-normal text-(--a-txt2) lg:items-center">
        <svg aria-hidden viewBox="0 0 24 24" className="mt-px size-[18px] shrink-0 fill-none stroke-ink stroke-2 [stroke-linecap:round] [stroke-linejoin:round] lg:mt-0">
          <path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4zM18.5 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" />
        </svg>
        <span>Con unas clases más te decimos tu coach, tu reformer y tu horario de siempre.</span>
      </p>
    );
  }
  const coach = coaches.get(camino.coach.id);
  return (
    <section aria-labelledby={`tuyo-${donde}`} className={TARJETA}>
      <h2 id={`tuyo-${donde}`} className={H2}>
        Lo tuyo
      </h2>
      <div className={RENGLON}>
        {coach ? <CoachAvatar coach={coach} size="m" /> : null}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className={CH}>Tu coach</span>
          <b className="font-medium">{coach?.short ?? camino.coach.name}</b>
        </span>
        <span className={CH}>{camino.coach.veces} clases</span>
      </div>
      <div className={RENGLON}>
        <span aria-hidden className={cn(CUADRO, 'font-heading text-2xl tabular-nums')}>
          {camino.reformer.number}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className={CH}>Tu reformer</span>
          <b className="font-medium">El {camino.reformer.number}</b>
        </span>
        <span className={CH}>{camino.reformer.veces} veces</span>
      </div>
      <div className={RENGLON}>
        <span aria-hidden className={CUADRO}>
          <Clock className="size-[22px]" strokeWidth={2} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className={CH}>Tu horario</span>
          <b className="font-medium">{horarioTexto(camino.horario)}</b>
        </span>
      </div>
    </section>
  );
}

function LaUltima({ camino, coaches, donde }: { camino: Camino; coaches: Map<string, CoachView>; donde: 'cel' | 'pc' }) {
  const u = camino.ultima;
  if (!u) return null;
  const coach = coaches.get(u.coachId);
  return (
    <section aria-labelledby={`ultima-${donde}`} className={TARJETA}>
      <h2 id={`ultima-${donde}`} className={H2}>
        La última
      </h2>
      <div className={RENGLON}>
        {coach ? <CoachAvatar coach={coach} size="m" /> : null}
        <span className="flex min-w-0 flex-col gap-0.5">
          <b className="font-medium">
            {dayLabelShort(u.date)} · {timeLabel(u.time)}
          </b>
          <span className={CH}>
            Con {coach?.short ?? u.coachName} · reformer {u.reformer}
          </span>
        </span>
      </div>
    </section>
  );
}

/** Tu camino (`PINTA.camino`): celular en una columna; computadora con «Lo tuyo» y «La última» a la derecha. */
export function CaminoVista({ camino, coaches, today }: { camino: Camino; coaches: CoachView[]; today: string }) {
  const porId = new Map(coaches.map((c) => [c.id, c]));
  const cortos = Object.fromEntries(coaches.map((c) => [c.id, c.short]));
  const n = camino.tomadas;
  const desde = desdeTexto(n, camino.desde, today);
  const titulo = n ? (
    <>
      <Cuenta n={n} /> {n === 1 ? 'clase' : 'clases'}
    </>
  ) : (
    'Empieza con tu primera clase'
  );
  const ver = (bloque: boolean) =>
    n ? (
      <Link href="/mis-clases/camino/lista" className={aButton({ variant: 'outline', size: bloque ? 'md' : 'sm', block: bloque })}>
        Ver todas mis clases
      </Link>
    ) : (
      <Link href="/" className={aButton({ size: bloque ? 'md' : 'sm', block: bloque })}>
        Ver el horario
      </Link>
    );
  // Sin clases, la columna lo anuncia; con una o dos, la nota; desde tres, «Lo tuyo» (`PINTA.camino`).
  const rail = (
    <>
      {n === 0 ? (
        <div className="flex flex-col gap-2">
          <p className={ET}>Lo tuyo</p>
          <h2 className={H2}>Aquí va a salir tu coach, tu reformer y tu horario de siempre.</h2>
        </div>
      ) : (
        <LoTuyo camino={camino} coaches={porId} donde="pc" />
      )}
      <LaUltima camino={camino} coaches={porId} donde="pc" />
    </>
  );
  return (
    <AppColumns rail={rail} railLabel="Lo tuyo" railDesktopOnly>
      <CabeceraCelular href="/mis-clases" label="Regresar a Mis clases" />
      {/* Celular (`.pag`): 16 px entre bloques; computadora (`.pc-main`): 24. */}
      <div className="flex flex-col gap-4 lg:gap-6">
        <div className="flex items-end justify-between gap-4">
          <div className="flex flex-col gap-2">
            <EtConLiga href="/mis-clases" liga="Mis clases" className="hidden lg:block">
              Tu camino
            </EtConLiga>
            <p className={cn(ET, 'lg:hidden')}>Tu camino</p>
            <h1 className={H1}>{titulo}</h1>
            {desde ? <p className="text-(--a-txt2)">{desde}</p> : null}
          </div>
          <div className="hidden shrink-0 lg:block">{ver(false)}</div>
        </div>
        <Sellos camino={camino} today={today} cortos={cortos} />
        <div className="contents lg:hidden">
          <LoTuyo camino={camino} coaches={porId} donde="cel" />
        </div>
        <MesAMes camino={camino} />
        <div className="contents lg:hidden">
          <LaUltima camino={camino} coaches={porId} donde="cel" />
          {ver(true)}
        </div>
      </div>
    </AppColumns>
  );
}
