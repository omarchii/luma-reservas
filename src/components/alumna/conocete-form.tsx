'use client';

import { Cross, Heart, Smartphone } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { AConsent } from '@/components/alumna/consent';
import { AField, AFieldError, AInput, ALabel, A_AREA } from '@/components/alumna/field';
import { ANotice } from '@/components/alumna/notice';
import { OTRA_PESTANA } from '@/components/alumna/se-abre';
import { aInlineLink } from '@/components/alumna/text-link';
import { AYesNo } from '@/components/alumna/yes-no';
import type { Health } from '@/lib/alumna/health';
import { PRIVACY_URL } from '@/lib/alumna/legal';
import { displayPhone } from '@/lib/phone';
import { cn } from '@/lib/utils';

export type ConoceteData = { hasInjury: boolean | null; injury: string; pregnant: boolean | null; emergencyName: string; emergencyPhone: string; consent: boolean };

/**
 * Cómo salen «No / Sí» con lo guardado. Lo que no contestó sale sin marcar (no como «No»); la primera vez, todo sin
 * marcar. El 2f lo usa al abrir Tu salud.
 */
export function conoceteInicial(initial?: Pick<Health, 'hasInjury' | 'injury' | 'pregnant'> | null) {
  return { hasInjury: initial?.hasInjury ?? null, injury: initial?.hasInjury ? initial.injury : '', pregnant: initial?.pregnant ?? null };
}

type Props = {
  /** El id del formulario: el botón de guardar puede ir fuera (`form={formId}`). */
  formId: string;
  /** Lo que ya tenía guardado, para actualizarlo. La primera vez, nada. */
  initial?: Health | null;
  /** El error que devolvió el servidor. */
  error: { field?: string; message: string } | null;
  /** El texto del permiso, de los textos legales vigentes (lo lee la página en el servidor). */
  consentText: string;
  onSubmit: (data: ConoceteData) => void;
  /** Para cambiar el aire entre las preguntas: Tu salud lleva 18 px (`.f2-sf` del 2f); Conócete, los 16 de siempre. */
  className?: string;
  /**
   * Conócete de la primera vez va en dos páginas (`e-con-*` de la 4c, D-64: la hoja del celular no pasa de 85 %):
   * `salud`, las dos preguntas y el permiso, con su liga al Aviso de privacidad; `contacto`, nombre y celular lado a lado,
   * sin su letrero (el título de la hoja ya lo dice). Cada una revisa lo suyo antes de seguir. `todo` (Tu salud del 2f),
   * todo junto, como siempre.
   */
  parte?: 'todo' | 'salud' | 'contacto';
};

/** Conócete en dos páginas: lo que se revisa aquí mismo, antes de mandarlo (los textos de `e-con-*`). */
export const CONOCETE_PERMISO_FALTA = 'Marca la casilla para guardar lo de tu salud.';
export const CONOCETE_CELULAR_CORTO = 'A su celular le faltan números: son 10.';

/** Un celular de México sin lada al que le faltan números (con «+», el servidor revisa el de otro país). */
function celularCorto(v: string): boolean {
  const t = v.trim();
  if (!t || t.startsWith('+')) return false;
  const n = t.replace(/\D/g, '').length;
  return n > 0 && n < 10;
}

/**
 * Los campos de Conócete (renglón 7 de computadora, `conocete` en pantallas.js): lesión o molestia y embarazo con
 * «No / Sí» sin nada marcado y su ícono, el contacto de emergencia y la casilla del permiso. Lo escrito aquí nunca
 * se manda a la consola (ver src/lib/alumna/health.ts).
 */
