'use client';

import { useState } from 'react';
import { AButton } from '@/components/alumna/button';
import { ASinInternet } from '@/components/alumna/button-error';
import { ConoceteForm, type ConoceteData } from '@/components/alumna/conocete-form';
import { ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
import { AStepHeader } from '@/components/alumna/step-header';
import { ATextLink } from '@/components/alumna/text-link';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { saveHealthAction, skipHealthAction } from '../_acciones/salud';
import type { StepScreenProps } from './entrar-flow';

/** Lo que se toca en Conócete: cada botón queda ocupado o marcado (sin internet) por su cuenta. */
type Boton = 'guardar' | 'sinContacto' | 'saltar';

/**
 * Conócete, el último paso de la primera vez (spec, sección 2), en dos páginas cortas para que la hoja del celular no pase
 * de 85 % del alto (`e-con-*` de la 4c, D-64): «Tu salud» (las dos preguntas y el permiso) y «Tu contacto» (nombre y
 * celular). Cada una cuenta en «Paso x de N». Viene de pagar (cuando exista el pago), así que no lleva «Atrás» ni ✕:
 * cada página trae su «Ahora no». «Continuar» no guarda: lo de las dos se guarda junto al final, con «Guardar…» (con
 * el contacto) o con «Ahora no» (sin él). «Ahora no, se lo digo a mi coach» la salta para siempre, como antes.
 */
export function ConoceteStep({ step, next, consentText, onDone }: StepScreenProps) {
  const [pagina, setPagina] = useState<0 | 1>(0);
  // Lo de «Tu salud», ya revisado: se guarda al terminar «Tu contacto».
  const [salud, setSalud] = useState<ConoceteData | null>(null);
  const [busy, setBusy] = useState<Boton | null>(null);
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);
  // Cuál botón falló sin internet: ese queda marcado y su aviso va abajo.
  const [offline, setOffline] = useState<Boton | null>(null);

  async function save(data: ConoceteData, boton: Boton) {
    setBusy(boton);
    setError(null);
    setOffline(null);
    const result = await saveHealthAction(data).catch(() => ({ ok: false as const, message: ALUMNA_NETWORK_ERROR, field: undefined, offline: true }));
    if (!result.ok) {
      setBusy(null);
      if ('offline' in result) setOffline(boton);
      else {
        setError({ field: result.field, message: result.message });
        // Lo de su salud no pasó (no debería: «Tu salud» ya lo revisó): de regreso a esa página, con el error junto al campo.
        if (result.field === 'injury' || result.field === 'consent') setPagina(0);
      }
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

  const falla = (boton: Boton, id: string) => (offline === boton ? <ASinInternet id={id} /> : null);

  if (pagina === 0 || !salud) {
    return (
      <>
        <ASheetHeader key="cab-salud" step={<AStepHeader n={step.n} of={step.of} name={step.pages[0] ?? step.name} />} title="Cuéntale a tu coach cómo llegas." />
        <ConoceteForm
          key="form-salud"
          formId="conocete"
          parte="salud"
          consentText={consentText}
          error={busy === null ? error : null}
          onSubmit={(data) => {
            setSalud(data);
            setError(null);
            setOffline(null);
            setPagina(1);
          }}
        />
        <ASheetFooter>
          {/* A todo el ancho de la hoja, como el dibujo: el pie centra lo que lleva y sin esto el botón mide lo que su palabra. */}
          <div className="flex w-full flex-col gap-2">
            <AButton type="submit" form="conocete" block disabled={busy === 'saltar'}>
              Continuar
            </AButton>
          </div>
          <div className="flex flex-col items-center gap-2">
            <ATextLink onClick={skip} disabled={busy !== null} className={offline === 'saltar' ? 'text-em' : undefined} aria-describedby={offline === 'saltar' ? 'saltar-falla' : undefined}>
              Ahora no, se lo digo a mi coach
            </ATextLink>
            {falla('saltar', 'saltar-falla')}
          </div>
        </ASheetFooter>
      </>
    );
  }

  return (
    <>
      <ASheetHeader key="cab-contacto" step={<AStepHeader n={step.n + 1} of={step.of} name={step.pages[1] ?? step.name} />} title="Tu contacto de emergencia." />
      <ConoceteForm
        key="form-contacto"
        formId="conocete-contacto"
        parte="contacto"
        consentText={consentText}
        error={busy === null ? error : null}
        onSubmit={(data) => save({ ...salud, emergencyName: data.emergencyName, emergencyPhone: data.emergencyPhone }, 'guardar')}
      />
      <ASheetFooter>
        <div className="flex w-full flex-col gap-2">
          <AButton
            type="submit"
            form="conocete-contacto"
            block
            loading={busy === 'guardar'}
            disabled={busy === 'sinContacto'}
            failed={offline === 'guardar'}
            aria-describedby={offline === 'guardar' ? 'conocete-falla' : undefined}
          >
            {next.startsWith('/clase/') ? 'Guardar y elegir mi lugar' : 'Guardar'}
          </AButton>
          {falla('guardar', 'conocete-falla')}
        </div>
        <div className="flex flex-col items-center gap-2">
          <ATextLink
            onClick={() => save({ ...salud, emergencyName: '', emergencyPhone: '' }, 'sinContacto')}
            disabled={busy !== null}
            className={offline === 'sinContacto' ? 'text-em' : undefined}
            aria-describedby={offline === 'sinContacto' ? 'sin-contacto-falla' : undefined}
          >
            Ahora no
          </ATextLink>
          {falla('sinContacto', 'sin-contacto-falla')}
        </div>
      </ASheetFooter>
    </>
  );
}
