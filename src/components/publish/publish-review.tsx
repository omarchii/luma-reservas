'use client';

import { Clock, Globe, Undo2 } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ConLado } from '@/components/kit/con-lado';
import { Notice } from '@/components/kit/notice';
import { PageHead } from '@/components/kit/page-head';
import { LIGA } from '@/components/kit/renglon-dato';
import { Sheet } from '@/components/kit/sheet';
import { Button } from '@/components/ui/button';
import { areaDe } from '@/lib/publish/area';
import { invalidSettingsMessage, publishButtonText, VIEW_AS_NO_PUBLISH } from '@/lib/publish/messages';
import type { ChangeView } from '@/lib/publish/view-types';
import { SITE_URL } from '@/lib/site-url';
import { cn } from '@/lib/utils';
import { ChangeList } from './change-list';
import { HistoryList } from './history-list';
import { usePublish } from './publish-provider';
import { Done, UpToDate } from './publish-states';

/** El título de la revisión (página y panel lateral): siempre «Publicar»; el número va en la tarjeta. */
export function useReviewTitle() {
  return 'Publicar';
}

/** El encabezado de /panel/publicar: «Publicar», con «Ajustes» arriba solo en celular (en computadora lo dicen las migas). */
export function PublishPageHead() {
  return <PageHead eyebrow="Ajustes" eyebrowPhoneOnly title="Publicar" />;
}

/**
 * Publicar (dibujo `publicar5`, p5-linea.js:211-224): la tarjeta con los cambios y el botón, y a la derecha (`ConLado`; abajo
 * en angosto) lo que se ha publicado. La usan la página /panel/publicar, con su `cabeza`, y el panel lateral de revisar
 * (480: una columna), que ya trae su título.
 */
