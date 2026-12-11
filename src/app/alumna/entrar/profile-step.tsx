'use client';

import { ArrowLeft, Cake, Smartphone, User } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AButton } from '@/components/alumna/button';
import { ASinInternet } from '@/components/alumna/button-error';
import { AConsent } from '@/components/alumna/consent';
import { CountryList } from '@/components/alumna/country-list';
import { AField, AFieldError, AInput, A_SELECT } from '@/components/alumna/field';
import { ANotice } from '@/components/alumna/notice';
import { APhoneField } from '@/components/alumna/phone-field';
import { OTRA_PESTANA } from '@/components/alumna/se-abre';
import { ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
import { AStepHeader } from '@/components/alumna/step-header';
import { aInlineLink } from '@/components/alumna/text-link';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { PRIVACY_URL, TERMS_URL } from '@/lib/alumna/legal';
import { countryOptions, joinPhone, splitPhone, type CountryCode } from '@/lib/phone';
import { cn } from '@/lib/utils';
import { saveProfileAction } from '../_acciones/perfil';
import type { StepScreenProps } from './entrar-flow';

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const digits = (v: string) => v.replace(/\D/g, '');

/**
 * Tus datos (renglón 4 de computadora, `datosPaso` con lada «bandera» e íconos en la etiqueta): nombre y apellido
 * lado a lado, celular con su país y la fecha de nacimiento en tres campos. Arriba de «Continuar», la casilla con que acepta
 * Términos y Privacidad (D-62): nunca viene marcada y sin ella no se crea la cuenta. El servidor la exige y guarda cuándo y
 * la versión que se enseñó al cargar Entrar (`versionVista`, caso 6 de Fable de la 2b). Quien ya los aceptó no la ve.
 * No se puede cerrar: quien entró con un correo que no era sale con «Usar otro correo» (no está dibujado;
 * PENDIENTES-FABLE.md).
 */
export function ProfileStep({ step, account, termsVersion, onDone, onLeave }: StepScreenProps) {
  const [name, setName] = useState(account.name);
  const [lastName, setLastName] = useState(account.lastName);
  const [phone, setPhone] = useState('');
  const [prefer, setPrefer] = useState<CountryCode>('MX');
  // En celular la lada cambia la hoja a la lista de países; los datos se quedan montados (ocultos) para no perder nada.
  const [view, setView] = useState<'datos' | 'paises'>('datos');
  const seen = useRef<'datos' | 'paises'>('datos');
  const options = useMemo(() => (typeof window === 'undefined' ? [] : countryOptions()), []);
  const { country, national } = splitPhone(phone, prefer);

  // Al regresar, el foco vuelve a la lada (después del título que pone el encabezado al montarse).
  // Se espera dos cuadros: la hoja (Base UI) regresa el foco a la ventana cuando desaparece la opción que lo tenía,
  // y ese regreso llega después del efecto.
  useEffect(() => {
    const back = seen.current === 'paises' && view === 'datos';
    seen.current = view;
    if (!back) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => document.getElementById('celular-pais')?.focus());
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [view]);

  function pickCountry(next: CountryCode) {
    setPrefer(next);
    setPhone(joinPhone(next, national));
    setView('datos');
  }
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field?: string; message: string; offline?: boolean } | null>(null);
  const errorOf = (field: string) => (error?.field === field ? error.message : undefined);

  async function save(e: FormEvent) {
    e.preventDefault();
    // Incompleta va vacía: el servidor contesta «Escribe tu fecha de nacimiento».
    const birthDate = day && month && year.length === 4 ? `${year}-${month}-${day.padStart(2, '0')}` : '';
    setBusy(true);
    setError(null);
    const result = await saveProfileAction({ name, lastName, phone, birthDate, aceptaTerminos: terms, versionVista: termsVersion }).catch(() => ({ ok: false as const, message: ALUMNA_NETWORK_ERROR, field: undefined, offline: true }));
    if (!result.ok) {
      setBusy(false);
      setError({ field: result.field, message: result.message, offline: 'offline' in result });
      // El aviso va junto a la casilla: el foco también, para marcarla de una vez.
      if (result.field === 'aceptaTerminos') document.getElementById('terminos')?.focus();
      return;
    }
    // Sigue «cargando» hasta que se pinte el paso que sigue.
    await onDone();
  }

  const birthError = errorOf('birthDate');
  return (
    <>
      {view === 'paises' ? (
        <div
          className="flex flex-col gap-4"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              setView('datos');
            }
          }}
        >
          <ASheetHeader step={<AStepHeader n={step.n} of={step.of} name={step.name} />} title="¿De dónde es tu número?" />
          <button
            type="button"
            aria-label="Regresar a tus datos"
            onClick={() => setView('datos')}
            className="grid size-11 shrink-0 place-items-center self-start rounded-full border border-(--a-field) bg-(--a-card) text-ink outline-none transition-colors hover:border-ink focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none"
          >
            <ArrowLeft aria-hidden className="size-[18px]" strokeWidth={1.6} />
          </button>
          <CountryList options={options} selected={country} onPick={pickCountry} variant="hoja" />
        </div>
      ) : (
        <ASheetHeader step={<AStepHeader n={step.n} of={step.of} name={step.name} />} title="¿Cómo te llamas?" />
      )}
      <form id="datos" hidden={view === 'paises'} onSubmit={save} noValidate className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <AField id="nombre" label="Nombre" icon={User} placeholder="Nombre" autoComplete="given-name" autoCapitalize="words" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} error={errorOf('name')} />
          <AField id="apellido" label="Apellido" placeholder="Apellido" autoComplete="family-name" autoCapitalize="words" maxLength={60} value={lastName} onChange={(e) => setLastName(e.target.value)} error={errorOf('lastName')} />
        </div>
        <APhoneField id="celular" label="Celular" icon={Smartphone} value={phone} onChange={setPhone} country={prefer} onCountryChange={setPrefer} onOpenList={() => setView('paises')} error={errorOf('phone')} />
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
          {account.terminosAceptados ? null : (
            <AConsent
              id="terminos"
              short
              required
              label="Acepto los Términos y el Aviso de privacidad."
              checked={terms}
              onChange={(v) => {
                setTerms(v);
                if (error?.field === 'aceptaTerminos') setError(null);
              }}
              error={errorOf('aceptaTerminos')}
            >
              Acepto los{' '}
              <a href={TERMS_URL} target="_blank" rel="noreferrer" className={aInlineLink}>
                Términos
                {OTRA_PESTANA}
              </a>{' '}
              y el{' '}
              <a href={PRIVACY_URL} target="_blank" rel="noreferrer" className={aInlineLink}>
                Aviso de privacidad
                {OTRA_PESTANA}
              </a>
              .
            </AConsent>
          )}
          <AButton type="submit" block loading={busy} failed={error?.offline} aria-describedby={error?.offline ? 'continuar-falla' : undefined}>
            Continuar
          </AButton>
          {error?.offline ? (
            <ASinInternet id="continuar-falla" />
          ) : null}
        </div>
      </form>
      {/* A 8 px de «Continuar», como las piezas del pie del dibujo (a-nom): la hoja separa con 16. */}
      <ASheetFooter className={cn('-mt-2 pt-0', view === 'paises' && 'hidden')}>
        <p className="flex max-w-full flex-wrap items-baseline justify-center gap-x-2.5 text-sm leading-normal text-(--a-txt2)">
          <span className="max-w-full break-all">{account.email}</span>
          <button type="button" onClick={onLeave} disabled={busy} className={`${aInlineLink} whitespace-nowrap`}>
            Usar otro correo
          </button>
        </p>
      </ASheetFooter>
    </>
  );
}
