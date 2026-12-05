import { ChevronLeft, Clock, Sparkles } from 'lucide-react';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { aButton } from '@/components/alumna/button';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ET } from '@/components/alumna/et';
import { AppColumns } from '@/components/alumna/shell';
import { aInlineLink } from '@/components/alumna/text-link';
import type { Camino } from '@/lib/alumna/camino';
import { LO_TUYO_DESDE, desdeTexto, sellosVista, ultimosMeses } from '@/lib/alumna/camino-vista';
import type { CoachView } from '@/lib/alumna/horario';
import { horarioTexto } from '@/lib/alumna/mis-clases-textos';
import { dayLabelShort, timeLabel } from '@/lib/booking/time';
import { Sello } from './sello';

const TARJETA = 'flex flex-col rounded-[24px] border border-transparent bg-(--a-card) p-5 shadow-(--a-card-shadow)';
const H2 = 'font-heading text-xl leading-6';

/** El número del título, que sube contando. */
function Cuenta({ n }: { n: number }) {
  return (
    <>
      <b aria-hidden className="a-cuenta mr-[.08em] text-[1.7em] leading-[.9] font-normal" style={{ '--a-h': n } as CSSProperties} />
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
        <span className="text-sm text-(--a-txt2)">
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
              <span className="text-(--a-txt2)">{s.suave}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-(--a-txt2)">
        {camino.tomadas === 0
          ? 'Cada meta deja un sello con la fecha de esa clase. El primero llega con tu primera clase.'
          : logradas === v.length
            ? 'Lograste los seis sellos. ¡Qué constancia!'
            : 'Cada sello guarda la fecha y la coach de la clase con la que llegaste.'}
      </p>
    </section>
  );
}

function MesAMes({ camino }: { camino: Camino }) {
  const meses = ultimosMeses(camino.meses);
  if (meses.length === 0) return null;
  const max = Math.max(1, ...meses.map((m) => m.n));
  return (
    <section aria-labelledby="mes-t" className={`${TARJETA} gap-3.5`}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="mes-t" className={H2}>
          Mes a mes
        </h2>
        <span className="text-sm text-(--a-txt2)">clases tomadas</span>
      </div>
      <div role="img" aria-label={meses.map((m) => `${m.label.toLowerCase()} ${m.n}`).join(', ')} className="flex h-[132px] items-end gap-3">
        {meses.map((m, i) => (
          <span key={m.label + i} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
            <b className="font-heading text-[15px] font-normal">{m.n}</b>
            <span
              className="a-d2-crece w-full max-w-11 rounded-t-[8px] rounded-b-[3px] bg-ink"
              style={{ height: `${Math.max(6, Math.round((m.n / max) * 82))}px`, '--a-d': `${(i * 0.07 + 0.4).toFixed(2)}s` } as CSSProperties}
            />
            <i className="text-[11px] font-semibold tracking-[.08em] text-(--a-txt2) not-italic">{m.label}</i>
          </span>
        ))}
      </div>
    </section>
  );
}

