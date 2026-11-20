import type { groupActivity } from '@/lib/activity';
import { cn } from '@/lib/utils';
import { CARD, EYEBROW, order } from './estilos';

/** Cuántos renglones caben en la tarjeta; lo demás se ve en el historial de cada pantalla. */
const SHOWN = 6;

const TIME = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Cancun', hour: 'numeric', minute: '2-digit', hourCycle: 'h23' });

/** "3:20 p. m." (hora de Cancún). */
export function timeLabel(date: Date): string {
  const p = Object.fromEntries(TIME.formatToParts(date).map((x) => [x.type, x.value]));
  const h = Number(p.hour) % 24;
  return `${h % 12 || 12}:${p.minute} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}

/**
 * "Ximena cambió el teléfono del estudio". La bitácora guarda la frase sin quién ("Cambió el teléfono…");
 * si ya empieza con el nombre ("Gaby pidió cambiar…") o la hizo LÜMA sola, se deja como está.
 */
export function activityText(actorName: string, summary: string, isLuma: boolean): string {
  const first = actorName.trim().split(/\s+/)[0];
  if (isLuma || summary.startsWith(first)) return summary;
  return `${first} ${summary.charAt(0).toLowerCase()}${summary.slice(1)}`;
}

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
              {d.items.map((a) => {
                const isLuma = a.actorName === 'LÜMA';
                return (
                  <li key={a.id} className="flex min-h-[72px] items-center gap-3.5 border-t border-[var(--line)] px-1 py-3 first:border-t-0">
                    <span aria-hidden className="grid size-11 flex-none place-items-center rounded-full bg-accent font-semibold text-accent-foreground">
                      {isLuma ? 'L' : a.actorName.trim().charAt(0).toUpperCase()}
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="font-medium">{activityText(a.actorName, a.summary, isLuma)}</span>
                      <span className="text-base text-muted-foreground">
                        {timeLabel(a.createdAt)}
                        {a.times > 1 && ` · ${a.times} veces`}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}
