'use client';
/* eslint-disable @next/next/no-img-element */

import { ArrowRight, Undo2 } from 'lucide-react';
import { useId } from 'react';
import { Button } from '@/components/ui/button';
import type { ChangeSide } from '@/lib/publish/diff';
import type { ChangeView, PhotoUrls } from '@/lib/publish/view-types';
import { cn } from '@/lib/utils';

/** El texto de una foto del antes y el ahora: "Foto nueva de Gaby", "Foto de la galería, foto 3 que está hoy en tu página". */
export const photoAlt = (subject: string, now: boolean) => (now ? `Foto nueva de ${subject}` : `Foto de ${subject} que está hoy en tu página`);

const EYEBROW = 'mb-1.5 block text-[13px] leading-tight font-medium tracking-[.14em] uppercase';

/** Una mitad del antes y el ahora (diseño .chg .ba): "Hoy en tu página" en tinte, "Cómo va a quedar" en verde suave. */
function SideBox({ side, subject, now = false }: { side: ChangeSide<PhotoUrls>; subject: string; now?: boolean }) {
  const label = now ? 'Cómo va a quedar' : 'Hoy en tu página';
  const box = cn('min-w-0 rounded-md px-4 py-3.5 text-base leading-normal', now ? 'bg-ok-soft text-ink' : 'bg-tint text-muted-foreground');
  const tag = <span className={cn(EYEBROW, now ? 'text-ok' : 'text-muted-foreground')}>{label}</span>;
  if (side.type === 'photo') {
    const shape = { retrato: 'aspect-[3/4] max-w-[160px]', cuadrada: 'aspect-square max-w-[200px]', horizontal: 'aspect-[16/9] max-w-[280px]' }[side.shape];
    return (
      <div className={box}>
        {tag}
        {side.photo ? (
          <div className="flex flex-wrap items-end gap-3">
            <img src={side.photo.small} alt={photoAlt(subject, now)} className={cn('w-full rounded-xl object-cover', shape)} />
            {side.photo.mobile && (
              <figure className="flex flex-col gap-1">
                <img src={side.photo.mobile} alt="" className="max-h-[120px] w-auto max-w-[120px] rounded-xl" />
                <figcaption className="text-sm">En celular</figcaption>
              </figure>
            )}
          </div>
        ) : (
          <span className={cn('flex w-full items-center justify-center rounded-xl bg-sunk text-sm text-muted-foreground', shape)}>Sin foto</span>
        )}
      </div>
    );
  }
  return (
    <div className={box}>
      {tag}
      {side.type === 'none' ? (
        <p>{now ? 'No saldrá en tu página' : 'No sale en tu página'}</p>
      ) : side.type === 'list' ? (
        <ul className="list-disc pl-5">
          {side.items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="break-words whitespace-pre-line">{side.text}</p>
      )}
    </div>
  );
}

/** Quién lo cambió: su inicial en un círculo (decorativo, el nombre va al lado). */
function WhoMark({ who }: { who: string | null }) {
  return (
    <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-full bg-tint text-base font-medium text-ink">
      {who ? who.trim().charAt(0).toUpperCase() : '·'}
    </span>
  );
}

function ChangeCard({ c, busy, canRevert, onRevert, index }: { c: ChangeView; busy: boolean; canRevert: boolean; onRevert: (c: ChangeView) => void; index: number }) {
  const summaryId = useId();
  return (
    <li
      data-change-id={c.id}
      tabIndex={-1}
      style={{ '--i': Math.min(index, 6) } as React.CSSProperties}
      className="rise flex flex-col items-start gap-3.5 rounded-lg bg-surface p-5 shadow-[0_0_0_1px_var(--line)] outline-none focus-visible:ring-2 focus-visible:ring-(--em) md:p-6"
    >
      <div className="flex items-center gap-3.5">
        <WhoMark who={c.who} />
        <div className="min-w-0">
          <h3 id={summaryId} className="text-lg leading-snug font-medium">
            {c.summary}
          </h3>
          {c.who && (
            <p className="text-base text-muted-foreground">
              {c.who} · {c.when}
            </p>
          )}
        </div>
      </div>
      <div className="grid w-full gap-2 @xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] @xl:items-center">
        <SideBox side={c.before} subject={c.subject} />
        <ArrowRight aria-hidden className="hidden size-5 text-muted-foreground @xl:block" />
        <SideBox side={c.after} subject={c.subject} now />
      </div>
      {canRevert && c.canRevert && (
        <Button variant="ghost" size="sm" className="-ml-3.5" disabled={busy} aria-describedby={summaryId} onClick={() => onRevert(c)}>
          <Undo2 aria-hidden />
          {c.revertLabel}
        </Button>
      )}
    </li>
  );
}

/** Los cambios por publicar, cada uno en su tarjeta con quién, cuándo, el antes y el ahora, y "Regresar". */
export function ChangeList({
  changes,
  busy,
  onRevert,
  canRevert = true,
}: {
  changes: ChangeView[];
  busy: boolean;
  onRevert: (c: ChangeView) => void;
  /** Mientras se publica, los cambios se ven pero ya no se regresan. */
  canRevert?: boolean;
}) {
  return (
    <ol aria-label="Cambios por publicar" className="flex flex-col gap-3.5">
      {changes.map((c, i) => (
        <ChangeCard key={c.id} c={c} index={i} busy={busy} canRevert={canRevert} onRevert={onRevert} />
      ))}
    </ol>
  );
}
