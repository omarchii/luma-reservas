'use client';

import { Cake, Smartphone, User, WifiOff } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { AButton } from '@/components/alumna/button';
import { AButtonError } from '@/components/alumna/button-error';
import { AField, AFieldError, AInput, A_SELECT } from '@/components/alumna/field';
import { ANotice } from '@/components/alumna/notice';
import { APhoneField } from '@/components/alumna/phone-field';
import { ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
import { AStepHeader } from '@/components/alumna/step-header';
import { aInlineLink } from '@/components/alumna/text-link';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { cn } from '@/lib/utils';
import { saveProfileAction } from '../_acciones/perfil';
import type { StepScreenProps } from './entrar-flow';

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const digits = (v: string) => v.replace(/\D/g, '');

/**
 * Tus datos (renglón 4 de computadora, `datosPaso` con lada «bandera» e íconos en la etiqueta): nombre y apellido
 * lado a lado, celular con su país y la fecha de nacimiento en tres campos. Al continuar acepta Términos y Privacidad;
 * el servidor guarda cuándo y qué versión. No se puede cerrar: quien entró con un correo que no era sale con
 * «Usar otro correo» (no está dibujado; PENDIENTES-FABLE.md).
 */
export function ProfileStep({ step, account, onDone, onLeave }: StepScreenProps) {
  const [name, setName] = useState(account.name);
  const [lastName, setLastName] = useState(account.lastName);
  const [phone, setPhone] = useState('');
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field?: string; message: string; offline?: boolean } | null>(null);
  const errorOf = (field: string) => (error?.field === field ? error.message : undefined);

  async function save(e: FormEvent) {
    e.preventDefault();
    // Incompleta va vacía: el servidor contesta «Escribe tu fecha de nacimiento».
    const birthDate = day && month && year.length === 4 ? `${year}-${month}-${day.padStart(2, '0')}` : '';
    setBusy(true);
    setError(null);
    const result = await saveProfileAction({ name, lastName, phone, birthDate }).catch(() => ({ ok: false as const, message: ALUMNA_NETWORK_ERROR, field: undefined, offline: true }));
    if (!result.ok) {
      setBusy(false);
      setError({ field: result.field, message: result.message, offline: 'offline' in result });
      return;
    }
    // Sigue «cargando» hasta que se pinte el paso que sigue.
    await onDone();
  }

  const birthError = errorOf('birthDate');
  return (
    <>
      <ASheetHeader step={<AStepHeader n={step.n} of={step.of} name={step.name} />} title="¿Cómo te llamas?" />
      <form id="datos" onSubmit={save} noValidate className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <AField id="nombre" label="Nombre" icon={User} placeholder="Nombre" autoComplete="given-name" autoCapitalize="words" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} error={errorOf('name')} />
          <AField id="apellido" label="Apellido" placeholder="Apellido" autoComplete="family-name" autoCapitalize="words" maxLength={60} value={lastName} onChange={(e) => setLastName(e.target.value)} error={errorOf('lastName')} />
        </div>
        <APhoneField id="celular" label="Celular" icon={Smartphone} value={phone} onChange={setPhone} error={errorOf('phone')} />
        <fieldset className="flex min-w-0 flex-col gap-2">
          <legend className="mb-2 flex items-center gap-1.5 text-sm leading-[21px] font-medium text-ink">
            <Cake aria-hidden className="size-[15px] shrink-0" strokeWidth={1.6} />
            Fecha de nacimiento
          </legend>
          <div className="grid grid-cols-[minmax(0,90fr)_minmax(0,169fr)_minmax(0,112fr)] gap-2.5">
            <AInput aria-label="Día" inputMode="numeric" autoComplete="bday-day" placeholder="Día" maxLength={2} value={day} onChange={(e) => setDay(digits(e.target.value))} aria-invalid={birthError ? true : undefined} aria-describedby={birthError ? 'nacimiento-error' : undefined} className="px-4" />
            <select aria-label="Mes" autoComplete="bday-month" value={month} onChange={(e) => setMonth(e.target.value)} aria-invalid={birthError ? true : undefined} aria-describedby={birthError ? 'nacimiento-error' : undefined} className={cn(A_SELECT, !month && 'text-ink/50')}>
              <option value="">Mes</option>
              {MONTHS.map((m, i) => (
                <option key={m} value={String(i + 1).padStart(2, '0')}>
                  {m}
                </option>
              ))}
            </select>
            <AInput aria-label="Año" inputMode="numeric" autoComplete="bday-year" placeholder="Año" maxLength={4} value={year} onChange={(e) => setYear(digits(e.target.value))} aria-invalid={birthError ? true : undefined} aria-describedby={birthError ? 'nacimiento-error' : undefined} className="px-4" />
          </div>
          {birthError ? <AFieldError id="nacimiento-error">{birthError}</AFieldError> : null}
        </fieldset>
        {error && !error.field && !error.offline ? <ANotice tone="error">{error.message}</ANotice> : null}
        <div className="mt-3 flex flex-col gap-2">
          <AButton type="submit" block loading={busy} failed={error?.offline} aria-describedby={error?.offline ? 'continuar-falla' : undefined}>
            Continuar
          </AButton>
          {error?.offline ? (
            <AButtonError id="continuar-falla" icon={WifiOff}>
              {error.message}
            </AButtonError>
          ) : null}
        </div>
      </form>
      <ASheetFooter className="pt-0">
        <p className="text-sm leading-normal text-(--a-txt2)">
          Entraste con <b className="font-medium break-all text-ink">{account.email}</b>.{' '}
          <button type="button" onClick={onLeave} disabled={busy} className={aInlineLink}>
            Usar otro correo
          </button>
        </p>
      </ASheetFooter>
    </>
  );
}
