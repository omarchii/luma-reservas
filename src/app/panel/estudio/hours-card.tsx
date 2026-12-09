'use client';

import { useState } from 'react';
import { showUndo } from '@/components/kit/undo-toast';
import { useListoPublicar } from '@/components/publish/use-listo-publicar';
import { dayNames, readWeek, sameTurnos, type HourRow, type Semana } from '@/lib/settings/hours';
import { HoursDialog } from './hours-dialog';

type Props = {
  rows: HourRow[];
  canEdit: boolean;
  saving: boolean;
  save: (week: Semana, force?: boolean) => Promise<'ok' | 'conflict' | { message: string }>;
  load: () => Promise<HourRow[] | { message: string }>;
  /** Lo que abre la ventana (el «Cambiar» de la tarjeta). Solo con `canEdit`. */
  children: (abrir: () => void) => React.ReactNode;
  /** El botón que la abre (lo pinta quien llama, con este ref): al cerrar la ventana el foco vuelve ahí. */
  trigger: React.RefObject<HTMLButtonElement | null>;
};

/** El horario de atención se cambia en su ventana, día por día, que lo guarda de una vez; lo que se ve lo pinta la tarjeta de Estudio. */
export function HoursEditor({ rows, canEdit, saving, save, load, children, trigger }: Props) {
  const listo = useListoPublicar();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Semana>([]);
  const [conflict, setConflict] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const stored = readWeek(rows);

  function show(week: Semana) {
    setDraft(week);
    setConflict(0);
    setError(null);
    setOpen(true);
  }

  /** Cerrar sin guardar: si había cambios, Deshacer vuelve a abrir la ventana con ellos. */
  function close() {
    setOpen(false);
    const kept = draft;
    if (kept.some((t, d) => !sameTurnos(t, stored.week[d]))) {
      showUndo(
        'Cerraste sin guardar el horario.',
        async () => {
          show(kept);
          return { ok: true, data: undefined };
        },
        'Aquí siguen tus cambios.',
      );
    }
  }

  async function submit(force = false) {
    setError(null);
    const r = await save(draft, force);
    if (r === 'ok') {
      setOpen(false);
      listo();
    } else if (r === 'conflict') setConflict((n) => n + 1);
    else setError(r.message);
  }

  async function reload() {
    const r = await load();
    if ('message' in r) {
      setError(r.message);
      return;
    }
    setDraft(readWeek(r).week);
    setConflict(0);
    setError(null);
  }

  return (
    <>
      {canEdit && children(() => show(stored.week))}
      <HoursDialog
        open={open}
        week={draft}
        onChange={setDraft}
        note={!stored.complete && rows.length > 0 ? `No pudimos leer todo el horario de antes. Revisa ${dayNames(stored.week.flatMap((t, d) => (t.length ? [] : [d])))} antes de guardar.` : null}
        saving={saving}
        error={error}
        conflict={conflict}
        onSave={() => void submit()}
        onForce={() => void submit(true)}
        onReload={() => void reload()}
        onClose={close}
        finalFocus={trigger}
      />
    </>
  );
}
