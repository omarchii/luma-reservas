import { ArchPortrait } from '@/components/kit/arch-portrait';
import { cn } from '@/lib/utils';
import type { SidePerson } from './side-nav';

/**
 * Quién tiene la sesión: su foto en arco o, sin foto, su inicial en un círculo. Decorativo: el nombre va al lado.
 * `tono="carbon"`: la sesión del menú de computadora (.c-yo .c-av), fondo carbón e inicial marfil de 15 y peso 600.
 */
export function PersonAvatar({
  person,
  className,
  tono = 'claro',
}: {
  person: Pick<SidePerson, 'name' | 'photoUrl'>;
  className?: string;
  tono?: 'claro' | 'carbon';
}) {
  if (person.photoUrl) return <ArchPortrait src={person.photoUrl} alt="" size="sm" className={className} />;
  return (
    <span
      aria-hidden
      className={cn(
        'flex aspect-square shrink-0 items-center justify-center rounded-full',
        tono === 'carbon' ? 'bg-ink text-[0.9375rem] font-semibold text-(color:--on-primary)' : 'bg-arena font-semibold',
        className,
      )}
    >
      {person.name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
