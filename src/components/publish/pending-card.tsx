'use client';
/* eslint-disable @next/next/no-img-element */

import { Send } from 'lucide-react';
import Link from 'next/link';
import { LAST_PUBLISH_FAILED, LAST_PUBLISH_FAILED_SHORT, savedNotVisibleText, VIEW_AS_NO_PUBLISH, whenByText } from '@/lib/publish/messages';
import { photoAlt } from './change-list';
import { usePublish } from './publish-provider';

const SHOWN = 4;
const PHOTOS = 3;
const BUTTON =
  'min-h-12 w-fit items-center gap-2 rounded-full bg-background px-6 font-medium text-foreground hover:bg-background/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-background';

/** En Inicio, para quien publica: "Tienes N cambios sin publicar" con las frases y "Revisar y publicar". */
export function PendingCard() {
  const { view, openReview } = usePublish();
  if (!view.canPublish || view.count === 0 || view.running) return null;
  const shown = view.changes.slice(0, SHOWN);
  const rest = view.count - shown.length;
  const photos = view.changes.flatMap((c) => (c.after.type === 'photo' && c.after.photo ? [{ id: c.id, src: c.after.photo.small, alt: photoAlt(c.subject, true) }] : [])).slice(0, PHOTOS);
  return (
    <section aria-labelledby="sin-publicar" className="flex flex-col gap-5 rounded-xl bg-ink p-7 text-background shadow-[var(--shadow)]">
      <div className="flex items-start gap-4">
        <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-full bg-background/15">
          <Send className="size-6" />
        </span>
        <div>
          <h2 id="sin-publicar" className="text-3xl">
            Tienes {view.count === 1 ? '1 cambio' : `${view.count} cambios`} sin publicar
          </h2>
          <p className="text-background/80">{savedNotVisibleText(view.count)}</p>
        </div>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {shown.map((c) => (
          <li key={c.id} className="rounded-md bg-background/10 px-4 py-3">
            {c.summary}
          </li>
        ))}
      </ul>
      {rest > 0 && <p className="text-background/80">y {rest === 1 ? '1 más' : `${rest} más`}</p>}
      {photos.length > 0 && (
        <ul className="flex gap-3" aria-label="Fotos nuevas">
          {photos.map((p) => (
            <li key={p.id}>
              <img src={p.src} alt={p.alt} className="size-12 rounded-lg object-cover" />
            </li>
          ))}
        </ul>
      )}
      <p className="text-base text-background/80">Antes de publicar verás cómo está hoy y cómo va a quedar cada cambio.</p>
      {view.readOnly ? (
        // "Ver como": se ve la tarjeta, pero el botón va apagado y dice por qué.
        <div className="flex flex-col gap-2">
          <button type="button" disabled aria-describedby="inicio-ver-como" className={`inline-flex opacity-60 ${BUTTON}`}>
            <Send className="size-5" aria-hidden />
            Revisar y publicar
          </button>
          <p id="inicio-ver-como" className="text-base text-background/80">
            {VIEW_AS_NO_PUBLISH}
          </p>
        </div>
      ) : (
        <>
          {/* Computadora: abre el panel lateral, como el botón de la cabecera. Teléfono: la pantalla de revisión. */}
          <button type="button" aria-haspopup="dialog" onClick={openReview} className={`hidden md:inline-flex ${BUTTON}`}>
            <Send className="size-5" aria-hidden />
            Revisar y publicar
          </button>
          <Link href="/panel/publicar" className={`inline-flex md:hidden ${BUTTON}`}>
            <Send className="size-5" aria-hidden />
            Revisar y publicar
          </Link>
        </>
      )}
    </section>
  );
}

/** En el teléfono no hay cabecera: Inicio dice cómo está la página. */
export function PublishStatusLine() {
  const { view } = usePublish();
  // Quien no publica no consulta cada pocos segundos: no se le dice "publicando" (quedaría desactualizado).
  const text =
    view.canPublish && view.running
      ? 'Tu página se está publicando…'
      : view.lastFailed
        ? view.canPublish && view.count > 0
          ? LAST_PUBLISH_FAILED
          : LAST_PUBLISH_FAILED_SHORT
        : view.lastDone
          ? `Tu página se publicó ${whenByText(view.lastDone.when, view.lastDone.by)}.`
          : null;
  return text ? <p className="text-base text-muted-foreground md:hidden">{text}</p> : null;
}
