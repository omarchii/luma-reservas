'use client';

import { Smartphone, User } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { AButton } from '@/components/alumna/button';
import { ASinInternet } from '@/components/alumna/button-error';
import { AConsent } from '@/components/alumna/consent';
import { CampoFecha, type ErroresFecha } from '@/components/alumna/campo-fecha';
import { AField } from '@/components/alumna/field';
import { ANotice } from '@/components/alumna/notice';
import { APhoneField } from '@/components/alumna/phone-field';
import { OTRA_PESTANA } from '@/components/alumna/se-abre';
import { ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
import { AStepHeader } from '@/components/alumna/step-header';
import { aInlineLink } from '@/components/alumna/text-link';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { FECHA_VACIA, avisoDeFecha, fechaIso, type PartesFecha } from '@/lib/alumna/fecha-nacimiento';
import { PRIVACY_URL, TERMS_URL } from '@/lib/alumna/legal';
import { studioDate } from '@/lib/booking/time';
import { type CountryCode } from '@/lib/phone';
import { saveProfileAction } from '../_acciones/perfil';
import type { StepScreenProps } from './entrar-flow';

/**
 * Tus datos (renglón 4 de computadora, `datosPaso` con lada «bandera» e íconos en la etiqueta): nombre y apellido
 * lado a lado, celular con su país y la fecha de nacimiento en tres campos, con el mes que se escribe o se escoge
 * (`CampoFecha`, primera crítica, PC1). Arriba de «Continuar», la casilla con que acepta Términos y Privacidad (D-62):
 * nunca viene marcada y sin ella no se crea la cuenta. El servidor la exige y guarda cuándo y la versión que se enseñó al
 * cargar Entrar (`versionVista`, caso 6 de Fable de la 2b). Quien ya los aceptó no la ve.
 * No se puede cerrar: quien entró con un correo que no era sale con «Usar otro correo» (no está dibujado;
 * PENDIENTES-FABLE.md).
 */
export function ProfileStep({ step, account, termsVersion, onDone, onLeave }: StepScreenProps) {
  const [name, setName] = useState(account.name);
  const [lastName, setLastName] = useState(account.lastName);
  const [phone, setPhone] = useState('');
  const [prefer, setPrefer] = useState<CountryCode>('MX');
  const [fecha, setFecha] = useState<PartesFecha>(FECHA_VACIA);
  // Hoy en Cancún: el año no pasa de aquí. Solo lo usan los campos al teclear (no se pinta).
  const [hoy] = useState(() => studioDate(new Date()));
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field?: string; message: string; offline?: boolean } | null>(null);
  const errorOf = (field: string) => (error?.field === field ? error.message : undefined);

  async function save(e: FormEvent) {
    e.preventDefault();
    // El día que no cabe en el mes o la fecha que todavía no llega ya se dicen junto a la fecha: no se manda.
    const aviso = avisoDeFecha(fecha, hoy);
    if (aviso) return document.getElementById(`nacimiento-${aviso.campo}`)?.focus();
    // Incompleta va vacía: el servidor contesta «Escribe tu fecha de nacimiento.» (la T14 lo revisa aquí antes).
    const birthDate = fechaIso(fecha);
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

  return (
    <>
      <ASheetHeader step={<AStepHeader n={step.n} of={step.of} name={step.name} />} title="¿Cómo te llamas?" />
      <form id="datos" onSubmit={save} noValidate className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <AField id="nombre" label="Nombre" icon={User} placeholder="Nombre" autoComplete="given-name" autoCapitalize="words" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} error={errorOf('name')} />
          <AField id="apellido" label="Apellido" placeholder="Apellido" autoComplete="family-name" autoCapitalize="words" maxLength={60} value={lastName} onChange={(e) => setLastName(e.target.value)} error={errorOf('lastName')} />
        </div>
        <APhoneField id="celular" label="Celular" icon={Smartphone} value={phone} onChange={setPhone} country={prefer} onCountryChange={setPrefer} error={errorOf('phone')} />
        <CampoFecha
          id="nacimiento"
          icono
          hoy={hoy}
          value={fecha}
          onChange={(cambia) => {
            setFecha(cambia);
            if (error?.field === 'birthDate') setError(null);
          }}
          // Lo que contestó el servidor marca los tres (no dice cuál parte).
          errores={error?.field === 'birthDate' ? ({ partes: ['dia', 'mes', 'anio'], texto: error.message } satisfies ErroresFecha) : null}
        />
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
      <ASheetFooter className="-mt-2 pt-0">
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
