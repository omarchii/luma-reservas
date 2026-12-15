'use client';

import { Lock } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { FieldMessage } from '@/components/kit/field-message';
import { PreguntaAlSalir } from '@/components/kit/guardar';
import { LIGA, RenglonDato } from '@/components/kit/renglon-dato';
import { Sheet } from '@/components/kit/sheet';
import { PasswordInput } from '@/components/password-input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';
import { GENERIC_ERROR, NETWORK_ERROR, SERVER_ERROR, TOO_MANY_ATTEMPTS } from '@/lib/messages';
import {
  CONTRASENA_DE_HOY_MAL,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MISSING_RULE,
  PASSWORD_RULE,
  PASSWORD_TOO_LONG,
  revisarCambioDeContrasena,
} from '@/lib/password-rules';
import { guardarConTeclas } from './teclas';
import { irAEntrarSinSesion } from '@/lib/panel/sin-sesion';

type Errors = { deHoy?: string; nueva?: string; otraVez?: string };

/**
 * Cuenta › Tus datos › Contraseña (bloque 5, `cuenta`): el renglón dice cuándo la cambió y «Cambiar» abre la hoja
 * «Cambiar tu contraseña» con los tres campos del dibujo (duda 20). Al guardar, esta sesión sigue y las de los demás
 * dispositivos se cierran (revokeOtherSessions).
 */
export function PasswordForm({ lastChanged }: { lastChanged: string | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [deHoy, setDeHoy] = useState('');
  const [nueva, setNueva] = useState('');
  const [otraVez, setOtraVez] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);
  const deHoyRef = useRef<HTMLInputElement>(null);
  const nuevaRef = useRef<HTMLInputElement>(null);
  const otraVezRef = useRef<HTMLInputElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const escrito = deHoy !== '' || nueva !== '' || otraVez !== '';

  function close() {
    setOpen(false);
    setDeHoy('');
    setNueva('');
    setOtraVez('');
    setErrors({});
  }

  function fail(e: Errors) {
    setErrors(e);
    (e.deHoy ? deHoyRef : e.nueva ? nuevaRef : otraVezRef).current?.focus();
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const found = revisarCambioDeContrasena({ deHoy, nueva, otraVez });
    if (Object.keys(found).length) return fail(found);
    setErrors({});
    setPending(true);
    try {
      const { error } = await authClient.changePassword({ currentPassword: deHoy, newPassword: nueva, revokeOtherSessions: true });
      if (error) {
        // La sesión se venció (Better Auth contesta 401): el botón sigue esperando hasta que sale Entrar (bloque 12).
        if (error.status === 401) await irAEntrarSinSesion();
        if (!error.status) toast.error(NETWORK_ERROR);
        else if (error.status === 429) toast.error(TOO_MANY_ATTEMPTS);
        else if (error.code === 'PASSWORD_TOO_SHORT') fail({ nueva: PASSWORD_MISSING_RULE });
        // Better Auth mide también la de hoy: si la nueva cabe (se revisó arriba), la larga es la de hoy, que no puede ser.
        else if (error.code === 'PASSWORD_TOO_LONG') fail(nueva.length > PASSWORD_MAX_LENGTH ? { nueva: PASSWORD_TOO_LONG } : { deHoy: CONTRASENA_DE_HOY_MAL });
        // Solo INVALID_PASSWORD es "esa no es"; otro 400 (p. ej. CREDENTIAL_ACCOUNT_NOT_FOUND) no es culpa de lo que escribió.
        else if (error.code === 'INVALID_PASSWORD') fail({ deHoy: CONTRASENA_DE_HOY_MAL });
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

  return (
    <>
      <RenglonDato
        icono={<Lock />}
        titulo="Contraseña"
        apoyo={lastChanged ? `La cambiaste el ${lastChanged}` : 'Aún no la has cambiado'}
        accion={
          <button ref={openRef} type="button" className={LIGA} aria-label="Cambiar contraseña" onClick={() => setOpen(true)}>
            Cambiar
          </button>
        }
      />
      {/* Con ✕ y sin «No, dejarla así»: cerrarla (✕, Esc, tocando afuera o bajándola) es lo que hacía; mientras guarda, sin ✕
          y no se cierra (D-69; crítica 1, 2026-12-15). */}
      <Sheet open={open} onOpenChange={(o) => (o ? setOpen(true) : !pending && close())} title="Cambiar tu contraseña" initialFocus={deHoyRef} finalFocus={openRef} sinSalida={!pending}>
        <form
          ref={formRef}
          onSubmit={onSubmit}
          onKeyDown={(e) => guardarConTeclas(e, () => formRef.current?.requestSubmit(), !pending)}
          noValidate
          aria-label="Cambiar contraseña"
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-2.5">
            <Campo id="p1" etiqueta="La de hoy" error={errors.deHoy}>
              <PasswordInput
                ref={deHoyRef}
                id="p1"
                showLabel="Mostrar la de hoy"
                name="current-password"
                autoComplete="current-password"
                value={deHoy}
                onChange={(e) => {
                  setDeHoy(e.target.value);
                  setErrors((x) => ({ ...x, deHoy: undefined }));
                }}
                aria-invalid={errors.deHoy ? true : undefined}
                aria-describedby={errors.deHoy ? 'm-p1' : undefined}
                required
              />
            </Campo>
            <Campo id="p2" etiqueta="La nueva" error={errors.nueva}>
              <PasswordInput
                ref={nuevaRef}
                id="p2"
                showLabel="Mostrar la nueva"
                name="new-password"
                autoComplete="new-password"
                placeholder={PASSWORD_RULE}
                // En celular la regla entera cabe junto a «Mostrar».
                className="placeholder:text-ellipsis max-lg:placeholder:text-[0.8125rem]"
                value={nueva}
                onChange={(e) => {
                  setNueva(e.target.value);
                  // Si la tercera ya decía que no coincide, puede que ahora sí: se revisa al guardar otra vez.
                  setErrors((x) => ({ ...x, nueva: undefined, otraVez: undefined }));
                }}
                aria-invalid={errors.nueva ? true : undefined}
                aria-describedby={errors.nueva ? 'm-p2' : undefined}
                required
              />
            </Campo>
            <Campo id="p3" etiqueta="La nueva, otra vez" error={errors.otraVez}>
              <PasswordInput
                ref={otraVezRef}
                id="p3"
                showLabel="Mostrar la nueva, otra vez"
                name="new-password-again"
                autoComplete="new-password"
                value={otraVez}
                onChange={(e) => {
                  setOtraVez(e.target.value);
                  setErrors((x) => ({ ...x, otraVez: undefined }));
                }}
                aria-invalid={errors.otraVez ? true : undefined}
                aria-describedby={errors.otraVez ? 'm-p3' : undefined}
                required
              />
            </Campo>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {/* Siempre prendido, como el dibujo: lo que falte lo dice cada campo al tocarlo. */}
            <Button type="submit" loading={pending}>
              Guardar contraseña
            </Button>
          </div>
          <PreguntaAlSalir cambios={open && escrito} form={formRef} />
        </form>
      </Sheet>
    </>
  );
}

/** Un campo de la hoja: etiqueta, el campo y, solo con error, su mensaje (`m-<id>`), que es lo único debajo (D-54). */
function Campo({ id, etiqueta, error, children }: { id: string; etiqueta: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{etiqueta}</Label>
      {children}
      <FieldMessage id={`m-${id}`}>{error}</FieldMessage>
    </div>
  );
}
