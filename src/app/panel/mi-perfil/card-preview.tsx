'use client';

import { Info } from 'lucide-react';
import { Pista } from '@/components/kit/pista';
import { TITULO_TARJETA } from '@/components/kit/renglon-dato';
import { WebTeamCard } from '@/components/web-preview/team-card';
import { cn } from '@/lib/utils';
import type { ProfileData } from './profile-data';

/** Lo que escribe la coach. `photoId` solo lleva una foto nueva; null = deja la que tiene. */
export type Values = { bio: string; certification: string; photoId: string | null; photoUrl: string | null };
type Card = { name: string; role: string; certification: string; bio: string; photoUrl: string | null };

export const sameValues = (a: Values, b: Values) => a.bio === b.bio && a.certification === b.certification && a.photoId === b.photoId;
const sameCard = (a: Card, b: Card) => a.name === b.name && a.role === b.role && a.certification === b.certification && a.bio === b.bio && a.photoUrl === b.photoUrl;

/**
 * Su tarjeta como en la página. Si lo de hoy y lo que propone son distintos, un selector cambia entre
 * "Hoy en tu página" y "Como quedaría". En computadora va a la derecha; en el celular, en una hoja.
 */
export function CardPreview({
  profile,
  values,
  show,
  onShow,
  headingId,
}: {
  profile: ProfileData;
  values: Values;
  show: 'hoy' | 'nueva';
  onShow: (v: 'hoy' | 'nueva') => void;
  headingId?: string;
}) {
  const { member, publishedCard: today } = profile;
  const next: Card | null = !member.visible ? null : { name: member.name, role: member.role, certification: values.certification, bio: values.bio, photoUrl: values.photoUrl };
  const compare = !!today && !!next && !sameCard(today, next);
  const shown = compare ? (show === 'hoy' ? today : next) : (today ?? next);
  const pending = !!profile.open || !sameValues(values, { bio: member.bio, certification: member.certification, photoId: null, photoUrl: null });
  // Lo de hoy no lleva pie (poco texto); al comparar, qué falta para que salga lo nuevo.
  const pie = compare && shown !== today ? (pending ? 'Así quedaría si la aprueban.' : 'Así se verá cuando gerencia publique.') : null;
  // Oculta, `today` viene vacía: la web la quitó al momento (decidido por el usuario el 2026-12-08).
  const note = !today && !member.visible ? 'Hoy no sales en la página.' : !today ? `Todavía no sales en la página. ${profile.pendingTitle}:` : null;
  return (
    <div className="flex flex-col gap-3.5">
      {headingId && (
        <h2 id={headingId} className={cn(TITULO_TARJETA, 'py-0')}>
          Tu tarjeta
        </h2>
      )}
      {compare && (
        <Pista
          label="Qué versión ver"
          value={show}
          onChange={onShow}
          options={[
            { value: 'hoy', label: 'Hoy en tu página' },
            { value: 'nueva', label: 'Como quedaría' },
          ]}
        />
      )}
      {note && (
        <p className="flex items-start gap-2 text-sm text-muted-ink">
          <Info aria-hidden className="mt-0.5 size-4 flex-none" />
          {note}
        </p>
      )}
      {shown && (
        <WebTeamCard
          enTarjeta
          name={shown.name}
          role={shown.role}
          certification={shown.certification}
          bio={shown.bio}
          photoUrl={shown.photoUrl}
          caption={null}
          photoAlt={shown === today ? 'Tu foto que sale hoy en la página' : 'Tu foto en la propuesta'}
        />
      )}
      {pie && <p className="text-sm text-muted-ink">{pie}</p>}
    </div>
  );
}
