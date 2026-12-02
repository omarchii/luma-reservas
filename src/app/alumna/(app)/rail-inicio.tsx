import Link from 'next/link';
import { aButton } from '@/components/alumna/button';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { Hora } from '@/components/alumna/hora';
import { aTextLink } from '@/components/alumna/text-link';
import { db } from '@/db';
import { dayParts } from '@/lib/alumna/horario';
import { caminoTexto, loadRail } from '@/lib/alumna/rail';
import { studioDate } from '@/lib/booking/time';
import { greetingFor } from '@/lib/greeting';
import { cn } from '@/lib/utils';

const ET = 'text-xs leading-[18px] font-semibold tracking-[.2em] text-(--a-txt2) uppercase';

/** La columna derecha del horario con cuenta, en computadora (`railPc`; lectura 16). */
export async function RailInicio({ alumna, now }: { alumna: { id: string; name: string }; now: Date }) {
  const rail = await loadRail(db, alumna.id, now);
  const today = studioDate(now);
  const p = rail.proxima;
  return (
    <>
      <header className="flex flex-col gap-2">
        <p className={ET}>{dayParts(today, today).long}</p>
        <h2 className="font-heading text-[28px] leading-[1.1] tracking-normal">
          {greetingFor(now)}, {alumna.name}.
        </h2>
      </header>
      <section aria-labelledby="rail-proxima" className="flex flex-col gap-3.5 rounded-[24px] border border-transparent bg-(--a-card) p-4 shadow-(--a-card-shadow)">
        <h3 id="rail-proxima" className={ET}>
          Tu próxima clase
        </h3>
        {p ? (
          <>
            <div className="flex items-center gap-4">
              <CoachAvatar coach={p.coach} size="l" />
              <span className="flex min-w-0 flex-col gap-[3px]">
                <Hora time={p.time} />
                <b className="font-medium">{p.day.title}</b>
                <span className="text-sm text-(--a-txt2)">
                  Con {p.coach.short} · reformer {p.reformer}
                </span>
              </span>
            </div>
            <Link href="/mis-clases" className={cn(aButton({ variant: 'outline', size: 'sm' }), 'self-start px-4')}>
              Ver mi reserva
            </Link>
          </>
        ) : (
          <p className="text-(--a-txt2)">Aún no tienes clases reservadas. Elige una hora y aparta tu lugar.</p>
        )}
      </section>
      {rail.mas > 0 ? (
        <div className="-mt-2 flex items-center justify-between gap-3 text-sm text-(--a-txt2)">
          <span>
            <b className="font-medium text-ink">
              {rail.mas} {rail.mas === 1 ? 'clase más' : 'clases más'}
            </b>{' '}
            esta semana
          </span>
          <Link href="/mis-clases" className={cn(aTextLink, 'text-sm')}>
            <span>Ver mis clases</span>
          </Link>
        </div>
      ) : null}
      <section aria-labelledby="rail-camino" className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <h3 id="rail-camino" className={ET}>
            Tu camino
          </h3>
          <span className="text-sm text-(--a-txt2)">
            {rail.tomadas} {rail.tomadas === 1 ? 'clase' : 'clases'}
          </span>
        </div>
        <ol aria-label="Tus metas" className="flex items-center gap-1.5">
          {rail.metas.map((m, i) => (
            <li key={m} className="contents">
              {i > 0 ? <i aria-hidden className="h-px flex-1 bg-ink/20" /> : null}
              <b className={cn('grid size-9 shrink-0 place-items-center rounded-full font-heading text-[13px] font-normal shadow-[inset_0_0_0_1px_rgb(44_44_44/0.2)]', rail.tomadas >= m && 'bg-ink text-background shadow-none')}>
                {m}
                <span className="sr-only">{rail.tomadas >= m ? ', lograda' : ''}</span>
              </b>
            </li>
          ))}
        </ol>
        <p className="text-sm text-(--a-txt2)">{caminoTexto(rail.tomadas, rail.metas)}</p>
      </section>
      {/* El 3 pone aquí «Comprar paquete» y «Regalar clases» (renglones 9 y 10 de computadora: `railPc`, abajo «los dos»). */}
    </>
  );
}
