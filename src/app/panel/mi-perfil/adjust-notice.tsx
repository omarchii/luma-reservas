'use client';

import { Pencil } from 'lucide-react';
import { Avatar } from '@/components/kit/avatar';
import { Pill } from '@/components/kit/pill';
import { Button } from '@/components/ui/button';
import type { ProfileData } from './profile-data';

type Adjust = NonNullable<ProfileData['last']>;

/**
 * "Te pidieron un ajuste": quién lo pidió (su foto o su inicial; el nombre va escrito al lado), a qué
 * cambio, su mensaje y "Corregir y mandar otra vez".
 */
export function AdjustNotice({ adjust, disabled, onCorrect }: { adjust: Adjust; disabled: boolean; onCorrect: () => void }) {
  const who = adjust.reviewer;
  return (
    <div className="flex flex-col gap-3 rounded-[var(--r-m)] bg-warn-soft px-4 py-3.5 text-warn motion-safe:animate-in motion-safe:fade-in-0">
      <div className="flex items-center gap-3.5">
        <Avatar name={who?.name ?? 'Dueña'} src={who?.photoUrl} className="bg-surface/70" />
        <div className="flex min-w-0 flex-col gap-1">
          <p role="status" className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <b className="font-semibold">{who ? `${who.name} te pidió un ajuste.` : 'Te pidieron un ajuste.'}</b>
            <Pill tone="warn" className="bg-surface/60">
              Ajuste pedido
            </Pill>
          </p>
          <p className="text-base">
            A tu cambio de {adjust.changes} ({adjust.when}).
          </p>
        </div>
      </div>
      {adjust.reason ? (
        <blockquote className="font-heading text-[19px] leading-[1.35] text-ink">“{adjust.reason}”</blockquote>
      ) : (
        <p className="text-base">Revisa lo que mandaste y mándalo otra vez.</p>
      )}
      <Button type="button" size="sm" className="self-start" onClick={onCorrect} disabled={disabled}>
        <Pencil aria-hidden />
        Corregir y mandar otra vez
      </Button>
    </div>
  );
}
