'use client';

import { Cross, Heart, Smartphone } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { AConsent } from '@/components/alumna/consent';
import { AField, AFieldError, A_AREA } from '@/components/alumna/field';
import { ANotice } from '@/components/alumna/notice';
import { AYesNo } from '@/components/alumna/yes-no';
import type { Health } from '@/lib/alumna/health';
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
};

/**
 * Los campos de Conócete (renglón 7 de computadora, `conocete` en pantallas.js): lesión o molestia y embarazo con
 * «No / Sí» sin nada marcado y su ícono, el contacto de emergencia y la casilla del permiso. Lo escrito aquí nunca
 * se manda a la consola (ver src/lib/alumna/health.ts).
 */
export function ConoceteForm({ formId, initial, error, consentText, onSubmit, className }: Props) {
  const start = conoceteInicial(initial);
  const [hasInjury, setHasInjury] = useState<boolean | null>(start.hasInjury);
  const [injury, setInjury] = useState(start.injury);
  const [pregnant, setPregnant] = useState<boolean | null>(start.pregnant);
  const [emergencyName, setEmergencyName] = useState(initial?.emergencyName ?? '');
  // Como en Mis datos: el de México sin la lada (con «+52» no cabía a 390 px); el de otro país, con la suya. Al guardar,
  // el servidor lo vuelve a escribir completo («+52 998 310 2244»).
  const [emergencyPhone, setEmergencyPhone] = useState(initial?.emergencyPhone ? displayPhone(initial.emergencyPhone) : '');
  // El permiso empieza siempre sin marcar, también al actualizar: cada vez que guarda, lo confirma.
  const [consent, setConsent] = useState(false);
  const [missing, setMissing] = useState(false);
  const errorOf = (field: string) => (error?.field === field ? error.message : undefined);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (hasInjury && !injury.trim()) {
      setMissing(true);
      return;
    }
    setMissing(false);
    // La respuesta va tal cual (Sí, No o sin contestar); el cuál, solo con Sí.
    onSubmit({ hasInjury, injury: hasInjury ? injury : '', pregnant, emergencyName, emergencyPhone, consent });
  }

  const injuryError = missing ? 'Cuéntanos cuál, en pocas palabras.' : errorOf('injury');
  const general = error && !['injury', 'emergencyName', 'emergencyPhone', 'consent'].includes(error.field ?? '') ? error.message : null;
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
      <fieldset className="flex min-w-0 flex-col gap-3">
        <legend className="mb-3 flex items-center gap-2.5 text-[17px] leading-normal font-medium text-ink">
          <span aria-hidden className="grid size-5 shrink-0 place-items-center text-em">
            <Smartphone className="size-[17px]" strokeWidth={1.6} />
          </span>
          ¿A quién le avisamos en una emergencia?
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
      <AConsent id={`${formId}-permiso`} checked={consent} onChange={setConsent} error={errorOf('consent')}>
        {consentText}
      </AConsent>
      {general ? <ANotice tone="error">{general}</ANotice> : null}
    </form>
  );
}
