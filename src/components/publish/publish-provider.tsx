'use client';

import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { publishAction, revertChangeAction, undoRevertAction } from '@/app/panel/publicar/actions';
import { NETWORK_ERROR } from '@/lib/messages';
import { PUBLISH_DONE, PUBLISH_FAILED } from '@/lib/publish/messages';
import type { UndoPayload } from '@/lib/publish/revert';
import type { ChangeView, PublishView } from '@/lib/publish/view-types';

const EVERY_FEW_SECONDS = 5_000;

/** Cómo terminó la publicación que se siguió desde esta pestaña. */
export type Outcome = { type: 'ok'; when: string; items: string[] } | { type: 'fail' } | null;

type Ctx = {
  view: PublishView;
  busy: boolean;
  outcome: Outcome;
  clearOutcome: () => void;
  publish: () => Promise<void>;
  revert: (c: ChangeView) => Promise<void>;
  /** La pantalla de revisión avisa que está a la vista: entonces el resultado se muestra ahí y no en un aviso. */
  registerReview: () => () => void;
};

const PublishContext = createContext<Ctx | null>(null);

export function usePublish() {
  const ctx = useContext(PublishContext);
  if (!ctx) throw new Error('usePublish se usa dentro de PublishProvider');
  return ctx;
}

const isDesktop = () => window.matchMedia('(min-width: 768px)').matches;

/**
 * Único dueño del estado de la publicación en el navegador (como useUnreadCount con los avisos).
 * Consulta /api/publicacion al cambiar de página, al volver a la pestaña y, mientras se publica, cada 5 s.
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
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const reviews = useRef(0);
  // La publicación que se sigue y lo que se publicó, para la pantalla de "¡Listo!".
  const watching = useRef<{ numero: number; items: string[] } | null>(null);
  const latest = useRef(view);
  const publishRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    latest.current = view;
    // Una publicación que empezó en otra pestaña u otra persona también se sigue.
    if (view.running && !watching.current) watching.current = { numero: view.running.numero, items: view.changes.map((c) => c.summary) };
  }, [view]);

  const apply = useCallback(
    (next: PublishView) => {
      const w = watching.current;
      if (w && next.running?.numero !== w.numero) {
        watching.current = null;
        const ok = next.lastDone?.numero === w.numero;
        const result: Outcome = ok ? { type: 'ok', when: next.lastDone!.when, items: w.items } : { type: 'fail' };
        if (reviews.current > 0) setOutcome(result);
        else if (ok) toast.success(`${PUBLISH_DONE}.`);
        else if (isDesktop()) toast.error(PUBLISH_FAILED, { action: { label: 'Reintentar', onClick: () => void publishRef.current() } });
        else setOutcome(result);
        router.refresh();
      }
      setView(next);
    },
    [router],
  );

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/publicacion', { cache: 'no-store' });
      if (res.ok) apply((await res.json()) as PublishView);
    } catch {
      // Sin internet: se vuelve a intentar en la siguiente vuelta.
    }
  }, [apply]);

  useEffect(() => {
    void refresh();
  }, [pathname, refresh]);

  const runningNumero = view.running?.numero;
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
    setBusy(true);
    setOutcome(null);
    const items = latest.current.changes.map((c) => c.summary);
    try {
      const r = await publishAction();
      if (r.ok) {
        watching.current = r.data.running ? { numero: r.data.running.numero, items } : null;
        setView(r.data);
      } else if (r.message === PUBLISH_FAILED) {
        setOutcome({ type: 'fail' });
        await refresh();
      } else {
        toast.error(r.message);
        await refresh();
      }
    } catch {
      toast.error(NETWORK_ERROR);
    } finally {
      setBusy(false);
    }
  }, [refresh]);
  useEffect(() => {
    publishRef.current = publish;
  }, [publish]);

  const undo = useCallback(
    async (payload: UndoPayload) => {
      try {
        const r = await undoRevertAction(payload);
        if (r.ok) {
          setView(r.data);
          router.refresh();
          toast.success('Listo, quedó como lo tenías.');
        } else {
          toast.error(r.message);
          await refresh();
        }
      } catch {
        toast.error(NETWORK_ERROR);
      }
    },
    [refresh, router],
  );

  const revert = useCallback(
    async (c: ChangeView) => {
      setBusy(true);
      try {
        const r = await revertChangeAction(c.id, c.fingerprint);
        if (!r.ok) {
          toast.error(r.message);
          await refresh();
          return;
        }
        setView(r.data.view);
        router.refresh();
        toast(r.data.message, { duration: 8000, action: { label: 'Deshacer', onClick: () => void undo(r.data.undo) } });
      } catch {
        toast.error(NETWORK_ERROR);
      } finally {
        setBusy(false);
      }
    },
    [refresh, router, undo],
  );

  const registerReview = useCallback(() => {
    reviews.current += 1;
    return () => {
      reviews.current -= 1;
    };
  }, []);

  const clearOutcome = useCallback(() => setOutcome(null), []);
  const value = useMemo<Ctx>(() => ({ view, busy, outcome, clearOutcome, publish, revert, registerReview }), [view, busy, outcome, clearOutcome, publish, revert, registerReview]);
  return <PublishContext.Provider value={value}>{children}</PublishContext.Provider>;
}
