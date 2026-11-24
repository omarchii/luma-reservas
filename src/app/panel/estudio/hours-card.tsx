'use client';

import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { showUndo } from '@/components/kit/undo-toast';
import { Button } from '@/components/ui/button';
import { SAVED_FOR_PUBLISH } from '@/lib/messages';
import { dayNames, panelTime, readWeek, sameTurnos, type HourRow, type Semana } from '@/lib/settings/hours';
import { HoursDialog } from './hours-dialog';

type Props = {
  rows: HourRow[];
  canEdit: boolean;
  saving: boolean;
  save: (week: Semana, force?: boolean) => Promise<'ok' | 'conflict' | { message: string }>;
  load: () => Promise<HourRow[] | { message: string }>;
};

/** En Datos del estudio solo va el resumen; el horario se cambia en su ventana, que lo guarda de una vez. */
export function HoursCard({ rows, canEdit, saving, save, load }: Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Semana>([]);
  const [conflict, setConflict] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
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
      toast.success(SAVED_FOR_PUBLISH);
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
      {rows.length > 0 ? (
        <dl className="flex flex-col">
          {rows.map((r, i) => (
            <div key={i} className="flex flex-wrap justify-between gap-x-5 gap-y-0.5 border-t border-line py-2.5 first:border-t-0 first:pt-0">
              <dt className="font-medium">{r.dias}</dt>
              <dd className="text-muted-foreground tabular-nums">
                {r.turnos?.length ? (
                  r.turnos.map(([a, b]) => (
                    <span key={a} className="block">
                      {panelTime(a)} a {panelTime(b)}
                    </span>
                  ))
                ) : (
                  <span>{r.horas}</span>
                )}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-muted-foreground">Todavía no hay horario.</p>
      )}
      {canEdit && (
        <Button ref={trigger} type="button" variant="secondary" size="sm" className="self-start" onClick={() => show(stored.week)}>
          Cambiar horario
        </Button>
      )}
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
