'use client';

import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { publishAction, revertChangeAction, undoRevertAction } from '@/app/panel/publicar/actions';
import { NETWORK_ERROR } from '@/lib/messages';
import { PUBLISH_DONE, PUBLISH_FAILED, UNDO_MS } from '@/lib/publish/messages';
import type { UndoPayload } from '@/lib/publish/revert';
import type { ChangeView, PublishView } from '@/lib/publish/view-types';
import { createEpoch, followStep, outcomeAfterReviewClosed, type Outcome, type Watching } from './follow';

export type { Outcome } from './follow';

const EVERY_FEW_SECONDS = 5_000;

type Ctx = {
  view: PublishView;
  busy: boolean;
  outcome: Outcome;
  clearOutcome: () => void;
  publish: () => Promise<void>;
  revert: (c: ChangeView) => Promise<void>;
  /** La pantalla de revisión avisa que está a la vista: entonces el resultado se muestra ahí y no en un aviso. */
  registerReview: () => () => void;
  /** Panel lateral de revisión (computadora): lo abren el botón de la cabecera y la tarjeta de Inicio. */
  reviewOpen: boolean;
  openReview: () => void;
  closeReview: () => void;
  /** Lo que tenía el foco al abrir el panel (el botón de la cabecera o el de la tarjeta de Inicio): ahí regresa al cerrarlo. */
  reviewOpener: React.RefObject<HTMLElement | null>;
};

const PublishContext = createContext<Ctx | null>(null);

export function usePublish() {
  const ctx = useContext(PublishContext);
  if (!ctx) throw new Error('usePublish se usa dentro de PublishProvider');
  return ctx;
}

const isDesktop = () => window.matchMedia('(min-width: 768px)').matches;

let undoCount = 0;

/**
 * El aviso de "Deshacer" dura UNDO_MS. Sonner (2.0) lo pausa con el puntero encima, pero no con el foco del
 * teclado: mientras el foco está dentro del aviso se vuelve a mostrar sin límite, y al salir vuelve a contar.
 * Devuelve la función que deja de escuchar el foco (también la llaman el botón y el cierre del aviso).
 */
function showUndo(message: string, onUndo: () => void): () => void {
  undoCount += 1;
  const id = `deshacer-${undoCount}`;
  // Sonner no pone el id en la página: el aviso lleva una clase propia para reconocerlo.
  const mark = `luma-${id}`;
  let focused = false;
  const inThisToast = (n: EventTarget | null) => n instanceof Element && !!n.closest(`.${mark}`);
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    document.removeEventListener('focusin', onIn);
    document.removeEventListener('focusout', onOut);
  };
  const show = (duration: number) =>
    toast(message, {
      id,
      duration,
      className: mark,
      action: {
        label: 'Deshacer',
        onClick: () => {
          stop();
          onUndo();
        },
      },
      onDismiss: stop,
      onAutoClose: stop,
    });
  function onIn(e: FocusEvent) {
    if (focused || !inThisToast(e.target)) return;
    focused = true;
    show(Infinity);
  }
  function onOut(e: FocusEvent) {
    if (!focused || inThisToast(e.relatedTarget)) return;
    focused = false;
    show(UNDO_MS);
  }
  show(UNDO_MS);
  document.addEventListener('focusin', onIn);
  document.addEventListener('focusout', onOut);
  return stop;
}

/**
 * Único dueño del estado de la publicación en el navegador (como useUnreadCount con los avisos).
 * Consulta /api/publicacion al cambiar de página, al volver a la pestaña y, mientras se publica, cada 5 s.
 * Nunca hay dos consultas a la vez, y la respuesta de una consulta que salió antes de una acción
 * (publicar, regresar, deshacer) o de una vista nueva del servidor se descarta: trae datos viejos.
 */
