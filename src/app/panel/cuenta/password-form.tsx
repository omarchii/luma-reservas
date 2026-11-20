'use client';

import { Lock } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { FieldMessage } from '@/components/kit/field-message';
import { PasswordInput } from '@/components/password-input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';
import { GENERIC_ERROR, NETWORK_ERROR, SERVER_ERROR, TOO_MANY_ATTEMPTS } from '@/lib/messages';
import { PASSWORD_MAX_LENGTH, PASSWORD_MISSING_RULE, PASSWORD_RULE, PASSWORD_TOO_LONG, passwordRules } from '@/lib/password-rules';

const MISSING_CURRENT = 'Escribe tu contraseña de ahora.';
const WRONG_CURRENT = 'Esa no es tu contraseña de ahora.';

type Errors = { current?: string; next?: string };

/**
 * Mi cuenta › Contraseña (diseño 12, "Mi cuenta"). Cerrada dice cuándo la cambió; abierta pide la de ahora y la
 * nueva. Al guardar, esta sesión sigue y las de los demás dispositivos se cierran (revokeOtherSessions).
 */
export function PasswordForm({ lastChanged }: { lastChanged: string | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);
  const currentRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef<HTMLInputElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  // Al abrir, el foco va a la contraseña de ahora; al cerrar, regresa al botón que la abrió.
  useEffect(() => {
    if (open) currentRef.current?.focus();
    else if (wasOpen.current) openRef.current?.focus();
    wasOpen.current = open;
  }, [open]);

  function close() {
    setOpen(false);
    setCurrent('');
    setNext('');
    setErrors({});
  }

  function fail(e: Errors) {
    setErrors(e);
    (e.current ? currentRef : nextRef).current?.focus();
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const found: Errors = {};
    if (!current) found.current = MISSING_CURRENT;
    if (!passwordRules(next).ok) found.next = PASSWORD_MISSING_RULE;
    else if (next.length > PASSWORD_MAX_LENGTH) found.next = PASSWORD_TOO_LONG;
    if (found.current || found.next) return fail(found);
    setErrors({});
    setPending(true);
    try {
      const { error } = await authClient.changePassword({ currentPassword: current, newPassword: next, revokeOtherSessions: true });
      if (error) {
        if (!error.status) toast.error(NETWORK_ERROR);
        else if (error.status === 429) toast.error(TOO_MANY_ATTEMPTS);
        else if (error.code === 'PASSWORD_TOO_SHORT') fail({ next: PASSWORD_MISSING_RULE });
        // Better Auth mide también la de ahora: si la nueva cabe (se revisó arriba), la larga es la de ahora, que no puede ser.
        else if (error.code === 'PASSWORD_TOO_LONG') fail(next.length > PASSWORD_MAX_LENGTH ? { next: PASSWORD_TOO_LONG } : { current: WRONG_CURRENT });
        // Solo INVALID_PASSWORD es "esa no es"; otro 400 (p. ej. CREDENTIAL_ACCOUNT_NOT_FOUND) no es culpa de lo que escribió.
        else if (error.code === 'INVALID_PASSWORD') fail({ current: WRONG_CURRENT });
        else toast.error(error.status >= 500 ? SERVER_ERROR : GENERIC_ERROR);
        return;
      }
      close();
      toast.success('Listo. Cambiaste tu contraseña y cerramos tu sesión en los demás dispositivos.');
      router.refresh(); // la fecha nueva
    } catch {
      toast.error(NETWORK_ERROR);
    } finally {
      setPending(false);
    }
  }

  if (!open) {
    return (
      <div className="flex flex-col gap-3.5">
        <p className="text-muted-foreground">
          {lastChanged ? `La cambiaste por última vez el ${lastChanged}.` : 'Aún no la has cambiado desde que entraste por primera vez.'}
        </p>
        <Button ref={openRef} variant="tint" onClick={() => setOpen(true)} className="self-start">
          <Lock aria-hidden className="size-4" />
          Cambiar contraseña
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate aria-label="Cambiar contraseña" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="p1">Contraseña de ahora</Label>
        <PasswordInput
          ref={currentRef}
          id="p1"
          showLabel="Mostrar la contraseña de ahora"
          name="current-password"
          autoComplete="current-password"
          value={current}
          onChange={(e) => {
            setCurrent(e.target.value);
            setErrors((x) => ({ ...x, current: undefined }));
          }}
          aria-invalid={errors.current ? true : undefined}
          aria-describedby={errors.current ? 'm-p1' : undefined}
          required
        />
        <FieldMessage id="m-p1">{errors.current}</FieldMessage>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="p2">Contraseña nueva</Label>
        <PasswordInput
          ref={nextRef}
          id="p2"
          showLabel="Mostrar la contraseña nueva"
          name="new-password"
          autoComplete="new-password"
          value={next}
          onChange={(e) => {
            setNext(e.target.value);
            setErrors((x) => ({ ...x, next: undefined }));
          }}
          aria-invalid={errors.next ? true : undefined}
          aria-describedby={errors.next ? 'm-p2 h-p2' : 'h-p2'}
          required
        />
        <FieldMessage id="m-p2">{errors.next}</FieldMessage>
        <p id="h-p2" className="text-base text-muted-foreground">
          {PASSWORD_RULE}.
        </p>
      </div>
      <div className="flex flex-wrap gap-2.5">
        <Button type="submit" loading={pending}>
          Guardar contraseña
        </Button>
        <Button type="button" variant="outline" onClick={close} disabled={pending}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
