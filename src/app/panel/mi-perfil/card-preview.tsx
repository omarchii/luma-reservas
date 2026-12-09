'use client';

import { Info } from 'lucide-react';
import { Pill } from '@/components/kit/pill';
import { Pista } from '@/components/kit/pista';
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
  const next: Card | null = !member.visible ? null : { name: member.name, role: member.role, certification: values.certification, bio: values.bio, photoUrl: values.photoUrl };
  const compare = !!today && !!next && !sameCard(today, next);
  const shown = compare ? (show === 'hoy' ? today : next) : (today ?? next);
  const pending = !!profile.open || !sameValues(values, { bio: member.bio, certification: member.certification, photoId: null, photoUrl: null });
  const caption = shown === today ? 'Así sales hoy en tu página.' : pending ? 'Así quedaría si la aprueban.' : 'Así se verá cuando gerencia publique.';
  // Oculta, `today` viene vacía: la web la quitó al momento (decidido por el usuario el 2026-12-08).
  const note = !today && !member.visible ? 'Hoy no sales en la página.' : !today ? `Todavía no sales en la página. ${profile.pendingTitle}:` : null;
  return (
    <div className="flex flex-col gap-3.5">
      {/* El título y «En vivo» en un renglón; la pista, en el suyo (a 390 y en la columna de 404 no cabe junto al título:
          antes bajaba sola según el ancho). */}
      {(headingId || (!compare && today)) && (
        <div className="flex min-h-11 items-center justify-between gap-3">
          {headingId ? (
            <h2 id={headingId} className="font-sans text-sm leading-[1.2] font-medium tracking-[.16em] text-muted-foreground uppercase">
              Tu tarjeta
            </h2>
          ) : (
            <span />
          )}
          {!compare && today && (
            <Pill tone="ok">
              <span aria-hidden className="size-2 rounded-full bg-current" />
              En vivo
            </Pill>
          )}
        </div>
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