export function PublishProvider({ initial, children }: { initial: PublishView; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [prevInitial, setPrevInitial] = useState(initial);
  if (initial !== prevInitial) {
    setPrevInitial(initial);
    setView(initial);
  }
  const [reviewOpen, setReviewOpen] = useState(false);
  // Un enlace dentro del panel lleva a otra pantalla: el panel se cierra.
  const [openedAt, setOpenedAt] = useState(pathname);
  if (pathname !== openedAt) {
    setOpenedAt(pathname);
    if (reviewOpen) setReviewOpen(false);
  }
  const reviewOpener = useRef<HTMLElement | null>(null);
  const openReview = useCallback(() => {
    reviewOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setReviewOpen(true);
  }, []);
  const closeReview = useCallback(() => setReviewOpen(false), []);
  // El panel lateral es solo para computadora: si la ventana se angosta con el panel abierto, se cierra.
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 768px)');
    const onChange = () => {
      if (!wide.matches) closeReview();
    };
    wide.addEventListener('change', onChange);
    return () => wide.removeEventListener('change', onChange);
  }, [closeReview]);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const reviews = useRef(0);
  // La publicación que se sigue y lo que se publicó, para la pantalla de "¡Listo!".
  const watching = useRef<Watching>(null);
  const latest = useRef(view);
  const publishRef = useRef<() => Promise<void>>(async () => {});
  // Publicar o regresar en curso: un doble clic no manda dos.
  const acting = useRef(false);
  const epoch = useRef(createEpoch());
  const query = useRef<AbortController | null>(null);
  // Sesión terminada: no se vuelve a consultar en esta página.
  const ended = useRef(false);

  /** Abre una época nueva: la consulta en vuelo ya trae datos viejos y se cancela. */
  const newEpoch = useCallback(() => {
    epoch.current.bump();
    query.current?.abort();
    query.current = null;
  }, []);

  /** Muestra cómo terminó: en la revisión si está a la vista; si no, aviso en computadora o tarjeta en el teléfono. */
  const report = useCallback((result: NonNullable<Outcome>) => {
    if (reviews.current > 0) setOutcome(result);
    else if (result.type === 'ok') toast.success(`${PUBLISH_DONE}.`);
    else if (isDesktop()) toast.error(PUBLISH_FAILED, { action: { label: 'Reintentar', onClick: () => void publishRef.current() } });
    else setOutcome(result);
  }, []);

  // Toda vista nueva (consulta, acción o layout) pasa por aquí para saber si terminó la que se seguía.
  useEffect(() => {
    latest.current = view;
    const step = followStep(watching.current, view);
    watching.current = step.watching;
    if (step.result) {
      report(step.result);
      router.refresh();
    }
  }, [view, report, router]);

  // El layout mandó una vista nueva: lo que venía en camino es más viejo.
  useEffect(() => {
    newEpoch();
  }, [initial, newEpoch]);

  /** Vista que trajo una consulta: entra solo si sigue siendo de esta época. */
  const accept = useCallback((e: number, next: PublishView) => {
    if (epoch.current.isCurrent(e)) setView(next);
  }, []);

  const refresh = useCallback(async () => {
    if (ended.current || query.current) return;
    const controller = new AbortController();
    query.current = controller;
    const e = epoch.current.current();
    try {
      const res = await fetch('/api/publicacion', { cache: 'no-store', signal: controller.signal });
      if (!epoch.current.isCurrent(e)) return;
      if (res.status === 401) {
        // Se acabó la sesión: se deja de consultar y el servidor la manda a Entrar.
        ended.current = true;
        router.refresh();
        return;
      }
      if (!res.ok) return;
      accept(e, (await res.json()) as PublishView);
    } catch {
      // Sin internet o cancelada: se vuelve a intentar en la siguiente vuelta.
    } finally {
      if (query.current === controller) query.current = null;
    }
  }, [accept, router]);

  // Al cambiar de pantalla. No al montar: `initial` viene recién calculada por el layout.
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    void refresh();
  }, [pathname, refresh]);

  // Solo quien publica sigue la publicación en curso.
  const runningNumero = view.canPublish ? view.running?.numero : undefined;
  useEffect(() => {
    if (runningNumero === undefined) return;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, EVERY_FEW_SECONDS);
    return () => clearInterval(t);
  }, [runningNumero, refresh]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh]);

  const publish = useCallback(async () => {
    if (acting.current || !latest.current.canPublish) return;
    acting.current = true;
    setBusy(true);
    setOutcome(null);
    const items = latest.current.changes.map((c) => c.summary);
    newEpoch();
    try {
      const r = await publishAction();
      newEpoch();
      if (r.ok) {
        watching.current = r.data.running ? { numero: r.data.running.numero, items } : null;
        setView(r.data);
      } else if (r.message === PUBLISH_FAILED) {
        report({ type: 'fail' });
        await refresh();
      } else {
        toast.error(r.message);
        await refresh();
      }
    } catch {
      newEpoch();
      toast.error(NETWORK_ERROR);
    } finally {
      acting.current = false;
      setBusy(false);
    }
  }, [newEpoch, refresh, report]);
  useEffect(() => {
    publishRef.current = publish;
  }, [publish]);

  // Deja de escuchar el foco del último Deshacer; también al desmontar el provider (al salir del panel).
  const stopUndo = useRef<() => void>(() => {});
  useEffect(() => () => stopUndo.current(), []);

  const undo = useCallback(
    async (payload: UndoPayload) => {
      newEpoch();
      try {
        const r = await undoRevertAction(payload);
        newEpoch();
        if (r.ok) {
          setView(r.data);
          router.refresh();
          toast.success('Listo, quedó como lo tenías.');
        } else {
          toast.error(r.message);
          await refresh();
        }
      } catch {
        newEpoch();
        toast.error(NETWORK_ERROR);
      }
    },
    [newEpoch, refresh, router],
  );

  const revert = useCallback(
    async (c: ChangeView) => {
      if (acting.current) return;
      acting.current = true;
      setBusy(true);
      newEpoch();
      try {
        const r = await revertChangeAction(c.id, c.fingerprint);
        newEpoch();
        if (!r.ok) {
          toast.error(r.message);
          await refresh();
          return;
        }
        setView(r.data.view);
        router.refresh();
        // Solo un Deshacer a la vez escucha el foco: el anterior deja de hacerlo.
        stopUndo.current();
        stopUndo.current = showUndo(r.data.message, () => void undo(r.data.undo));
      } catch {
        newEpoch();
        toast.error(NETWORK_ERROR);
      } finally {
        acting.current = false;
        setBusy(false);
      }
    },
    [newEpoch, refresh, router, undo],
  );

  const registerReview = useCallback(() => {
    reviews.current += 1;
    return () => {
      reviews.current -= 1;
      if (reviews.current === 0) setOutcome(outcomeAfterReviewClosed);
    };
  }, []);

  const clearOutcome = useCallback(() => setOutcome(null), []);
  const value = useMemo<Ctx>(() => ({ view, busy, outcome, clearOutcome, publish, revert, registerReview, reviewOpen, openReview, closeReview, reviewOpener }), [view, busy, outcome, clearOutcome, publish, revert, registerReview, reviewOpen, openReview, closeReview]);
  return <PublishContext.Provider value={value}>{children}</PublishContext.Provider>;
}
