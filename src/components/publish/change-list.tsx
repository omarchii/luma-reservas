'use client';
/* eslint-disable @next/next/no-img-element */

import { ChevronDown, RotateCcw } from 'lucide-react';
import { useId } from 'react';
import type { ChangeSide } from '@/lib/publish/diff';
import type { ChangeView, PhotoUrls } from '@/lib/publish/view-types';
import { cn } from '@/lib/utils';

/** Textos más largos que esto se pliegan en el teléfono ("Ver el antes y el ahora"). */
const LONG_TEXT = 80;

/** El texto de una foto del antes y el ahora: "Foto nueva de Gaby", "Foto de la galería, foto 3 que está hoy en tu página". */
export const photoAlt = (subject: string, now: boolean) => (now ? `Foto nueva de ${subject}` : `Foto de ${subject} que está hoy en tu página`);

function SideBox({ side, label, subject, now = false }: { side: ChangeSide<PhotoUrls>; label: string; subject: string; now?: boolean }) {
  const tag = <span className={cn('mb-1 block text-sm tracking-wider uppercase', now ? 'font-medium text-primary' : 'text-muted-foreground')}>{label}</span>;
  if (side.type === 'photo') {
    const size = side.shape === 'retrato' ? 'h-28 w-21' : 'size-24';
    return (
      <div>
        {tag}
        {side.photo ? (
          <img src={side.photo.small} alt={photoAlt(subject, now)} className={cn(size, 'rounded-xl object-cover', now ? 'outline-2 outline-offset-2 outline-foreground' : 'opacity-85')} />
        ) : (
          <span className={cn(size, 'flex items-center justify-center rounded-xl bg-muted text-sm text-muted-foreground')}>Sin foto</span>
        )}
      </div>
    );
  }
  if (side.type === 'none') {
    return (
      <div className="min-w-0 rounded-xl bg-muted px-4 py-3 text-base text-muted-foreground">
        {tag}
        <p>{now ? 'No saldrá en tu página' : 'No sale en tu página'}</p>
      </div>
    );
  }
  return (
    <div className={cn('min-w-0 rounded-xl px-4 py-3 text-base', now ? 'border-[1.5px] border-foreground bg-card' : 'bg-muted text-muted-foreground')}>
      {tag}
      {side.type === 'list' ? (
        <ul className="list-disc pl-5">
          {side.items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="break-words">{side.text}</p>
      )}
    </div>
  );
}

function BeforeAfter({ change }: { change: ChangeView }) {
  const photos = change.before.type === 'photo' || change.after.type === 'photo';
  const pair = (
    <div className={cn('mt-3 grid gap-3', photos ? 'grid-cols-[auto_auto] items-end justify-start' : 'sm:grid-cols-2')}>
      <SideBox side={change.before} label="En tu página" subject={change.subject} />
      <SideBox side={change.after} label="Se verá así" subject={change.subject} now />
    </div>
  );
  const long = [change.before, change.after].some((s) => s.type === 'text' && s.text.length > LONG_TEXT);
  if (!long) return pair;
  return (
    <>
      <details className="group md:hidden">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 text-base text-primary underline underline-offset-4 [&::-webkit-details-marker]:hidden">
          Ver el antes y el ahora
          <ChevronDown className="size-5 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
        </summary>
        {pair}
      </details>
      <div className="hidden md:block">{pair}</div>
    </>
  );
}

function ChangeRow({ c, busy, onRevert }: { c: ChangeView; busy: boolean; onRevert: (c: ChangeView) => void }) {
  const summaryId = useId();
  return (
    <li data-change-id={c.id} tabIndex={-1} className="rounded-2xl border border-border bg-card px-5 pt-4 pb-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
      <p id={summaryId} className="font-medium">
        {c.summary}
      </p>
      {c.who && (
        <p className="text-base text-muted-foreground">
          {c.who} · {c.when}
        </p>
      )}
      <BeforeAfter change={c} />
      {c.canRevert ? (
        <button
          type="button"
          disabled={busy}
          aria-describedby={summaryId}
          onClick={() => onRevert(c)}
          className="mt-1 inline-flex min-h-12 items-center gap-2 px-1 font-medium text-primary underline underline-offset-4 hover:text-primary/80 disabled:opacity-60"
        >
          <RotateCcw className="size-4" aria-hidden />
          {c.revertLabel}
        </button>
      ) : (
        <div className="h-2" />
      )}
    </li>
  );
}

export function ChangeList({ changes, busy, onRevert }: { changes: ChangeView[]; busy: boolean; onRevert: (c: ChangeView) => void }) {
  return (
    <ul className="flex flex-col gap-3">
      {changes.map((c) => (
        <ChangeRow key={c.id} c={c} busy={busy} onRevert={onRevert} />
      ))}
    </ul>
  );
}
