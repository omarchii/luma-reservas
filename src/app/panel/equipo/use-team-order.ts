'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { showUndo } from '@/components/kit/undo-toast';
import type { ActionResult } from '@/lib/action-result';
import { NETWORK_ERROR } from '@/lib/messages';
import { reorderTeamAction } from './actions';
import { siRedirige } from '@/lib/panel/sin-sesion';

export type TeamItem = { id: string; name: string; role: string; certification: string; visible: boolean; photoUrl: string | null };

const sameIds = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((id, i) => id === b[i]);
const idsOf = (items: readonly TeamItem[]) => items.map((i) => i.id);

/** Cómo se deslizan las filas al reordenar (parecido al resorte de --e-spring). */
export const SLIDE = { type: 'spring', stiffness: 238, damping: 24.5, mass: 1 } as const;

export type TeamOrder = ReturnType<typeof useTeamOrder>;

/**
 * El orden del equipo: lo que se ve, lo que se guarda y el deshacer.
 * Cada movimiento se ve al momento, se guarda en fila (nunca dos guardados a la vez) y ofrece Deshacer.
 */
export function useTeamOrder(initial: TeamItem[]) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [moves, setMoves] = useState(0); // sube solo al mover o regresar: las filas se animan solo entonces
  const [saving, setSaving] = useState(false);
  const [announce, setAnnounce] = useState('');
  const listRef = useRef<HTMLUListElement>(null); // para encontrar la fila que destella

  // Lo que manda el servidor (al guardar o al recargar) reemplaza la lista. Mientras se guarda se aparta
  // y se decide al terminar el último guardado (ver save).
  const [prevInitial, setPrevInitial] = useState(initial);
  const [skipped, setSkipped] = useState<TeamItem[] | null>(null);
  if (initial !== prevInitial) {
    setPrevInitial(initial);
    if (saving) setSkipped(initial);
    else {
      setItems(initial);
      setSkipped(null);
    }
  }

  const latest = useRef(items); // el orden en pantalla, para leerlo cuando le toque guardar
  const saved = useRef(idsOf(initial)); // el último orden que el servidor tiene
  const skippedRef = useRef(skipped);
  const chain = useRef<Promise<unknown>>(Promise.resolve()); // los guardados, uno detrás de otro
  const jobs = useRef(0);
  useEffect(() => {
    latest.current = items;
  }, [items]);
  useEffect(() => {
    skippedRef.current = skipped;
  }, [skipped]);
  // Solo cuando llega una lista nueva: al terminar de guardar, la de antes sigue aquí hasta que llega la nueva, y
  // tomarla como la guardada hacía que Deshacer creyera que no había nada que guardar.
  useEffect(() => {
    if (jobs.current === 0) saved.current = idsOf(initial);
  }, [initial]);

  function show(next: TeamItem[]) {
    latest.current = next;
    setItems(next);
    setMoves((m) => m + 1);
  }

  function fail(message: string, quiet: boolean) {
    if (!quiet) toast.error(message);
    setAnnounce(message);
    // Vuelve al último orden guardado y trae del servidor la lista de ahora (por si alguien más la cambió).
    const byId = new Map(latest.current.map((i) => [i.id, i]));
    show(
      saved.current.map((id) => byId.get(id)).filter((i): i is TeamItem => !!i),
    );
    router.refresh();
  }

  /** Terminó el último guardado: lo que llegó del servidor mientras tanto se usa si coincide con lo guardado. */
  function settle() {
    const s = skippedRef.current;
    skippedRef.current = null;
    setSkipped(null);
    setSaving(false);
    if (!s) return;
    if (sameIds(idsOf(s), saved.current)) {
      latest.current = s;
      setItems(s);
    } else router.refresh();
  }

  /**
   * Guarda el orden en pantalla. Si se mueve a alguien mientras otro guardado va en camino, este espera
   * su turno y manda el orden de ese momento: nunca van dos a la vez ni llega uno viejo después.
   * `quiet`: el error lo muestra quien llama (el aviso de deshacer).
   */
  function save(quiet = false): Promise<ActionResult<void>> {
    jobs.current += 1;
    setSaving(true);
    const run = chain.current
      .then(async (): Promise<ActionResult<void>> => {
        const ids = idsOf(latest.current);
        if (sameIds(ids, saved.current)) return { ok: true, data: undefined };
        try {
          const r = await reorderTeamAction(ids);
          if (!r.ok) {
            fail(r.message, quiet);
            return r;
          }
          saved.current = ids;
          return r;
        } catch (e) {
          await siRedirige(e);
          fail(NETWORK_ERROR, quiet);
          return { ok: false, message: NETWORK_ERROR };
        }
      })
      .finally(() => {
        jobs.current -= 1;
        if (jobs.current === 0) settle();
      });
    chain.current = run;
    return run;
  }

  /** Deja el orden como estaba antes de un movimiento (aunque después haya habido otros). */
  function restore(ids: string[]): Promise<ActionResult<void>> {
    const byId = new Map(latest.current.map((i) => [i.id, i]));
    const back = ids.map((id) => byId.get(id)).filter((i): i is TeamItem => !!i);
    if (back.length !== latest.current.length) {
      router.refresh();
      return Promise.resolve({ ok: false, message: 'La lista cambió mientras tanto. Acomódala otra vez con las flechas.' });
    }
    show(back);
    setAnnounce('Regresaste el orden a como estaba.');
    return save(true);
  }

  /** Mueve y guarda. Las filas se deslizan solas (Motion, `layout`); al arrastrar la lista ya se animó. */
  function move(next: TeamItem[], moved: TeamItem) {
    const before = idsOf(latest.current);
    show(next);
    void save();
    const place = next.findIndex((i) => i.id === moved.id) + 1;
    // El aviso dice el lugar nuevo (y el lector lo anuncia): no se repite en la región de estado.
    // A propósito, Deshacer sigue guardando aunque ya se haya salido de Equipo: el aviso vive en el
    // panel entero y la dueña espera que el orden quede como estaba.
    showUndo(`Moviste a ${moved.name} al lugar ${place}.`, () => restore(before));
    // El renglón que se movió destella un momento.
    requestAnimationFrame(() => {
      const row = listRef.current?.querySelector<HTMLElement>(`[data-k="${CSS.escape(moved.id)}"]`);
      if (!row) return;
      row.classList.remove('flash');
      void row.offsetWidth;
      row.classList.add('flash');
    });
  }

  return { items, announce, move, listRef, moves };
}
