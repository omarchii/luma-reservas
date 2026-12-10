'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { FieldMessage } from '@/components/kit/field-message';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { describedBy } from '@/lib/aria-campo';
import { NETWORK_ERROR } from '@/lib/messages';
import { changeEmailAction } from '../actions';

/** Cambiar el correo con el que entra: se le manda un enlace al nuevo y, hasta que lo confirme, entra con el de siempre. */
export function EmailEditor({
  memberId,
  name,
  onSinMandar,
}: {
  memberId: string;
  name: string;
  /** Hay un correo escrito sin mandar: la ficha lo junta en su única pregunta al salir. */
  onSinMandar: (hay: boolean) => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [focus, setFocus] = useState(0); // cada error nuevo vuelve a llevar el foco al campo
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  const sinMandar = open && email.trim() !== '';
  useEffect(() => {
    if (!sinMandar) return;
    onSinMandar(true);
    return () => onSinMandar(false); // al mandarlo, al cancelar o si el campo se quita
  }, [sinMandar, onSinMandar]);
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open, focus]);

  function close() {
    setOpen(false);
    setEmail('');
    setError(undefined);
    setTimeout(() => opener.current?.focus(), 0);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (inFlight.current) return;
    if (!email.trim()) {
      setError('Escribe su correo nuevo.');
      setFocus((n) => n + 1);
      return;
    }
    inFlight.current = true;
    setSaving(true);
    setError(undefined);
    const sent = email.trim().toLowerCase();
    try {
      const r = await changeEmailAction(memberId, sent);
      if (r.ok) {
        toast.success(r.data === 'invitacion' ? `Listo. Le mandamos la invitación a ${sent}.` : `Listo. Le mandamos un enlace a ${sent} para que lo confirme.`);
        close();
        router.refresh();
      } else {
        setError(r.message);
        setFocus((n) => n + 1);
      }
    } catch {
      toast.error(NETWORK_ERROR);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  if (!open) {
    return (
      <Button ref={opener} variant="link" className="-mt-3 self-center" onClick={() => setOpen(true)}>
        Cambiar correo
      </Button>
    );
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-2">
      <Label htmlFor="new-email">Correo nuevo</Label>
      <p id="new-email-hint" className="-mt-1 text-base text-muted-foreground">
        Le llega un enlace para confirmarlo. Mientras, {name} entra como siempre.
      </p>
      <Input
        id="new-email"
        ref={input}
        type="email"
        inputMode="email"
        autoComplete="off"
        maxLength={254}
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
          if (error) setError(undefined);
        }}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy('new-email-hint', error && 'new-email-error')}
      />
      <FieldMessage id="new-email-error">{error}</FieldMessage>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="secondary" size="sm" loading={saving}>
          Mandar enlace
        </Button>
        <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={close}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
