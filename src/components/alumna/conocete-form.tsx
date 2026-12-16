'use client';

import { Cross, Heart } from 'lucide-react';
import { useState, type ComponentProps, type FormEvent, type ReactNode } from 'react';
import { AConsent } from '@/components/alumna/consent';
import { AFieldError, A_AREA } from '@/components/alumna/field';
import { ANotice } from '@/components/alumna/notice';
import { OTRA_PESTANA } from '@/components/alumna/se-abre';
import { aInlineLink } from '@/components/alumna/text-link';
import { AYesNo } from '@/components/alumna/yes-no';
import type { Health } from '@/lib/alumna/health';
import { PRIVACY_URL } from '@/lib/alumna/legal';
import { cn } from '@/lib/utils';

export type ConoceteData = { hasInjury: boolean | null; injury: string; pregnant: boolean | null; consent: boolean };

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
   * Tu salud de la cuenta en celular y tableta: las preguntas van en la tarjeta blanca (estas clases) y la
   * casilla con su aviso, fuera, debajo de ella (usuario, 2026-12-12). Sin esto, todo seguido.
   */
  marcoClassName?: string;
  /** Lo que va arriba de todo, dentro de la tarjeta si la hay (la fecha del permiso de Tu salud). */
  arriba?: ReactNode;
  /** Tocó guardar y algo faltaba: ya salieron sus avisos (Tu salud baja hasta el primero si el pie lo tapa). */
  onFaltan?: () => void;
  /**
   * Conócete de la primera vez (`salud`): las dos preguntas y el permiso, con su liga al Aviso de privacidad. `todo`, Tu
   * salud de la cuenta: lo mismo, con el aviso de la casilla colgado de ella de 768 para arriba. El contacto de emergencia
   * vive en Mis datos (primera crítica, PC5).
   */
  parte?: 'todo' | 'salud';
  /**
   * Si solo falta la casilla, el foco pasa a ella sin que el navegador ruede nada: Tu salud decide si se mueve y cuánto
   * (bloque 14, F; antes el navegador llevaba la casilla al centro de la pantalla).
   */
  focoSinRodar?: boolean;
};

/** Conócete y Tu salud: lo que se revisa aquí mismo, antes de mandarlo (los textos de `e-con-*` y `h-con-*`). */
export const CONOCETE_PERMISO_FALTA = 'Marca la casilla para guardar lo de tu salud.';
/** Junto a la pregunta que no contestó (`h-con-*` de la 4c, «junto a cada pregunta»). */
export const CONOCETE_ELIGE = 'Elige No o Sí.';

/**
 * Los campos de Conócete (renglón 7 de computadora, `conocete` en pantallas.js): lesión o molestia y embarazo con
 * «No / Sí» sin nada marcado y su ícono, y la casilla del permiso. Lo escrito aquí nunca
 * se manda a la consola (ver src/lib/alumna/health.ts).
 */
