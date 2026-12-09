import { ArchPortrait } from '@/components/kit/arch-portrait';
import { cn } from '@/lib/utils';
import type { SidePerson } from './side-nav';

/** Quién tiene la sesión: su foto en arco o, sin foto, su inicial en un círculo. Decorativo: el nombre va al lado. */
export function PersonAvatar({ person, className }: { person: Pick<SidePerson, 'name' | 'photoUrl'>; className?: string }) {
  if (person.photoUrl) return <ArchPortrait src={person.photoUrl} alt="" size="sm" className={className} />;
  return (
    <span aria-hidden className={cn('flex aspect-square shrink-0 items-center justify-center rounded-full bg-arena font-semibold', className)}>
      {person.name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
