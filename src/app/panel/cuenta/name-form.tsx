'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { LimitedField } from '@/components/limited-field';
import { Button } from '@/components/ui/button';
import { NETWORK_ERROR } from '@/lib/messages';
import { setMyNameAction } from './actions';

/** Mi cuenta › Tus datos › Nombre. Cambia el nombre de la cuenta; la ficha del equipo sigue igual. */
export function NameForm({ initial }: { initial: string }) {
  const [name, setName] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [error, setError] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const changed = name.trim() !== saved.trim() && name.trim() !== '';

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending || !changed) return;
    setPending(true);
    setError(undefined);
    try {
      const r = await setMyNameAction(name);
      if (r.ok) {
        setSaved(r.data);
        setName(r.data);
        toast.success(`Listo, tu nombre quedó como ${r.data}.`);
      } else {
        setError(r.message);
      }
    } catch {
      toast.error(NETWORK_ERROR);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
      <LimitedField
        id="c-n"
        label="Nombre"
        value={name}
        onChange={(v) => {
          setName(v);
          setError(undefined);
        }}
        quiet
        max={60}
        overMessage="Tu nombre puede tener hasta 60 letras."
        error={error}
        busy={pending}
        required
      />
      <Button type="submit" size="sm" loading={pending} disabled={!changed} className="self-start">
        Guardar nombre
      </Button>
    </form>
  );
}
