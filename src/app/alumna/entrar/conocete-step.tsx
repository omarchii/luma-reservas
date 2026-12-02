'use client';

import { useState } from 'react';
import { AButton } from '@/components/alumna/button';
import { ConoceteForm, type ConoceteData } from '@/components/alumna/conocete-form';
import { ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
import { AStepHeader } from '@/components/alumna/step-header';
import { ATextLink } from '@/components/alumna/text-link';
import { NETWORK_ERROR } from '@/lib/messages';
import { saveHealthAction, skipHealthAction } from '../_acciones/salud';
import type { StepScreenProps } from './entrar-flow';

/**
 * Conócete, el último paso de la primera vez (spec, sección 2). Viene de pagar (cuando exista el pago), así que no
 * lleva «Atrás»: abajo del botón va «Ahora no, se lo digo a mi coach», que la salta para siempre.
 */
export function ConoceteStep({ step, next, consentText, onDone }: StepScreenProps) {
  const [busy, setBusy] = useState<'guardar' | 'saltar' | null>(null);
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);

  async function save(data: ConoceteData) {
    setBusy('guardar');
    setError(null);
    const result = await saveHealthAction(data).catch(() => ({ ok: false as const, message: NETWORK_ERROR, field: undefined }));
    if (!result.ok) {
      setBusy(null);
      setError({ field: result.field, message: result.message });
      return;
    }
    await onDone();
  }

  async function skip() {
    setBusy('saltar');
    setError(null);
    const result = await skipHealthAction().catch(() => ({ ok: false as const, message: NETWORK_ERROR }));
    if (!result.ok) {
      setBusy(null);
      setError({ message: result.message });
      return;
    }
    await onDone();
  }

  return (
    <>
      <ASheetHeader step={<AStepHeader n={step.n} of={step.of} name={step.name} />} title="Cuéntale a tu coach cómo llegas." />
      <ConoceteForm formId="conocete" consentText={consentText} error={busy === null ? error : null} onSubmit={save} />
      <ASheetFooter>
        <AButton type="submit" form="conocete" block loading={busy === 'guardar'} disabled={busy === 'saltar'}>
          {next.startsWith('/clase/') ? 'Guardar y elegir mi lugar' : 'Guardar'}
        </AButton>
        <ATextLink onClick={skip} disabled={busy !== null}>
          Ahora no, se lo digo a mi coach
        </ATextLink>
      </ASheetFooter>
    </>
  );
}
