'use client';

import { Pill } from '@/components/kit/pill';
import { Segmented } from '@/components/kit/segmented';
import { WebTeamCard } from '@/components/web-preview/team-card';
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
  // La ficha se ocultó después de la última publicación: al publicar dejará de salir.
  const hiddenSince = !!today && !member.visible;
  const next: Card | null = !member.visible ? null : { name: member.name, role: member.role, certification: values.certification, bio: values.bio, photoUrl: values.photoUrl };
  const compare = !!today && !!next && !sameCard(today, next);
  const shown = compare ? (show === 'hoy' ? today : next) : (today ?? next);
  const pending = !!profile.open || !sameValues(values, { bio: member.bio, certification: member.certification, photoId: null, photoUrl: null });
  const caption = shown === today ? 'Así sales hoy en tu página.' : pending ? 'Así quedaría si la aprueban.' : 'Así se verá cuando una dueña publique.';
  const note = hiddenSince
    ? 'Ocultaron tu ficha después de la última publicación. Cuando una dueña publique, ya no saldrás en la página.'
    : !today && !member.visible
      ? 'Hoy no sales en la página.'
      : !today
        ? `Todavía no sales en la página. ${profile.pendingTitle}:`
        : null;
  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
        {headingId ? (
          <h2 id={headingId} className="font-sans text-sm leading-[1.2] font-medium tracking-[.16em] text-muted-foreground uppercase">
            Tu tarjeta
          </h2>
        ) : (
          <span />
        )}
        {compare ? (
          <Segmented
            label="Qué versión ver"
            value={show}
            onChange={onShow}
            options={[
              { value: 'hoy', label: 'Hoy en tu página' },
              { value: 'nueva', label: 'Como quedaría' },
            ]}
          />
        ) : (
          today &&
          !hiddenSince && (
            <Pill tone="ok">
              <span aria-hidden className="size-2 rounded-full bg-ok" />
              En vivo
            </Pill>
          )
        )}
      </div>
      {note && <p className="rounded-[var(--r-m)] bg-tint p-4 text-base">{note}</p>}
      {shown && (
        <WebTeamCard
          name={shown.name}
          role={shown.role}
          certification={shown.certification}
          bio={shown.bio}
          photoUrl={shown.photoUrl}
          caption={caption}
          photoAlt={shown === today ? 'Tu foto que sale hoy en la página' : 'Tu foto en la propuesta'}
        />
      )}
    </div>
  );
}