export function ConoceteForm({ formId, initial, error, consentText, onSubmit, className, parte = 'todo' }: Props) {
  const start = conoceteInicial(initial);
  const [hasInjury, setHasInjury] = useState<boolean | null>(start.hasInjury);
  const [injury, setInjury] = useState(start.injury);
  const [pregnant, setPregnant] = useState<boolean | null>(start.pregnant);
  const [emergencyName, setEmergencyName] = useState(initial?.emergencyName ?? '');
  // El de México sin la lada, como se escribe en Mis datos (con «+52» no cabía a 390 px); el de otro país, con la suya. Al guardar,
  // el servidor lo vuelve a escribir completo («+52 998 310 2244»).
  const [emergencyPhone, setEmergencyPhone] = useState(initial?.emergencyPhone ? displayPhone(initial.emergencyPhone) : '');
  // El permiso empieza siempre sin marcar, también al actualizar: cada vez que guarda, lo confirma.
  const [consent, setConsent] = useState(false);
  const [missing, setMissing] = useState(false);
  // Lo que esta pantalla revisó antes de mandar (solo en las dos páginas de Conócete).
  const [local, setLocal] = useState<{ field: 'consent' | 'emergencyPhone'; message: string } | null>(null);
  const errorOf = (field: string) => (local?.field === field ? local.message : error?.field === field ? error.message : undefined);
  const salud = parte !== 'contacto';
  const contacto = parte !== 'salud';

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // En el alta (la página «Tu salud») lesión y embarazo se contestan siempre: sin «No» o «Sí» no sigue, y el foco va a
    // la pregunta que falta (de arriba abajo). Tu salud de la cuenta (`todo`) sigue aceptando «no contestó».
    if (parte === 'salud') {
      const falta = hasInjury === null ? 'lesion' : hasInjury && !injury.trim() ? null : pregnant === null ? 'embarazo' : null;
      if (falta) {
        setMissing(false);
        setLocal(null);
        e.currentTarget.querySelector<HTMLButtonElement>(`[aria-labelledby="${formId}-${falta}"] button`)?.focus();
        return;
      }
    }
    if (salud && hasInjury && !injury.trim()) {
      setMissing(true);
      setLocal(null);
      return;
    }
    setMissing(false);
    if (parte === 'salud' && !consent) return setLocal({ field: 'consent', message: CONOCETE_PERMISO_FALTA });
    if (parte === 'contacto' && celularCorto(emergencyPhone)) return setLocal({ field: 'emergencyPhone', message: CONOCETE_CELULAR_CORTO });
    setLocal(null);
    // La respuesta va tal cual (Sí, No o sin contestar); el cuál, solo con Sí.
    onSubmit({ hasInjury, injury: hasInjury ? injury : '', pregnant, emergencyName, emergencyPhone, consent });
  }

  const injuryError = missing ? 'Cuéntanos cuál, en pocas palabras.' : errorOf('injury');
  const general = error && !['injury', 'emergencyName', 'emergencyPhone', 'consent'].includes(error.field ?? '') ? error.message : null;
  const permiso = (
    <AConsent
      id={`${formId}-permiso`}
      checked={consent}
      onChange={(v) => {
        setConsent(v);
        if (local?.field === 'consent') setLocal(null);
      }}
      error={errorOf('consent')}
      label={parte === 'salud' ? consentText : undefined}
    >
      {consentText}
      {parte === 'salud' ? (
        <>
          {' '}
          <a href={PRIVACY_URL} target="_blank" rel="noreferrer" className={aInlineLink}>
            Aviso de privacidad
            {OTRA_PESTANA}
          </a>
        </>
      ) : null}
    </AConsent>
  );

  if (parte === 'contacto') {
    const celularError = errorOf('emergencyPhone');
    return (
      <form id={formId} onSubmit={submit} noValidate className={cn('flex flex-col gap-4', className)}>
        {/* `.ge-eme` de la 4c: los dos campos lado a lado (uno bajo el otro si no caben) y el error abajo, a lo ancho. */}
        <div className="flex flex-col gap-2">
          <div className="@container">
            <div className="grid grid-cols-1 gap-3 @min-[315px]:grid-cols-2">
              <AField id={`${formId}-contacto`} label="Su nombre" placeholder="Nombre" autoComplete="off" maxLength={80} value={emergencyName} onChange={(e) => setEmergencyName(e.target.value)} error={errorOf('emergencyName')} />
              <div className="flex min-w-0 flex-col gap-2">
                <ALabel htmlFor={`${formId}-contacto-celular`}>Su celular</ALabel>
                <AInput
                  id={`${formId}-contacto-celular`}
                  placeholder="998 000 0000"
                  type="tel"
                  inputMode="tel"
                  autoComplete="off"
                  maxLength={40}
                  value={emergencyPhone}
                  onChange={(e) => {
                    setEmergencyPhone(e.target.value);
                    if (local?.field === 'emergencyPhone') setLocal(null);
                  }}
                  aria-invalid={celularError ? true : undefined}
                  aria-describedby={celularError ? `${formId}-contacto-celular-error` : undefined}
                />
              </div>
            </div>
          </div>
          {celularError ? <AFieldError id={`${formId}-contacto-celular-error`}>{celularError}</AFieldError> : null}
        </div>
        {general ? <ANotice tone="error">{general}</ANotice> : null}
      </form>
    );
  }

  return (
    <form id={formId} onSubmit={submit} noValidate className={cn('flex flex-col gap-4', className)}>
      <div className="flex flex-col gap-3">
        <AYesNo id={`${formId}-lesion`} icon={Cross} question="¿Tienes alguna lesión o molestia?" value={hasInjury} onChange={setHasInjury} />
        {hasInjury ? (
          <div className="flex flex-col gap-2">
            <textarea
              aria-label="Cuéntanos cuál"
              rows={2}
              maxLength={500}
              placeholder="Por ejemplo: rodilla operada o dolor de espalda"
              value={injury}
              onChange={(e) => setInjury(e.target.value)}
              aria-invalid={injuryError ? true : undefined}
              aria-describedby={injuryError ? `${formId}-cual-error` : undefined}
              className={A_AREA}
            />
            {injuryError ? <AFieldError id={`${formId}-cual-error`}>{injuryError}</AFieldError> : null}
          </div>
        ) : null}
      </div>
      <AYesNo id={`${formId}-embarazo`} icon={Heart} question="¿Estás embarazada?" value={pregnant} onChange={setPregnant} />
      {contacto ? (
        <fieldset className="flex min-w-0 flex-col gap-3">
          <legend className="mb-3 flex items-center gap-2.5 text-[17px] leading-normal font-medium text-ink">
            <span aria-hidden className="grid size-5 shrink-0 place-items-center text-em">
              <Smartphone className="size-[17px]" strokeWidth={1.6} />
            </span>
            Tu contacto de emergencia
          </legend>
          {/* `.dos` de linea.css: dos columnas con 12 px. Cada campo deja 40 px de relleno, y «Laura Martínez» o «998 000 0000»
              piden unos 110 px de letra: con menos de 315 px para los dos (375 o menos de pantalla), uno debajo del otro (C8 cuenta-17). */}
          <div className="@container">
            <div className="grid grid-cols-1 gap-3 @min-[315px]:grid-cols-2">
              <AField id={`${formId}-contacto`} label="Su nombre" placeholder="Nombre" autoComplete="off" maxLength={80} value={emergencyName} onChange={(e) => setEmergencyName(e.target.value)} error={errorOf('emergencyName')} />
              <AField id={`${formId}-contacto-celular`} label="Su celular" placeholder="998 000 0000" type="tel" inputMode="tel" autoComplete="off" maxLength={40} value={emergencyPhone} onChange={(e) => setEmergencyPhone(e.target.value)} error={errorOf('emergencyPhone')} />
            </div>
          </div>
        </fieldset>
      ) : null}
      {permiso}
      {general ? <ANotice tone="error">{general}</ANotice> : null}
    </form>
  );
}