export function ConoceteForm({ formId, initial, error, consentText, onSubmit, className, parte = 'todo', marcoClassName, arriba, onFaltan, focoSinRodar = false }: Props) {
  const start = conoceteInicial(initial);
  const [hasInjury, setHasInjury] = useState<boolean | null>(start.hasInjury);
  const [injury, setInjury] = useState(start.injury);
  const [pregnant, setPregnant] = useState<boolean | null>(start.pregnant);
  // El permiso empieza siempre sin marcar, también al actualizar: cada vez que guarda, lo confirma.
  const [consent, setConsent] = useState(false);
  const [missing, setMissing] = useState(false);
  // Las preguntas que no contestó al tocar guardar: cada aviso se va al contestar la suya (`h-con-*`).
  const [sinContestar, setSinContestar] = useState({ lesion: false, embarazo: false });
  // Lo que esta pantalla revisó antes de mandar: la casilla.
  const [local, setLocal] = useState<{ field: 'consent'; message: string } | null>(null);
  const errorOf = (field: string) => (local?.field === field ? local.message : error?.field === field ? error.message : undefined);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // Lesión y embarazo se contestan siempre, en el alta y en Tu salud (2026-12-11 y 2026-12-12), y la casilla también.
    // Todo lo que falta sale a la vez, cada aviso junto a lo suyo (`h-con-*` de la 4c), y el foco va a lo primero que falta.
    const faltan = { lesion: hasInjury === null, embarazo: pregnant === null };
    const cual = !!hasInjury && !injury.trim();
    const permiso = !consent;
    if (faltan.lesion || faltan.embarazo || cual || permiso) {
      setSinContestar(faltan);
      setMissing(cual);
      setLocal(permiso ? { field: 'consent', message: CONOCETE_PERMISO_FALTA } : null);
      const primera = faltan.lesion ? 'lesion' : cual ? null : faltan.embarazo ? 'embarazo' : null;
      if (primera) e.currentTarget.querySelector<HTMLButtonElement>(`[aria-labelledby="${formId}-${primera}"] button`)?.focus();
      else if (cual) e.currentTarget.querySelector<HTMLTextAreaElement>('textarea')?.focus();
      else e.currentTarget.querySelector<HTMLInputElement>(`#${formId}-permiso`)?.focus({ preventScroll: focoSinRodar });
      onFaltan?.();
      return;
    }
    setMissing(false);
    setLocal(null);
    // Las respuestas van tal cual; el cuál, solo con Sí.
    onSubmit({ hasInjury, injury: hasInjury ? injury : '', pregnant, consent });
  }

  const injuryError = missing ? 'Cuéntanos cuál, en pocas palabras.' : errorOf('injury');
  const general = error && !['injury', 'consent'].includes(error.field ?? '') ? error.message : null;
  const permiso = (
    <AConsent
      id={`${formId}-permiso`}
      checked={consent}
      onChange={(v) => {
        setConsent(v);
        if (local?.field === 'consent') setLocal(null);
      }}
      error={errorOf('consent')}
      // El aviso a 10 del renglón, en el alta y en Tu salud (`h-con-*`, `i-sal-*`); en Tu salud, de 768 para arriba, cuelga
      // de la casilla (`i-avc-*`).
      cerca
      cuelga={parte === 'todo'}
      label={consentText}
    >
      {consentText}{' '}
      {/* Nunca se parte: si no cabe junto al texto, baja entera (`i-cas-*`). */}
      <a href={PRIVACY_URL} target="_blank" rel="noreferrer" className={cn(aInlineLink, 'whitespace-nowrap')}>
        Aviso de privacidad
        {OTRA_PESTANA}
      </a>
    </AConsent>
  );

  const campos = (
    <>
      {arriba}
      <div className="flex flex-col gap-3">
        <Pregunta
          id={`${formId}-lesion`}
          icon={Cross}
          question="¿Tienes alguna lesión o molestia?"
          value={hasInjury}
          falta={sinContestar.lesion}
          onChange={(v) => {
            setHasInjury(v);
            setSinContestar((f) => ({ ...f, lesion: false }));
          }}
        />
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
      <Pregunta
        id={`${formId}-embarazo`}
        icon={Heart}
        question="¿Estás embarazada?"
        value={pregnant}
        falta={sinContestar.embarazo}
        onChange={(v) => {
          setPregnant(v);
          setSinContestar((f) => ({ ...f, embarazo: false }));
        }}
      />
    </>
  );

  return (
    <form id={formId} onSubmit={submit} noValidate className={cn('flex flex-col gap-4', className)}>
      {marcoClassName ? <div className={marcoClassName}>{campos}</div> : campos}
      {permiso}
      {general ? <ANotice tone="error">{general}</ANotice> : null}
    </form>
  );
}

/** Una pregunta de «No / Sí» y, si tocó guardar sin contestarla, «Elige No o Sí.» a 8 px de su renglón (`.pv-q.gh-falta`). */
function Pregunta({ falta, ...props }: ComponentProps<typeof AYesNo> & { falta: boolean }) {
  const errorId = `${props.id}-error`;
  return (
    <div className="flex flex-col gap-2">
      <AYesNo {...props} invalid={falta} errorId={errorId} />
      {falta ? <AFieldError id={errorId}>{CONOCETE_ELIGE}</AFieldError> : null}
    </div>
  );
}
