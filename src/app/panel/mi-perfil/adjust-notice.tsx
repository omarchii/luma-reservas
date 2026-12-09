'use client';

import { MessageCircle } from 'lucide-react';
import { LIGA, RenglonDato } from '@/components/kit/renglon-dato';
import type { ProfileData } from './profile-data';

type Adjust = NonNullable<ProfileData['last']>;

/**
 * Gerencia no aceptó el cambio: quién, a qué cambio (duda 25: se queda), su mensaje y «Corregir y mandar otra vez»
 * (bloque 5, `miperfil`, «noacepto»).
 */
export function AdjustNotice({ adjust, disabled, onCorrect }: { adjust: Adjust; disabled: boolean; onCorrect: () => void }) {
  const aCual = `A tu cambio de ${adjust.changes} (${adjust.when}).`;
  return (
    <RenglonDato
      icono={<MessageCircle />}
      titulo={`${adjust.reviewer?.name ?? 'Gerencia'} no aceptó el cambio`}
      apoyo={adjust.reason ? <>{aCual} «{adjust.reason}» Puedes proponerlo otra vez.</> : `${aCual} Puedes proponerlo otra vez.`}
      abajo={
        <button type="button" className={LIGA} onClick={onCorrect} disabled={disabled}>
          Corregir y mandar otra vez
        </button>
      }
    />
  );
}
