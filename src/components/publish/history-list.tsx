'use client';

import { Check, Circle, CircleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { historyAction } from '@/app/panel/publicar/actions';
import { publicationCountText } from '@/lib/publish/messages';
import type { PublicationRow } from '@/lib/publish/view-types';
import { usePublish } from './publish-provider';
import { Aro } from './spinner';

/** Cómo terminó cada una: los tres íconos en tierra, sin verde ni rojo (decisión 13); el texto, para el lector de pantalla. */
const ENDED = {
  lista: { text: 'Se publicó', icon: Check },
  fallo: { text: 'No se pudo publicar', icon: CircleAlert },
  // Mientras publica, el aro del panel (bloque 11, punto 8) en vez de un ícono.
  publicando: { text: 'Publicando', icon: null },
} as const;
/** Un estado que no conocemos: se dice sin ícono que prometa algo. */
const UNKNOWN = { text: 'Sin datos de cómo terminó', icon: Circle };

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * «Lo que se ha publicado» (dibujo, p5-linea.js:214): cada publicación un renglón como los de los cambios, con cómo terminó,
 * su número y «Hoy, 8:55 AM · 3 cambios».
 */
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
    <section aria-labelledby="historial" className="rise w-full rounded-card bg-surface p-5 shadow-card lg:p-6" style={{ '--i': 1 } as React.CSSProperties}>
      <h2 id="historial" className="font-sans text-xs leading-normal font-semibold tracking-[.2em] text-muted-ink uppercase">
        Lo que se ha publicado
      </h2>
      <ol aria-labelledby="historial" className="mt-2.5 flex flex-col">
        {rows.map((r) => {
          const end: { text: string; icon: typeof Check | null } = ENDED[r.status] ?? UNKNOWN;
          const Icon = end.icon;
          return (
            <li key={r.numero} className="flex min-h-16 items-center gap-3.5 border-t border-line py-2.5 first:border-t-0">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-background text-em shadow-[inset_0_0_0_1px_var(--line)]">
                {Icon ? <Icon aria-hidden className="size-5" /> : <Aro className="size-5" />}
                <span className="sr-only">{end.text}:</span>
              </span>
              <span className="flex min-w-0 flex-1 flex-col leading-[1.35]">
                <b className="font-medium">Publicación {r.numero}</b>
                <em className="text-[0.875rem] break-words text-muted-ink not-italic">{[capital(r.when), publicationCountText(r)].filter(Boolean).join(' · ')}</em>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
