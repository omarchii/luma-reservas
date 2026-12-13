'use client';

import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { publishAction, revertChangeAction, undoRevertAction } from '@/app/panel/publicar/actions';
import { DESKTOP_MQ, isDesktop } from '@/lib/breakpoints';
import { NETWORK_ERROR } from '@/lib/messages';
import { showUndo } from '@/components/kit/undo-toast';
import { PUBLISH_DONE, PUBLISH_FAILED } from '@/lib/publish/messages';
import { pagePath } from '@/lib/publish/page-path';
import type { UndoPayload } from '@/lib/publish/revert';
import type { ChangeView, PublishView } from '@/lib/publish/view-types';
import { createEpoch, followStep, outcomeAfterReviewClosed, type Outcome, type Watching } from './follow';
import { siRedirige } from '@/lib/panel/sin-sesion';

export type { Outcome } from './follow';

const EVERY_FEW_SECONDS = 5_000;
const UNDONE = 'Listo, quedó como lo tenías.';

type Ctx = {
  view: PublishView;
  /** Se está publicando o regresando un cambio: nada más se puede tocar. */
  busy: boolean;
  /** Se acaba de pedir publicar y el servidor todavía no responde (no cuenta regresar un cambio). */
  publishing: boolean;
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
    const wide = window.matchMedia(DESKTOP_MQ);
    const onChange = () => {
      if (!wide.matches) closeReview();
    };
    wide.addEventListener('change', onChange);
    return () => wide.removeEventListener('change', onChange);
  }, [closeReview]);
  const [doing, setDoing] = useState<'publicar' | 'regresar' | null>(null);
  const busy = doing !== null;
  const publishing = doing === 'publicar';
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
    setDoing('publicar');
    setOutcome(null);
    const items = latest.current.changes.map((c) => c.summary);
    const path = pagePath(latest.current.changes.map((c) => c.target));
    newEpoch();
    try {
      const r = await publishAction();
      newEpoch();
      if (r.ok) {
        watching.current = r.data.running ? { numero: r.data.running.numero, items, path } : null;
        setView(r.data);
      } else if (r.message === PUBLISH_FAILED) {
        report({ type: 'fail' });
        await refresh();
      } else {
        toast.error(r.message);
        await refresh();
      }
    } catch (e) {
      await siRedirige(e);
      newEpoch();
      toast.error(NETWORK_ERROR);
    } finally {
      acting.current = false;
      setDoing(null);
    }
  }, [newEpoch, refresh, report]);
  useEffect(() => {
    publishRef.current = publish;
  }, [publish]);

  /** El Deshacer del aviso (kit showUndo): vuelve a poner el cambio y trae la vista nueva. El aviso dice cómo terminó. */
  const undo = useCallback(
    async (payload: UndoPayload) => {
      newEpoch();
      try {
        const r = await undoRevertAction(payload);
        newEpoch();
        if (r.ok) {
          setView(r.data);
          router.refresh();
        } else {
          await refresh();
        }
        return r;
      } catch (e) {
        await siRedirige(e);
        newEpoch();
        return { ok: false as const, message: NETWORK_ERROR };
      }
    },
    [newEpoch, refresh, router],
  );

  const revert = useCallback(
    async (c: ChangeView) => {
      if (acting.current) return;
      acting.current = true;
      setDoing('regresar');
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
        showUndo(r.data.message, () => undo(r.data.undo), UNDONE);
      } catch (e) {
        await siRedirige(e);
        newEpoch();
        toast.error(NETWORK_ERROR);
      } finally {
        acting.current = false;
        setDoing(null);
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
  const value = useMemo<Ctx>(() => ({ view, busy, publishing, outcome, clearOutcome, publish, revert, registerReview, reviewOpen, openReview, closeReview, reviewOpener }), [view, busy, publishing, outcome, clearOutcome, publish, revert, registerReview, reviewOpen, openReview, closeReview]);
  return <PublishContext.Provider value={value}>{children}</PublishContext.Provider>;
}
