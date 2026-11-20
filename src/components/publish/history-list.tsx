'use client';

import { Check, Circle, CircleAlert, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { historyAction } from '@/app/panel/publicar/actions';
import type { PublicationRow } from '@/lib/publish/view-types';
import { cn } from '@/lib/utils';
import { usePublish } from './publish-provider';

const ENDED = {
  lista: { text: 'Se publicó', icon: Check, tone: 'text-ok' },
  fallo: { text: 'No se pudo publicar', icon: CircleAlert, tone: 'text-err-ink' },
  publicando: { text: 'Publicando…', icon: Loader2, tone: 'text-muted-foreground' },
} as const;
/** Un estado que no conocemos: se dice sin color ni ícono que prometa algo. */
const UNKNOWN = { text: 'Sin datos de cómo terminó', icon: Circle, tone: 'text-muted-foreground' } as const;

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Lo que se ha publicado" (diseño 11, al día): número, fecha, quién y cómo terminó cada publicación. */
export function HistoryList() {
  const { view } = usePublish();
  const [rows, setRows] = useState<PublicationRow[] | null>(null);
  // Se vuelve a pedir cuando cambia la última publicación (terminó una, falló otra o empezó una nueva).
  const key = `${view.lastDone?.numero ?? 0}-${view.lastFailed?.numero ?? 0}-${view.running?.numero ?? 0}`;
  useEffect(() => {
    let live = true;
    historyAction()
      .then((r) => {
        if (live && r.ok) setRows(r.data);
      })
      .catch(() => {
        // Sin internet: el historial no es indispensable; se queda como estaba.
      });
    return () => {
      live = false;
    };
  }, [key]);

  if (!rows || rows.length === 0) return null;
  return (
    <section aria-labelledby="historial" className="rise mx-auto w-full max-w-[640px] rounded-lg bg-surface pb-2 shadow-[0_0_0_1px_var(--line)]" style={{ '--i': 2 } as React.CSSProperties}>
      <h2 id="historial" className="font-sans px-5 pt-5 pb-2 text-sm leading-tight font-medium tracking-[.16em] text-muted-foreground uppercase md:px-6">
        Lo que se ha publicado
      </h2>
      <ol aria-labelledby="historial">
        {rows.map((r) => {
          const end: { text: string; icon: typeof Check; tone: string } = ENDED[r.status] ?? UNKNOWN;
          const Icon = end.icon;
          return (
            <li key={r.numero} className="flex min-h-16 items-center gap-3.5 border-t border-(--line) px-5 py-3 first:border-t-0 md:px-6">
              <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-full bg-tint font-medium">
                {r.byName ? r.byName.trim().charAt(0).toUpperCase() : 'L'}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <b className="font-medium">{r.byName ? `${r.byName} ${r.status === 'publicando' ? 'está publicando' : 'publicó'}` : 'Publicación de arranque'}</b>
                <span className="text-base text-muted-foreground">
                  Publicación {r.numero} · {capital(r.when)}
                </span>
              </span>
              <span className={cn('flex shrink-0 items-center gap-1.5 text-base', end.tone)}>
                <Icon aria-hidden className={cn('size-5', r.status === 'publicando' && 'animate-spin motion-reduce:animate-none')} />
                <span className="max-md:sr-only">{end.text}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