/** Su coach, su reformer y su horario (lectura 8). Con pocas clases, la nota. */
function LoTuyo({ camino, coaches }: { camino: Camino; coaches: Map<string, CoachView> }) {
  if (camino.tomadas === 0) return null;
  if (camino.tomadas < LO_TUYO_DESDE || !camino.coach || !camino.reformer || !camino.horario) {
    return (
      <p className="flex items-start gap-3 border-y border-(--a-hair) py-3.5 text-sm text-(--a-txt2)">
        <Sparkles aria-hidden className="mt-px size-[18px] shrink-0 text-ink" strokeWidth={1.6} />
        <span>Con unas clases más te decimos tu coach, tu reformer y tu horario de siempre.</span>
      </p>
    );
  }
  const coach = coaches.get(camino.coach.id);
  return (
    <section aria-labelledby="tuyo-t" className={`${TARJETA} gap-3`}>
      <h2 id="tuyo-t" className={H2}>
        Lo tuyo
      </h2>
      <div className="flex items-center gap-3">
        {coach ? <CoachAvatar coach={coach} size="m" /> : null}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm text-(--a-txt2)">Tu coach</span>
          <b className="font-medium">{coach?.short ?? camino.coach.name}</b>
        </span>
        <span className="text-sm text-(--a-txt2)">{camino.coach.veces} clases</span>
      </div>
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-[12px] bg-(--a-sand) font-heading text-2xl">
          {camino.reformer.number}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm text-(--a-txt2)">Tu reformer</span>
          <b className="font-medium">El {camino.reformer.number}</b>
        </span>
        <span className="text-sm text-(--a-txt2)">{camino.reformer.veces} veces</span>
      </div>
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-[12px] bg-(--a-sand)">
          <Clock className="size-[22px]" strokeWidth={1.6} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm text-(--a-txt2)">Tu horario</span>
          <b className="font-medium">{horarioTexto(camino.horario)}</b>
        </span>
      </div>
    </section>
  );
}

function LaUltima({ camino, coaches }: { camino: Camino; coaches: Map<string, CoachView> }) {
  const u = camino.ultima;
  if (!u) return null;
  const coach = coaches.get(u.coachId);
  return (
    <section aria-labelledby="ultima-t" className={`${TARJETA} gap-3`}>
      <h2 id="ultima-t" className={H2}>
        La última
      </h2>
      <div className="flex items-center gap-3">
        {coach ? <CoachAvatar coach={coach} size="m" /> : null}
        <span className="flex min-w-0 flex-col">
          <b className="font-medium">
            {dayLabelShort(u.date)} · {timeLabel(u.time)}
          </b>
          <span className="text-sm text-(--a-txt2)">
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
    <>
      Empieza con tu primera <em>clase</em>
    </>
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
  const sinTuyo = n < LO_TUYO_DESDE;
  const rail = (
    <div className="flex flex-col gap-6">
      {sinTuyo ? (
        <div className="flex flex-col gap-2">
          <p className={ET}>Lo tuyo</p>
          <h2 className={H2}>Aquí va a salir tu coach, tu reformer y tu horario de siempre.</h2>
        </div>
      ) : (
        <LoTuyo camino={camino} coaches={porId} />
      )}
      <LaUltima camino={camino} coaches={porId} />
    </div>
  );
  return (
    <AppColumns rail={rail} railLabel="Lo tuyo" railDesktopOnly>
      <div className="flex flex-col gap-6">
        <Link href="/mis-clases" aria-label="Regresar a Mis clases" className="grid size-11 place-items-center rounded-full bg-(--a-card) lg:hidden">
          <ChevronLeft aria-hidden className="size-[18px]" strokeWidth={1.8} />
        </Link>
        <div className="flex items-end justify-between gap-4">
          <div className="flex flex-col gap-2">
            <p className={ET}>
              <Link href="/mis-clases" className={`${aInlineLink} hidden lg:inline`}>
                Mis clases
              </Link>
              <span className="hidden lg:inline"> · </span>
              Tu camino
            </p>
            <h1 className="font-heading text-[27px] leading-[1.1] tracking-[-0.025em] [&_em]:text-em">{titulo}</h1>
            {desde ? <p className="text-(--a-txt2)">{desde}</p> : null}
          </div>
          <div className="hidden shrink-0 lg:block">{ver(false)}</div>
        </div>
        <Sellos camino={camino} today={today} cortos={cortos} />
        <div className="flex flex-col gap-6 lg:hidden">
          <LoTuyo camino={camino} coaches={porId} />
        </div>
        <MesAMes camino={camino} />
        <div className="flex flex-col gap-6 lg:hidden">
          <LaUltima camino={camino} coaches={porId} />
          {ver(true)}
        </div>
      </div>
    </AppColumns>
  );
}
