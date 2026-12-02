'use client';

import { WifiOff } from 'lucide-react';
import { useState } from 'react';
import { AButton } from '@/components/alumna/button';
import { AButtonError } from '@/components/alumna/button-error';
import { ConoceteForm, type ConoceteData } from '@/components/alumna/conocete-form';
import { ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
import { AStepHeader } from '@/components/alumna/step-header';
import { ATextLink } from '@/components/alumna/text-link';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { saveHealthAction, skipHealthAction } from '../_acciones/salud';
import type { StepScreenProps } from './entrar-flow';

/**
 * Conócete, el último paso de la primera vez (spec, sección 2). Viene de pagar (cuando exista el pago), así que no
 * lleva «Atrás»: abajo del botón va «Ahora no, se lo digo a mi coach», que la salta para siempre.
 */
export function ConoceteStep({ step, next, consentText, onDone }: StepScreenProps) {
  const [busy, setBusy] = useState<'guardar' | 'saltar' | null>(null);
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);
  // Cuál botón falló sin internet: ese queda marcado y su aviso va abajo.
  const [offline, setOffline] = useState<'guardar' | 'saltar' | null>(null);

  async function save(data: ConoceteData) {
    setBusy('guardar');
    setError(null);
    setOffline(null);
    const result = await saveHealthAction(data).catch(() => ({ ok: false as const, message: ALUMNA_NETWORK_ERROR, field: undefined, offline: true }));
    if (!result.ok) {
      setBusy(null);
      if ('offline' in result) setOffline('guardar');
      else setError({ field: result.field, message: result.message });
      return;
    }
    await onDone();
  }

  async function skip() {
    setBusy('saltar');
    setError(null);
    setOffline(null);
    const result = await skipHealthAction().catch(() => ({ ok: false as const, message: ALUMNA_NETWORK_ERROR, offline: true }));
    if (!result.ok) {
      setBusy(null);
      if ('offline' in result) setOffline('saltar');
      else setError({ message: result.message });
      return;
    }
    await onDone();
  }

  return (
    <>
      <ASheetHeader step={<AStepHeader n={step.n} of={step.of} name={step.name} />} title="Cuéntale a tu coach cómo llegas." />
      <ConoceteForm formId="conocete" consentText={consentText} error={busy === null ? error : null} onSubmit={save} />
      <ASheetFooter>
        <div className="flex flex-col gap-2">
          <AButton type="submit" form="conocete" block loading={busy === 'guardar'} disabled={busy === 'saltar'} failed={offline === 'guardar'} aria-describedby={offline === 'guardar' ? 'conocete-falla' : undefined}>
            {next.startsWith('/clase/') ? 'Guardar y elegir mi lugar' : 'Guardar'}
          </AButton>
          {offline === 'guardar' ? (
            <AButtonError id="conocete-falla" icon={WifiOff}>
              {ALUMNA_NETWORK_ERROR}
            </AButtonError>
          ) : null}
        </div>
        <div className="flex flex-col items-center gap-2">
          <ATextLink onClick={skip} disabled={busy !== null} className={offline === 'saltar' ? 'text-em' : undefined} aria-describedby={offline === 'saltar' ? 'saltar-falla' : undefined}>
            Ahora no, se lo digo a mi coach
          </ATextLink>
          {offline === 'saltar' ? (
            <AButtonError id="saltar-falla" icon={WifiOff}>
              {ALUMNA_NETWORK_ERROR}
            </AButtonError>
          ) : null}
        </div>
      </ASheetFooter>
    </>
  );
}
