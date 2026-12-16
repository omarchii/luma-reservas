'use client';

import { useState } from 'react';
import { AButton } from '@/components/alumna/button';
import { ASinInternet } from '@/components/alumna/button-error';
import { ConoceteForm, type ConoceteData } from '@/components/alumna/conocete-form';
import { ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
import { AStepHeader } from '@/components/alumna/step-header';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { saveHealthAction } from '../_acciones/salud';
import type { StepScreenProps } from './entrar-flow';

/**
 * Conócete, el último paso de la primera vez, en una sola página (primera crítica de la alumna, PC5; `l-con`): «Paso 2 de 2 ·
 * Tu salud», las dos preguntas y el permiso. El contacto de emergencia ya no se pide aquí: vive en Mis datos. Viene de pagar
 * (cuando exista el pago), así que no lleva «Atrás» ni ✕. Lo de salud no se salta (decidido por el usuario el 2026-12-11):
 * el botón guarda y termina; si llegó tocando una clase, la lleva a elegir su lugar.
 */
export function ConoceteStep({ step, next, consentText, onDone }: StepScreenProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);
  const [offline, setOffline] = useState(false);

  async function save(data: ConoceteData) {
    setBusy(true);
    setError(null);
    setOffline(false);
    const result = await saveHealthAction(data).catch(() => ({ ok: false as const, message: ALUMNA_NETWORK_ERROR, field: undefined, offline: true }));
    if (!result.ok) {
      setBusy(false);
      if ('offline' in result) setOffline(true);
      else setError({ field: result.field, message: result.message });
      return;
    }
    // Sigue «cargando» hasta que se pinte lo que sigue.
    await onDone();
  }

  return (
    <>
      <ASheetHeader step={<AStepHeader n={step.n} of={step.of} name={step.pages[0] ?? step.name} />} title="Cuéntale a tu coach cómo llegas." />
      <ConoceteForm formId="conocete" parte="salud" consentText={consentText} error={busy ? null : error} onSubmit={save} />
      <ASheetFooter>
        {/* A todo el ancho de la hoja, como el dibujo: el pie centra lo que lleva y sin esto el botón mide lo que su palabra. */}
        <div className="flex w-full flex-col gap-2">
          <AButton type="submit" form="conocete" block loading={busy} failed={offline} aria-describedby={offline ? 'conocete-falla' : undefined}>
            {next.startsWith('/clase/') ? 'Guardar y elegir mi lugar' : 'Guardar'}
          </AButton>
          {/* `.gh-con .pie .e2-err`: al centro y con el texto al centro. */}
          {offline ? <ASinInternet id="conocete-falla" al="centro-texto" /> : null}
        </div>
      </ASheetFooter>
    </>
  );
}
