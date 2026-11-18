'use client';

import { Send } from 'lucide-react';
import Link from 'next/link';
import { usePublish } from './publish-provider';

const SHOWN = 4;

/** En Inicio, para quien publica: "Tienes N cambios sin publicar" con las frases y "Revisar y publicar". */
export function PendingCard() {
  const { view } = usePublish();
  if (!view.canPublish || view.count === 0 || view.running) return null;
  const shown = view.changes.slice(0, SHOWN);
  const rest = view.count - shown.length;
  return (
    <section aria-labelledby="sin-publicar" className="flex flex-col gap-5 rounded-3xl bg-foreground p-7 text-background shadow-xl">
      <div>
        <h2 id="sin-publicar" className="font-heading text-3xl">
          Tienes {view.count === 1 ? '1 cambio' : `${view.count} cambios`} sin publicar
        </h2>
        <p className="text-background/80">Ya están guardados. Todavía no se ven en tu página.</p>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {shown.map((c) => (
          <li key={c.id} className="rounded-xl bg-background/10 px-4 py-3">
            {c.summary}
          </li>
        ))}
      </ul>
      {rest > 0 && <p className="text-background/80">y {rest === 1 ? '1 más' : `${rest} más`}</p>}
      <Link href="/panel/publicar" className="inline-flex min-h-12 w-fit items-center gap-2 rounded-full bg-background px-6 font-medium text-foreground hover:bg-background/90">
        <Send className="size-5" aria-hidden />
        Revisar y publicar
      </Link>
    </section>
  );
}

/** En el teléfono no hay cabecera: Inicio dice cómo está la página. */
export function PublishStatusLine() {
  const { view } = usePublish();
  const text = view.running
    ? 'Tu página se está publicando…'
    : view.lastDone
      ? `Tu página se publicó ${view.lastDone.when}${view.lastDone.by ? `, por ${view.lastDone.by}` : ''}.`
      : null;
  return text ? <p className="text-base text-muted-foreground md:hidden">{text}</p> : null;
}
