import type { groupActivity } from '@/lib/activity';
import { Avatar } from '@/components/kit/avatar';
import { cn } from '@/lib/utils';
import { activityText, timeLabel } from './actividad-texto';
import { CARD, EYEBROW, order } from './estilos';

/** Cuántos renglones caben en la tarjeta; lo demás se ve en el historial de cada pantalla. */
const SHOWN = 6;

type Days = ReturnType<typeof groupActivity>;

/** Los primeros `n` renglones, sin dejar días vacíos. */
function firstItems(days: Days, n: number): Days {
  const out: Days = [];
  for (const d of days) {
    const left = n - out.reduce((sum, x) => sum + x.items.length, 0);
    if (left <= 0) break;
    out.push({ ...d, items: d.items.slice(0, left) });
  }
  return out;
}

/** "Lo último que pasó": la bitácora agrupada por día, sin "Ver como" y sin repetidos seguidos. */
export function Actividad({ days, className }: { days: Days; className?: string }) {
  const shown = firstItems(days, SHOWN);
  return (
    <section aria-labelledby="actividad-t" className={cn(CARD, 'rise pb-2', className)} style={order(6)}>
      <div className="flex min-h-11 items-center">
        <h2 id="actividad-t" className={EYEBROW}>
          Lo último que pasó
        </h2>
      </div>
      {shown.length === 0 ? (
        <p className="py-3 text-base text-muted-foreground">Aquí verás lo que cambie tu equipo en el panel.</p>
      ) : (
        shown.map((d) => (
          <div key={d.label}>
            <h3 className="mt-2 text-sm font-medium text-muted-foreground first-letter:uppercase">{d.label}</h3>
            <ul className="flex flex-col">
              {d.items.map((a) => (
                <li key={a.id} className="flex min-h-[72px] items-center gap-3.5 border-t border-[var(--line)] px-1 py-3 first:border-t-0">
                  <Avatar name={a.actorName} src={a.actorPhotoUrl} />
                  <span className="flex min-w-0 flex-col">
                    <span className="font-medium">{activityText(a)}</span>
                    <span className="text-base text-muted-foreground">
                      {timeLabel(a.createdAt)}
                      {a.times > 1 && ` · ${a.times} veces`}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}