export function PublishReview({ cabeza }: { cabeza?: React.ReactNode }) {
  const { view, busy, publishing, outcome, clearOutcome, publish, revert, registerReview } = usePublish();
  useEffect(() => registerReview(), [registerReview]);

  // Después de regresar un cambio, el foco pasa al renglón siguiente (o al anterior, o al título).
  const box = useRef<HTMLDivElement>(null);
  const intro = useRef<HTMLHeadingElement>(null);
  const upToDate = useRef<HTMLHeadingElement>(null);
  const failHeading = useRef<HTMLDivElement>(null);
  // `done`: el regreso ya respondió (bien o mal), aunque la lista no haya cambiado.
  const pendingFocus = useRef<{ gone: string; next: string | null; done: boolean } | null>(null);
  const [settled, setSettled] = useState(0);
  // Al confirmar «Sí, regresarlo», la hoja no devuelve el foco: lo pone el efecto de abajo.
  const regresando = useRef(false);
  // El cambio de la pregunta se queda mientras la hoja se cierra (para que no se vacíe al irse).
  const [preguntar, setPreguntar] = useState<ChangeView | null>(null);
  const [preguntando, setPreguntando] = useState(false);
  const onAsk = useCallback((c: ChangeView) => {
    regresando.current = false;
    setPreguntar(c);
    setPreguntando(true);
  }, []);
  useEffect(() => {
    const p = pendingFocus.current;
    if (!p) return;
    const sigue = view.changes.some((c) => c.id === p.gone);
    // Todavía no responde: se espera.
    if (sigue && !p.done) return;
    pendingFocus.current = null;
    const fila = (id: string) => box.current?.querySelector<HTMLElement>(`[data-change-id="${CSS.escape(id)}"]`) ?? null;
    if (sigue) {
      // No se pudo regresar: el foco vuelve a su «Regresar» (o al renglón, si ya no se regresa).
      const row = fila(p.gone);
      (row?.querySelector<HTMLElement>('button') ?? row)?.focus();
      return;
    }
    const row = p.next ? fila(p.next) : null;
    (row ?? intro.current ?? upToDate.current)?.focus();
  }, [view.changes, settled]);

  /** Regresa el cambio y lleva el foco a donde toca. false si no hizo nada (ocupado o el cambio ya no está). */
  const onRevert = useCallback(
    (c: ChangeView) => {
      const i = view.changes.findIndex((x) => x.id === c.id);
      if (i < 0 || busy) return false;
      const next = view.changes[i + 1] ?? view.changes[i - 1] ?? null;
      const p = { gone: c.id, next: next?.id ?? null, done: false };
      pendingFocus.current = p;
      void revert(c).finally(() => {
        p.done = true;
        setSettled((n) => n + 1);
      });
      return true;
    },
    [view.changes, revert, busy],
  );

  const running = view.running;
  const invalid = view.invalidSettings;
  const failure = outcome?.type === 'fail' ? outcome : null;
  // Al volver a intentar, el aviso de la vez pasada se va; regresa solo si esta también falla.
  const fallo = !publishing && !running && (!!failure || !!view.lastFailed);
  // La falla toma el foco una vez, cuando su aviso ya se ve: si el aviso se vuelve a montar, no se lo roba.
  const seenFailure = useRef<object | null>(null);
  useEffect(() => {
    if (!failure || !fallo || seenFailure.current === failure) return;
    seenFailure.current = failure;
    failHeading.current?.focus();
  }, [failure, fallo]);

  const disabled = busy || invalid.length > 0 || view.readOnly;

  // Tarjeta `d-tj` (libre-d.css:5 y 63): 20 de relleno, 24 en computadora; título `ser` de 20 (libre-d.css:6).
  const cambios = (
    <section className="rise flex flex-col rounded-card bg-surface p-5 shadow-card lg:p-6">
      <h2 ref={intro} tabIndex={-1} className="text-xl leading-[1.2] outline-none">
        {view.count === 1 ? '1 cambio por publicar' : `${view.count} cambios por publicar`}
      </h2>
      {/* Mientras sale «Publicando…», «Regresar» se queda en carbón (dibujo del bloque 12) pero no abre la pregunta. */}
      <ChangeList changes={view.changes} busy={(busy && !publishing) || view.readOnly} canRevert={!running} onAsk={publishing ? () => {} : onAsk} />
      {/* El error va solo (D-54), en tierra con la pieza de la 4.6 (decisión 13). */}
      {invalid.length > 0 ? (
        <div role="status" className="mt-3">
          <Notice tone="err">
            {invalidSettingsMessage(invalid)}{' '}
            <Link href="/panel/estudio" className="underline underline-offset-4">
              Revisar Estudio
            </Link>
          </Notice>
        </div>
      ) : fallo ? (
        <div role="alert" ref={failHeading} tabIndex={-1} className="mt-3 outline-none">
          <Notice tone="err">No se pudo publicar. Tus cambios siguen guardados: vuelve a intentar.</Notice>
        </div>
      ) : null}
      {/* El botón al centro, 18 arriba y 12 abajo, al menos 230 de ancho (b5-pb, p5-linea.css:126-127). */}
      <div className="mt-[1.125rem] mb-3 flex justify-center">
        <Button
          className="min-w-[14.375rem] max-w-full"
          disabled={disabled}
          loading={publishing || !!running}
          aria-describedby={view.readOnly ? 'ver-como-publicar' : undefined}
          onClick={() => void publish()}
        >
          {publishing || running ? 'Publicando…' : publishButtonText(view.count)}
        </Button>
      </div>
      {view.readOnly ? (
        <p id="ver-como-publicar" className="text-center text-[0.875rem] text-muted-ink">
          {VIEW_AS_NO_PUBLISH}
        </p>
      ) : (
        !fallo &&
        invalid.length === 0 && (
          <p className="flex items-center justify-center gap-2 text-[0.875rem] text-muted-ink">
            <Clock aria-hidden className="size-4 shrink-0 text-em" /> Tarda un par de minutos en verse en tu página.
          </p>
        )
      )}
    </section>
  );

  let centro: React.ReactNode;
  if (outcome?.type === 'ok') centro = <Done path={outcome.path} onBack={clearOutcome} />;
  else if (view.count === 0 && !running) centro = <UpToDate view={view} ref={upToDate} />;
  else centro = cambios;
  const alDia = outcome?.type === 'ok' || (view.count === 0 && !running);

  return (
    <div ref={box}>
      {/* Siempre en la página, para que el lector de pantalla anuncie cuando empieza a publicarse. */}
      <p aria-live="polite" className="sr-only">
        {running && outcome?.type !== 'ok' ? 'Publicando tu página…' : ''}
      </p>
      <ConLado
        ladoLabel="Lo que se ha publicado"
        lado={
          <>
            <HistoryList />
            {!alDia && (
              <a href={SITE_URL} target="_blank" rel="noopener" className={cn(LIGA, 'self-center')}>
                <Globe aria-hidden className="size-[1.125rem]" /> Ver mi página
                <span className="sr-only">(se abre en otra pestaña)</span>
              </a>
            )}
          </>
        }
      >
        {cabeza}
        {centro}
      </ConLado>
      {/* «¿Regresar este cambio?» (p5-linea.js:220): pregunta antes; el regreso y su «Deshacer» son los del proveedor. */}
      <Sheet
        open={preguntando}
        onOpenChange={setPreguntando}
        // Solo lee la marca (Base UI puede leer finalFocus más de una vez al cerrar); se borra al abrir la hoja, en onAsk.
        finalFocus={() => !regresando.current}
        title="¿Regresar este cambio?"
        icon={<Undo2 />}
        footer={
          // Como en Estudio (`d-seg-b`, libre-d.css:610-614): en celular uno sobre otro al centro, de 230; desde 600 (ventana,
          // D-66) en un renglón al centro, «Sí» a la derecha. Sin ✕: trae «No, dejarlo» (D-67).
          <div className="flex w-full flex-col items-center gap-2.5 max-ventana:[&>button]:min-w-[14.375rem] ventana:flex-row-reverse ventana:justify-center ventana:gap-3">
            <Button
              onClick={() => {
                regresando.current = !!preguntar && onRevert(preguntar);
                setPreguntando(false);
              }}
            >
              Sí, regresarlo
            </Button>
            <Button variant="secondary" onClick={() => setPreguntando(false)}>
              No, dejarlo
            </Button>
          </div>
        }
      >
        {preguntar && (
          <div className="flex flex-col gap-1.5 rounded-card bg-surface px-[1.125rem] py-4 text-[0.9375rem] leading-[1.45] shadow-card">
            <p className="font-sans text-xs font-semibold tracking-[.2em] text-muted-ink uppercase">{areaDe(preguntar.target)}</p>
            <p className="break-words">{preguntar.summary}</p>
          </div>
        )}
        {/* La frase de apoyo del dibujo (`b1-pie`): qué pasa si dice que sí. */}
        <p className="mt-3 flex items-center gap-2 text-sm text-muted-ink">
          <Undo2 aria-hidden className="size-4 shrink-0 text-em" /> Vuelve a como está hoy en tu página.
        </p>
      </Sheet>
    </div>
  );
}
